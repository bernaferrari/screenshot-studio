// Light and dark README images from the landing cards, the demo and real app exports.
// Use framing for the demo dialog. With --editor, capture editor-store.jpg and
// editor-languages.jpg (for docs/editor.md) and demo.gif, the cards re-rendering live as the theme changes on disk (ffmpeg makes the GIF).
//   node scripts/readme-art.mts [hero before-after …] [--editor]   (APPS=~/Documents/android: the apps whose cards it shows)
// Run `npm run build` first. The editor runs on a temporary home and project list; yours are left alone.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync, spawn, spawnSync} from 'node:child_process';
import {renderCovers} from './share-art.mts';
import {chromium} from 'playwright';

const root = path.resolve(import.meta.dirname, '..');
const studio = path.join(root, 'studio/studio.cjs');
const apps = process.env.APPS || path.join(os.homedir(), 'Documents', 'android');
const out = path.join(root, 'docs', 'images');
const listing = app => path.join(apps, app, 'store-listing');
const image = file => `data:image/${file.endsWith('.png') ? 'png' : 'jpeg'};base64,${fs.readFileSync(file).toString('base64')}`;

const page = `*{box-sizing:border-box;margin:0}
body{background:#fafafc;color:#16172a;font-family:system-ui,sans-serif;position:relative;overflow:hidden}
@media(prefers-color-scheme:dark){body{background:#101119;color:#f5f5fb}}
.card{display:block;width:100%;border-radius:28px;box-shadow:0 0 0 2px #70759d25,0 22px 54px -25px #171b533b}
.strip{display:flex;justify-content:space-between;padding:54px 64px 0}
figcaption{font-size:44px;font-weight:620;letter-spacing:-.025em;margin-bottom:26px}
.art{position:absolute}`;

async function shoot(browser, html, width, height, name) {
  const tab = await browser.newPage({viewport: {width, height}});
  await tab.setContent(`<!doctype html><meta charset=utf-8><style>${page}body{width:${width}px;height:${height}px}</style>${html}`);
  await tab.evaluate(() => Promise.all([...document.images].map(img => img.decode())));
  for (const colorScheme of ['light', 'dark']) {
    await tab.emulateMedia({colorScheme});
    const file = name + (colorScheme === 'dark' ? '-dark.jpg' : '.jpg');
    await tab.screenshot({path: path.join(out, file), type: 'jpeg', quality: 90});
    console.log(`docs/images/${file}`);
  }
  await tab.close();
}

// Leave the same gutter around each set. A short canvas crops all cards at one baseline.
function strip(cards, width, height) {
  const figures = cards.map(([src, label]) => `<figure style="width:${width}px">
    ${label ? `<figcaption>${label}</figcaption>` : ''}
    <img class="card" src="${src}">
  </figure>`);
  return [`<div class="strip">${figures.join('')}</div>`, 2400, height];
}

// Show the source headlines beside one finished card so the translation stays
// legible at README width. The Japanese row lines up with the start of the curve.
function beforeAfter() {
  const headlines = [
    ['en', 'Watch it take shape.'],
    ['de', 'Sieh die Kurve entstehen.'],
    ['ja', '曲線が見えてくる。'],
    ['zh', '让曲线呈现眼前。'],
  ];
  const rows = headlines.map(([lang, text]) =>
    `<li lang="${lang}"><b>${lang}</b>${text}</li>`).join('');
  const card = image(path.join(root, 'promo/art/ja-JP.jpg'));
  const html = `<style>
    body{--accent:#4653cc;--muted:#4a4e68;--tag:#e3e6ff;--wash:#dce0ff;
      background-image:linear-gradient(110deg,transparent 32%,var(--wash))}
    @media(prefers-color-scheme:dark){
      body{--accent:#adb5ff;--muted:#c3c6db;--tag:#272b49;--wash:#292e5a}
    }
    h1{position:absolute;left:116px;top:98px;font:710 102px/1.1 system-ui;letter-spacing:-.045em}
    em{margin-left:20px;font:italic 1em Georgia,serif;color:var(--accent)}
    ul{position:absolute;left:124px;top:310px;padding:0}
    li{display:flex;align-items:center;gap:44px;height:160px;color:var(--muted);
      font-size:74px;font-weight:550;letter-spacing:-.028em}
    b{display:grid;place-items:center;width:100px;height:76px;border-radius:18px;
      text-transform:uppercase;font:650 41px system-ui;letter-spacing:.025em;background:var(--tag);color:var(--accent)}
    li[lang=ja]{color:var(--accent);font-weight:750}
    li[lang=ja] b{color:#fff;background:#4653cc}
    svg{position:absolute;inset:0;width:100%;fill:none;stroke:var(--accent);stroke-width:9;stroke-linecap:round;stroke-linejoin:round}
    img{position:absolute;top:124px;left:1554px;width:732px;rotate:5deg;border-radius:36px;
      box-shadow:0 0 0 2px #36325f15,0 40px 84px -30px #231e6145}
  </style>
  <h1>One layout. <em>Multiple languages.</em></h1>
  <ul>${rows}</ul>
  <svg viewBox="0 0 2400 1080">
    <path d="M928 710 C1340 710 1150 320 1544 320 M1500 278 L1544 320 L1495 359"/>
  </svg>
  <img src="${card}">`;
  return [html, 2400, 1080];
}

