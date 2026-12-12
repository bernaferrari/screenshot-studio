import fs from 'node:fs';
import type {Page} from 'playwright';

export type VisualChange = 'new' | 'resized' | 'unreadable' | {changedPercent: number};

/** Compare decoded thumbnails, so metadata and tiny compression noise don't count as design changes. */
export async function compareCard(page: Page, file: string, bytes: Buffer): Promise<VisualChange> {
  if (!fs.statSync(file, {throwIfNoEntry: false})?.isFile()) return 'new';
  const previous = fs.readFileSync(file);
  if (previous.equals(bytes)) return {changedPercent: 0};
  return page.evaluate(async sources => {
    const images = await Promise.all(sources.map(async src => {
      const img = new Image();
      img.src = src;
      try { await img.decode(); return img; } catch { return null; }
    }));
    const [before, after] = images;
    if (!before || !after) return 'unreadable' as const;
    if (before.naturalWidth !== after.naturalWidth || before.naturalHeight !== after.naturalHeight) return 'resized' as const;
    const scale = Math.min(1, 512 / Math.max(before.naturalWidth, before.naturalHeight));
    const width = Math.max(1, Math.round(before.naturalWidth * scale));
    const height = Math.max(1, Math.round(before.naturalHeight * scale));
    const pixels = (image: HTMLImageElement) => {
      const canvas = Object.assign(document.createElement('canvas'), {width, height});
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(image, 0, 0, width, height);
      return ctx.getImageData(0, 0, width, height).data;
    };
    const a = pixels(before), b = pixels(after);
    let changed = 0;
    for (let i = 0; i < a.length; i += 4) {
      for (let j = i; j < i + 4; j++) if (Math.abs(a[j] - b[j]) > 12) { changed++; break; }
    }
    return {changedPercent: Math.round(10000 * changed / (width * height)) / 100};
  }, [previous, bytes].map(data => `data:image/${data[0] === 137 ? 'png' : 'jpeg'};base64,${data.toString('base64')}`));
}
