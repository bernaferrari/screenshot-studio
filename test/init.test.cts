// init: screenshots in every language land on the same cards, with empty fields to translate.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {checkListing} = require('../studio/studio.cjs');

const STUDIO = path.join(__dirname, '..', 'studio', 'studio.cjs');
const DEMO = path.join(__dirname, '..', 'templates', 'demo');

test('init finds fastlane screenshots in every language and maps them onto one set of cards', () => {
  const app = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-init-'));
  try {
    for (const locale of ['en-US', 'de-DE', 'zh-CN']) {
      const folder = path.join(app, 'fastlane/metadata/android', locale, 'images/phoneScreenshots');
      fs.mkdirSync(folder, {recursive: true});
      fs.writeFileSync(path.join(folder, '../../full_description.txt'), locale + ' description\n');
      for (const [i, file] of fs.readdirSync(path.join(DEMO, locale, 'raw/phone')).sort().entries()) fs.copyFileSync(path.join(DEMO, locale, 'raw/phone', file), path.join(folder, `${i + 1}.jpg`));
    }
    const run = spawnSync(process.execPath, [STUDIO, 'init', '--name', 'Demo'], {cwd: app, encoding: 'utf8'});
    assert.equal(run.status, 0, run.stdout + run.stderr);
    assert.match(run.stdout, /Translate them into the empty fields of de-DE\/copy.json, zh-CN\/copy.json/);
    const listing = path.join(app, 'store-listing');
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(listing, 'studio.json'), 'utf8')).locales, ['en-US', 'de-DE', 'zh-CN']);
    assert.ok(fs.existsSync(path.join(app, '.agents/skills/store-screenshots/SKILL.md')));
    for (const locale of ['en-US','de-DE','zh-CN'])
      assert.equal(JSON.parse(fs.readFileSync(path.join(listing, locale, 'listing.json'))).fullDescription, locale + ' description');
    const raws = fs.readdirSync(path.join(listing, 'en-US/raw/phone')).sort();
    for (const locale of ['de-DE', 'zh-CN']) {
      assert.deepEqual(fs.readdirSync(path.join(listing, locale, 'raw/phone')).sort(), raws, `${locale} has the same captures`);
      assert.ok(fs.readFileSync(path.join(listing, locale, 'raw/phone', raws[0])).equals(fs.readFileSync(path.join(app, 'fastlane/metadata/android', locale, 'images/phoneScreenshots/1.jpg'))), `${locale}'s own screen`);
      const copy = JSON.parse(fs.readFileSync(path.join(listing, locale, 'copy.json'), 'utf8'));
      assert.ok(Object.entries(copy).filter(([key]) => key !== '$schema').every(([, entry]) => Object.values(entry).every(text => text === '')), `${locale} fields are empty`);
    }
    const untranslated = checkListing(listing).issues.filter(issue => issue.code === 'untranslated');
    assert.deepEqual(untranslated.map(issue => issue.file).sort(), ['de-DE/copy.json', 'zh-CN/copy.json']);
    assert.equal(spawnSync('git', ['init', '-q'], {cwd: app}).status, 0);
    const capture = locale => path.join(listing, locale, 'raw/phone', raws[0]);
    const ignored = spawnSync('git', ['check-ignore', capture('de-DE')], {cwd: app});
    assert.equal(ignored.status, 1, ignored.stderr.toString());
    for (const locale of ['en-US', 'de-DE']) fs.appendFileSync(capture(locale), 'edited');
    const rerun = spawnSync(process.execPath, [STUDIO, 'init'], {cwd: app, encoding: 'utf8'});
    assert.equal(rerun.status, 0, rerun.stderr);
    for (const locale of ['en-US', 'de-DE']) assert.equal(fs.readFileSync(capture(locale)).subarray(-6).toString(), 'edited');
  } finally { fs.rmSync(app, {recursive: true, force: true}); }
});

test('init imports a single WebP screenshot from a folder', async t => {
  const {chromium}=require('playwright');
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-single-webp-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const browser=await chromium.launch();
  let data;
  try {
    const page=await browser.newPage();
    data=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=400;c.height=800;return c.toDataURL('image/webp').split(',')[1];});
  } finally {await browser.close();}
  const shots=path.join(root,'shots');fs.mkdirSync(shots);fs.writeFileSync(path.join(shots,'01-home.webp'),Buffer.from(data,'base64'));
  const app=path.join(root,'app');
  const run=spawnSync(process.execPath,[STUDIO,'init',app,'--screenshots',shots],{encoding:'utf8'});
  assert.equal(run.status,0,run.stdout+run.stderr);
  const listing=path.join(app,'store-listing');
  const gallery=JSON.parse(fs.readFileSync(path.join(listing,'gallery.json')));
  assert.match(gallery.phone[0].raw,/\.webp$/);
  assert.equal(checkListing(listing).ok,true);
});

