const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {exportListing,recapture}=require('../studio/studio.cjs');
function fixture(t) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-export-$literal-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const listing=path.join(root,'store-listing');fs.mkdirSync(path.join(listing,'en-US'),{recursive:true});
  const write=(file,value)=>fs.writeFileSync(path.join(listing,file),JSON.stringify(value));
  write('studio.json',{app:'Test',locales:['en-US'],contactSheets:{phone:false},capture:{runs:[{profiles:['tablet']}]}});
  write('profiles.json',{phone:{width:200,height:400,frame:'none',captureWidth:200,captureHeight:400,captureDensity:160},tablet:{width:400,height:600,frame:'none',captureWidth:400,captureHeight:600,captureDensity:160}});
  write('gallery.json',{phone:[{feature:'one'},{feature:'two'}]});write('en-US/copy.json',{});
  fs.writeFileSync(path.join(listing,'theme.css'),'body{background:white}');
  fs.writeFileSync(path.join(listing,'capture.tour.ts'),'export default {app:"test",scenes:{}}');
  return {root,listing,write};
}
test('partial exports preserve manifests, invalid selectors fail, strict failures preserve Fastlane text',async t=>{
  const {root,listing,write}=fixture(t);
  const manifest={galleries:{phone:[{feature:'one'},{feature:'two'}]}};write('en-US/assets.json',manifest);
  const run=options=>exportListing({listing,jobs:1,log:()=>{},...options});
  for(const options of [{card:999},{gallery:'typo'},{card:-1},{card:NaN}]) {
    const result=await run(options);assert.equal(result.ok,false);assert.equal(result.cards.length,0);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(listing,'en-US/assets.json'))),manifest);
  }
  const partial=await run({card:0});assert.equal(partial.ok,true,partial.error);assert.equal(partial.cards.length,1);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(listing,'en-US/assets.json'))),manifest);
  const dest=path.join(root,'fastlane/metadata/android/en-US');fs.mkdirSync(dest,{recursive:true});fs.writeFileSync(path.join(dest,'title.txt'),'Original');
  write('en-US/listing.json',{title:'Changed',shortDescription:'Up to 80 characters',fullDescription:'Description'});
  const failed=await run({card:0,strict:true,fastlane:true});assert.equal(failed.ok,false);assert.match(failed.error,/strict/);
  assert.equal(fs.readFileSync(path.join(dest,'title.txt'),'utf8'),'Original');
  write('en-US/listing.json',{title:'Changed',shortDescription:'A useful app',fullDescription:'Description'});
  const success=await run({card:0,fastlane:true});assert.equal(success.ok,true,success.error);
  assert.equal(fs.readFileSync(path.join(dest,'title.txt'),'utf8'),'Original');
});
test('recapture skips runs excluded by the selected profile and exports literal paths',async t=>{
  const {listing}=fixture(t),lines=[];
  const skipped=await recapture({listing,profile:'phone',dryRun:true,build:false,export:false,log:l=>lines.push(l)});
  assert.equal(skipped.ok,true,skipped.error);assert.ok(!lines.some(l=>l.includes('$ tour')));
  const exported=await recapture({listing,build:false,capture:false,log:()=>{}});
  assert.equal(exported.ok,true,exported.error);
  assert.ok(fs.existsSync(path.join(listing,'en-US/phone/01-one.jpg')));
});

test('export rejects escaping paths, source paths and collisions before writing', async t=>{
  const {root,listing,write}=fixture(t);
  const {checkListing}=require('../studio/studio.cjs');
  for(const file of ['../../outside.png','raw/overwrite.png']) {
    write('gallery.json',{phone:[{feature:'one',file}]});
    assert.equal(checkListing(listing).ok,false);
    const result=await exportListing({listing,log:()=>{}});assert.equal(result.ok,false);assert.match(result.error,/Output/);
  }
  assert.equal(fs.existsSync(path.join(root,'outside.png')),false);
  write('gallery.json',{phone:[{feature:'one',file:'phone/shared.png'},{feature:'two',file:'phone/shared.png'}]});
  assert.equal(checkListing(listing).ok,false);
  assert.match((await exportListing({listing,log:()=>{}})).error,/unique path/);
  write('gallery.json',{phone:[{feature:'one',file:'phone/alias.png'}]});
  fs.mkdirSync(path.join(listing,'en-US/phone'));fs.symlinkSync(root,path.join(listing,'en-US/phone/link'));
  write('gallery.json',{phone:[{feature:'one',file:'phone/link/escaped.png'}]});
  assert.equal((await exportListing({listing,log:()=>{}})).ok,false);
  fs.symlinkSync(path.join(root,'missing'),path.join(listing,'en-US/phone/broken'));
  write('gallery.json',{phone:[{feature:'one',file:'phone/broken/escaped.png'}]});
  assert.equal(checkListing(listing).ok,false);
  assert.equal((await exportListing({listing,log:()=>{}})).ok,false);
  write('gallery.json',{phone:[{feature:'one',file:'phone/one.jpg'},{feature:'two',file:'phone/two.jpg'}]});
  write('studio.json',{app:'Test',locales:['en-US'],contactSheets:{phone:'phone/one.jpg'}});
  assert.match((await exportListing({listing,log:()=>{}})).error,/unique path/);
  write('studio.json',{app:'Test',locales:['en-US'],readmeStrips:[{kind:'phone',cards:[0],file:'../strip.jpg'}]});
  assert.equal((await exportListing({listing,log:()=>{}})).ok,false);
});

