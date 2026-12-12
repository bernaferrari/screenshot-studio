/** Location and meaning of a finding, independent of the displayed message. */
export interface ExportDiagnostic {
  code: 'placeholder' | 'store-limit' | 'contrast' | 'widow' | 'seam' | 'obsolete' | 'listing'
    | 'untranslated' | 'borrowed' | 'fixed' | 'shrunk';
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
