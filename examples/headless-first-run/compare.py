"""Compare two real headless sessions; the only overlay change is preset selection."""
import argparse
import errno
import http.server
import json
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import threading

HERE = Path(__file__).resolve().parent
FIXTURE = HERE.parent / 'audit-workflow' / 'fixture'
PACKAGE = 'local-dsh-ecosystem-engineering'
TOOL = 'ecosystem_extension_audit_report'
SKILL = 'audit-fixture-skill'
ARGS = dict(directory=str(FIXTURE / 'package'), skillRoot=str(FIXTURE / 'skills'), probeName=SKILL)
CALL = 'first_run_call'
ACK = 'FIXED_TOOL_RESULT_RECEIVED'
ROUTE = 'loopback-fixture'


def check(condition, message):
    if not condition:
        raise ValueError(message)


def installed_entry(package):
    package = package.resolve(strict=True)
    check(package.name == PACKAGE and package.parent.name == 'node_modules',
          'pass the installed npm consumer package, not a source checkout')
    lock = json.loads((package.parent.parent / 'package-lock.json').read_text())
    record = lock.get('packages', {}).get(f'node_modules/{PACKAGE}', {})
    manifest = json.loads((package / 'package.json').read_text())
    check(re.fullmatch(r'file:.+\.tgz', record.get('resolved', '')) and record.get('integrity')
          and record.get('version') == manifest.get('version') and manifest.get('name') == PACKAGE,
          'consumer package-lock.json must record this package as an installed local tarball')
    entry = (package / 'host/index.js').resolve(strict=True)
    check(entry.is_relative_to(package), 'installed entry escapes package')
    return entry


class FixedResponse(http.server.BaseHTTPRequestHandler):
    """One deterministic tool call, then acknowledge the real tool result."""
    timeout = 5

    def log_message(self, *args):
        pass

    def do_POST(self):
        server = self.server
        try:
            check(self.path == '/v1/chat/completions' and self.client_address[0] == '127.0.0.1',
                  'unexpected route')
            size = int(self.headers['Content-Length'])
            check(0 < size <= 1_000_000, 'unexpected request size')
            request = json.loads(self.rfile.read(size))
            check(request['model'] == 'fixed' and request['stream'] is True, 'unexpected model')
            names = [t['function']['name'] for t in request['tools']]
            check(names == [TOOL], f'unexpected tool catalog: {names}')
            results = [m for m in request['messages'] if m['role'] == 'tool']
            server.requests += 1
            if server.requests == 1 and not results:
                fn = dict(name=TOOL, arguments=json.dumps(ARGS))
                delta = dict(role='assistant', tool_calls=[dict(index=0, id=CALL, type='function', function=fn)])
                finish = 'tool_calls'
            elif server.requests == 2 and len(results) == 1 and results[0]['tool_call_id'] == CALL:
                server.tool_result = json.loads(results[0]['content'])
                delta, finish = dict(role='assistant', content=ACK), 'stop'
            else:
                raise ValueError('unexpected tool sequence')
        except (KeyError, TypeError, ValueError) as error:
            server.fixture_error = str(error)
            self.send_error(400, 'request outside fixed fixture')
            return
        self.send_response(200)
        self.send_header('Content-Type', 'text/event-stream')
        self.end_headers()
        for part, reason in [(delta, None), ({}, finish)]:
            chunk = dict(id='fixed', object='chat.completion.chunk', created=1, model='fixed',
                         choices=[dict(index=0, delta=part, finish_reason=reason)])
            self.wfile.write(('data: ' + json.dumps(chunk) + '\n\n').encode())
        self.wfile.write(b'data: [DONE]\n\n')


def overlay(ids, port, entry, select):
    def row(id_, plugin, config=None):
        r = dict(id=id_, name='@deepseek-ai/dsh-' + plugin)
        if config is not None:
            r['config'] = config
        return r

    disable = {'agent-instructions', 'plan-mode', 'session-title-llm', 'llm-deepseek',
               'llm-deepseek-account', 'session-telemetry-otel', 'web-search-deepseek',
               'web-deepseek-api', 'web-fetch-http', 'subagent-spawn-in-process',
               'subagent-fork-in-process', 'workflow-ptc', 'ptc-runtime', 'mcp-resources',
               'skill-filesystem', 'plugin-package-inventory-deepseek'}
    rows = [dict(id=i, disabled=True) for i in ids if i in disable or
            (i.startswith('tool-') and i != 'tool-executor-native')]
    services = dict(id='audit-services', name='cordis:group', group=True,
                    isolate=dict(skills=True, workingDirectory=True), config=[
                        row('audit-wd', 'working-directory'), row('audit-skills', 'skill'),
                        row('audit-files', 'skill-filesystem', dict(includeDefaultRoots=False,
                            customSkillDirs=[ARGS['skillRoot']], watch=False))])
    provider = dict(api='openai-completions', baseURL=f'http://127.0.0.1:{port}/v1',
                    apiKeyEnv='FIXTURE_LOCAL_ONLY', models=[dict(id='fixed', contextWindow=100000,
                    maxTokens=2048)], retryPolicy=dict(mode='normal', maxRetries=0))
    rows += [dict(id='agent-default-model', config=dict(provider=ROUTE, model='fixed')),
             dict(id='llm-pi-ai', config=dict(providers={ROUTE: provider})),
             dict(insert=[row('agent-preset-registry', 'agent-preset-registry', {'default': 'audit'}),
                          row('preset-audit', 'agent-preset', dict(id='audit', plugins=[services])),
                          dict(id='first-run-setup', name=str(HERE / 'preset-select.mjs'),
                               config=dict(selectPreset=select)),
                          dict(id='dsh-ecosystem-engineering', name=str(entry), config=dict(
                               auditRoots=[ARGS['directory'], ARGS['skillRoot']], gitlab=dict(enabled=False)))])]
    return rows