test('text that blends into what is behind it is a warning; the same card with readable text is not', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-contrast-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const listing = path.join(root, 'store-listing');
  fs.cpSync(path.join(__dirname, 'fixtures', 'golden'), listing, {recursive: true});
  const theme = path.join(__dirname, '..', 'themes', 'starter');
  for (const file of ['theme.css', 'theme.ts']) fs.copyFileSync(path.join(theme, file), path.join(listing, file));
  const run = () => exportListing({listing, locales: ['en-US'], gallery: 'phone', card: 0, jobs: 1, log: () => {}});
  const readable = await run();
  assert.equal(readable.ok, true, readable.error);
  assert.deepEqual(readable.warnings.filter(w => /hard to read/.test(w)), []);
  // The highlight in nearly the background's own color.
  fs.appendFileSync(path.join(listing, 'theme.css'), '\nh1 em{color:#e9ecf8}\n');
  const faint = await run();
  const warnings = faint.warnings.filter(w => /hard to read/.test(w));
  assert.equal(warnings.length, 1, faint.warnings.join('\n'));
  assert.match(warnings[0], /contrast 1\.\d:1, needs at least 3:1/);
  // Text painted with -webkit-text-fill-color is measured in that color: a readable fill is fine whatever `color` says.
  fs.appendFileSync(path.join(listing, 'theme.css'), '\nh1 em{-webkit-text-fill-color:#2747d8}\n');
  assert.deepEqual((await run()).warnings.filter(w => /hard to read/.test(w)), []);
  // Deliberately faint text (a watermark) and aria-hidden text are decoration, not copy.
  fs.appendFileSync(path.join(listing, 'theme.css'), '\nheader p{opacity:.12}\nh1 em{-webkit-text-fill-color:#e9ecf8}\n');
  const decorated = await run();
  const flagged = decorated.warnings.filter(w => /hard to read/.test(w));
  assert.equal(flagged.length, 1, decorated.warnings.join('\n'));
  assert.doesNotMatch(flagged[0], /Deadline|Watch|page/);
  fs.appendFileSync(path.join(listing, 'theme.css'), '\nheader,header *{background:white!important;-webkit-text-fill-color:white!important}\n');
  const image = path.join(listing, decorated.cards[0].file);
  const previous = fs.readFileSync(image);
  const invisible = await exportListing({listing, gallery: 'phone', card: 0, strict: true, jobs: 1, log: () => {}});
  assert.equal(invisible.ok, false);
  assert.deepEqual(fs.readFileSync(image), previous);
  assert.ok(invisible.warnings.some(w => w.includes('contrast 1.0:1')));
});

