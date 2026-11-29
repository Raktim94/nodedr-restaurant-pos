// Tests de régression de la maquette V15.7 servie par Cormier RMS (public/rms/index.html).
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
let failed = 0;
for (const f of fs.readdirSync(__dirname).filter((x) => /^test-.*\.cjs$/.test(x)).sort()) {
  try {
    process.stdout.write(execFileSync(process.execPath, [path.join(__dirname, f)], { encoding: 'utf8' }));
  } catch (e) {
    failed++;
    console.error(`FAIL ${f}\n${e.stdout || ''}${e.stderr || ''}`);
  }
}
if (failed) process.exit(1);
