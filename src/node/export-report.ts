import path from 'node:path';
import type {ExportResult} from './export';
import {atomicJson, readJson} from './project';

/** What a partial export rendered: these languages (all when unset), this gallery, this card. */
interface ExportScope { locales?: string[]; gallery?: string; card?: number }

/**
 * The report after a partial export: the new run's cards, warnings and language tallies, plus everything from the
 * previous report that the run didn't render again. Warnings are kept by the language and card they start with
 * ("de-DE/phone/phone-02-log.jpg: …", "de-DE/phone: …"); one that names neither is the new run's to give.
 */
export function mergeReport(previous: ExportResult, latest: ExportResult, scope: ExportScope): ExportResult {
  const language = (locale: string) => !scope.locales?.length || scope.locales.includes(locale);
  const covered = (locale: string, kind?: string, index?: number) => language(locale)
    && (!scope.gallery || kind === undefined || kind === scope.gallery)
    && (scope.card === undefined || index === undefined || index === scope.card);
  const cards = (previous.cards || []).filter(card => !covered(card.locale, card.kind, card.index));
  const byFile = new Map((previous.cards || []).map(card => [card.file, card]));
  const warnings = (previous.warnings || []).filter(warning => {
    const where = warning.match(/^([a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*)\/([^:\s]+)[:\s]/);
    if (!where) return false;
    const card = byFile.get(`${where[1]}/${where[2]}`);
    if (card) return !covered(card.locale, card.kind, card.index);
    const [kind, ...rest] = where[2].split('/');
    // listing.json is checked on every run of its language; stale images only on a run of the whole language;
    // a gallery's seams on any run of that gallery but a single card's.
    if (kind.includes('.')) return !language(where[1]);
    if (rest.length) return !(language(where[1]) && !scope.gallery && scope.card === undefined);
    return !covered(where[1], kind, scope.card === undefined ? undefined : -1);
  });
  // A language's tally counts all its cards: a run of one gallery or card keeps the previous count.
  const whole = !scope.gallery && scope.card === undefined;
  const fresh = new Map(latest.locales.map(tally => [tally.locale, tally]));
  const old = new Map((previous.locales || []).map(tally => [tally.locale, tally]));
  const locales = [...new Set([...old.keys(), ...fresh.keys()])].map(locale => (whole || !old.has(locale) ? fresh.get(locale) : old.get(locale)) || old.get(locale)!);
  return {...latest, cards: [...cards, ...latest.cards], warnings: [...warnings, ...latest.warnings], locales};
}

interface SavedReport extends ExportResult {
  finishedAt: string;
  options: ExportScope & {strict: boolean};
  partial?: boolean;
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
  atomicJson(file, {...attempt, ...inventory, partial});
}
