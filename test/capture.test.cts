// The capture engine's rules that need no device: which element a label names, taps recorded in the default
// language replayed by tree position in another.
const test = require('node:test');
const assert = require('node:assert/strict');
const {matcher, TapMap} = require('../studio/studio.cjs');

const tab = {path: '0.2.1', b: [0, 2200, 360, 2340], text: 'Firewall', cls: 'android.widget.TextView'};
const toggle = {path: '0.0.4', b: [400, 600, 680, 880], desc: 'Firewall', cls: 'android.view.View'};

test('a label matches the whole text, or the description unless textOnly; strings are regular expressions', () => {
  assert.equal(matcher('Firewall')(toggle), true);
  assert.equal(matcher('Firewall', true)(toggle), false);
  assert.equal(matcher('Firewall', true)(tab), true);
  assert.equal(matcher('Fire')(tab), false, 'matched whole, not as a substring');
  assert.equal(matcher('Fire.*')(tab), true);
  assert.equal(matcher(/firewall/i)(tab), true);
  assert.equal(matcher('Firewall', false, b => b[1] > 2000)(toggle), false, 'within narrows by position');
});

test('taps recorded in the default language replay by tree path, whatever the label says there', () => {
  let saved = null;
  const recording = new TapMap('tap-map.json', true, () => null);
  assert.equal(recording.resolve('phone|light|Firewall', [toggle, tab], matcher('Firewall', true)).path, '0.2.1');
  saved = recording.json();
  const german = {...tab, text: 'Firewall-Regeln'};
  const replay = new TapMap('tap-map.json', false, () => saved);
  assert.equal(replay.resolve('phone|light|Firewall', [toggle, german], matcher('Firewall', true)), german);
  assert.throws(() => replay.resolve('phone|light|Firewall', [toggle, german], () => true), /No recorded tap for phone\|light\|Firewall#1/);
  assert.throws(() => new TapMap('tap-map.json', false, () => null), /capture the default language first/);
});

test('waits and scrolls record a value in the default language and replay it, numbered per key', () => {
  const recording = new TapMap('tap-map.json', true, () => null);
  recording.put('phone|light|scroll Most blocked', '1800 1.0.4');
  recording.put('phone|light|scroll Most blocked', '-120 1.0.2');
  const replay = new TapMap('tap-map.json', false, () => recording.json());
  assert.equal(replay.take('phone|light|scroll Most blocked'), '1800 1.0.4');
  assert.equal(replay.take('phone|light|scroll Most blocked'), '-120 1.0.2');
  assert.throws(() => replay.take('phone|light|scroll Most blocked'), /Nothing recorded for phone\|light\|scroll Most blocked#2/);
});

test('a listing still on a Python tour is told to write capture.tour.ts', t => {
  const {tourFile} = require('../studio/studio.cjs');
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const listing = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-tour-'));
  t.after(() => fs.rmSync(listing, {recursive: true, force: true}));
  assert.throws(() => tourFile(listing), /write store-listing\/capture\.tour\.ts/);
  fs.writeFileSync(path.join(listing, 'capture-emulator.py'), '');
  assert.throws(() => tourFile(listing), /capture-emulator\.py is a Python tour, which this version no longer runs/);
  fs.writeFileSync(path.join(listing, 'capture.tour.mjs'), 'export default {}');
  assert.throws(() => tourFile(listing), /Rename store-listing\/capture\.tour\.mjs to capture\.tour\.ts/);
  fs.writeFileSync(path.join(listing, 'capture.tour.ts'), 'export default {}');
  assert.equal(tourFile(listing), path.join(listing, 'capture.tour.ts'));
});

test('iOS launches in the capture language with the language and region iOS names', () => {
  const {appleLanguage} = require('../studio/studio.cjs');
  assert.deepEqual(appleLanguage('de-DE'), ['-AppleLanguages', '(de-DE)', '-AppleLocale', 'de_DE']);
  assert.deepEqual(appleLanguage('zh-CN'), ['-AppleLanguages', '(zh-Hans)', '-AppleLocale', 'zh_CN']);
  assert.deepEqual(appleLanguage('ja'), ['-AppleLanguages', '(ja)', '-AppleLocale', 'ja']);
});

test('a failed Android tour restores original state and updates rotated dimensions', async t=>{
  const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-restore-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const file=path.join(root,'state.json');
  const initial={wifi:false,data:false,night:'yes',helper:true,locale:'de-DE',navigation:'com.android.internal.systemui.navbar.threebutton',settings:{font_scale:'1.3',auto_time:'0',wifi_on:'0',mobile_data:'0'}};
  fs.writeFileSync(file,JSON.stringify(initial));
  fs.writeFileSync(path.join(root,'adb'),`#!${process.execPath}
const fs=require('fs');const f=${JSON.stringify(file)};const s=JSON.parse(fs.readFileSync(f));const a=process.argv.slice(5),cmd=a.join(' ');let out='';
if(cmd.startsWith('getprop'))out='1';
if(cmd==='dumpsys activity activities')out='topResumedActivity=example.app/Main';
if(cmd.startsWith('am start'))fs.writeFileSync(f+'.intent', JSON.stringify(a));
if(process.argv[4]==='exec-out'){process.stdout.write(Buffer.from([137,80,78,71]));process.exit(0);}
if(cmd==='wm size')out='Physical size: 200x400';
if(cmd==='wm density')out='Physical density: 160';
if(cmd.startsWith('settings get'))out=s.settings[a[3]]??'null';
if(cmd.startsWith('settings put'))s.settings[a[3]]=a[4];
if(cmd.startsWith('settings delete'))delete s.settings[a[3]];
if(cmd==='cmd uimode night')out='Night mode: '+s.night;
if(cmd.startsWith('cmd uimode night '))s.night=a[3];
if(cmd==='cmd overlay list')out='[x] '+s.navigation;
if(cmd.startsWith('cmd overlay enable-exclusive'))s.navigation=a.at(-1);
if(cmd==='pm list instrumentation')out='com.callstack.agentdevice.snapshothelper';
if(cmd==='pm list packages')out=s.helper?'package:com.example.safetycore':'';
if(cmd.startsWith('pm uninstall')){s.helper=false;out='Success';}
if(cmd.startsWith('pm install-existing')){s.helper=true;out='Package installed';}
if(cmd.startsWith('svc wifi'))s.wifi=cmd.endsWith('enable');
if(cmd.startsWith('svc data'))s.data=cmd.endsWith('enable');
if(cmd.startsWith('cmd locale get-app-locales'))out='Locales for app are ['+s.locale+']';
if(cmd.startsWith('cmd locale set-app-locales'))s.locale=a.at(-1);
fs.writeFileSync(f,JSON.stringify(s));process.stdout.write(out);
`,{mode:0o755});
  fs.writeFileSync(path.join(root,'studio.json'),JSON.stringify({app:'Test',locales:['en-US'],capture:{retries:1}}));
  fs.writeFileSync(path.join(root,'gallery.json'), '{}');
  fs.writeFileSync(path.join(root,'profiles.json'),JSON.stringify({phone:{width:200,height:400,captureWidth:200,captureHeight:400,captureDensity:160}}));
  const dimensions=path.join(root,'dimensions.json'),tour=path.join(root,'capture.tour.ts');
  const map = path.join(root, 'en-US/raw/tap-map.json');
  fs.mkdirSync(path.dirname(map), {recursive: true});
  fs.writeFileSync(map, '{"home":"0.1"}');
  fs.writeFileSync(tour,`import fs from 'node:fs';export default {app:'example.app',async run(d){if(fs.existsSync(${JSON.stringify(dimensions)})){
    if (JSON.parse(fs.readFileSync(${JSON.stringify(map)}, 'utf8')).home !== '0.1') throw new Error('Failed tour replaced the saved tap map');
    await d.launch({extras:{screenshotScene:'settings'}});return;}await d.rotate(true);const landscape=[d.width,d.height];await d.rotate(false);fs.writeFileSync(${JSON.stringify(dimensions)},JSON.stringify({landscape,portrait:[d.width,d.height]}));throw new Error('intentional failure');}};`);
  const previous=process.env.PATH;process.env.PATH=root+path.delimiter+previous;
  try {
    const {recapture}=require('../studio/studio.cjs');
    const logs=[];
    const result=await recapture({listing:root,serial:'emulator-5554',build:false,export:false,log:line=>logs.push(line)});
    assert.ok(result.ok, result.error);
    assert.ok(logs.some(line=>line.includes('intentional failure')));
    assert.deepEqual(JSON.parse(fs.readFileSync(file+'.intent')), ['am','start','-W','-a','android.intent.action.MAIN','-c','android.intent.category.LAUNCHER','-p','example.app','--es','screenshotScene','settings']);
  } finally {process.env.PATH=previous;}
  assert.deepEqual(JSON.parse(fs.readFileSync(dimensions)),{landscape:[400,200],portrait:[200,400]});
  assert.deepEqual(JSON.parse(fs.readFileSync(file)),initial);
});

test('--boot picks an emulator image that can start, newest Android first', () => {
  const {usableAvds} = require('../studio/studio.cjs');
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'avd-')), home = path.join(root, 'avd'), sdk = path.join(root, 'sdk');
  const image = api => { fs.mkdirSync(path.join(sdk, `system-images/android-${api}/google_apis/arm64-v8a`), {recursive: true}); return `system-images/android-${api}/google_apis/arm64-v8a/`; };
  const avd = (name, {api, folder = true, installed = true, elsewhere}) => {
    const dir = elsewhere || path.join(home, `${name}.avd`);
    fs.mkdirSync(home, {recursive: true});
    fs.writeFileSync(path.join(home, `${name}.ini`), `path=${dir}\ntarget=android-${api}\n`);
    if (!folder) return;
    fs.mkdirSync(dir, {recursive: true});
    fs.writeFileSync(path.join(dir, 'config.ini'), `image.sysdir.1 = ${installed ? image(api) : `system-images/android-${api}/missing/`}\n`);
  };
  avd('AOld', {api: 30});
  avd('BGone', {api: 36, folder: false});
  avd('CNoImage', {api: 35, installed: false});
  avd('DNew', {api: 36, elsewhere: path.join(root, 'other/DNew.avd')});
  assert.deepEqual(usableAvds(['AOld', 'BGone', 'CNoImage', 'DNew', 'EUnlisted'], home, sdk), ['DNew', 'AOld']);
  fs.rmSync(root, {recursive: true, force: true});
});