def run_arm(root, dsh, path, entry, server, select):
    for directory in ['home', 'dsh', 'tmp', 'work']:
        (root / directory).mkdir(parents=True)
    env = dict(HOME=str(root / 'home'), DSH_HOME=str(root / 'dsh'), TMPDIR=str(root / 'tmp'),
               PATH=path, DSH_TELEMETRY_MODE='OFF', FIXTURE_LOCAL_ONLY='local-test-only')
    base = [dsh, '--profile', 'headless']

    def run(args):
        p = subprocess.run(base + args, env=env, cwd=root / 'work', capture_output=True,
                           text=True, stdin=subprocess.DEVNULL, timeout=75)
        check(not server.fixture_error, f'fixture rejected request: {server.fixture_error}')
        check(p.returncode == 0, f'dsh exit={p.returncode}: {p.stderr[-800:]}')
        return p.stdout

    server.requests, server.tool_result, server.fixture_error = 0, None, None
    baseline = run(['--dump-config'])
    ids = re.findall(r'^- id: ([\w-]+)$', baseline, flags=re.M)
    check({'agent-default-model', 'llm-pi-ai', 'tool-executor-native'} <= set(ids),
          'unsupported built-in headless profile')
    patch = root / 'overlay.json'
    patch.write_text(json.dumps(overlay(ids, server.server_port, entry, select)))
    stdout = run(['--patch', str(patch), '--permission-mode', 'read-only', '--approval-policy',
                  'never', '--json', 'Run the fixed audit fixture.'])
    events = [json.loads(line) for line in stdout.splitlines() if line.startswith('{')]
    calls = [e for e in events if e['type'] == 'tool_call']
    results = [e for e in events if e['type'] == 'tool_result']
    check(len(calls) == len(results) == 1 and calls[0]['tool'] == TOOL and calls[0]['input'] == ARGS
          and calls[0]['callId'] == results[0]['callId'] == CALL and results[0]['status'] == 'completed',
          'headless did not complete exactly the fixed read-only tool call')
    check(server.requests == 2 and json.loads(results[0]['result']) == server.tool_result,
          'loopback did not receive the same result as the CLI')
    check(events[-1]['type'] == 'final' and events[-1]['reason']['kind'] == 'completed'
          and events[-1]['text'] == ACK, 'session did not complete')
    report = server.tool_result['json']
    package, skill = report['packageInspection'], report['skillRuntime']
    check(package['status'] == 'passed' and package['name'] == 'audit-fixture-plugin', 'fixture inspection failed')
    if select:
        check(report['status'] == skill['status'] == 'complete' and skill['view'] == 'calling-agent'
              and skill['diskComplete'] is True and skill['runtimeComplete'] is True
              and [(e['name'], e['status']) for e in skill['entries']] == [(SKILL, 'user-only')]
              and skill['probe'] == dict(name=SKILL, status='loadable'), 'unexpected selected-preset report')
    else:
        check(report['status'] == 'partial' and skill['view'] == skill['status'] == 'unavailable'
              and not skill['entries'] and skill['probe'] is None, 'unexpected unselected-preset report')
    return dict(presetSelected=select, status=report['status'], skillView=skill['view'],
                skillStatus=skill['status'], entry=skill['entries'][0]['status'] if skill['entries'] else None,
                probe=skill['probe']['status'] if skill['probe'] else None, package=package['status'],
                packageSha256=package['contentSha256'], requests=server.requests, toolCalls=len(calls), exit=0)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--installed-package', type=Path, default=Path('node_modules') / PACKAGE,
                        help='npm consumer package installed from a local .tgz (default: %(default)s)')
    parser.add_argument('--report-dir', type=Path, help='create a new directory for A/B JSON and Markdown reports; never overwrite')
    options = parser.parse_args()
    if options.report_dir is not None:
        check(not options.report_dir.exists(), 'report directory already exists')
    entry = installed_entry(options.installed_package)
    dsh, node = shutil.which('dsh'), shutil.which('node')
    check(dsh and node, 'dsh and node must both be on PATH')
    path = os.pathsep.join([str(Path(dsh).parent), str(Path(node).parent), os.defpath])
    with tempfile.TemporaryDirectory(prefix='dsh-first-run-') as tmp:
        with http.server.HTTPServer(('127.0.0.1', 0), FixedResponse) as server:
            address = server.server_address
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                summaries, reports = [], []
                for arm, select in [('A', False), ('B', True)]:
                    summaries.append(run_arm(Path(tmp) / arm, dsh, path, entry, server, select))
                    reports.append(server.tool_result)
                a, b = summaries
                check(a['packageSha256'] == b['packageSha256'], 'fixture fingerprint changed')
            finally:
                server.shutdown()
                thread.join()
        with socket.socket() as probe:
            probe.settimeout(2)
            check(probe.connect_ex(address) == errno.ECONNREFUSED, 'loopback still accepting connections')
    if options.report_dir is not None:
        options.report_dir.mkdir(mode=0o700, exist_ok=False)
        for arm, result in zip(('A', 'B'), reports):
            for suffix, text in [('json', json.dumps(result['json'], indent=2, ensure_ascii=False) + '\n'),
                                 ('md', result['markdown'])]:
                with (options.report_dir / f'{arm}.{suffix}').open('x', encoding='utf-8') as output:
                    output.write(text)
    print(json.dumps(dict(A=a, B=b, loopbackClosed=True), indent=2))


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, KeyError, subprocess.TimeoutExpired) as error:
        sys.exit(f'first-run comparison failed: {error}')
