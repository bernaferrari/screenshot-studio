/**
 * The review queue: everything in a listing that needs fixing, in one list. It joins the fast file check
 * (checkListing) with what the last export noticed: per-card notes, warnings and
 * error in export-report.json. Each issue says which card it concerns when that can be known, so the editor can link
 * to it.
 */
import fs from 'node:fs';
import path from 'node:path';
import type {Galleries, StudioConfig} from '../../core/types';
import {cardsFor, outputFile} from '../../core/gallery';
import {checkListing} from '../check';
import type {CheckResult} from '../check';
import {legacyNote, legacyWarning, type ExportDiagnostic} from '../export-diagnostics';
import type {ExportedCard} from '../export';
import {readJson} from '../project';

/** export-report.json: the last `export`'s ExportResult (the parts read here), with when and how it ran. */
export interface ExportReport {
  ok: boolean;
  error?: string;
  warnings?: string[];
  cards?: ExportedCard[];
  diagnostics?: ExportDiagnostic[];
  lastRun?: {cards: number; locales: string[]};
  locales?: {locale: string}[];
  lastAttempt?: Omit<ExportReport, 'lastAttempt'>;
  partial?: boolean;
  finishedAt: string;
  options?: {locales?: string[]; gallery?: string; card?: number; strict?: boolean};
}

export interface ReviewIssue {
  /** Stable within one review, for lists. */
  id: string;
  /** `check` reads the files; `export` is what the last render noticed. */
  source: 'check' | 'export';
  level: 'error' | 'warning' | 'info';
  /** Relative to store-listing/; empty when the issue is about the export as a whole. */
  file: string;
  /** Where in the file, as a JSON path. */
  path?: string;
  message: string;
  /** What to do about it. */
  fix?: string;
  /** The card it concerns, when known. */
  card?: {kind: string; index: number; feature: string};
  locale?: string;
}

export interface Review {
  checkedAt: string;
  check: Pick<CheckResult, 'ok' | 'counted'>;
  lastExport: {finishedAt: string; ok: boolean; error?: string; cards: number; locales: string[]; options?: ExportReport['options']} | null;
  issues: ReviewIssue[];
}

interface ManifestCard {file: string; feature: string; slide: number; notes?: string[]}

/** A JSON file the studio writes, or null when it is missing or unreadable. */
function optionalJson<T>(file: string): T | null {
  try { return readJson<T | null>(file, null); } catch { return null; }
}

/** Before lastRun was saved separately, partial reports included the run's selectors. */
function runCounts(report: ExportReport): {cards: number; locales: string[]} {
  if (report.lastRun) return report.lastRun;
  const scope = report.partial ? report.options : undefined;
  const locales = scope?.locales ?? (report.locales || []).map(tally => tally.locale);
  const cards = (report.cards || []).filter(card => !scope ||
    ((!scope.locales?.length || scope.locales.includes(card.locale)) &&
      (!scope.gallery || scope.gallery === card.kind) && (scope.card === undefined || scope.card === card.index)));
  return {cards: cards.length, locales};
}