test('--depth draws devices in 3D: the 3d and tilt words turn it on, flat turns it off, and CSS sets it anywhere', {timeout: 180_000}, async t => {
  const {listing, write} = fixture(t);
  // This comparison exercises the frame, pose and depth controls. The demo suite
  // separately exports full-size themed 3D cards with headlines and callouts.
  write('profiles.json', {phone: {width: 270, height: 480, captureWidth: 1080, captureHeight: 2340, frame: 'phone'}});
  const raw = 'phone/01-home.png';
  fs.mkdirSync(path.join(listing, 'en-US/raw/phone'), {recursive: true});
  fs.copyFileSync(path.join(__dirname, 'fixtures/golden/en-US/raw', raw), path.join(listing, 'en-US/raw', raw));
  const {serve} = require('../studio/studio.cjs');
  const {chromium} = require('playwright');
  const server = await serve(path.dirname(listing));
  t.after(() => server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const preview = `http://127.0.0.1:${server.address().port}/store-listing/studio/preview.html?kind=phone&slide=0&locale=en-US`;
  const css = '.campaign{background:white}.device{left:65px;top:68px;width:140px}';
  const render = async (layout, extraCss = '') => {
    write('gallery.json', {phone: [{feature: 'home', raw, layout}]});
    fs.writeFileSync(path.join(listing, 'theme.css'), css + extraCss);
    const page = await browser.newPage({viewport: {width: 270, height: 480}});
    try {
      const failed = new Promise((_, reject) => page.once('pageerror', reject));
      const ready = async () => {
        await page.goto(preview);
        await page.locator('html[data-ready="true"]').waitFor({timeout: 90_000});
      };
      await Promise.race([ready(), failed]);
      return await page.screenshot();
    } finally { await page.close(); }
  };
  const flat = await render('big');
  const deep = await render('big 3d');
  assert.notDeepEqual(deep, flat, 'the 3d word draws the phone in 3D');
  assert.deepEqual(await render('big 3d flat'), flat, 'flat keeps the flat frame');
  assert.deepEqual(await render('big', '\n.device{--depth:1}\n'), deep, 'a theme turns it on with --depth');
  assert.deepEqual(await render('big flat', '\n.device{--depth:1}\n'), flat, 'flat wins over the theme');
  // Turned, the side shows: a tilted device is 3D on its own, and a bigger --depth is a thicker one.
  const tilted = await render('big tilt');
  assert.notDeepEqual(tilted, await render('big tilt flat'), 'tilt draws the phone in 3D');
  assert.notDeepEqual(await render('big tilt', '\n.device{--depth:3}\n'), tilted, 'a bigger --depth is a thicker device');
});

test('a line break the copy asks for is the writer\'s: the short line after it is not a widow', {timeout: 120_000}, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-break-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const listing = path.join(root, 'store-listing');
  fs.cpSync(path.join(__dirname, 'fixtures', 'golden'), listing, {recursive: true});
  const theme = path.join(__dirname, '..', 'themes', 'starter');
  for (const file of ['theme.css', 'theme.ts']) fs.copyFileSync(path.join(theme, file), path.join(listing, file));
  fs.appendFileSync(path.join(listing, 'theme.css'), '\nheader p{white-space:pre-line}\n');
  const copyFile = path.join(listing, 'en-US', 'copy.json'), copy = JSON.parse(fs.readFileSync(copyFile, 'utf8'));
  copy.home.body = 'Every page you watch, checked in the background.\nNo account.';
  fs.writeFileSync(copyFile, JSON.stringify(copy));
  const result = await exportListing({listing, locales: ['en-US'], gallery: 'phone', card: 0, jobs: 1, log: () => {}});
  assert.equal(result.ok, true, result.error);
  assert.deepEqual(result.warnings.filter(w => /short last line/.test(w)), []);
});

test('--card takes a card by its feature name, and a wrong one lists the cards there are', {timeout: 120_000}, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-card-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const listing = path.join(root, 'store-listing');
  fs.cpSync(path.join(__dirname, 'fixtures', 'golden'), listing, {recursive: true});
  const theme = path.join(__dirname, '..', 'themes', 'starter');
  for (const file of ['theme.css', 'theme.ts']) fs.copyFileSync(path.join(theme, file), path.join(listing, file));
  const features = JSON.parse(fs.readFileSync(path.join(listing, 'gallery.json'), 'utf8')).phone.map(card => card.feature);
  const byName = await exportListing({listing, locales: ['en-US'], gallery: 'phone', card: features[1], jobs: 1, log: () => {}});
  assert.equal(byName.ok, true, byName.error);
  assert.deepEqual(byName.cards.map(card => [card.index, card.feature]), [[1, features[1]]]);
  const wrong = await exportListing({listing, locales: ['en-US'], gallery: 'phone', card: 'nope', jobs: 1, log: () => {}});
  assert.match(wrong.error, new RegExp(`No card "nope" in phone\\. Its cards: ${features.join(', ')}`));
  const noGallery = await exportListing({listing, locales: ['en-US'], card: features[0], jobs: 1, log: () => {}});
  assert.match(noGallery.error, /say which gallery with --gallery/);
});

test('a word left alone on a headline\'s last line is pulled back up by a little shrinking, or kept at size and named', {timeout: 120_000}, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-widow-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const listing = path.join(root, 'store-listing');
  fs.cpSync(path.join(__dirname, 'fixtures', 'golden'), listing, {recursive: true});
  const theme = path.join(__dirname, '..', 'themes', 'starter');
  for (const file of ['theme.css', 'theme.ts']) fs.copyFileSync(path.join(theme, file), path.join(listing, file));
  const css = fs.readFileSync(path.join(listing, 'theme.css'), 'utf8');
  const copyFile = path.join(listing, 'en-US', 'copy.json'), copy = JSON.parse(fs.readFileSync(copyFile, 'utf8'));
  copy.home = {title: 'AAAAAAAAA BB', body: ''};
  fs.writeFileSync(copyFile, JSON.stringify(copy));
  // Twelve monospace characters at 100px are about 720px: a column a little narrower wraps "BB" alone.
  const render = async width => {
    fs.writeFileSync(path.join(listing, 'theme.css'), `${css}\nheader{left:40px;right:auto;width:${width}px;text-align:left}h1{font:700 100px/1.1 monospace;letter-spacing:0}h1 .line{white-space:normal}\n`);
    const result = await exportListing({listing, locales: ['en-US'], gallery: 'phone', card: 'home', jobs: 1, log: () => {}});
    assert.equal(result.ok, true, result.error);
    return {widows: result.warnings.filter(w => /short last line/.test(w)), notes: result.cards[0].notes.join(' ')};
  };
  const close = await render(705);
  assert.deepEqual(close.widows, []);
  assert.match(close.notes, /copy shrunk to 9\d%/);
  const far = await render(600);
  assert.equal(far.widows.length, 1);
  assert.doesNotMatch(far.notes, /copy shrunk/);
});