test('init without screenshots prints capture next steps, sets .gitignore for defaultLocale, and locales preserves $schema', t => {
  const app = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-init-fresh-'));
  t.after(() => fs.rmSync(app, {recursive: true, force: true}));
  const initRun = spawnSync(process.execPath, [STUDIO, 'init', app, '--name', 'FreshApp', '--locales=pt-BR,en-US'], {encoding: 'utf8'});
  assert.equal(initRun.status, 0, initRun.stdout + initRun.stderr);
  assert.match(initRun.stdout, /Add a capture build/);
  const listing = path.join(app, 'store-listing');
  const gitignore = fs.readFileSync(path.join(listing, '.gitignore'), 'utf8');
  assert.match(gitignore, /export-report\.json/);
  assert.match(gitignore, /!\/pt-BR\/\*/);
  assert.doesNotMatch(gitignore, /\{\{defaultLocale\}\}/);

  const addLocale = spawnSync(process.execPath, [STUDIO, '--listing=' + app, 'locales', '--init=fr-FR'], {encoding: 'utf8'});
  assert.equal(addLocale.status, 0, addLocale.stdout + addLocale.stderr);
  const studioJson = JSON.parse(fs.readFileSync(path.join(listing, 'studio.json'), 'utf8'));
  assert.equal(studioJson.$schema, 'https://unpkg.com/screenshot-studio/studio/schemas/studio.schema.json');
  assert.ok(studioJson.locales.includes('fr-FR'));
  const frCopy = JSON.parse(fs.readFileSync(path.join(listing, 'fr-FR/copy.json'), 'utf8'));
  assert.equal(frCopy.$schema, 'https://unpkg.com/screenshot-studio/studio/schemas/copy.schema.json');
});

test('init keeps the agent skill current: an older copy is updated and named by check, an edited one is the app\'s own', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-skill-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const app = path.join(root, 'app'), skill = path.join(app, '.claude', 'skills', 'store-screenshots', 'SKILL.md');
  const init = () => spawnSync(process.execPath, [STUDIO, 'init', app], {encoding: 'utf8'});
  assert.equal(init().status, 0);
  const installed = fs.readFileSync(skill, 'utf8');
  assert.match(installed, /^---\nname: store-screenshots/);
  assert.match(installed, /Installed by screenshot-studio/);
  const listing = path.join(app, 'store-listing');
  const skillWarnings = () => checkListing(listing).issues.filter(issue => /agent skill/.test(issue.message));
  assert.deepEqual(skillWarnings(), []);
  // An older studio's copy: check says so, and init brings it up to date.
  fs.writeFileSync(skill, installed.replace('# Store screenshots', '# Store screenshots (old)'));
  assert.equal(skillWarnings().length, 1);
  assert.match(init().stdout, /updated\s+\.claude\/skills\/store-screenshots\/SKILL\.md/);
  assert.equal(fs.readFileSync(skill, 'utf8'), installed);
  // Without the marker line, the skill is the app's own: left alone, and no warning.
  const own = installed.replace(/<!-- Installed by screenshot-studio.*-->\n/, '') + '\nOur own rule.\n';
  fs.writeFileSync(skill, own);
  init();
  assert.equal(fs.readFileSync(skill, 'utf8'), own);
  assert.deepEqual(skillWarnings(), []);
});

test('init labels a flat folder with the requested locale and safely writes the app name', t => {
  const app = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-localized-init-'));
  t.after(() => fs.rmSync(app, {recursive: true, force: true}));
  const folder = path.join(DEMO, 'de-DE/raw/phone');
  const name = 'The "Daily" Journal $&';
  const run = spawnSync(process.execPath, [STUDIO, 'init', '--name', name, '--screenshots', folder, '--locales', 'de-DE'], {cwd: app, encoding: 'utf8'});
  assert.equal(run.status, 0, run.stderr);
  const listing = path.join(app, 'store-listing');
  assert.equal(JSON.parse(fs.readFileSync(path.join(listing, 'studio.json'))).defaultLocale, 'de-DE');
  assert.equal(JSON.parse(fs.readFileSync(path.join(listing, 'de-DE/listing.json'))).title, name);
  assert.ok(fs.readdirSync(path.join(listing, 'de-DE/raw/phone')).length > 0);
  assert.ok(!fs.existsSync(path.join(listing, 'en-US/raw')));
});

test('programmatic CLI calls keep their own listing selection', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-cli-scope-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const {main} = require('../studio/studio.cjs');
  const first = path.join(root, 'first'), second = path.join(root, 'second');
  for (const app of [first, second]) {
    const run = spawnSync(process.execPath, [STUDIO, 'init', app], {cwd: root, encoding: 'utf8'});
    assert.equal(run.status, 0, run.stderr);
  }
  const previous = process.cwd();
  try {
    process.chdir(second);
    assert.equal(await main(['locales', '--listing', first]), 0);
    assert.equal(await main(['locales', '--init', 'es-ES']), 0);
  } finally { process.chdir(previous); }
  assert.ok(fs.existsSync(path.join(second, 'store-listing/es-ES/copy.json')));
  assert.ok(!fs.existsSync(path.join(first, 'store-listing/es-ES/copy.json')));
});

