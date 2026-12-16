import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {cardsFor, devicesFor, nodesFile} from '../core/gallery';
import type {Card} from '../core/types';
import {usage} from '../cli/commands';
import {parseCli, parseListOption} from './cli-args';
import {examples, layouts} from './discovery';
import {exportListing} from './export';
import {installTheme, themes} from './init';
import {launchBrowser} from './playwright';
import {loadListing, requireListing, writeJson} from './project';
import {inside} from './workspace/store';

export interface PreviewOptions {
  listing: string;
  gallery: string;
  locale?: string;
  card?: string | number;
}

export async function preview(options: PreviewOptions) {
  const listing = requireListing(options.listing);
  const {defaultLocale} = loadListing(listing);
  const images: Buffer[] = [];
  const result = await exportListing({listing, gallery: options.gallery, card: options.card,
    locales: [options.locale ?? defaultLocale], dryRun: true, log() {}, onCard: (_, bytes) => images.push(bytes)});
  if (!result.ok || !images.length) throw new Error('Render failed: ' + (result.error || 'choose a gallery and card from describe_listing.'));
  return {images, cards: result.cards, warnings: result.warnings};
}

interface Tile {label: string; bytes: Buffer}
/** Keep gallery seams adjacent. Variant labels are outside the artwork. */
async function sheet(tiles: Tile[], gallery = false) {
  const browser = await launchBrowser(() => {});
  try {
    const page = await browser.newPage();
    const columns = gallery ? Math.min(tiles.length, 10) : Math.min(4, tiles.length <= 4 ? tiles.length : Math.ceil(tiles.length / 2));
    const width = Math.min(540, Math.floor(2048 / columns));
    await page.setViewportSize({width: columns * width, height: 960});
    await page.evaluate(async ({tiles, width, gallery}) => {
      document.body.style.cssText = 'margin:0;display:flex;flex-wrap:wrap;justify-content:center;background:#171719;color:white;font:600 16px/42px system-ui;text-align:center';
      await Promise.all(tiles.map(async tile => {
        const cell = document.createElement('div');
        if (!gallery) cell.textContent = tile.label;
        const img = new Image();
        img.style.cssText = gallery ? 'display:block' : 'display:block;object-fit:contain;max-height:900px';
        img.width = width;
        img.src = tile.src;
        cell.append(img);
        document.body.append(cell);
        await img.decode();
      }));
    }, {tiles: tiles.map(({label, bytes}) => ({label, src: 'data:image/' + (bytes[0] === 137 ? 'png' : 'jpeg') + ';base64,' + bytes.toString('base64')})), width, gallery});
    return await page.locator('body').screenshot({type: 'jpeg', quality: 91});
  } finally { await browser.close(); }
}

async function temporaryListing<T>(source: string, fn: (listing: string) => Promise<T>) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-explore-'));
  const listing = path.join(dir, 'store-listing');
  try {
    fs.cpSync(source, listing, {recursive: true, mode: fs.constants.COPYFILE_FICLONE,
      filter: file => !fs.lstatSync(file).isSymbolicLink() && path.basename(file) !== 'node_modules'});
    return await fn(listing);
  } finally { fs.rmSync(dir, {force: true, recursive: true}); }
}

function applyTheme(listing: string, theme: string) {
  const {config, profiles} = loadListing(listing);
  installTheme(listing, theme, {overwrite: true, ios: config.capture?.platform === 'ios' || Object.values(profiles).some(p => p.platform === 'ios'),
    fill: text => text.replaceAll('{{name}}', config.app || ''), write: (file, text) => fs.writeFileSync(path.join(listing, file), text)});
}

export async function reference(name: string) {
  const example = examples(name).examples[0];
  return temporaryListing(path.resolve(__dirname, '../templates/demo'), async listing => {
    applyTheme(listing, name === 'panorama' ? 'starter' : 'aurora');
    const {galleries} = loadListing(listing);
    if (typeof example.snippet !== 'string') {
      const card = example.snippet as Card;
      const box = card.callouts?.[0];
      if (box?.target && card.raw) {
        const {x, y, w, h} = box;
        writeJson(path.join(listing, 'en-US/raw', nodesFile(card.raw)), {width: 720, height: 1560, nodes: [{path: box.target, b: [x, y, x + w, y + h]}]});
      }
      cardsFor(galleries, 'phone')[0] = card;
      writeJson(path.join(listing, 'gallery.json'), galleries);
    }
    const {images} = await preview({listing, gallery: 'phone', card: name === 'panorama' ? undefined : 0});
    return sheet(images.map(bytes => ({label: name, bytes})), true);
  });
}