test('a partial export replaces only what it rendered in the report', () => {
  const {mergeReport} = require('../studio/studio.cjs');
  const card = (locale, kind, index) => ({locale, kind, index, feature: `f${index}`, file: `${locale}/${kind}/${kind}-0${index + 1}.jpg`, width: 1, height: 1, bytes: 1, notes: [], diagnostics: [], movedCallouts: 0});
  const tally = (locale, cards) => ({locale, cards, untranslated: 0, borrowedCaptures: 0, movedCallouts: 0, fixedCallouts: 0, shrunk: 0});
  const previous = {ok: true, cards: [card('en-US', 'phone', 0), card('en-US', 'phone', 1), card('de-DE', 'phone', 0), card('de-DE', 'tablet7', 0)],
    diagnostics: [
      {locale: 'en-US', kind: 'phone', index: 0, code: 'widow', message: 'old widow'},
      {locale: 'de-DE', kind: 'phone', index: 0, code: 'contrast', message: 'stale'},
      {locale: 'de-DE', kind: 'tablet7', index: 0, code: 'contrast', message: 'kept'},
      {locale: 'de-DE', kind: 'phone', code: 'seam', message: 'seam'},
      {locale: 'de-DE', code: 'listing', message: 'listing'},
      {locale: 'de-DE', code: 'obsolete', message: 'retired'},
      {code: 'placeholder', message: 'global'},
    ], locales: [tally('en-US', 2), tally('de-DE', 2)]};
  const latest = {ok: true, cards: [card('de-DE', 'phone', 0)], locales: [tally('de-DE', 1)],
    diagnostics: [{locale: 'de-DE', kind: 'phone', index: 0, code: 'widow', message: 'new'}]};
  previous.cards[2].diagnostics = [{code: 'untranslated'}];
  previous.locales[1].untranslated = 1;
  const one = mergeReport(previous, latest, {locales: ['de-DE'], gallery: 'phone', card: 0});
  assert.deepEqual(one.cards.map(c => c.file).sort(), ['de-DE/phone/phone-01.jpg', 'de-DE/tablet7/tablet7-01.jpg', 'en-US/phone/phone-01.jpg', 'en-US/phone/phone-02.jpg']);
  assert.deepEqual(one.warnings, ['old widow', 'kept', 'seam', 'retired', 'new']);
  assert.equal(one.locales.find(t => t.locale === 'de-DE').cards, 2, 'one card keeps the language\'s full tally');

  assert.equal(one.locales.find(t => t.locale === 'de-DE').untranslated, 0);
  const language = mergeReport(previous, latest, {locales: ['de-DE']});
  assert.deepEqual(language.cards.map(c => c.locale).sort(), ['de-DE', 'en-US', 'en-US']);
  assert.deepEqual(language.warnings, ['old widow', 'new']);
  assert.deepEqual(language.locales.map(t => [t.locale, t.cards]), [['en-US', 2], ['de-DE', 1]]);
});

test('a theme\'s shader paints the background in strip pixels, so it continues across seams; a broken one names its line', {timeout: 180_000}, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-shader-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const listing = path.join(root, 'store-listing');
  fs.cpSync(path.join(__dirname, 'fixtures', 'golden'), listing, {recursive: true});
  fs.copyFileSync(path.join(__dirname, '..', 'themes', 'starter', 'theme.css'), path.join(listing, 'theme.css'));
  const shade = body => fs.writeFileSync(path.join(listing, 'theme.ts'),
    `export default {continuous: true, shader: {source: \`vec4 shade(vec2 p) { ${body} }\`, uniforms: {u_tint: 'var(--primary, #3366ff)'}}};\n`);
  const run = () => exportListing({listing, locales: ['en-US'], gallery: 'phone', jobs: 2, log: () => {}});
  const seams = result => result.warnings.filter(w => /breaks at the seam/.test(w));

  // A ramp along the whole strip: each card shows its own stretch, and the edges meet.
  shade('return vec4(mixOklab(u_background, u_tint, p.x / u_strip.x), 1.);');
  const along = await run();
  assert.equal(along.ok, true, along.error);
  assert.deepEqual(seams(along), []);
  const first = fs.readFileSync(path.join(listing, along.cards[0].file)), second = fs.readFileSync(path.join(listing, along.cards[1].file));
  assert.notDeepEqual(first, second, 'each card shows a different stretch of the strip');

  // The same ramp in card pixels starts over on every card: the seams break, and the check says so.
  shade('return vec4(mixOklab(u_background, u_tint, (p.x - u_offset.x) / u_size.x), 1.);');
  assert.ok(seams(await run()).length > 0);

  shade('return vec4(nope, 1.);');
  const broken = await run();
  assert.equal(broken.ok, false);
  assert.match(broken.error, /shader doesn't compile[\s\S]*line 1/);
});

