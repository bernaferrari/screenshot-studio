// Everything one card needs before anything is drawn: the listing's files, the card with its words in this
// language, and the app's theme.
import {cardsFor, devicesFor, withCopy, withoutMeta} from '../core/gallery';
import type {Card, CardReport, Copy, Galleries, Profile, Profiles, StudioConfig, Theme} from '../core/types';

export async function json<T>(file: string): Promise<T>;
export async function json<T>(file: string, optional: true): Promise<T | null>;
export async function json<T>(file: string, optional = false): Promise<T | null> {
  for (const delay of [50, 150, 0]) {
    const response = await fetch(file);
    if (!response.ok) {
      if (optional) return null;
      throw new Error(`Cannot load ${file}`);
    }
    try { return withoutMeta(await response.json()); }
    catch (error) {
      // An external editor may have truncated the file just before this preview loaded.
      if (!delay || !(error instanceof SyntaxError)) throw error;
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  throw new Error(`Cannot read JSON from ${file}`);
}

export interface Loaded {
  config: StudioConfig;
  profiles: Profiles;
  locale: string;
  defaultLocale: string;
  kind: string;
  profile: Profile;
  /** Every card of the gallery, with its words. */
  slides: Card[];
  index: number;
  slide: Card;
  /** What fell back to the default language, for the editor and the exporter. */
  report: CardReport;
  theme: Theme;
}

/** The card a preview.html address asks for: ?locale=de-DE&kind=phone&slide=0. */
export async function loadCard(q: URLSearchParams): Promise<Loaded> {
  const config = await json<StudioConfig>('../studio.json');
  const defaultLocale = config.defaultLocale || 'en-US';
  const locale = q.get('locale') || defaultLocale;
  const [galleries, profiles, copy, defaultCopy] = await Promise.all([json<Galleries>('../gallery.json'), json<Profiles>('../profiles.json'),
    json<Copy>(`../${locale}/copy.json`, true), json<Copy>(`../${defaultLocale}/copy.json`, true)]);
  const kind = q.get('kind') || Object.keys(galleries)[0];
  const profile = profiles[kind];
  if (!profile) throw new Error(`No profile for ${kind}`);
  const fallback = locale === defaultLocale ? {} : defaultCopy || {};
  const cards = cardsFor(galleries, kind);
  const index = Math.max(0, Math.min(cards.length - 1, Number(q.get('slide') || 0)));
  const {card: slide, missing} = withCopy(cards[index], kind, copy || {}, fallback);
  // The app's theme sits beside the studio folder and loads at runtime (the build keeps it external). A theme may be
  // CSS alone, without a theme.ts (the server answers ../theme.js with it, stripped of its types).
  const look = q.get('look');
  const folder = look && /^[a-z0-9-]+$/.test(look) ? `/__studio_themes/${look}` : '..';
  if (folder !== '..') {
    // A custom theme may use a different layout vocabulary. Supply a standard layout for comparisons only.
    if (!/\b(big|hang|duo)\b/.test(slide.layout || '')) {
      const devices = devicesFor(slide);
      slide.layout = `${slide.layout || ''} ${devices.length > 1 ? 'duo' : 'big'}`.trim();
      if (devices.length > 1) slide.devices = devices.map((device, i) => ({...device, role: i ? 'secondary' : 'primary'}));
    }
    const sheet = document.querySelector<HTMLLinkElement>('link[href="../theme.css"]')!;
    await new Promise<void>((resolve, reject) => {
      sheet.onload = () => resolve();
      sheet.onerror = () => reject(new Error(`Cannot preview theme ${look}`));
      sheet.href = folder + '/theme.css';
    });
  }
  const script = folder + '/theme.js';
  const theme: Theme = (await fetch(script, {method: 'HEAD'})).ok ? (await import(/* @vite-ignore */ script)).default || {} : {};
  return {
    config, profiles, locale, defaultLocale, kind, profile, index, slide, theme,
    slides: cards.map(card => withCopy(card, kind, copy || {}, fallback).card),
    report: {locale, missingCopy: copy ? missing : ['copy.json'], fallbackCaptures: [], movedCallouts: [], fixedCallouts: [], fit: 1},
  };
}
