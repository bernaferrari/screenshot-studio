/** Location and meaning of a finding, independent of the displayed message. */
export interface ExportDiagnostic {
  code: 'placeholder' | 'store-limit' | 'contrast' | 'widow' | 'seam' | 'obsolete' | 'listing'
    | 'untranslated' | 'borrowed' | 'fixed' | 'shrunk' | 'legacy';
  level: 'warning' | 'info';
  message: string;
  file: string;
  locale?: string;
  kind?: string;
  index?: number;
  path?: string;
  fix?: string;
}

type CardLocation = {locale: string; kind: string; index: number; file: string};

const noteFixes = {
  untranslated: 'Translate these words in Languages.',
  borrowed: 'Recapture this language.',
  fixed: 'Pick a callout element present in both languages.',
  shrunk: 'Shorten the copy to keep it at full size.',
};

export function cardNote(card: CardLocation, code: keyof typeof noteFixes, message: string): ExportDiagnostic {
  return {locale: card.locale, kind: card.kind, index: card.index, file: card.file,
    code, message, fix: noteFixes[code], level: code === 'shrunk' ? 'info' : 'warning'};
}

/** Reports written before findings had codes and locations. */
export function legacyNote(message: string, card: CardLocation): ExportDiagnostic {
  const code = message.startsWith('untranslated') ? 'untranslated' : message.includes(' capture:') ? 'borrowed'
    : message.startsWith('callout') ? 'fixed' : message.startsWith('copy shrunk') ? 'shrunk' : 'legacy';
  return code === 'legacy' ? {code, message, locale: card.locale, kind: card.kind, index: card.index, file: card.file, level: 'warning'}
    : cardNote(card, code, message);
}

export function legacyWarning(message: string, cards: CardLocation[]): ExportDiagnostic {
  const base = {level: 'warning' as const, message, file: ''};
  const obsolete = message.match(/^(.+?) is no longer in the gallery/);
  if (obsolete) return {...base, code: 'obsolete', file: obsolete[1], locale: obsolete[1].split('/')[0], fix: 'Delete the obsolete file or export with --prune.'};
  const card = cards.find(c => message.startsWith(c.file + ':'));
  if (card) return {...base, locale: card.locale, kind: card.kind, index: card.index, file: card.file,
    code: message.includes('short last line') ? 'widow' : 'contrast',
    ...(message.includes('short last line') ? {fix: 'Reword or shorten the copy.'} : {})};
  const location = message.match(/^([^/ ]+)\/([^: ]+)[: ]/);
  if (!location) return {...base, code: 'legacy'};
  const [,locale, kind] = location;
  if (kind === 'listing.json') return {...base, code: 'listing', file: `${locale}/listing.json`, locale};
  const seam = message.match(/seam between cards (\d+)/);
  return {...base, code: 'seam', file: 'theme.ts', locale, kind, ...(seam ? {index: Number(seam[1]) - 1} : {})};
}
