/** Finding and reading an app's store-listing folder: the one place every command loads it from. */
import fs from 'node:fs';
import {AsyncLocalStorage} from 'node:async_hooks';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import type {Copy, Galleries, Profiles, StudioConfig} from '../core/types';
import {withoutMeta} from '../core/gallery';

/** Read a studio file (without its "$schema"), or `fallback` when it doesn't exist. Invalid JSON always throws. */
export function readJson<T>(file: string, fallback?: T): T {
  let text: string;
  try { text = fs.readFileSync(file, 'utf8'); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT' && fallback !== undefined) return fallback;
    throw error;
  }
  try { return withoutMeta(JSON.parse(text) as T); }
  catch (error) { throw new Error(`${file} is not valid JSON: ${(error as Error).message}`); }
}

export function writeJson(file: string, value: unknown): void {
  fs.mkdirSync(path.dirname(file), {recursive: true});
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
}

export function atomicJson(file: string, value: unknown): void {
  const temp = file + '.' + randomUUID() + '.tmp';
  try {
    fs.writeFileSync(temp, JSON.stringify(value, null, 2) + '\n');
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, {force: true});
  }
}

export interface ListingFiles {
  /** The store-listing folder. */
  listing: string;
  /** The repository it belongs to. */
  repo: string;
  config: StudioConfig;
  profiles: Profiles;
  galleries: Galleries;
  defaultLocale: string;
  locales: string[];
}

/** Load studio.json, profiles.json and gallery.json, with errors that say which file to fix. */
export function loadListing(listing: string): ListingFiles {
  if (!fs.existsSync(path.join(listing, 'studio.json'))) throw new Error(`No studio.json in ${listing}. Run \`npx screenshot-studio init\` in the app first.`);
  const config = readJson<StudioConfig>(path.join(listing, 'studio.json'));
  const profiles = readJson<Profiles>(path.join(listing, 'profiles.json'));
  const galleries = readJson<Galleries>(path.join(listing, 'gallery.json'));
  for (const kind of Object.keys(galleries)) if (!profiles[kind]) throw new Error(`gallery.json has a "${kind}" gallery but profiles.json has no "${kind}" profile.`);
  const defaultLocale = config.defaultLocale || 'en-US';
  return {listing, repo: path.dirname(listing), config, profiles, galleries, defaultLocale, locales: config.locales || [defaultLocale]};
}

export const readCopy = (listing: string, locale: string): Copy => readJson<Copy>(path.join(listing, locale, 'copy.json'), {});

/** A listing's theme script, theme.ts; null for a theme of CSS alone. */
export function themeScript(listing: string): string | null {
  const file = path.join(listing, 'theme.ts');
  return fs.existsSync(file) ? file : null;
}

/** Files the studio used to read under a JavaScript name, by their TypeScript name now. */
const RENAMED: Record<string, string> = {'theme.js': 'theme.ts', 'capture.tour.mjs': 'capture.tour.ts', 'capture.tour.mts': 'capture.tour.ts'};

/** The old-named files in a listing, each with what to rename it to. The studio doesn't read them. */
export function oldNames(listing: string): {file: string; rename: string; fix: string}[] {
  return Object.entries(RENAMED).filter(([file]) => fs.existsSync(path.join(listing, file))).map(([file, rename]) => ({
    file, rename, fix: `Rename store-listing/${file} to ${rename}: plain JavaScript is valid TypeScript, and \`satisfies ${file.startsWith('theme') ? 'Theme' : 'Tour'}\` checks it.`,
  }));
}

/** The studio's own files (renderer, editor, schemas, capture): the folder this bundle runs from. */
export const STUDIO_DIR = __dirname;

/**
 * The store-listing folder for a command: an explicit path (an app folder or its store-listing), else the nearest
 * store-listing/ at or above the working directory.
 */
export function findListing(explicit: string | undefined = selectedListing.getStore(), from = process.cwd()): string | null {
  const resolve = (dir: string) => {
    if (fs.existsSync(path.join(dir, 'studio.json'))) return dir;
    if (fs.existsSync(path.join(dir, 'store-listing', 'studio.json'))) return path.join(dir, 'store-listing');
    return null;
  };
  if (explicit) return resolve(path.resolve(explicit));
  for (let dir = path.resolve(from); ; dir = path.dirname(dir)) {
    const found = resolve(dir);
    if (found) return found;
    if (path.dirname(dir) === dir) return null;
  }
}

/** The app the command line chose with --listing; every lookup without its own path finds it. */
const selectedListing = new AsyncLocalStorage<string | undefined>();
/** Set the listing for a single command and its asynchronous work. */
export function withListing<T>(target: string | undefined, run: () => T): T {
  if (target && !findListing(target)) throw new Error(`No store-listing/studio.json in ${path.resolve(target)}. Point --listing at an app set up with \`npx screenshot-studio init\`.`);
  return selectedListing.run(target && path.resolve(target), run);
}

/** findListing, or an error that says how to get one. */
export function requireListing(explicit: string | undefined = selectedListing.getStore()): string {
  const found = findListing(explicit);
  if (found) return found;
  throw new Error(explicit
    ? `No store-listing/studio.json in ${path.resolve(explicit)}.`
    : 'No store-listing/studio.json here or in any folder above. Run this in your app, or set it up with `npx screenshot-studio init`.');
}
