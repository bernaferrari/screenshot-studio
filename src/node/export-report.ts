import path from 'node:path';
import type {ExportResult, LocaleTally} from './export';
import {atomicJson, readJson} from './project';

/** What a partial export rendered: these languages (all when unset), this gallery, this card. */
interface ExportScope { locales?: string[]; gallery?: string; card?: number }

export function tallyCards(locale: string, cards: ExportResult['cards']): LocaleTally {
  const tally: LocaleTally = {locale, cards: 0, untranslated: 0, borrowedCaptures: 0, movedCallouts: 0, fixedCallouts: 0, shrunk: 0};
  for (const card of cards) {
    const codes = new Set(card.diagnostics.map(issue => issue.code));
    tally.cards++;
    if (codes.has('untranslated')) tally.untranslated++;
    if (codes.has('borrowed')) tally.borrowedCaptures++;
    if (codes.has('fixed')) tally.fixedCallouts++;
    if (codes.has('shrunk')) tally.shrunk++;
    tally.movedCallouts += card.movedCallouts;
  }
  return tally;
}

/** Replace the inventory entries covered by this run, retaining untouched cards and diagnostics. */
export function mergeReport(previous: ExportResult, latest: ExportResult, scope: ExportScope): ExportResult {
  const language = (locale: string) => !scope.locales?.length || scope.locales.includes(locale);
  const covered = (card: ExportResult['cards'][number]) => language(card.locale)
    && (!scope.gallery || scope.gallery === card.kind) && (scope.card === undefined || scope.card === card.index);
  const cards = [...previous.cards.filter(card => !covered(card)), ...latest.cards];
  const retained = previous.diagnostics.filter(issue => {
    if (!issue.locale) return false;
    if (!language(issue.locale)) return true;
    if (issue.code === 'obsolete') return !!scope.gallery || scope.card !== undefined;
    if (issue.code === 'listing') return false;
    if (scope.gallery && scope.gallery !== issue.kind) return true;
    return scope.card !== undefined && (issue.code === 'seam' || scope.card !== issue.index);
  });
  const diagnostics = [...retained, ...latest.diagnostics];
  const locales = [...new Set([...previous.locales, ...latest.locales].map(t => t.locale))]
    .map(locale => tallyCards(locale, cards.filter(card => card.locale === locale)));
  return {...latest, cards, diagnostics, warnings: diagnostics.map(issue => issue.message), locales};
}

export interface SavedReport extends ExportResult {
  finishedAt: string;
  options: ExportScope & {strict: boolean};
  partial: boolean;
  lastRun: {cards: number; locales: string[]};
  lastAttempt?: Omit<SavedReport, 'lastAttempt'>;
}

/** A report is generated data. Ignore an incomplete inventory and rebuild it on the next export. */
export function readReport(listing: string): SavedReport | null {
  const report = readJson<SavedReport | null>(path.join(listing, 'export-report.json'), null);
  return report?.lastRun && Array.isArray(report.diagnostics) && Array.isArray(report.locales) &&
    Array.isArray(report.cards) && report.cards.every(card => Array.isArray(card.diagnostics)) ? report : null;
}

/** Keep the last successful inventory and record failed attempts separately. */
export function saveReport(listing: string, result: ExportResult, options: SavedReport['options']): void {
  const file = path.join(listing, 'export-report.json');
  const partial = !!(options.locales?.length || options.gallery || options.card !== undefined);
  const previous = partial || !result.ok ? readReport(listing) : null;
  const attempt = {...result, finishedAt: new Date().toISOString(), options, partial,
    lastRun: {cards: result.cards.length, locales: result.locales.map(t => t.locale)}};
  if (!result.ok && previous?.ok) {
    atomicJson(file, {...previous, lastAttempt: attempt});
    return;
  }
  const inventory = result.ok && previous?.ok ? mergeReport(previous, result, options) : result;
  atomicJson(file, {...attempt, ...inventory});
}
