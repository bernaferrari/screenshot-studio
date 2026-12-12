/**
 * Check an app's listing without rendering anything: every file against its schema, then what schemas can't see
 * (captures that are missing or have the wrong shape, cards without words, words no card uses, store text over
 * Play's limits). Fast enough to run after every edit; `export` then checks the rendered result.
 *   npx screenshot-studio check [--json]
 */
import fs from 'node:fs';
import {outputProblems} from './outputs';
import path from 'node:path';
import {validate, type Schema} from '../core/validate';
import {cardsFor, devicesFor, requiredCopyFields} from '../core/gallery';
import {captureProblem, cardWords, count, fillWords} from '../core/layout';
import {oldNames, readJson, requireListing, STUDIO_DIR} from './project';
import {SKILL_FILES, skillState} from './skill';
import type {Copy, Galleries, Listing, Profiles, StudioConfig} from '../core/types';
import {isStoreGallery, listingProblems, SCREENSHOT_LIMIT, storeFor} from '../core/stores';
import {usage} from '../cli/commands';

export const PLACEHOLDER = /^Your headline|One short (supporting )?line|Why it matters, briefly|One line about what \*your app\*|^One clear\n|^The core\n|Up to (80|4,?000) characters/;

export interface Issue {
  level: 'error' | 'warning';
  /** Relative to the store-listing folder. */
  file: string;
  /** Where in the file, as a JSON path. */
  path?: string;
  locale?: string;
  message: string;
  /** What to do about it. */
  fix?: string;
  missingCaptures?: string[];
  /** Machine-readable category used by export and the editor. */
  code?: 'schema' | 'listing-limit' | 'placeholder' | 'store-limit' | 'untranslated' | 'borrowed';
}

export interface CheckResult {
  ok: boolean;
  issues: Issue[];
  /** What was checked, for a one-line summary. */
  counted: {galleries: number; cards: number; captures: number; locales: number};
}


/** Width and height of a PNG, JPEG or WebP, read from its header. */
export function imageSize(file: string): {width: number; height: number} | null {
  const fd = fs.openSync(file, 'r');
  try {
    const head = Buffer.alloc(64 * 1024);
    const length = fs.readSync(fd, head, 0, head.length, 0);
    if (length >= 24 && head.readUInt32BE(0) === 0x89504e47) return {width: head.readUInt32BE(16), height: head.readUInt32BE(20)};
    if (head.toString('ascii', 0, 4) === 'RIFF' && head.toString('ascii', 8, 12) === 'WEBP') {
      for (let offset = 12; offset + 8 <= length;) {
        const type = head.toString('ascii', offset, offset + 4), size = head.readUInt32LE(offset + 4), data = offset + 8;
        if (data + Math.min(size, 10) > length) break;
        if (type === 'VP8X' && size >= 10) return {width: 1 + head.readUIntLE(data + 4, 3), height: 1 + head.readUIntLE(data + 7, 3)};
        if (type === 'VP8 ' && size >= 10 && head[data + 3] === 0x9d && head[data + 4] === 0x01 && head[data + 5] === 0x2a)
          return {width: head.readUInt16LE(data + 6) & 0x3fff, height: head.readUInt16LE(data + 8) & 0x3fff};
        if (type === 'VP8L' && size >= 5 && head[data] === 0x2f) {
          const bits = head.readUInt32LE(data + 1);
          return {width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1};
        }
        offset = data + size + (size % 2);
      }
    }
    if (head[0] === 0xff && head[1] === 0xd8) {
      for (let i = 2; i + 9 < length;) {
        if (head[i] !== 0xff) { i++; continue; }
        const marker = head[i + 1];
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return {height: head.readUInt16BE(i + 5), width: head.readUInt16BE(i + 7)};
        i += 2 + head.readUInt16BE(i + 2);
      }
    }
    return null;
  } finally { fs.closeSync(fd); }
}