test('a capture preflight refusal leaves the emulator and tour files alone', async t => {
  const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
  const {recapture, runTour} = require('../studio/studio.cjs');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-capture-preflight-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const calls = path.join(root, 'adb.log'), tour = path.join(root, 'capture.tour.ts');
  fs.writeFileSync(path.join(root, 'adb'), `#!${process.execPath}
const args = process.argv.slice(2);
require('node:fs').appendFileSync(${JSON.stringify(calls)}, args.join(' ') + '\\n');
if (args.includes('getprop')) console.log(1);
if (args.includes('size')) console.log('Override size: 200x400');
`, {mode: 0o755});
  fs.writeFileSync(path.join(root, 'studio.json'), JSON.stringify({
    capture: {install: [{apk: 'test.apk', package: 'test.app'}]},
  }));
  fs.writeFileSync(path.join(root, 'profiles.json'), JSON.stringify({
    phone: {width: 200, height: 400, captureWidth: 200, captureHeight: 400, captureDensity: 160},
  }));
  fs.writeFileSync(path.join(root, 'gallery.json'), '{}');
  fs.writeFileSync(tour, 'export default {app: "test.app", uninstall: true, run() {}, teardown(d) { d.shell("teardown"); }}');
  const previous = process.env.PATH;
  process.env.PATH = root + path.delimiter + previous;
  try {
    const options = {listing: root, serial: 'emulator-5554', log() {}};
    await assert.rejects(runTour(tour, {...options, locale: 'en-US'}), /display override/);
    const result = await recapture({...options, build: false, export: false});
    assert.equal(result.ok, false);
    assert.match(result.error, /display override/);
  } finally { process.env.PATH = previous; }
  for (const command of fs.readFileSync(calls, 'utf8').trim().split('\n'))
    assert.match(command, /^-s emulator-5554 shell (getprop \S+|wm (size|density))$/);
  assert.equal(fs.existsSync(path.join(root, 'en-US/raw/tap-map.json')), false);
});