/** Everything to fix in the listing at `listing` (a store-listing folder). */
export function reviewListing(listing: string): Review {
  listing = path.resolve(listing);
  const check = checkListing(listing);
  const issues: ReviewIssue[] = [];
  const galleries = optionalJson<Galleries>(path.join(listing, 'gallery.json')) || {};
  const config = optionalJson<StudioConfig>(path.join(listing, 'studio.json')) || {};
  const reference = config.defaultLocale || 'en-US';
  const cards = (kind: string) => { try { return galleries[kind] ? cardsFor(galleries, kind) : []; } catch { return []; } };
  const card = (kind: string, index: number): ReviewIssue['card'] => {
    const found = cards(kind)[index];
    return found ? {kind, index, feature: found.feature} : undefined;
  };
  const byFeature = (kind: string, feature: string): ReviewIssue['card'] => {
    const index = cards(kind).findIndex(c => c.feature === feature);
    return index < 0 ? undefined : {kind, index, feature};
  };

  check.issues.forEach((issue, n) => {
    let concerns: ReviewIssue['card'];
    // gallery.json paths start with the card: phone[2].devices[0].raw
    const at = issue.file === 'gallery.json' && issue.path?.match(/^([A-Za-z0-9_-]+)\[(\d+)\]/);
    if (at) concerns = card(at[1], Number(at[2]));
    const named = issue.message.match(/card "([^"]+)" \(([^)]+)\)/);
    if (!concerns && named) concerns = byFeature(named[2], named[1]);
    const locale = issue.file.match(/^([a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*)\//)?.[1];
    issues.push({id: `check-${n}`, source: 'check', level: issue.level, file: issue.file, ...(issue.path ? {path: issue.path} : {}),
      message: issue.message, ...(issue.fix ? {fix: issue.fix} : {}), ...(concerns ? {card: concerns} : {}), ...(locale ? {locale} : {})});
  });

  const report = optionalJson<ExportReport>(path.join(listing, 'export-report.json'));
  const attempt = report?.lastAttempt ?? report;
  const inventory = (report?.cards ?? []).filter(entry => entry.file && entry.kind);
  const diagnostics = inventory.flatMap(entry => entry.diagnostics ?? (entry.notes || []).map(note => legacyNote(note, entry)));
  // Manifest-only projects and old partial inventories may still have cards absent from the report.
  const manifestLocales = report?.diagnostics && report.ok ? [] : config.locales || [reference];
  for (const locale of manifestLocales) {
    const manifest = optionalJson<{galleries?: Record<string, ManifestCard[]>}>(path.join(listing, locale, 'assets.json'));
    for (const [kind, entries] of Object.entries(manifest?.galleries || {})) {
      for (const entry of entries) {
        if (inventory.some(c => c.locale === locale && c.kind === kind && c.index === entry.slide)) continue;
        for (const note of entry.notes || []) diagnostics.push(legacyNote(note, {locale, kind, index: entry.slide, file: `${locale}/${entry.file}`}));
      }
    }
  }
  if (report && attempt) {
    if (attempt.error) issues.push({id: 'export-error', source: 'export', level: 'error', file: '', message: attempt.error,
      fix: 'Fix what it names, then export again (\`npx screenshot-studio export\`).'});
    // Legacy warnings only carried the output path. Use the gallery for old reports lacking a card inventory.
    const warningsFor = (run: ExportReport) => run.diagnostics ?? (run.warnings || []).map(message => {
      const locale = message.split('/')[0];
      const locations = Object.keys(galleries).flatMap(kind => cards(kind).map((entry, index) =>
        ({locale, kind, index, file: `${locale}/${outputFile(kind, entry, index)}`})));
      return legacyWarning(message, locations);
    });
    diagnostics.push(...warningsFor(report));
    if (report.lastAttempt) diagnostics.push(...warningsFor(report.lastAttempt));
  }
  const seen = new Set<string>();
  for (const issue of diagnostics) {
    const key = JSON.stringify([issue.code, issue.file, issue.kind, issue.index, issue.message]);
    if (seen.has(key)) continue;
    seen.add(key);
    const concerns = issue.kind && issue.index !== undefined ? card(issue.kind, issue.index) : undefined;
    issues.push({id: `export-${key}`, source: 'export', level: issue.level, message: issue.message,
      file: issue.file, path: issue.path, locale: issue.locale, fix: issue.fix, card: concerns});
  }
  const rank = {error: 0, warning: 1, info: 2};
  issues.sort((a, b) => rank[a.level] - rank[b.level]);
  return {
    checkedAt: new Date().toISOString(),
    check: {ok: check.ok, counted: check.counted},
    lastExport: attempt ? {finishedAt: attempt.finishedAt || fs.statSync(path.join(listing, 'export-report.json')).mtime.toISOString(), ok: attempt.ok,
      ...(attempt.error ? {error: attempt.error} : {}), ...runCounts(attempt), ...(attempt.options ? {options: attempt.options} : {})} : null,
    issues,
  };
}
