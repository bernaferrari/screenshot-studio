import fs from 'node:fs';
import path from 'node:path';
import type {Listing} from '../core/types';
import {listingText, storeFor} from '../core/stores';
import {fastlaneFolder} from './outputs';
import {cardsFor, withCopy} from '../core/gallery';
import {PLACEHOLDER} from './check';
import {readCopy, readJson, type ListingFiles} from './project';
import {imageDigest, type ExportFiles} from './export-ownership';
import type {ExportOptions} from './export';

function fields(ios: boolean) {
  return ios
    ? {title: 'name', subtitle: 'subtitle', promotionalText: 'promotional_text', keywords: 'keywords', description: 'description', whatsNew: 'release_notes'}
    : {title: 'title', shortDescription: 'short_description', fullDescription: 'full_description'};
}

export function importMetadata(app: string, locale: string, ios: boolean): Listing {
  const folder = path.join(app, ios ? 'fastlane/metadata' : 'fastlane/metadata/android', locale);
  const words: Listing = {};
  for (const [key, name] of Object.entries(fields(ios))) {
    const file = path.join(folder, name + '.txt');
    if (fs.statSync(file, {throwIfNoEntry: false})?.isFile()) words[key] = fs.readFileSync(file, 'utf8').trimEnd();
  }
  return words;
}

export function stageMetadata(files: ListingFiles, lane: Fastlane, words: Listing) {
  const store = storeFor(files.config, files.profiles);
  for (const [key, name] of Object.entries(fields(store === 'App Store'))) {
    const value = listingText(words, store, key);
    if (value && PLACEHOLDER.test(value))
      throw new Error(`Fastlane export stopped. Replace the starter placeholder in listing.json (${key}).`);
    if (value?.trim()) lane.write(path.join(lane.text, name + '.txt'), value.trimEnd() + '\n');
  }
}

type Destination = {dir: string; prefix: string};

/** Only manage files in the selected destinations. Never use a saved path as a deletion target. */
class Fastlane {
  readonly shots = new Map<string, Destination>();
  private readonly record: string;
  private readonly hashes: Map<string, string>;
  private readonly written = new Set<string>();

  constructor(readonly text: string, private files: ListingFiles, locale: string, private outputs: ExportFiles) {
    this.record = path.join(files.listing, locale, '.studio-fastlane.json');
    this.hashes = new Map(Object.entries(readJson<Record<string, string>>(this.record, {})));
  }

  private key(file: string) { return path.relative(this.files.repo, file).split(path.sep).join('/'); }

  write(file: string, data: Buffer | string) {
    const key = this.key(file);
    const digest = imageDigest(Buffer.from(data));
    const old = fs.lstatSync(file, {throwIfNoEntry: false});
    if (old) {
      if (!old.isFile()) throw new Error(`Cannot replace ${file}. Choose a regular file for this output.`);
      const bytes = fs.readFileSync(file);
      const hash = imageDigest(bytes);
      this.outputs.expect(file, hash);
      if (hash === digest && !this.hashes.has(key) && typeof data !== 'string') {
        // Identical input bytes do not prove we created the original image.
        this.written.add(file);
        return;
      }
      if (hash !== this.hashes.get(key) && hash !== digest &&
          !(typeof data === 'string' && bytes.toString().trimEnd() === data.trimEnd()))
        throw new Error(`Fastlane file ${key} is new to the studio or was edited. Back it up and move it outside the destination before exporting, or choose another destination.`);
    } else this.outputs.expect(file, null);
    this.outputs.write(file, data);
    this.hashes.set(key, digest);
    this.written.add(file);
  }

  finish(destinations: Destination[], warn: (file: string) => void) {
    for (const {dir, prefix} of destinations) {
      if (!fs.existsSync(dir)) continue;
      for (const name of fs.readdirSync(dir)) {
        if (prefix ? !name.startsWith(prefix) || !/^[1-9]\d*\.png$/.test(name.slice(prefix.length)) : !/\.(jpe?g|png|webp)$/i.test(name)) continue;
        const file = path.join(dir, name);
        if (this.written.has(file)) continue;
        const key = this.key(file);
        const digest = this.hashes.get(key);
        if (digest && fs.lstatSync(file).isFile() && digest === imageDigest(fs.readFileSync(file))) {
          this.outputs.expect(file, digest);
          this.outputs.retire(file);
          this.hashes.delete(key);
        } else warn(key);
      }
    }
    if (this.written.size) this.outputs.write(this.record, JSON.stringify(Object.fromEntries(this.hashes), null, 2) + '\n');
  }
}

// fastlane: Google Play defaults to fastlane/metadata/android/<locale>/images/phoneScreenshots; App Store defaults to
// fastlane/metadata/<locale>/ for text and fastlane/screenshots/<locale>/ for screenshots (prefixed by gallery).
export function fastlaneDestinations(files: ListingFiles, languages: string[], options: ExportOptions, outputs: ExportFiles) {
  const result = new Map<string, Fastlane>();
  if (!options.fastlane || options.card !== undefined || options.gallery === 'strips') return result;
  const {config, profiles, defaultLocale} = files;
  const ios = storeFor(config, profiles) === 'App Store';
  const defaults: Record<string, string> = ios
    ? Object.fromEntries(Object.keys(profiles).filter(k => profiles[k].platform === 'ios' && !profiles[k].defaultLocaleOnly).map(k => [k, '']))
    : {phone: 'images/phoneScreenshots'};
  const {dir = ios ? 'fastlane/metadata' : 'fastlane/metadata/android', screenshots = defaults,
    screenshotLocales = [defaultLocale], locales = {}} = config.fastlane ?? {};
  for (const locale of languages) {
    const language = locales[locale] ?? locale;
    const text = fastlaneFolder(files, dir, language);
    const lane = new Fastlane(text, files, locale, outputs);
    result.set(locale, lane);
    const {shots} = lane;
    if (!(screenshotLocales === 'all' || screenshotLocales.includes(locale))) continue;
    for (const [kind, target] of Object.entries(screenshots)) {
      if (!Object.hasOwn(files.galleries, kind) || (options.gallery && options.gallery !== kind)) continue;
      if (target) shots.set(kind, {dir: fastlaneFolder(files, dir, language, target), prefix: ''});
      else if (ios) {
        if (/[\\/]/.test(kind)) throw new Error(`Invalid fastlane filename prefix "${kind}". Remove slashes from the gallery name.`);
        shots.set(kind, {dir: fastlaneFolder(files, 'fastlane/screenshots', language), prefix: `${kind}-`});
      }
    }
  }
  // Scope the check to words that actually reach a Fastlane image, including inherited and fallback copy.
  const fallback = readCopy(files.listing, defaultLocale);
  for (const [locale, lane] of result) {
    const copy = readCopy(files.listing, locale);
    for (const kind of lane.shots.keys()) {
      if (profiles[kind].defaultLocaleOnly && locale !== defaultLocale) continue;
      for (const slide of cardsFor(files.galleries, kind)) {
        const {card} = withCopy(slide, kind, copy, fallback);
        for (const [key, value] of Object.entries(card)) {
          if (typeof value === 'string' && PLACEHOLDER.test(value))
            throw new Error(`Fastlane export stopped. Replace the starter placeholder in ${locale} ${kind}/${slide.feature} (${key}). Check copy.json and its fallback.`);
        }
      }
    }
  }
  return result;
}