test('readme finds the Git root without a studio listing', t => {
  const app = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-readme-cwd-'));
  t.after(() => fs.rmSync(app, {recursive: true, force: true}));
  assert.equal(spawnSync('git', ['init', '-q'], {cwd: app}).status, 0);
  fs.mkdirSync(path.join(app, 'nested'));
  fs.writeFileSync(path.join(app, 'README.md'), '# README from the working repository');
  fs.writeFileSync(path.join(app, 'gh'), `#!${process.execPath}
const input = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
if (input.text.includes('README from the working repository')) console.error('Read the working README');
process.exit(1);
`, {mode: 0o755});
  const run = spawnSync(process.execPath, [STUDIO, 'readme'], {
    cwd: path.join(app, 'nested'), encoding: 'utf8',
    env: {...process.env, PATH: app + path.delimiter + process.env.PATH},
  });
  assert.match(run.stderr, /Read the working README/);
});

test('partial locale imports match original filenames and skip an unidentified screen', t => {
  const app = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-partial-locale-'));
  t.after(() => fs.rmSync(app, {recursive: true, force: true}));
  const shots = path.join(app, 'shots');
  fs.cpSync(path.join(DEMO, 'en-US/raw/phone'), path.join(shots, 'en-US'), {recursive: true});
  const de = path.join(shots, 'de-DE'), source = path.join(DEMO, 'de-DE/raw/phone/03-channels.jpg');
  fs.mkdirSync(de);
  fs.copyFileSync(source, path.join(de, '03-channels.jpg'));
  fs.copyFileSync(source, path.join(de, 'unknown.jpg'));
  const fr = path.join(shots, 'fr-FR');
  fs.mkdirSync(fr);
  for (const [translated, original] of [['a.jpg', '02-coverage.jpg'], ['b.jpg', '03-channels.jpg'], ['01-home.jpg', '01-home.jpg']]) {
    fs.copyFileSync(path.join(DEMO, 'en-US/raw/phone', original), path.join(fr, translated));
  }
  const run = spawnSync(process.execPath, [STUDIO, 'init', '--screenshots', shots], {cwd: app, encoding: 'utf8'});
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /skipped +de-DE\/unknown.jpg/);
  const raw = path.join(app, 'store-listing/de-DE/raw/phone');
  assert.deepEqual(fs.readdirSync(raw), ['03-channels.jpg']);
  assert.deepEqual(fs.readFileSync(path.join(raw, '03-channels.jpg')), fs.readFileSync(source));
  const translatedRaw = path.join(app, 'store-listing/fr-FR/raw/phone');
  assert.deepEqual(fs.readFileSync(path.join(translatedRaw, '02-coverage.jpg')), fs.readFileSync(path.join(fr, 'a.jpg')));
  assert.deepEqual(fs.readFileSync(path.join(translatedRaw, '03-channels.jpg')), fs.readFileSync(path.join(fr, 'b.jpg')));
});

test('numbered imports keep gaps, reject ambiguous numbers and accept commas in paths', t => {
  const app = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-numbered-'));
  t.after(() => fs.rmSync(app, {recursive: true, force: true}));
  const shots = path.join(app, 'Phone, tablet');
  const source = path.join(DEMO, 'en-US/raw/phone/01-home.jpg');
  for (const [locale, files] of Object.entries({
    'en-US': ['01-home, overview.jpg', '02-coverage.jpg', '03-channels.jpg'],
    'de-DE': ['1-start.jpg', '03-kanäle.jpg', '04-extra.jpg'],
    'it-IT': ['2-copertura.jpg'],
    'fr-FR': ['01-accueil.jpg', '02-test.jpg', '02-autre.jpg'],
  })) {
    const dir = path.join(shots, locale);
    fs.mkdirSync(dir, {recursive: true});
    for (const file of files) fs.copyFileSync(source, path.join(dir, file));
  }
  const run = spawnSync(process.execPath, [STUDIO, 'init', '--screenshots', shots], {cwd: app, encoding: 'utf8'});
  assert.equal(run.status, 0, run.stderr);
  const raw = locale => fs.readdirSync(path.join(app, 'store-listing', locale, 'raw/phone')).sort();
  assert.deepEqual(raw('de-DE'), ['01-home-overview.jpg', '03-channels.jpg']);
  assert.deepEqual(raw('it-IT'), ['02-coverage.jpg']);
  assert.deepEqual(raw('fr-FR'), ['01-home-overview.jpg']);
  assert.match(run.stdout, /skipped +de-DE\/04-extra.jpg/);
});
