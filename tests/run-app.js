// Runs the end-to-end checks in test mode: nothing is shown on screen and nothing makes a sound.
//   node tests/run-app.js            all scenarios
//   node tests/run-app.js full       one scenario
// Screenshots and report-*.json go to tests/out/ (ignored by git).
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.join(__dirname, '..');
const electron = require(path.join(root, 'node_modules', 'electron'));
const out = path.join(__dirname, 'out');
fs.mkdirSync(out, { recursive: true });

const seeds = {
  full: null,
  'corrupt-json': '{ "version": 2, "cats": [ { "name": "Zilli" ',          // cut off mid-file
  'odd-data': JSON.stringify({ version: 1, settings: { lang: 'xx', volume: 'loud' }, cats: [
    { id: 'a', name: 'Eski', look: { fur: 'orange' }, traits: { energy: '90' } },
    { id: 'a', name: 'Kopya', x: null, feeding: ['sabah', '08:00'], relations: [{ to: 'nobody', type: 'grooms' }] },
    { name: 'Yeni', rope: 9999, reminders: [{ title: 'Aşı', date: 'yarın' }] }
  ] })
};

const wanted = process.argv.slice(2);
let failed = 0;
for (const [name, seed] of Object.entries(seeds)) {
  if (wanted.length && !wanted.includes(name)) continue;
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nurehouse-' + name + '-'));
  if (seed !== null) fs.writeFileSync(path.join(dataDir, 'nurehouse.json'), seed);
  console.log(`\n=== ${name} ===`);
  const r = spawnSync(electron, [root], {
    stdio: 'inherit', timeout: 10 * 60 * 1000,
    env: Object.assign({}, process.env, { NH_TEST: '1', NH_TEST_DATA: dataDir, NH_TEST_OUT: out, NH_TEST_SCENARIO: name })
  });
  if (r.status !== 0) failed += r.status || 1;
  fs.rmSync(dataDir, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} check(s) failed` : '\nall app checks passed');
process.exit(failed ? 1 : 0);