test('--device-model draws a theme\'s own glTF device, with the capture on the part named like its screen', {timeout: 300_000}, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-model-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const listing = path.join(root, 'store-listing');
  fs.cpSync(path.join(__dirname, 'fixtures', 'golden'), listing, {recursive: true});
  const theme = path.join(__dirname, '..', 'themes', 'starter');
  for (const file of ['theme.css', 'theme.ts']) fs.copyFileSync(path.join(theme, file), path.join(listing, file));
  // A tiny phone in metres, facing +z: a body box and, just in front of it, a quad for its screen.
  const quad = (x, y, z, w, h) => [x - w, y - h, z, x + w, y - h, z, x + w, y + h, z, x - w, y + h, z];
  const box = [...quad(0, 0, 0, .036, .075), ...quad(0, 0, -.008, .036, .075)];
  const screen = quad(0, 0, .0005, .033, .071);
  const floats = new Float32Array([...box, ...screen]), indices = new Uint16Array([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 1, 2, 0, 2, 3]);
  const bytes = Buffer.concat([Buffer.from(floats.buffer), Buffer.from(indices.buffer)]);
  const range = values => ({min: [0, 1, 2].map(i => Math.min(...values.filter((_, j) => j % 3 === i))), max: [0, 1, 2].map(i => Math.max(...values.filter((_, j) => j % 3 === i)))});
  const write = screenName => fs.writeFileSync(path.join(listing, 'models', 'phone.gltf'), JSON.stringify({
    asset: {version: '2.0'}, scene: 0, scenes: [{nodes: [0, 1]}],
    nodes: [{name: 'Body', mesh: 0}, {name: screenName, mesh: 1}],
    meshes: [{primitives: [{attributes: {POSITION: 0}, indices: 2, material: 0}]}, {primitives: [{attributes: {POSITION: 1}, indices: 3, material: 1}]}],
    materials: [{name: 'Metal', pbrMetallicRoughness: {baseColorFactor: [.7, .7, .72, 1], metallicFactor: .5, roughnessFactor: .4}}, {name: 'Display'}],
    buffers: [{byteLength: bytes.length, uri: `data:application/octet-stream;base64,${bytes.toString('base64')}`}],
    bufferViews: [{buffer: 0, byteOffset: 0, byteLength: 96}, {buffer: 0, byteOffset: 96, byteLength: 48}, {buffer: 0, byteOffset: 144, byteLength: 24}, {buffer: 0, byteOffset: 168, byteLength: 12}],
    accessors: [{bufferView: 0, componentType: 5126, count: 8, type: 'VEC3', ...range(box)}, {bufferView: 1, componentType: 5126, count: 4, type: 'VEC3', ...range(screen)},
      {bufferView: 2, componentType: 5123, count: 12, type: 'SCALAR'}, {bufferView: 3, componentType: 5123, count: 6, type: 'SCALAR'}],
  }));
  fs.mkdirSync(path.join(listing, 'models'));
  const css = fs.readFileSync(path.join(listing, 'theme.css'), 'utf8');
  const render = async extra => {
    fs.writeFileSync(path.join(listing, 'theme.css'), css + extra);
    return exportListing({listing, locales: ['en-US'], gallery: 'phone', card: 0, jobs: 1, log: () => {}});
  };
  const built = await render('\n.device{--depth:1}\n');
  assert.equal(built.ok, true, built.error);
  const ownImage = () => fs.readFileSync(path.join(listing, built.cards[0].file));
  const builtIn = ownImage();

  write('Front_Screen');
  const own = await render('\n.device{--depth:1;--device-model:"models/phone.gltf"}\n');
  assert.equal(own.ok, true, own.error);
  assert.notDeepEqual(ownImage(), builtIn, 'the model replaces the built-in phone');

  write('Glass');
  const unnamed = await render('\n.device{--depth:1;--device-model:"models/phone.gltf"}\n');
  assert.equal(unnamed.ok, false);
  assert.match(unnamed.error, /no part named like "screen".*--device-screen/);
  assert.equal((await render('\n.device{--depth:1;--device-model:"models/phone.gltf";--device-screen:"Glass"}\n')).ok, true, '--device-screen names it');

  const missing = await render('\n.device{--depth:1;--device-model:"models/nope.glb"}\n');
  assert.equal(missing.ok, false);
  assert.match(missing.error, /device model models\/nope\.glb didn't load/);
});