export function checkListing(listingDir?: string): CheckResult {
  const listing = requireListing(listingDir);
  const schemas = path.join(STUDIO_DIR, 'schemas');
  const issues: Issue[] = [];
  const error = (file: string, message: string, extra: Partial<Issue> = {}) => issues.push({level: 'error', file, message, ...extra});
  const warn = (file: string, message: string, extra: Partial<Issue> = {}) => issues.push({level: 'warning', file, message, ...extra});
  const counted = {galleries: 0, cards: 0, captures: 0, locales: 0};

  const load = <T>(file: string, schema: string, fallback?: T): T | null => {
    const full = path.join(listing, file);
    if (!fs.existsSync(full)) {
      if (fallback !== undefined) return fallback;
      error(file, 'is missing', {fix: 'Run `npx screenshot-studio init` to create a starter listing.'});
      return null;
    }
    let value: T;
    try { value = readJson<T>(full); } catch (e) { error(file, (e as Error).message, {code: 'schema'}); return null; }
    const definition = readJson<Schema | null>(path.join(schemas, `${schema}.schema.json`), null);
    const problems = definition ? validate(value, definition) : [];
    for (const problem of problems) error(file, problem.message, {path: problem.path, code: 'schema'});
    return problems.length ? null : value;
  };

  for (const old of oldNames(listing)) error(old.file, `is no longer read; the studio reads ${old.rename}`, {fix: old.fix});
  for (const file of SKILL_FILES) if (skillState(path.dirname(listing), file) === 'stale')
    warn(`../${file}`, 'is an older studio\'s agent skill', {fix: 'Run `npx screenshot-studio init` to bring it up to date (your listing files are kept).'});

  const config = load<StudioConfig>('studio.json', 'studio');
  const profiles = load<Profiles>('profiles.json', 'profiles');
  const galleries = load<Galleries>('gallery.json', 'gallery');
  if (!config || !profiles || !galleries) return {ok: false, issues, counted};

  const defaultLocale = config.defaultLocale || 'en-US';
  const store = storeFor(config, profiles);
  const locales = [...new Set(config.locales || [defaultLocale])];
  if (config.locales && locales.length !== config.locales.length)
    error('studio.json', 'locales contains duplicate languages', {path: 'locales', code: 'schema', fix: 'List each language once.'});
  counted.locales = locales.length;
  if (!locales.includes(defaultLocale)) error('studio.json', `defaultLocale ${defaultLocale} isn't in locales`, {path: 'locales', fix: `Add "${defaultLocale}" to locales.`});
  for (const file of ['theme.css']) if (!fs.existsSync(path.join(listing, file))) warn(file, 'is missing; cards render unstyled');

  const defaultCopy = load<Copy>(`${defaultLocale}/copy.json`, 'copy', {}) || {};
  const resolvedGalleries: Galleries = {};
  const used = new Set<string>();
  const sizes = new Map<string, ReturnType<typeof imageSize>>();
  const checked = new Set<string>();
  const borrowed = new Map<string, string[]>();
  const capture = (raw: string, where: string, referenceOnly: boolean, device?: {profile?: string}) => {
    const reference = `${defaultLocale}/raw/${raw}`;
    for (const locale of referenceOnly ? [defaultLocale] : locales) {
      const file = `${locale}/raw/${raw}`;
      const full = path.join(listing, file);
      if (!sizes.has(file)) {
        const exists = fs.existsSync(full);
        if (!exists && locale !== defaultLocale) {
          sizes.set(file, null);
          const missing = borrowed.get(locale) ?? [];
          missing.push(raw);
          borrowed.set(locale, missing);
          continue;
        }
        counted.captures++;
        let size = null;
        try { if (exists && fs.statSync(full).isFile()) size = imageSize(full); } catch { /* unreadable file */ }
        if (!size?.width || !size.height) {
          error('gallery.json', exists ? `Cannot read capture ${file}` : `capture ${file} doesn't exist`, {
            path: where, locale, fix: 'Recapture it or supply a readable PNG, JPEG or WebP file.'});
          size = null;
        }
        sizes.set(file, size);
      }
      const size = sizes.get(file);
      const key = JSON.stringify([file, device?.profile]);
      if (!size || !device || checked.has(key)) continue;
      checked.add(key);
      const problem = captureProblem(size.width, size.height, profiles, device.profile);
      if (problem) error('gallery.json', `${file}: ${problem}`, {path: where, locale,
        fix: 'Check the profile name and captureWidth × captureHeight in profiles.json, or recapture at a configured size.'});
    }
    return sizes.get(reference);
  };

  for (const kind of Object.keys(galleries)) {
    if (!profiles[kind]) { error('gallery.json', `gallery "${kind}" has no profile`, {path: kind, fix: `Add "${kind}" to profiles.json with its width and height.`}); continue; }
    let cards;
    try { cards = cardsFor(galleries, kind); } catch (e) { error('gallery.json', (e as Error).message, {path: kind}); continue; }
    resolvedGalleries[kind] = cards;
    counted.galleries++;
    if (isStoreGallery(kind, profiles[kind], config) && cards.length > SCREENSHOT_LIMIT[store])
      warn('gallery.json', `"${kind}" has ${cards.length} cards; ${store} takes at most ${SCREENSHOT_LIMIT[store]} per device type`, {path: kind, code: 'store-limit',
        fix: `Keep the best ${SCREENSHOT_LIMIT[store]}: lead with the screen that sells the app, and cut the rest from gallery.json.`});
    cards.forEach((card, i) => {
      counted.cards++;
      const at = `${kind}[${i}]`;
      used.add(card.feature).add(`${kind}/${card.feature}`);
      const devices = devicesFor(card);
      const referenceOnly = !!profiles[kind].defaultLocaleOnly;
      const dimensions = devices.map((device, d) =>
        capture(device.raw, card.devices ? `${at}.devices[${d}].raw` : `${at}.raw`, referenceOnly, device));
      for (const [c, callout] of (card.callouts || []).entries()) {
        const where = `${at}.callouts[${c}]`;
        const index = callout.device ?? 0;
        if (!callout.raw && !devices[index])
          error('gallery.json', `callout ${c} points at device ${index}, but the card has ${devices.length}`, {path: where});
        if (callout.raw && !devices.length && !callout.place)
          error('gallery.json', 'callout has no device to position it over', {path: where, fix: 'Set place with left, top and width.'});
        const size = callout.raw ? capture(callout.raw, `${where}.raw`, referenceOnly) : dimensions[index];
        if (size && callout.targetMode !== 'element' && (callout.x < 0 || callout.y < 0 ||
          callout.x + callout.w > size.width || callout.y + callout.h > size.height))
          error('gallery.json', `callout extends outside the ${size.width}×${size.height} capture`,
            {path: where, fix: 'Pick a region inside the capture.'});
      }
      const words = card.sharedCopy === false ? defaultCopy[`${kind}/${card.feature}`] : {...defaultCopy[card.feature], ...defaultCopy[`${kind}/${card.feature}`]};
      for (const [l, layer] of (card.layers || []).entries()) {
        const where = `${at}.layers[${l}]`;
        if (!layer.text && !layer.src) error('gallery.json', `layer ${l} has neither text nor src`, {path: where, fix: 'Give it "text" (words, {title}, {number}…) or "src" (an image in store-listing/, like assets/blob.svg).'});
        if (layer.src && !fs.existsSync(path.join(listing, layer.src)))
          error('gallery.json', `layer image ${layer.src} doesn't exist`, {path: `${where}.src`, fix: 'Add the file to store-listing/ (assets/ is a good home), or fix the path; it is relative to store-listing/.'});
        if (layer.text) {
          const {unknown} = fillWords(layer.text, cardWords({...card, ...words}, i, cards.length, config.app));
          for (const name of unknown)
            error('gallery.json', `layer text uses {${name}}, which card "${card.feature}" (${kind}) doesn't have`, {path: `${where}.text`,
              fix: `Add "${name}" to {"${card.feature}": {…}} in ${defaultLocale}/copy.json, or use one of {title}, {body}, {tagline}, {feature}, {number}, {cards}, {app}.`});
        }
      }
      // A card meant to have no headline says so with "title": "" (README art under its own section heading, say).
      if (devices.length && !card.identity && !(words && 'title' in words) && profiles[kind].frame !== 'none')
        warn(`${defaultLocale}/copy.json`, `card "${card.feature}" (${kind}) has no headline`, {fix: `Add {"${card.feature}": {"title": "…", "body": "…"}}, or "title": "" when the card has none on purpose.`});
    });
  }
  for (const problem of outputProblems({listing, repo: path.dirname(listing), config, profiles, galleries: resolvedGalleries, defaultLocale, locales})) error(problem.file, problem.message, {path: problem.path});
  // Starter placeholders: init writes these so the first export renders; they must never ship.
  function placeholders(copy: Copy, file: string) {
    for (const [key, entry] of Object.entries(copy)) for (const [field, value] of Object.entries(entry || {}))
      if (typeof value === 'string' && PLACEHOLDER.test(value)) warn(file, `is still the starter placeholder`, {path: `${key}.${field}`, code: 'placeholder',
        fix: field === 'title' ? 'Write a benefit headline for this screen: what it does for the person, in a few words.' : 'Write one short line that backs the headline up.'});
  }
  placeholders(defaultCopy, `${defaultLocale}/copy.json`);
  for (const key of Object.keys(defaultCopy)) if (!used.has(key)) warn(`${defaultLocale}/copy.json`, `"${key}" isn't used by any card`, {path: key, fix: 'Remove it, or fix the card\'s feature name.'});

  for (const locale of locales) {
    if (locale !== defaultLocale) {
      const missingRaws = borrowed.get(locale)?.filter(raw => sizes.get(`${defaultLocale}/raw/${raw}`)) ?? [];
      if (missingRaws.length) warn(`${locale}/raw`, `Missing ${count(missingRaws.length, 'capture')}. These use ${defaultLocale} images: ${missingRaws.slice(0, 6).join(', ')}${missingRaws.length > 6 ? ', …' : ''}`,
        {code: 'borrowed', locale, missingCaptures: missingRaws, fix: `Add the localized images under ${locale}/raw/ with the same filenames.`});
      const file = `${locale}/copy.json`;
      if (!fs.existsSync(path.join(listing, file))) warn(file, 'is missing; this language shows the default words', {fix: `Run \`npx screenshot-studio locales --init ${locale}\`.`});
      else {
        // Words still to translate: every field the default language fills in, empty here.
        const copy = load<Copy>(file, 'copy') || {};
        placeholders(copy, file);
        const missing = requiredCopyFields(resolvedGalleries, profiles, defaultCopy, locale, defaultLocale)
          .filter(({key, field}) => !copy[key]?.[field]?.trim()).map(({key, field}) => `${key}.${field}`);
        if (missing.length) warn(file, `${count(missing.length, 'field')} not translated yet; those cards show ${defaultLocale} words: ${missing.slice(0, 6).join(', ')}${missing.length > 6 ? ', …' : ''}`,
          {code: 'untranslated', fix: `Translate each empty field from ${defaultLocale}/copy.json, keeping its *highlight* and line breaks.`});
      }
    }
    const words = load<Listing | null>(`${locale}/listing.json`, 'listing', null);
    for (const [field, value] of Object.entries(words || {}))
      if (typeof value === 'string' && PLACEHOLDER.test(value)) warn(`${locale}/listing.json`, `is still the starter placeholder`, {path: field, code: 'placeholder', fix: 'Write the store text.'});
    for (const problem of words ? listingProblems(words, store) : [])
      error(`${locale}/listing.json`, problem.message, {code: 'listing-limit', path: problem.field, fix: `Shorten it in listing.json to fit ${store}'s limit.`});
  }
  return {ok: !issues.some(issue => issue.level === 'error'), issues, counted};
}

export function formatIssues(result: CheckResult): string {
  const {counted, issues} = result;
  const lines = issues.map(issue => `${issue.level === 'error' ? '✗' : '!'} ${issue.file}${issue.path ? ` ${issue.path}` : ''}: ${issue.message}${issue.fix ? `\n    → ${issue.fix}` : ''}`);
  const errors = issues.filter(i => i.level === 'error').length, warnings = issues.length - errors;
  lines.push(`${lines.length ? '\n' : ''}${count(counted.galleries, 'gallery', 'galleries')}, ${count(counted.cards, 'card')}, ${count(counted.captures, 'capture')}, ${count(counted.locales, 'language')}: ` +
    (issues.length ? `${count(errors, 'error')}, ${count(warnings, 'warning')}` : 'all good'));
  return lines.join('\n');
}

/** `check [--json]` */
export async function run(argv: string[]): Promise<number> {
  const {parseCli} = await import('./cli-args');
  const {values} = parseCli(argv, {json: {type: 'boolean'}}, {usage: usage('check')});
  const result = checkListing();
  console.log(values.json ? JSON.stringify(result, null, 2) : formatIssues(result));
  return result.ok ? 0 : 1;
}
