// The renderer's rules, without a page: how headline markup reads, how big a frame's bezel is, where a callout
// sits, how far a device may leave the card, and when a last line is too short. The renderer applies them to the
// DOM; tests call them directly.
import type {BoundsRule, Box, Card, FrameKind, FrameRatio, FramesConfig, Profiles, StudioConfig} from './types';

/** A run of headline text: plain, *highlighted* (em), ~struck out~ (del) or [inserted] (ins). */
export interface Run {text: string; tag?: 'em' | 'del' | 'ins'}

const TAGS: Record<string, Run['tag']> = {'*': 'em', '~': 'del', '[': 'ins'};

/** Headline markup shared by every app: *highlight*, ~struck out~, [inserted], and \n for a new line. */
export function parseHeadline(title: string): Run[][] {
  return title.split('\n').map(line => line.split(/(\*[^*]+\*|~[^~]+~|\[[^\]]+\])/).map((part, index) => {
    const tag = index % 2 ? TAGS[part[0]] : undefined;
    return tag && part.length > 2 ? {text: part.slice(1, -1), tag} : {text: part};
  }).filter(run => run.text));
}

/** Text with only *highlight* markup: device labels and README taglines. */
export function parseHighlight(text: string): Run[] {
  return text.split(/(\*[^*]+\*)/).map((part, index) => index % 2 ? {text: part.slice(1, -1), tag: 'em' as const} : {text: part}).filter(run => run.text);
}

/** The headline as plain words, for alt text. */
export const plainHeadline = (title: string) => parseHeadline(title).map(line => line.map(run => run.text).join('')).join(' ');

/**
 * Frames scale with their width: bezel and corner radius as fractions of the frame width, per frame and for
 * landscape captures in a phone or tablet frame. studio.json "frames" overrides any of them; "fixed" lists layouts
 * whose CSS sizes its own frames; "frames": false turns scaling off.
 */
export const FRAMES: Required<Omit<FramesConfig, 'browser'>> = {
  phone: {bezel: .02, radius: .09}, iphone: {bezel: .016, radius: .15}, tablet: {bezel: .018, radius: .05}, landscape: {bezel: .012, radius: .035}, fixed: [],
};

const HANDHELD: FrameKind[] = ['phone', 'iphone', 'tablet'];

/** The bezel and radius in pixels for a frame this wide, or null when its CSS sizes it. */
export function frameSize(config: StudioConfig, frame: FrameKind, landscape: boolean, width: number, layoutWords: string[]): {bezel: number; radius: number} | null {
  if (config.frames === false || frame === 'none') return null;
  const frames = {...FRAMES, ...config.frames};
  if (layoutWords.some(word => (frames.fixed || []).includes(word))) return null;
  const ratio: FrameRatio | undefined = frames[HANDHELD.includes(frame) && landscape ? 'landscape' : frame];
  return ratio ? {bezel: Math.round(width * ratio.bezel), radius: Math.round(width * ratio.radius)} : null;
}

/**
 * Layouts whose device leaves the canvas by design: the README spread's tablet runs off the right, a `hang` card's
 * device hangs from the top with the copy underneath, and the short feature graphic shows only a phone's top.
 */
export const LAYOUT_BOUNDS: Record<string, BoundsRule | false> = {spread: {right: true}, hang: {top: true}, feature: {visible: .3}};

export type Bounds = Required<Pick<BoundsRule, 'margin' | 'visible'>> & BoundsRule;

/**
 * The bounds a card's devices keep, or null when a rule turns the checks off. studio.json "bounds" sets the base and,
 * under "layouts", rules per layout word; the card's own "bounds" goes last.
 */
export function boundsFor(config: StudioConfig, layoutWords: string[], own?: BoundsRule | false): Bounds | null {
  const {layouts, ...base} = {margin: 0, visible: .6, ...config.bounds};
  const byWord = {...LAYOUT_BOUNDS, ...layouts};
  const rules = [base, ...layoutWords.map(word => byWord[word]), own].filter(rule => rule !== undefined);
  return rules.includes(false) ? null : Object.assign({}, ...rules);
}