test('prune retires only unchanged generated images, even after a warning-only run', async t => {
  const {listing, write} = fixture(t);
  const folder = path.join(listing, 'en-US/graphics');
  const run = options => exportListing({listing, jobs: 1, log: () => {}, ...options});
  const cards = ['kept', 'retired', 'edited'].map(feature => ({feature, file: `graphics/${feature}.png`}));
  write('gallery.json', {phone: cards});
  assert.equal((await run({})).ok, true);
  fs.writeFileSync(path.join(folder, 'app-icon.png'), 'original artwork');
  fs.writeFileSync(path.join(folder, 'edited.png'), 'retouched');
  write('gallery.json', {phone: cards.slice(0, 1)});
  const warnings = (await run({})).warnings;
  assert.ok(warnings.some(w => w.includes('retired.png')));
  assert.ok(warnings.every(w => !w.includes('edited.png') && !w.includes('app-icon.png')));
  assert.equal((await run({prune: true})).ok, true);
  assert.equal(fs.existsSync(path.join(folder, 'retired.png')), false);
  assert.equal(fs.readFileSync(path.join(folder, 'edited.png'), 'utf8'), 'retouched');
  assert.equal(fs.readFileSync(path.join(folder, 'app-icon.png'), 'utf8'), 'original artwork');
});

test('a failed selector keeps the successful inventory through the next partial run', async t => {
  const {listing} = fixture(t);
  const run = options => exportListing({listing, jobs: 1, log: () => {}, ...options});
  const report = () => JSON.parse(fs.readFileSync(path.join(listing, 'export-report.json')));
  const baseline = await run({});
  assert.equal(baseline.ok, true);
  assert.equal((await run({gallery: 'phoen'})).ok, false);
  assert.deepEqual(report().cards, baseline.cards);
  assert.match(report().lastAttempt.error, /Unknown gallery/);
  assert.equal((await run({card: 1})).ok, true);
  assert.equal(report().cards.length, 2);
  assert.deepEqual(report().lastRun, {cards: 1, locales: ['en-US']});
  assert.equal(report().lastAttempt, undefined);
});

test('a strip reports an early theme error with its card and message', {timeout: 45_000}, async t => {
  const {listing, write} = fixture(t);
  write('studio.json', {app: 'Test', locales: ['en-US'], readmeStrips: [{kind: 'phone', cards: [0], file: 'strip.png'}]});
  fs.writeFileSync(path.join(listing, 'theme.ts'), "export default { compose() { throw new Error('Missing banner artwork'); } }");
  const result = await exportListing({listing, gallery: 'strips', jobs: 1, log() {}});
  assert.equal(result.ok, false);
  assert.match(result.error, /en-US\/phone strip card 1: Missing banner artwork/);
});