test('reset refuses a handset before sending a mutating command', t => {
  const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
  const {spawnSync} = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-reset-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const log = path.join(dir, 'commands');
  fs.writeFileSync(path.join(dir, 'adb'), `#!${process.execPath}
require('node:fs').appendFileSync(${JSON.stringify(log)}, process.argv.slice(2).join(' ') + '\\n');
console.log('0');
`, {mode: 0o755});
  const run = spawnSync(process.execPath, [path.resolve(__dirname, '../studio/studio.cjs'), 'reset', '--serial', 'handset'],
    {env: {...process.env, PATH: dir + path.delimiter + process.env.PATH}, encoding: 'utf8'});
  assert.equal(run.status, 1);
  assert.match(run.stderr, /dedicated Android emulator/);
  for (const command of fs.readFileSync(log, 'utf8').trim().split('\n')) assert.match(command, /^-s handset shell getprop /);
});

test('recapture validates profiles and retry limits before building, and only needs selected simulators', async t => {
  const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
  const {recapture, runTour} = require('../studio/studio.cjs');
  const listing = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-plan-'));
  t.after(() => fs.rmSync(listing, {recursive: true, force: true}));
  const write = (file, data) => fs.writeFileSync(path.join(listing, file), JSON.stringify(data));
  const device = {width: 400, height: 800, captureWidth: 400, captureHeight: 800, platform: 'ios'};
  write('profiles.json', {phone: {...device, simulator: 'Test'}, tablet: device});
  write('gallery.json', {});
  const tour = path.join(listing, 'capture.tour.ts');
  fs.writeFileSync(tour, 'export default {app: "test.app", scenes: {}}');
  const log = [];
  const run = capture => {
    write('studio.json', {capture: {platform: 'ios', build: 'example-build', ...capture}});
    return recapture({listing, dryRun: true, export: false, log: line => log.push(line)});
  };
  for (const retries of [-1, 1.5, '2']) assert.match((await run({retries})).error, /capture.retries/);
  assert.match((await run({runs: [{profiles: ['phone', 'typo']}]})).error, /typo/);
  await assert.rejects(runTour(tour, {listing, locale: 'en-US', profiles: ['phone', 'typo']}), /typo/);
  assert.deepEqual(log, []);
  const result = await run({runs: [{profiles: ['phone']}]});
  assert.ok(result.ok, result.error);
  assert.match(log.join('\n'), /--profile phone/);
});

test('a tour recording replays literal labels, coordinates and back and rejects incomplete recordings', async () => {
  const {TourRecording} = require('../studio/studio.cjs');
  const recording = new TourRecording('com.demo');
  recording.select('device');
  assert.throws(() => recording.select('other'), /switching devices/);
  recording.shot('01-home');
  assert.throws(() => recording.shot('01-home'), /unique/);
  recording.tap({label:'A+B (settings)'});
  recording.tap({x:100, y:150});
  recording.tap({back:true});
  assert.throws(() => recording.finish(), /shot/);
  recording.shot('02-settings');
  const js = require('node:module').stripTypeScriptTypes(recording.finish());
  const tour = (await import('data:text/javascript,' + encodeURIComponent(js))).default;
  const calls = [];
  await tour.scenes.light['02-settings']({
    tap: label => calls.push(matcher(label)({text:'A+B (settings)'})),
    tapAt: (x,y) => calls.push([x,y]), back: () => calls.push('back'),
  });
  assert.deepEqual(calls, [true,[100,150],'back']);
});