/** The demo's text card in each theme, side by side, labelled, all cut by the stage at one line. */
function themes() {
  const names = ['aurora', 'porcelain', 'signal', 'paper', 'panels', 'mono'];
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'readme-themes-'));
  const cards = names.map(theme => {
    const run = spawnSync(process.execPath, [studio, 'demo', theme, '--theme', theme, '--no-open'], {cwd: work, encoding: 'utf8'});
    if (run.status !== 0) throw new Error(`demo --theme ${theme} failed:\n${run.stdout}${run.stderr}`);
    return image(path.join(work, theme, 'store-listing/en-US/phone/01-home.jpg'));
  });
  fs.rmSync(work, {recursive: true, force: true});
  return strip(names.map((name, i) => [cards[i], name]), 350, 618);
}

/** The demo with --3d: its cards as real 3D phones, tilted, in porcelain, cut by the stage under their headlines. */
function depth() {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'readme-depth-'));
  const run = spawnSync(process.execPath, [studio, 'demo', 'd', '--theme', 'porcelain', '--3d', '--no-open'], {cwd: work, encoding: 'utf8'});
  if (run.status !== 0) throw new Error(`demo --3d failed:\n${run.stdout}${run.stderr}`);
  const cards = ['02-coverage', '01-home', '03-channels'].map(n => image(path.join(work, 'd/store-listing/en-US/phone', `${n}.jpg`)));
  fs.rmSync(work, {recursive: true, force: true});
  return strip(cards.map(src => [src]), 730, 1030);
}

/**
 * A callout picked from the capture's accessibility tree, on WiFi Weakspot's home screen in three languages: the same
 * element lifted out and magnified in each, wherever it sits.
 */
function callouts() {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'readme-callouts-')), at = path.join(work, 'store-listing');
  fs.cpSync(path.join(root, 'templates/demo'), at, {recursive: true});
  const locales = [['en-US', 'English'], ['de-DE', 'Deutsch'], ['zh-CN', '中文']];
  for (const [locale] of locales) for (const ext of ['png', 'nodes.json'])
    fs.copyFileSync(path.join(listing('WiFiWeakspot'), locale, `raw/phone/signal.${ext}`), path.join(at, locale, `raw/phone/home.${ext}`));
  for (const file of ['theme.css', 'theme.ts']) fs.writeFileSync(path.join(at, file), fs.readFileSync(path.join(root, 'themes/aurora', file), 'utf8').replaceAll('{{name}}', 'WiFi Weakspot'));
  fs.cpSync(path.join(root, 'themes/aurora/assets'), path.join(at, 'assets'), {recursive: true});
  const profiles = JSON.parse(fs.readFileSync(path.join(at, 'profiles.json'), 'utf8'));
  Object.assign(profiles.phone, {captureWidth: 1080, captureHeight: 2340});
  fs.writeFileSync(path.join(at, 'profiles.json'), JSON.stringify(profiles));
  // The signal card on the home screen, by its place in the UI tree. The phone stands smaller on the left; the card
  // comes out of it, larger, breaking past its right edge into the room beside it.
  fs.writeFileSync(path.join(at, 'gallery.json'), JSON.stringify({phone: [{feature: 'home', raw: 'phone/home.png', layout: 'big',
    vars: {'--device-left': '64px', '--device-width': '640px', '--device-top': '640px'},
    callouts: [{x: 40, y: 370, w: 1000, h: 713, target: '1.0.0.0.0.0.0.0.0.0.0', targetMode: 'element', radius: 46,
      place: {left: 300, top: 900, width: 740}}]}]}));
  const run = spawnSync(process.execPath, [studio, 'export', '--listing', at], {encoding: 'utf8'});
  if (run.status !== 0) throw new Error(`callout export failed:\n${run.stdout}${run.stderr}`);
  const cards = locales.map(([locale, name]) => [image(path.join(at, locale, 'phone/01-home.jpg')), name]);
  fs.rmSync(work, {recursive: true, force: true});
  return strip(cards, 730, 1230);
}