test('README strips check card indexes and PNG sheets use PNG encoding', async t => {
  const {listing, write} = fixture(t);
  const {checkListing} = require('../studio/studio.cjs');
  const studio = {contactSheets: {phone: 'contact.png'}, readmeStrips: [{kind: 'phone', cards: [4], file: 'strip.png'}]};
  write('studio.json', studio);
  assert.ok(checkListing(listing).issues.some(issue => issue.path === 'readmeStrips[0].cards[0]'));
  const run = () => exportListing({listing, strict: true, jobs: 1, log() {}});
  assert.match((await run()).error, /Card index 4 is outside/);
  write('gallery.json', {phone: [{feature: 'one', file: 'shots/01 #1 & 100%.jpg'}, {feature: 'two'}]});
  studio.readmeStrips[0].cards = [0, 1];
  write('studio.json', studio);
  const result = await run();
  assert.equal(result.ok, true, result.error);
  for (const name of ['contact.png', 'strip.png'])
    assert.equal(fs.readFileSync(path.join(listing, 'en-US', name)).subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
});

test('an explicitly named listing uses its own TypeScript theme', async t => {
  const {root, listing} = fixture(t);
  fs.writeFileSync(path.join(listing, 'theme.ts'), "export default { compose() { throw new Error('Custom listing theme ran'); } }");
  const renamed = path.join(root, 'iOS #1');
  fs.renameSync(listing, renamed);
  const result = await exportListing({listing: renamed, card: 0, jobs: 1, log() {}});
  assert.match(result.error, /Custom listing theme ran/);
});

test('invalid output formats and malformed project files produce JSON failures before rendering', async t => {
  const {listing, write} = fixture(t);
  write('gallery.json', {phone: [{feature: 'one', file: 'channels.webp'}]});
  const run = () => require('node:child_process').spawnSync(process.execPath,
    [path.join(__dirname, '../studio/studio.cjs'), 'export', '--listing', listing, '--strict', '--json'], {encoding: 'utf8'});
  const invalid = run();
  assert.equal(invalid.status, 1);
  assert.match(JSON.parse(invalid.stdout).error, /phone\[0\].file/);
  assert.equal(fs.existsSync(path.join(listing, 'en-US/channels.webp')), false);
  fs.writeFileSync(path.join(listing, 'studio.json'), '{');
  const malformed = run();
  assert.equal(malformed.status, 1);
  assert.match(JSON.parse(malformed.stdout).error, /studio.json is not valid JSON/);
});

test('export rejects unknown languages and empty selections before rendering', async t => {
  const {listing, write} = fixture(t);
  write('studio.json', {locales: ['en-US', 'de-DE']});
  write('profiles.json', {phone: {width: 200, height: 400, frame: 'none', defaultLocaleOnly: true}});
  for (const options of [{locales: []}, {locales: ['xx-YY']}, {gallery: 'strips'}, {locales: ['de-DE'], gallery: 'phone'}]) {
    const result = await exportListing({listing, ...options, log() {}});
    assert.equal(result.ok, false, JSON.stringify(options));
    assert.match(result.error, /language|No cards/);
    assert.deepEqual(result.cards, []);
  }
  const cli = require('node:child_process').spawnSync(process.execPath,
    [path.join(__dirname, '../studio/studio.cjs'), 'export', '--listing', listing, '--locale=', '--json'], {encoding: 'utf8'});
  assert.equal(cli.status, 1);
  assert.match(JSON.parse(cli.stdout).error, /language/);
});

test('a report write failure leaves published images and pruning in place', async t => {
  const {root, listing, write} = fixture(t);
  const kind = 'phone&#1';
  write('studio.json', {locales: ['en-US', 'de-DE'], fastlane: {screenshots: {[kind]: 'images/phoneScreenshots'}}});
  write('profiles.json', {[kind]: {width: 200, height: 400, frame: 'none'}});
  write('gallery.json', {[kind]: [{feature: 'one', file: 'one.png'}]});
  fs.mkdirSync(path.join(listing, 'de-DE'));
  write('de-DE/copy.json', {});
  const lane = path.join(root, 'fastlane/metadata/android/en-US/images/phoneScreenshots');
  fs.mkdirSync(lane, {recursive: true});
  const files = ['one.png', 'retired.png', 'assets.json'].map(file => path.join(listing, 'en-US', file));
  files.push(path.join(lane, '1.png'), path.join(lane, '2.png'));
  for (const file of files) fs.writeFileSync(file, 'original');
  const digest = require('node:crypto').createHash('sha256').update('original').digest('hex');
  write('en-US/.studio-outputs.json', {'retired.png': digest});
  write('en-US/.studio-fastlane.json', Object.fromEntries(['1.png','2.png'].map(name => [path.relative(root, path.join(lane, name)).split(path.sep).join('/'), digest])));
  // An unwritable report destination fails after the last image has been published.
  fs.mkdirSync(path.join(listing, 'export-report.json'));
  const failed = await exportListing({listing, fastlane: true, prune: true, jobs: 1, log() {}});
  assert.equal(failed.ok, false);
  assert.match(failed.error, /Could not update export-report/);
  assert.equal(failed.cards.length, 2);
  for (const locale of ['en-US', 'de-DE']) {
    const file = path.join(listing, locale, 'one.png');
    assert.equal(fs.readFileSync(file).subarray(0, 4).toString('hex'), '89504e47');
    const record = JSON.parse(fs.readFileSync(path.join(listing, locale, '.studio-outputs.json')));
    assert.deepEqual(Object.keys(record), ['one.png']);
  }
  assert.equal(fs.existsSync(path.join(listing, 'en-US/retired.png')), false);
  assert.deepEqual(fs.readdirSync(lane), ['1.png']);
  assert.equal(fs.readdirSync(root, {recursive: true}).some(file => file.includes('.studio-export-')), false);
});

test('fastlane rejects screenshot paths outside their language folder before rendering', async t => {
  const {listing, root, write} = fixture(t);
  const raw = path.join(listing, 'en-US/raw');
  fs.mkdirSync(raw);
  fs.writeFileSync(path.join(raw, 'capture.png'), 'original');
  const metadata = path.join(root, 'fastlane/metadata/android/en-US');
  fs.mkdirSync(metadata, {recursive: true});
  fs.symlinkSync(raw, path.join(metadata, 'alias'));
  for (const fastlane of [
    {dir: 'store-listing'},
    {locales: {'en-US': '../outside'}},
    {screenshots: {phone: '../outside'}},
    {screenshots: {phone: 'alias'}},
    {screenshots: {phone: '.'}},
  ]) {
    write('studio.json', {locales: ['en-US'], fastlane});
    const result = await exportListing({listing, fastlane: true, log() {}});
    assert.equal(result.ok, false, JSON.stringify(fastlane));
    assert.match(result.error, /fastlane/);
    assert.deepEqual(result.cards, []);
  }
  assert.equal(fs.readFileSync(path.join(raw, 'capture.png'), 'utf8'), 'original');
});

test('Fastlane preserves skipped imports and edited files, retires only its own bytes, dry runs publish nothing', async t => {
  const {root, listing, write} = fixture(t);
  const meta = path.join(root, 'fastlane/metadata/android/en-US');
  const lane = path.join(meta, 'images/phoneScreenshots');
  fs.mkdirSync(lane, {recursive: true});
  const original = path.join(lane, 'skipped.jpg'), title = path.join(meta, 'title.txt');
  fs.writeFileSync(original, 'source');
  fs.writeFileSync(title, 'Original');
  const run = options => exportListing({listing, fastlane: true, jobs: 1, log() {}, ...options});
  write('en-US/listing.json', {title: 'Original', fullDescription: 'Up to 4,000 characters.'});
  const blocked = await run({dryRun: true});
  assert.match(blocked.error, /placeholder/);
  assert.equal(fs.existsSync(path.join(meta, 'full_description.txt')), false);
  write('en-US/listing.json', {title: 'Original', fullDescription: 'My description'});
  write('en-US/copy.json', {one: {title: 'Your headline'}});
  assert.match((await run({gallery: 'phone', dryRun: true})).error, /placeholder/);
  write('en-US/copy.json', {});
  const before = fs.readdirSync(root, {recursive: true}).sort();
  const dry = await run({dryRun: true});
  assert.equal(dry.ok, true, dry.error);
  assert.ok(dry.changes.some(c => c.action === 'create' && c.file === path.join(lane, '1.png')));
  assert.deepEqual(fs.readdirSync(root, {recursive: true}).sort(), before);
  const first = await run({});
  assert.equal(first.ok, true, first.error);
  assert.ok(first.warnings.some(w => w.includes('skipped.jpg')));
  write('gallery.json', {phone: [{feature: 'one'}]});
  fs.writeFileSync(title, 'Manual edit');
  const conflict = await run({});
  assert.match(conflict.error, /title.txt/);
  assert.equal(fs.readFileSync(title, 'utf8'), 'Manual edit');
  assert.equal(fs.existsSync(path.join(lane, '2.png')), true);
  const gallery = await run({gallery: 'phone'});
  assert.equal(gallery.ok, true, gallery.error);
  assert.equal(fs.existsSync(path.join(lane, '2.png')), false);
  fs.writeFileSync(path.join(lane, '1.png'), 'edited image');
  assert.match((await run({gallery: 'phone'})).error, /1.png/);
  assert.equal(fs.readFileSync(original, 'utf8'), 'source');
  assert.equal(fs.readFileSync(path.join(lane, '1.png'), 'utf8'), 'edited image');
});

test('system fonts render with inline titles and missing web fonts name their URL', async t => {
  const {listing, write} = fixture(t);
  write('gallery.json', {phone: [{feature:'one', title:'Hi'}]});
  const css = path.join(listing, 'theme.css');
  const run = () => exportListing({listing, dryRun:true, log() {}});
  fs.writeFileSync(css, 'body{font:12px system-ui}');
  const system = await run();
  assert.equal(system.ok, true, system.error);
  fs.writeFileSync(css, '@font-face{font-family:Lost;src:url("missing.woff2")}body{font:12px Lost}');
  assert.match((await run()).error, /missing\.woff2/);
});

test('review compares visible changes to the last published card without modifying it', async t => {
  const {reviewListing} = require('../studio/studio.cjs');
  const {listing, write} = fixture(t);
  write('gallery.json', {phone:[{feature:'one'}]});
  const first = await exportListing({listing, log() {}});
  assert.equal(first.ok, true, first.error);
  const report = path.join(listing, 'export-report.json');
  const image = path.join(listing, first.cards[0].file);
  const original = [report, image].map(file => fs.readFileSync(file));
  fs.writeFileSync(path.join(listing, 'theme.css'), 'body{background:black}');
  const review = await reviewListing(listing);
  assert.equal(review.rendered, 1);
  assert.equal(review.changes[0].visualChange.changedPercent, 100);
  assert.deepEqual([report, image].map(file => fs.readFileSync(file)), original);
});
