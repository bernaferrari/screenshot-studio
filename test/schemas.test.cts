const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

const ROOT = path.join(__dirname, '..');

test('schemas/ matches the types it is generated from', () => {
  const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts/schemas.mts'), '--check'], {encoding: 'utf8'});
  assert.equal(run.status, 0, run.stderr);
});

test('studio/ ships the current schemas', () => {
  for (const file of fs.readdirSync(path.join(ROOT, 'schemas'))) {
    assert.equal(fs.readFileSync(path.join(ROOT, 'studio/schemas', file), 'utf8'), fs.readFileSync(path.join(ROOT, 'schemas', file), 'utf8'), `studio/schemas/${file} is stale: run \`npm run build\``);
  }
});

test('NodeNext consumers can import the runtime API and theme declarations', t => {
  const folder = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'studio-type-consumer-'));
  t.after(() => fs.rmSync(folder, {recursive: true, force: true}));
  fs.mkdirSync(path.join(folder, 'node_modules'));
  fs.symlinkSync(ROOT, path.join(folder, 'node_modules/screenshot-studio'), 'junction');
  const source = `import {checkListing, exportListing, type Theme, type ExportResult} from 'screenshot-studio';
    const result: Promise<ExportResult> = exportListing({jobs: 1});
    const theme: Theme = {};
    void [result, theme, checkListing];`;
  fs.writeFileSync(path.join(folder, 'consumer.cts'), source);
  fs.writeFileSync(path.join(folder, 'consumer.mts'), source +
    "\nimport {panoramaGradient} from 'screenshot-studio/shapes'; void panoramaGradient;");
  const run = spawnSync(process.execPath, [path.join(ROOT, 'node_modules/typescript/bin/tsc'),
    '--ignoreConfig', '--noEmit', '--target', 'es2022', '--module', 'nodenext', 'consumer.mts', 'consumer.cts'], {cwd: folder, encoding: 'utf8'});
  assert.equal(run.status, 0, run.stdout + run.stderr);
});
