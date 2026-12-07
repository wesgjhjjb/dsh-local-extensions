#!/usr/bin/env python3
"""Verify exact public-source snapshot files; does not execute plugins or access network."""
from pathlib import Path
import hashlib,json
root=Path(__file__).resolve().parent
manifest=json.loads((root/'FILES.json').read_text())
expected={x['path']:x for x in manifest['files'] if x['path'] not in {'FILES.json','verify.py'}}
actual={p.relative_to(root).as_posix() for p in root.rglob('*') if p.is_file() and '.git' not in p.parts and 'node_modules' not in p.parts}-{'FILES.json','verify.py'}
assert actual==set(expected), 'Missing or extra files'
for rel,row in expected.items():
 p=root/rel
 assert not p.is_symlink() and p.resolve().is_relative_to(root), rel
 data=p.read_bytes();assert len(data)==row['bytes'] and hashlib.sha256(data).hexdigest()==row['sha256'],rel
skills=list((root/'skills').glob('*/SKILL.md'))
plugins=list((root/'plugins').glob('*/*/package.json'))
assert len(skills)==30 and len(plugins)==19
assert not any('.git' in Path(x['path']).parts for x in manifest['files']), 'Snapshot must not list Git history'
assert not any(p.name in {'node_modules','.env','credentials.json'} for p in root.rglob('*'))
print(json.dumps({'status':'PASS','files':len(expected),'plugins':len(plugins),'skills':len(skills),'scope':'snapshot integrity, not runtime verification'}))
