const [workspace, name, mode] = process.argv.slice(2);
try {
  const module = await import(name);
  if (mode === 'load') console.log(JSON.stringify({ loaded: true }));
  else {
    const { exportName, args = [] } = JSON.parse(mode);
    const fn = module[exportName] ?? module.default?.[exportName];
    if (typeof fn !== 'function') throw new Error('Requested export is not a function: ' + exportName);
    const result = await fn(...args);
    if (result === false) throw new Error('Functional probe returned false');
    console.log(JSON.stringify({ probe: exportName, passed: true, result }));
  }
} catch (error) {
  console.error(String(error?.stack ?? error));
  process.exitCode = 1;
}