/** README art from four apps, two by two: each app's own README image, whole. */
function readmeArt() {
  const tiles = [['Calcula', 'tools.jpg'], ['WiFiWeakspot', 'tools.jpg'], ['Wordkeep', 'hero.jpg'], ['Lumina', 'hero.jpg']];
  const width = 1120, height = Math.round(width * 1260 / 2400);
  const html = tiles.map(([app, file], i) => `<img class="card art" src="${image(path.join(listing(app), 'en-US/readme', file))}" style="left:${60 + (i % 2) * (width + 40)}px;top:${60 + Math.floor(i / 2) * (height + 40)}px;width:${width}px;height:${height}px;object-fit:cover;border-radius:24px">`).join('');
  return [html, 2400, 60 * 2 + height * 2 + 40];
}

/** The editor on a fresh demo, shown as ~/code/WiFiWeakspot: its store preview, its languages, and the live GIF. */
async function editor(browser, framingOnly = false) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'readme-editor-')), code = path.join(home, 'code');
  fs.mkdirSync(code);
  execFileSync(process.execPath, [studio, 'demo', 'WiFiWeakspot', '--no-open'], {cwd: code});
  const project = path.join(code, 'WiFiWeakspot'), listing = path.join(project, 'store-listing');
  const port = 8790 + Math.floor(Math.random() * 100);
  const server = spawn(process.execPath, [studio, 'studio', String(port), '--registry', path.join(home, 'projects.json')], {cwd: project, env: {...process.env, HOME: home}});
  try {
    await new Promise(resolve => server.stdout.on('data', resolve));
    const open = async page => {
      await page.goto(`http://127.0.0.1:${port}/`, {waitUntil: 'networkidle'});
      await page.getByText('Open studio').first().click();
      await page.getByRole('button', {name: /^Inspect /}).first().waitFor();
    };
    if (framingOnly) {
      const tab = await browser.newPage({viewport: {width: 1152, height: 768}, deviceScaleFactor: 2, locale: 'en-US', reducedMotion: 'reduce'});
      await open(tab);
      await tab.getByRole('button', {name: /^Inspect /}).first().click();
      await tab.getByRole('button', {name: 'Position device', exact: true}).click();
      const dialog = tab.getByRole('dialog', {name: 'Position device'});
      await tab.waitForFunction(() => document.querySelector('[role=dialog] iframe[title="New composition"]')?.contentDocument?.documentElement?.dataset.ready);
      await dialog.locator('[data-resize="top-left"]').hover();
      for (const colorScheme of ['light', 'dark']) {
        await tab.emulateMedia({colorScheme});
        await tab.locator('html.' + colorScheme).waitFor();
        const file = colorScheme === 'dark' ? 'framing-dark.jpg' : 'framing.jpg';
        await dialog.screenshot({path: path.join(out, file), quality: 92, animations: 'disabled'});
      }
      await tab.close();
      return;
    }
    // Stills at 2x, each cropped to its one point: the Play page, and the languages table.
    const still = await browser.newPage({viewport: {width: 1440, height: 1100}, deviceScaleFactor: 2});
    await open(still);
    await still.getByRole('button', {name: /Store preview/}).click();
    await still.waitForTimeout(3000);
    const install = (await still.getByText('Install', {exact: true}).first().boundingBox());
    // From the app's name down to its cards: what a shopper sees first.
    const strip = await still.locator('.store-carousel').boundingBox();
    const top = install.y - 106;
    await still.screenshot({path: path.join(out, 'editor-store.jpg'), type: 'jpeg', quality: 85,
      clip: {x: strip.x, y: top, width: strip.width, height: strip.y + strip.height - top}});
    await still.keyboard.press('Escape');
    await still.getByText('Languages').first().click();
    await still.waitForTimeout(3000);
    const rows = still.locator('.language-row');
    const first = await rows.first().boundingBox(), last = await rows.last().boundingBox();
    await still.screenshot({path: path.join(out, 'editor-languages.jpg'), type: 'jpeg', quality: 85,
      clip: {x: first.x - 24, y: first.y - 14, width: first.width + 48, height: last.y + last.height - first.y + 38}});
    await still.close();
    console.log('docs/images/editor-store.jpg\ndocs/images/editor-languages.jpg');

    // The GIF: the theme swapped on disk the way an agent edits it, each swap re-rendering the cards in place.
    const swap = theme => {
      fs.rmSync(path.join(listing, 'assets'), {recursive: true, force: true});
      for (const file of ['theme.css', 'theme.ts']) {
        const from = path.join(root, 'themes', theme, file);
        if (fs.existsSync(from)) fs.writeFileSync(path.join(listing, file), fs.readFileSync(from, 'utf8').replaceAll('{{name}}', 'WiFi Weakspot'));
      }
      if (fs.existsSync(path.join(root, 'themes', theme, 'assets'))) fs.cpSync(path.join(root, 'themes', theme, 'assets'), path.join(listing, 'assets'), {recursive: true});
    };
    const context = await browser.newContext({viewport: {width: 1280, height: 1240}, recordVideo: {dir: home, size: {width: 1280, height: 1240}}});
    const page = await context.newPage();
    const t0 = Date.now();
    await open(page);
    await page.getByRole('button', {name: 'Toggle Sidebar'}).first().click();
    // Cards 640px tall: three fill the row.
    await page.getByRole('slider', {name: 'Preview size'}).focus();
    for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowRight');
    await page.mouse.move(1270, 1230);
    await page.waitForTimeout(3000);
    // The crop: the row of cards with the same gutter on every side, measured on the page.
    const boxes = await page.locator('[data-card-frame]').evaluateAll(cards => cards.map(card => card.getBoundingClientRect().toJSON()));
    const row = boxes.filter(box => box.width > 0 && box.top === boxes[0].top);
    const gutter = 20, rowLeft = Math.min(...row.map(b => b.left)), rowTop = Math.min(...row.map(b => b.top));
    const rowRight = Math.max(...row.map(b => b.right)), rowBottom = Math.max(...row.map(b => b.bottom));
    const crop = [rowRight - rowLeft + 2 * gutter, rowBottom - rowTop + 2 * gutter, rowLeft - gutter, rowTop - gutter].map(v => Math.round(v / 2) * 2);
    const start = (Date.now() - t0) / 1000;
    for (const theme of ['porcelain', 'paper', 'mono', 'aurora']) { await page.waitForTimeout(2600); swap(theme); }
    await page.waitForTimeout(2600);
    const end = (Date.now() - t0) / 1000;
    await context.close();
    const video = fs.readdirSync(home).find(file => file.endsWith('.webm'));
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(start), '-to', String(end), '-i', path.join(home, video), '-vf',
      // The card row with the same gutter on every edge, at its own size so it stays sharp.
      `crop=${crop.join(':')},fps=8,split[a][b];[a]palettegen=max_colors=112:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`,
      path.join(out, 'demo.gif')]);
    console.log('docs/images/demo.gif');
  } finally {
    server.kill();
    fs.rmSync(home, {recursive: true, force: true});
  }
}

// Names (hero, before-after…) make only those images; none makes them all, or with --editor only the editor's.
const wanted = process.argv.slice(2).filter(arg => !arg.startsWith('--'));
const images = {'before-after': beforeAfter, 'themes': themes, 'depth': depth, 'callouts': callouts, 'readme-art': readmeArt};
const selected = name => wanted.length ? wanted.includes(name) : !process.argv.includes('--editor');
const browser = await chromium.launch();
try {
  if (selected('hero')) await renderCovers(browser);
  for (const [name, make] of Object.entries(images)) if (selected(name)) await shoot(browser, ...make(), name);
  if (selected('framing')) await editor(browser, true);
  if (process.argv.includes('--editor')) await editor(browser);
} finally { await browser.close(); }
