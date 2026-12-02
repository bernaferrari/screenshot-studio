import path from 'node:path';
import {legacyNote, legacyWarning} from './export-diagnostics';
import type {ExportResult, LocaleTally} from './export';
import {atomicJson, readJson} from './project';

/** What a partial export rendered: these languages (all when unset), this gallery, this card. */
interface ExportScope { locales?: string[]; gallery?: string; card?: number }

export function tallyCards(locale: string, cards: ExportResult['cards']): LocaleTally {
  const tally: LocaleTally = {locale, cards: 0, untranslated: 0, borrowedCaptures: 0, movedCallouts: 0, fixedCallouts: 0, shrunk: 0};
  for (const card of cards) {
    const notes = card.diagnostics ?? (card.notes || []).map(note => legacyNote(note, card));
    const codes = new Set(notes.map(issue => issue.code));
    tally.cards++;
    if (codes.has('untranslated')) tally.untranslated++;
    if (codes.has('borrowed')) tally.borrowedCaptures++;
    if (codes.has('fixed')) tally.fixedCallouts++;
    if (codes.has('shrunk')) tally.shrunk++;
    tally.movedCallouts += card.movedCallouts ?? 0;
  }
  return tally;
}

/** Replace the inventory entries covered by this run, retaining untouched cards and diagnostics. */
export function mergeReport(previous: ExportResult, latest: ExportResult, scope: ExportScope): ExportResult {
  const language = (locale: string) => !scope.locales?.length || scope.locales.includes(locale);
  const covered = (card: ExportResult['cards'][number]) => language(card.locale)
    && (!scope.gallery || scope.gallery === card.kind) && (scope.card === undefined || scope.card === card.index);
  const cards = [...previous.cards.filter(card => !covered(card)), ...latest.cards];
  const oldIssues = previous.diagnostics ?? previous.warnings.map(message => legacyWarning(message, previous.cards));
  const retained = oldIssues.filter(issue => {
    if (!issue.locale) return false;
    if (!language(issue.locale)) return true;
    if (issue.code === 'obsolete') return !!scope.gallery || scope.card !== undefined;
    if (issue.code === 'listing') return false;
    if (scope.gallery && scope.gallery !== issue.kind) return true;
    return scope.card !== undefined && (issue.code === 'seam' || scope.card !== issue.index);
  });
  const diagnostics = [...retained, ...(latest.diagnostics ?? latest.warnings.map(message => legacyWarning(message, latest.cards)))];
  const locales = [...new Set([...previous.locales, ...latest.locales].map(t => t.locale))].map(locale => {
    const tally = tallyCards(locale, cards.filter(card => card.locale === locale));
    // Older inventories recorded moved callouts only as a locale total.
    const oldMoved = previous.locales.find(t => t.locale === locale)?.movedCallouts;
    if (oldMoved && previous.cards.some(card => card.locale === locale && !covered(card) && card.movedCallouts === undefined)) {
      const accounted = previous.cards.filter(card => card.locale === locale).reduce((n, card) => n + (card.movedCallouts ?? 0), 0);
      tally.movedCallouts += Math.max(0, oldMoved - accounted);
    }
    return tally;
  });
  return {...latest, cards, diagnostics, warnings: diagnostics.map(issue => issue.message), locales};
}

interface SavedReport extends ExportResult {
  finishedAt: string;
  options: ExportScope & {strict: boolean};
  partial?: boolean;
  lastRun?: {cards: number; locales: string[]};
  lastAttempt?: ExportResult & {finishedAt: string; options: SavedReport['options']};
}

/** Keep the last successful inventory and record failed attempts separately. */
export function saveReport(listing: string, result: ExportResult, options: SavedReport['options']): void {
  const file = path.join(listing, 'export-report.json');
  const previous = readJson<SavedReport | null>(file, null);
  const attempt = {...result, finishedAt: new Date().toISOString(), options};
  if (!result.ok && previous?.ok) {
    atomicJson(file, {...previous, lastAttempt: attempt});
    return;
  }
  const partial = !!(options.locales?.length || options.gallery || options.card !== undefined);
  const inventory = result.ok && partial && previous?.ok ? mergeReport(previous, result, options) : result;
  atomicJson(file, {...attempt, ...inventory, partial, lastRun: {cards: result.cards.length, locales: result.locales.map(t => t.locale)}});
}
