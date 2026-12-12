/** Validate every generated listing path before rendering or writing any images. */
import fs from 'node:fs';
import path from 'node:path';
import {cardsFor, outputFile} from '../core/gallery';
import type {StudioConfig, Profile} from '../core/types';
import type {ListingFiles} from './project';
import {OUTPUT_RECORD} from './export-ownership';
import {inside} from './workspace/store';

export function sheetFile(config: StudioConfig, kind: string, profile: Profile, count: number): string | null {
  if (count < 2 || profile.defaultLocaleOnly || config.contactSheets?.[kind] === false) return null;
  return config.contactSheets?.[kind] || `contact-${kind}.jpg`;
}

export function sheetFormat(file: string): 'png' | 'jpeg' | undefined {
  const extension = path.extname(file).toLowerCase();
  if (extension === '.png') return 'png';
  if (extension === '.jpg' || extension === '.jpeg') return 'jpeg';
}

/** Resolve existing symlinks even when the output directory has not been created yet. */
function physical(file: string): string {
  let parent = file;
  for (;;) {
    try { fs.lstatSync(parent); break; }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT' && (error as NodeJS.ErrnoException).code !== 'ENOTDIR') throw error;
      parent = path.dirname(parent);
    }
  }
  return path.join(fs.realpathSync(parent), path.relative(parent, file));
}

/** Keep Fastlane destinations separate from app sources. */
export function fastlaneFolder(files: ListingFiles, base: string, language: string, screenshots?: string): string {
  if (!language || /[\\/]/.test(language) || language === '.' || language === '..')
    throw new Error(`Invalid fastlane language "${language}". Use a single folder name in fastlane.locales.`);
  const parent = path.join(files.repo, base);
  const metadata = path.join(parent, language);
  const folder = screenshots ? path.join(metadata, screenshots) : metadata;
  const root = physical(parent), locale = physical(metadata), destination = physical(folder);
  if (!inside(root, locale) || root === locale || inside(fs.realpathSync(files.listing), destination) ||
      (screenshots && (path.isAbsolute(screenshots) || !inside(metadata, folder) || !inside(locale, destination) || locale === destination))) {
    throw new Error(`Unsafe fastlane destination ${folder}. Keep each screenshot folder under its language folder and outside ${files.listing}.`);
  }
  return folder;
}

type OutputOwner = {file: string; path?: string};

export function outputProblems(files: ListingFiles): (OutputOwner & {message: string})[] {
  const problems: (OutputOwner & {message: string})[] = [];
  for (const [index, strip] of (files.config.readmeStrips || []).entries()) {
    const owner = {file: 'studio.json', path: `readmeStrips[${index}]`};
    if (!files.profiles[strip.kind] || !files.galleries[strip.kind]) {
      problems.push({...owner, message: `README strip names an unknown gallery "${strip.kind}". Choose a gallery from gallery.json.`});
      continue;
    }
    const count = cardsFor(files.galleries, strip.kind).length;
    if (!strip.cards.length) problems.push({...owner, message: 'README strip needs at least one card index.'});
    strip.cards.forEach((card, index) => {
      if (!Number.isInteger(card) || card < 0 || card >= count)
        problems.push({...owner, path: `${owner.path}.cards[${index}]`, message: `Card index ${card} is outside "${strip.kind}", which has ${count} cards. Use a zero-based index from that gallery.`});
    });
  }
  for (const locale of files.locales) {
    const root = path.resolve(files.listing, locale), destinations = new Map<string, OutputOwner>();
    let physicalRoot: string;
    try { physicalRoot = physical(root); }
    catch { problems.push({file: 'studio.json', message: `Cannot resolve output folder ${locale}. Repair its symbolic links or choose another locale folder.`}); continue; }
    const add = (file: string, owner: OutputOwner) => {
      const destination = path.resolve(root, file);
      let canonical: string;
      try { canonical = physical(destination); }
      catch { problems.push({...owner, message: `Cannot resolve output ${file}. Repair its symbolic links or choose another output path.`}); return; }
      const relative = path.relative(root, destination);
      if (path.isAbsolute(file) || !inside(root, destination) || destination === root ||
          !inside(files.listing, root) || !inside(fs.realpathSync(files.listing), physicalRoot) ||
          !inside(physicalRoot, canonical) || path.relative(physicalRoot, canonical).split(path.sep)[0] === 'raw' ||
          relative.split(path.sep)[0] === 'raw' || ['copy.json', 'listing.json', OUTPUT_RECORD].includes(relative)) {
        problems.push({...owner, message: `Output ${file} must stay inside ${locale}/ and outside its source files. Choose another output path.`});
        return;
      }
      const previous = destinations.get(canonical);
      if (previous) problems.push({...owner, message: `Output ${file} is also written by ${previous.file}${previous.path ? ` ${previous.path}` : ''}. Give each output a unique path.`});
      else destinations.set(canonical, owner);
    };
    const addSheet = (file: string, owner: OutputOwner) => {
      if (sheetFormat(file)) add(file, owner);
      else problems.push({...owner, message: `Use a .png, .jpg or .jpeg filename for ${file}.`});
    };
    if (files.config.writeAssets !== false) add('assets.json', {file: `${locale}/assets.json`});
    for (const kind of Object.keys(files.galleries)) {
      const profile = files.profiles[kind];
      if (!profile || (locale !== files.defaultLocale && profile.defaultLocaleOnly)) continue;
      const cards = cardsFor(files.galleries, kind);
      cards.forEach((card, i) => add(outputFile(kind, card, i), {file: 'gallery.json', path: `${kind}[${i}]`}));
      const sheet = sheetFile(files.config, kind, profile, cards.length);
      if (sheet) addSheet(sheet, {file: 'studio.json', path: `contactSheets.${kind}`});
    }
    if (locale === files.defaultLocale) for (const [index, strip] of (files.config.readmeStrips || []).entries())
      addSheet(strip.file, {file: 'studio.json', path: `readmeStrips[${index}].file`});
  }
  return problems;
}