function composition(cards: Card[], index: number, layout: string) {
  const card = {...cards[index], layout};
  const [first, ...others] = devicesFor(card);
  if (!first) throw new Error('Choose a card with a device capture.');
  delete card.placement;
  delete card.placements;
  delete card.raw;
  delete card.devices;
  if (layout === 'duo') {
    const second = [...others, ...cards.flatMap(devicesFor)].find(device => device.raw !== first.raw);
    if (!second) throw new Error('Duo needs two different captures. Add another card first.');
    card.devices = [{...first, role: 'primary'}, {...second, role: 'secondary'}];
  } else card.devices = [{...first, role: undefined}];
  return card;
}

export interface ExploreOptions extends PreviewOptions {themes?: string; layouts?: string; compare?: boolean}
export async function explore(options: ExploreOptions) {
  const {gallery, compare} = options;
  const listing = requireListing(options.listing);
  if ([options.layouts, options.themes, compare].filter(Boolean).length > 1) throw new Error('Choose only one of layouts, themes or compare.');
  const variants = options.layouts || options.themes;
  const tiles: Tile[] = [];
  const results: {label?: string; error?: string; cards?: import('./export').ExportedCard[]; warnings?: string[]}[] = [];
  if (!variants) {
    const {images, cards, warnings} = await preview({...options, card: options.card ?? (compare ? 0 : undefined)});
    if (compare && !['new', 'unreadable'].includes(String(cards[0].visualChange))) {
      const file = fs.realpathSync(path.join(listing, cards[0].file));
      if (!inside(fs.realpathSync(listing), file)) throw new Error('Choose an export inside the listing.');
      tiles.push({label: 'Last export', bytes: fs.readFileSync(file)});
    }
    images.forEach((bytes, i) => tiles.push({label: compare ? 'Current' : cards[i].feature, bytes}));
    results.push({cards, warnings});
  } else {
    const choices = options.themes ? themes().map(t => t.name) : layouts;
    const requested = parseListOption(variants)?.map(name => !options.themes && layouts.includes('big ' + name) ? 'big ' + name : name);
    const names = variants === 'all' ? choices : [...new Set(requested)];
    if (!names.length || names.some(n => !choices.includes(n))) throw new Error('Choose from ' + choices.join(', ') + ' or all.');
    const {galleries} = loadListing(listing);
    if (!Object.hasOwn(galleries, gallery)) throw new Error('Choose a gallery from ' + Object.keys(galleries).join(', '));
    const cards = cardsFor(galleries, gallery);
    const index = typeof options.card === 'string' ? cards.findIndex(c => c.feature === options.card) : options.card ?? 0;
    if (!cards[index]) throw new Error('Choose a card from ' + cards.map(c => c.feature).join(', '));
    await temporaryListing(listing, async copy => {
      for (const label of names) {
        try {
          if (options.themes) applyTheme(copy, label);
          else {
            const changed = cards.slice();
            changed[index] = composition(cards, index, label);
            writeJson(path.join(copy, 'gallery.json'), {...galleries, [gallery]: changed});
          }
          const result = await preview({listing: copy, gallery, locale: options.locale, card: index});
          tiles.push({label, bytes: result.images[0]});
          results.push({label, cards: result.cards, warnings: result.warnings});
        } catch (error) { results.push({label, error: (error as Error).message}); }
      }
    });
    if (!tiles.length) throw new Error(results.map(r => r.error).join('\n'));
  }
  return {bytes: await sheet(tiles, !variants && !compare), labels: tiles.map(t => t.label), results};
}

export function savePreview(bytes: Buffer, out?: string, listing?: string) {
  const file = out ? path.resolve(out) : path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'studio-preview-')), 'preview.jpg');
  if (!/\.jpe?g$/i.test(file) || listing && inside(fs.realpathSync(listing), path.join(fs.realpathSync(path.dirname(file)), path.basename(file))))
    throw new Error('Choose a new .jpg file outside store-listing.');
  try { fs.writeFileSync(file, bytes, {flag: 'wx'}); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw new Error(file + ' already exists. Choose a new --out path.');
    throw error;
  }
  return file;
}

export async function run(argv: string[]) {
  const {values} = parseCli(argv, {gallery: {type: 'string'}, card: {type: 'string'}, locale: {type: 'string'},
    layouts: {type: 'string'}, themes: {type: 'string'}, compare: {type: 'boolean'}, out: {type: 'string'}, json: {type: 'boolean'}}, {usage: usage('explore')});
  const listing = requireListing();
  const {galleries} = loadListing(listing);
  const gallery = values.gallery || (galleries.phone ? 'phone' : Object.keys(galleries)[0]);
  const card = values.card && /^\d+$/.test(values.card) ? Number(values.card) : values.card;
  const {bytes, ...data} = await explore({...values, listing, gallery, card});
  const image = savePreview(bytes, values.out, listing);
  if (values.json) console.log(JSON.stringify({image, ...data}, null, 2));
  else {
    for (const result of data.results) if (result.error) console.error(result.label, result.error);
    console.log(image);
  }
  return 0;
}