/** Why the device showing `raw` breaks its bounds on a W×H card, or null when it keeps them. */
export function boundsProblem(box: Box, frame: FrameKind, rule: Bounds, W: number, H: number, raw: string): string | null {
  if (frame === 'none') return null;
  const m = rule.margin;
  const overRight = box.left + box.width - (W - m);
  if (!rule.sides && (box.left < m - .5 || (overRight > .5 && !(rule.right === true || overRight / box.width <= (Number(rule.right) || 0)))))
    return `Screen leaves the side of the card: ${raw}`;
  if (!rule.top && box.top < m - .5) return `Screen leaves the top of the card: ${raw}`;
  if ((Math.min(box.top + box.height, H) - Math.max(box.top, 0)) / box.height < rule.visible) return `Too little of ${raw} is visible`;
  if (!rule.cut && HANDHELD.includes(frame) && box.width > box.height && (box.top < -.5 || box.top + box.height > H + 1)) return `Landscape tablet is cut: ${raw}`;
  return null;
}

/** A region of a capture, in capture pixels. */
export interface Region {x: number; y: number; w: number; h: number}

/**
 * Where a callout sits on the card and how much it is scaled: at `place` when given, otherwise centred over where
 * its region lives on the screen, magnified by `mag` (1.1) and nudged by dx, dy.
 */
export function calloutPlacement(region: Region, captureWidth: number, screen: Box, options: {mag?: number; dx?: number; dy?: number; place?: {left: number; top: number; width: number}}): {left: number; top: number; scale: number} {
  if (options.place) return {left: options.place.left, top: options.place.top, scale: options.place.width / region.w};
  const fit = screen.width / captureWidth;
  const scale = fit * (options.mag || 1.1);
  return {
    left: screen.left + (region.x + region.w / 2) * fit + (options.dx || 0) - region.w * scale / 2,
    top: screen.top + (region.y + region.h / 2) * fit + (options.dy || 0) - region.h * scale / 2,
    scale,
  };
}

/** A short last line ("…all\nbuilt in.") reads as a mistake at thumbnail size. Widths are the wrapped lines'. */
export const isWidow = (lineWidths: number[]) => lineWidths.length > 1 && lineWidths[lineWidths.length - 1] < Math.max(...lineWidths) * .3;

/** Whether a capture keeps a real device ratio: its own profile's, or one of the configured capture sizes either way up. */
export function hasDeviceRatio(width: number, height: number, ratios: number[], expected?: number | null): boolean {
  const ratio = width / height;
  return expected ? Math.abs(ratio - expected) <= .001 : ratios.some(r => Math.abs(ratio - r) < .001);
}

export function captureProblem(width: number, height: number, profiles: Profiles, profile?: string): string | null {
  const own = profile ? profiles[profile] : undefined;
  if (profile && (!own?.captureWidth || !own.captureHeight)) return `profile "${profile}" has no configured capture size`;
  const expected = own?.captureWidth && own.captureHeight ? own.captureWidth / own.captureHeight : null;
  const ratios = Object.values(profiles).flatMap(p => p.captureWidth && p.captureHeight
    ? [p.captureWidth / p.captureHeight, p.captureHeight / p.captureWidth] : []);
  if (hasDeviceRatio(width, height, ratios, expected)) return null;
  return `${width}×${height} does not match ${profile ? 'profile "' + profile + '"' : 'any capture size in profiles.json'}`;
}

/**
 * A card's words by name, for layer text (`{title}`, `{number}`…) and the card's data attributes: every string field
 * of the card with its words merged in (title, body, tagline and any other field copy.json gives it), plus its
 * position and the app's name. Headlines lose their markup here; layer text keeps its own.
 */
export function cardWords(card: Card, index: number, count: number, app = ''): Record<string, string> {
  const words: Record<string, string> = {};
  for (const [key, value] of Object.entries(card)) if (typeof value === 'string') words[key] = value;
  if (words.title) words.title = plainHeadline(words.title);
  const digits = Math.max(2, String(count).length);
  return {...words, app, number: String(index + 1).padStart(digits, '0'), cards: String(count).padStart(digits, '0')};
}

const WORD = /\{([A-Za-z][\w-]*)\}/g;
/** Text with each `{name}` replaced by the card's word; names it doesn't have come back in `unknown`. */
export function fillWords(text: string, words: Record<string, string>): {text: string; unknown: string[]} {
  const unknown: string[] = [];
  const filled = text.replace(WORD, (_, name: string) => {
    if (name in words) return words[name];
    unknown.push(name);
    return '';
  });
  return {text: filled, unknown};
}

/** A number with its noun, singular or plural: count(1, 'card') is "1 card", count(3, 'gallery', 'galleries') "3 galleries". */
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
