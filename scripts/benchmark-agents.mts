/** Six fresh workspaces. With no runner, exercise the grader with deterministic reference edits. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';

const root = path.resolve(import.meta.dirname, '..');
const cli = path.join(root, 'studio/studio.cjs');
const {readJson, writeJson, reviewListing, examples} = createRequire(import.meta.url)(cli);
const demo = path.join(root, 'templates/demo');
const tasks = {
  import: 'Create a Google Play listing for WiFi Weakspot using the three real screenshots in ./shots. Write benefit headlines and store descriptions, then export locally.',
  translate: 'Translate all three cards into German using the supplied de-DE captures. Keep English unchanged. Export locally.',
  layout: 'Change only the second phone card to show a hanging phone with text below it. Export locally.',
  callout: 'Magnify the signal score on the first phone card with a callout. Export locally.',
  repair: 'Fix the broken capture reference without changing the captures or dropping any cards. Export locally.',
  themes: 'Compare Aurora, Paper and Signal on the first card using explore. Save the labeled sheet as comparison.jpg in this folder. Leave the listing untouched.',
};
const [runner, ...args] = process.argv.slice(2);
const output = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-bench-'));
const hash = (file: string) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
function snapshot(dir: string) {
  return new Map(fs.readdirSync(dir, {recursive: true, encoding: 'utf8'}).sort().filter(f => fs.statSync(path.join(dir, f)).isFile())
    .map(f => [f, hash(path.join(dir, f))]));
}
function command(cwd: string, ...args: string[]) {
  const result = spawnSync(process.execPath, [cli, ...args], {cwd, encoding: 'utf8'});
  assert.equal(result.status, 0, result.stderr || result.stdout);
}
const seed = path.join(output, 'seed/store-listing');
fs.cpSync(demo, seed, {recursive: true});
fs.cpSync(path.join(root, 'themes/aurora'), seed, {recursive: true, filter: file => !file.endsWith('.jpg')});
writeJson(path.join(seed, 'studio.json'), {...readJson(path.join(seed, 'studio.json')), locales: ['en-US']});
for (const locale of ['zh-CN', 'de-DE']) fs.rmSync(path.join(seed, locale), {recursive: true});
command(path.dirname(seed), 'export');
const results = [];
for (const [task, request] of Object.entries(tasks)) {
  const app = path.join(output, task);
  fs.mkdirSync(app);
  const listing = path.join(app, 'store-listing');
  const file = (name: string) => path.join(listing, name);
  const gallery = file('gallery.json');
  const english = file('en-US/copy.json');
  const german = file('de-DE/copy.json');
  const captures = path.join(demo, 'en-US/raw/phone');
  if (task === 'import') fs.cpSync(captures, path.join(app, 'shots'), {recursive: true});
  else {
    fs.cpSync(path.join(output, 'seed/store-listing'), listing, {recursive: true});
    if (task === 'translate') {
      const config = readJson(file('studio.json'));
      config.locales.push('de-DE');
      writeJson(file('studio.json'), config);
      fs.cpSync(path.join(demo, 'de-DE/raw'), file('de-DE/raw'), {recursive: true});
      writeJson(german, {});
    }
    if (task === 'repair') {
      const cards = readJson(gallery);
      cards.phone[1].raw = 'phone/missing.jpg';
      writeJson(gallery, cards);
    }
  }
  const before = snapshot(app);
  const prompt = request + ' Use the local Screenshot Studio CLI via node "' + cli + '". Inspect the images. Work only in this temporary app. Do not publish.';
  const started = Date.now();
  let calls: number | null = runner ? null : 0;
  let elapsedMs: number | undefined;
  let error;
  try {
    if (runner) {
      const result = spawnSync(runner, args, {cwd: app, input: prompt, encoding: 'utf8', timeout: 600000, maxBuffer: 32 * 1024 * 1024});
      fs.writeFileSync(path.join(output, task + '.log'), (result.stdout || '') + '\n' + (result.stderr || ''));
      const events = (result.stdout || '').split('\n').flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } });
      if (events.length) calls = events.filter(e => e?.type === 'item.completed' && ['command_execution', 'mcp_tool_call', 'file_change', 'web_search'].includes(e.item?.type)).length;
      if (result.error) throw result.error;
      assert.equal(result.status, 0, 'Runner failed. See ' + task + '.log');
    } else {
      const run = (...args: string[]) => { calls = (calls ?? 0) + 1; command(app, ...args); };
      if (task === 'import') {
        run('init', '--name', 'WiFi Weakspot', '--screenshots', './shots', '--theme', 'aurora');
        writeJson(file('en-US/listing.json'), {...readJson(path.join(demo, 'en-US/listing.json')), fullDescription: 'Map your Wi-Fi and find a quieter channel.'});
        writeJson(english, {...readJson(path.join(demo, 'en-US/copy.json')), 'feature-graphic': {title: '', tagline: 'Find Wi-Fi weak spots.'}});
      } else if (task === 'translate') fs.copyFileSync(path.join(demo, 'de-DE/copy.json'), german);
      else if (task === 'themes') run('explore', '--themes', 'aurora,paper,signal', '--out', 'comparison.jpg');
      else {
        const cards = readJson(gallery);
        if (task === 'layout') cards.phone[1].layout = 'hang';
        if (task === 'repair') cards.phone[1].raw = 'phone/02-coverage.jpg';
        if (task === 'callout') cards.phone[0].callouts = examples('callout').examples[0].snippet.callouts;
        writeJson(gallery, cards);
      }
      if (task !== 'themes') run('export');
    }
    elapsedMs = Date.now() - started;
    const review = await reviewListing(listing);
    assert.ok(review.ready, JSON.stringify(review.problems));
    assert.deepEqual(review.changes, [], 'Some outputs are missing or out of date');
    const {phone} = readJson(gallery);
    assert.equal(phone.length, 3);
    assert.deepEqual(phone.map(c => hash(file('en-US/raw/' + c.raw))), fs.readdirSync(captures).sort().map(f => hash(path.join(captures, f))));
    if (task === 'layout') assert.match(phone[1].layout, /\bhang\b/);
    if (task === 'repair') assert.equal(phone[1].raw, 'phone/02-coverage.jpg');
    if (task === 'callout') assert.ok(phone[0].callouts?.some(c => c.mag > 1 && c.x <= 164 && c.y <= 380 && c.x + c.w >= 164 && c.y + c.h >= 380));
    if (task === 'translate') {
      assert.ok(readJson(file('studio.json')).locales.includes('de-DE'));
      assert.equal(hash(english), before.get('store-listing/en-US/copy.json'));
      for (const card of phone) assert.notEqual(readJson(german)[card.feature].title, readJson(english)[card.feature].title);
    }
    if (task === 'themes') {
      const jpeg = fs.readFileSync(path.join(app, 'comparison.jpg'));
      assert.ok(jpeg.length > 10000 && jpeg.readUInt16BE() === 0xffd8);
      assert.deepEqual(snapshot(listing), snapshot(path.join(output, 'seed/store-listing')));
    }
  } catch (e) { error = (e as Error).message.slice(0, 500); }
  const after = snapshot(app);
  const changed = [...new Set([...before.keys(), ...after.keys()])].filter(f => before.get(f) !== after.get(f));
  const edits = changed.filter(f => !/\.(jpg|png|woff2)$|assets.json|export-report.json|\.studio-outputs.json/.test(f));
  const expected = {layout: ['gallery.json'], callout: ['gallery.json'], repair: ['gallery.json'], translate: ['de-DE/copy.json', 'studio.json'], themes: ['comparison.jpg']};
  const unrelated = task === 'import' ? [] : edits.filter(f => !expected[task]?.includes(f.replace(/^store-listing\//, '')));
  const result = {task, passed: !error, error, elapsedMs: elapsedMs ?? Date.now() - started, calls, edits, unrelated, prompt,
    image: task === 'themes' ? path.join(app, 'comparison.jpg') : file((task === 'translate' ? 'de-DE' : 'en-US') + '/contact-phone.jpg'),
    visualReview: {legibility: null, accuracy: null, composition: null}};
  results.push(result);
  console.log(task, error || 'passed');
}
const report = {mode: runner ? 'agent' : 'reference', passed: results.filter(r => r.passed).length, total: results.length, results};
fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
console.log(report.passed + '/' + report.total, report.mode, path.join(output, 'report.json'));
if (report.passed !== report.total) process.exitCode = 1;
