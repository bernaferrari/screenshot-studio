/**
 * The review queue: everything in a listing that needs fixing, in one list. It joins the fast file check
 * (checkListing) with what the last export noticed: per-card notes, warnings and
 * error in export-report.json. Each issue says which card it concerns when that can be known, so the editor can link
 * to it.
 */
import path from 'node:path';
import type {Galleries} from '../../core/types';
import {LOCALE, cardsFor} from '../../core/gallery';
import {checkListing} from '../check';
import type {CheckResult} from '../check';
import {readReport, type SavedReport} from '../export-report';
import {readJson} from '../project';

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
  missingCaptures?: string[];
}

export interface Review {
  checkedAt: string;
  check: Pick<CheckResult, 'ok' | 'counted'>;
  lastExport: {finishedAt: string; ok: boolean; error?: string; cards: number; locales: string[]; options?: SavedReport['options']} | null;
  issues: ReviewIssue[];
}

/** Everything to fix in the listing at `listing` (a store-listing folder). */
export function reviewListing(listing: string): Review {
  listing = path.resolve(listing);
  const check = checkListing(listing);
  const issues: ReviewIssue[] = [];
  let galleries: Galleries = {};
  let report: SavedReport | null = null;
  try { galleries = readJson<Galleries>(path.join(listing, 'gallery.json')); } catch { /* reported by check */ }
  try { report = readReport(listing); } catch { /* a broken report must not hide file checks */ }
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
    const at = issue.file === 'gallery.json' && issue.path?.match(/^(.+?)\[(\d+)\]/);
    if (at) concerns = card(at[1], Number(at[2]));
    const named = issue.message.match(/card "([^"]+)" \(([^)]+)\)/);
    if (!concerns && named) concerns = byFeature(named[2], named[1]);
    const folder = issue.file.split('/')[0];
    const locale = issue.locale ?? (LOCALE.test(folder) ? folder : undefined);
    issues.push({id: `check-${n}`, source: 'check', level: issue.level, file: issue.file, ...(issue.path ? {path: issue.path} : {}),
      message: issue.message, ...(issue.missingCaptures && {missingCaptures: issue.missingCaptures}), ...(issue.fix ? {fix: issue.fix} : {}), ...(concerns ? {card: concerns} : {}), ...(locale ? {locale} : {})});
  });

  const attempt = report?.lastAttempt ?? report;
  const runs = report?.lastAttempt ? [report, report.lastAttempt] : report ? [report] : [];
  const inventory = runs.flatMap(run => run.cards);
  const features = new Map(inventory.map(entry => [entry.file, entry.feature]));
  const diagnostics = [...inventory.flatMap(entry => entry.diagnostics), ...runs.flatMap(run => run.diagnostics)];
  if (attempt?.error) issues.push({id: 'export-error', source: 'export', level: 'error', file: '', message: attempt.error,
    fix: 'Fix the reported problem and export again.'});
  const seen = new Set<string>();
  for (const issue of diagnostics) {
    const key = JSON.stringify([issue.code, issue.file, issue.kind, issue.index, issue.message]);
    if (seen.has(key)) continue;
    seen.add(key);
    let concerns = issue.kind && issue.index !== undefined ? card(issue.kind, issue.index) : undefined;
    // A gallery may have been reordered since export. Only follow an unambiguous feature.
    const feature = features.get(issue.file);
    if (feature && issue.kind && concerns?.feature !== feature)
      concerns = cards(issue.kind).filter(entry => entry.feature === feature).length === 1 ? byFeature(issue.kind, feature) : undefined;
    issues.push({id: `export-${key}`, source: 'export', level: issue.level, message: issue.message,
      file: issue.file, path: issue.path, locale: issue.locale, fix: issue.fix, card: concerns});
  }
  const rank = {error: 0, warning: 1, info: 2};
  issues.sort((a, b) => rank[a.level] - rank[b.level]);
  return {
    checkedAt: new Date().toISOString(),
    check: {ok: check.ok, counted: check.counted},
    lastExport: attempt ? {finishedAt: attempt.finishedAt, ok: attempt.ok,
      ...(attempt.error ? {error: attempt.error} : {}), ...attempt.lastRun, ...(attempt.options ? {options: attempt.options} : {})} : null,
    issues,
  };
}
