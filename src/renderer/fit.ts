// Auto-fit: longer languages shrink the copy (never below studio.json "minFit", 0.72 by default) until every headline
// line fits its column and the text clears the app views beside or below it, and a little further when that pulls a
// lone last word back up. Short last lines that remain are reported.
import {isWidow} from '../core/layout';
import type {CardReport} from '../core/types';

/** The box around the header's text itself, not its element. */
function textBox(header: HTMLElement) {
  const walker = document.createTreeWalker(header, NodeFilter.SHOW_TEXT);
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (let node; (node = walker.nextNode());) {
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) { l = Math.min(l, rect.left); t = Math.min(t, rect.top); r = Math.max(r, rect.right); b = Math.max(b, rect.bottom); }
  }
  return {l, t, r, b};
}

/** Shrink the header's type in 2% steps until it fits; report.fit is the scale it settled on, 0 when nothing fits. */
export async function fitCopy(main: HTMLElement, header: HTMLElement, size: {W: number; H: number}, minFit: number, report: CardReport, refit?: () => unknown) {
  const blocks = [...main.querySelectorAll('.device:not(.device-frame-none)')].map(n => n.getBoundingClientRect());
  const fits = () => {
    if ([...header.querySelectorAll<HTMLElement>('h1 .line')].some(line => line.scrollWidth > line.parentElement!.clientWidth + 1)) return false;
    const t = textBox(header);
    if (t.l < -.5 || t.t < -.5 || t.r > size.W + .5 || t.b > size.H + .5) return false;
    return blocks.every(d => t.b + 16 <= d.top || t.t >= d.bottom || t.r + 16 <= d.left || t.l >= d.right);
  };
  // At typical carousel width, 4.8% gives supporting text about 12px before fitting.
  if (main.closest('.phone.portrait')) {
    const subtitle = header.querySelector('p');
    if (subtitle) {
      const style = getComputedStyle(subtitle);
      const fraction = Number(style.getPropertyValue('--subtitle-min-width-ratio').trim() || 0.048);
      if (parseFloat(style.fontSize) < size.W * fraction) subtitle.style.fontSize = `${size.W * fraction}px`;
    }
  }
  const sizes = [...header.querySelectorAll<HTMLElement>('h1, p')].map(el => [el, parseFloat(getComputedStyle(el).fontSize)] as const);
  const scale = async (s: number) => {
    report.fit = Math.round(s * 100) / 100;
    for (const [el, px] of sizes) el.style.fontSize = `${px * s}px`;
    await refit?.();
  };
  for (let s = 1; !fits() && s > minFit - .001; s -= .02) await scale(s);
  if (!fits()) { report.fit = 0; return; }
  // Then a little smaller, only to pull a word or two left alone on a last line back up (a long word in a narrow
  // column): at most 12% more, never below minFit, and only if it works.
  if (!findWidows(header).length) return;
  const fitted = report.fit, floor = Math.max(minFit, fitted - .12);
  for (let s = fitted - .02; s > floor - .001; s -= .02) {
    await scale(s);
    if (fits() && !findWidows(header).length) return;
  }
  await scale(fitted);
}

/** The last two words of each headline line or body whose last wrapped line is too short. */
export function findWidows(header: HTMLElement): string[] {
  const widows: string[] = [];
  // The widths of a range's lines, top to bottom.
  const lineWidths = (range: Range) => {
    const lines = new Map<number, {left: number; right: number}>();
    for (const rect of range.getClientRects()) {
      if (!rect.width) continue;
      const top = Math.round(rect.top / 4), line = lines.get(top);
      lines.set(top, line ? {left: Math.min(line.left, rect.left), right: Math.max(line.right, rect.right)} : {left: rect.left, right: rect.right});
    }
    return [...lines.entries()].sort(([a], [b]) => a - b).map(([, l]) => l.right - l.left);
  };
  for (const el of header.querySelectorAll<HTMLElement>('h1 .line, p')) {
    // A line break the copy asks for (a \n the theme keeps, with white-space: pre-line) is the writer's: each stretch
    // between breaks is judged on its own, so a short line before one is never a widow.
    const text = el.firstChild;
    const kept = /^pre/.test(getComputedStyle(el).whiteSpace) && el.childNodes.length === 1 && text?.nodeType === Node.TEXT_NODE && text.textContent!.includes('\n');
    const stretches: Range[] = [];
    if (kept) {
      let start = 0;
      for (const part of text!.textContent!.split('\n')) {
        const range = document.createRange();
        range.setStart(text!, start);
        range.setEnd(text!, start + part.length);
        stretches.push(range);
        start += part.length + 1;
      }
    } else {
      const range = document.createRange();
      range.selectNodeContents(el);
      stretches.push(range);
    }
    for (const range of stretches)
      if (isWidow(lineWidths(range))) widows.push(range.toString().trim().split(/\s+/).slice(-2).join(' '));
  }
  return widows;
}
