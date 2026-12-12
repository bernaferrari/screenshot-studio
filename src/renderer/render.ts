// Screenshot Studio renderer. One card per page: preview.html?locale=de-DE&kind=phone&slide=0[&fit]
// The app supplies ../studio.json, ../profiles.json, ../gallery.json (layout), ../theme.css,
// ../theme.js (the listing's theme.ts), and per locale ../<locale>/copy.json (words) and ../<locale>/raw/ (captures).
// Each step lives in its own module; the theme's hooks run between them: art and compose before captures load,
// layout once frames have their size, decorate once everything is placed, refit while copy shrinks.
import {placementsFor} from '../core/gallery';
import {placeDevice} from './device-placement';
import {boundsFor, cardWords, plainHeadline} from '../core/layout';
import type {ThemeContext} from '../core/types';
import {drawCallouts} from './callouts';
import {captureLoader, checkBounds, createDevices, depthOf, labelDevices, measure, relative, settleDevices, sizeFrames} from './devices';
import {drawShader} from './shader';
import {findWidows, fitCopy} from './fit';
import {identity} from './identity';
import {addLayers, cssAttributes, wordAttributes} from './layers';
import {loadCard} from './load';
import {headline} from './text';

const q = new URLSearchParams(location.search);
const root = document.documentElement;
// A README strip renders a card as first, middle, last or only of a run, so themes can hide art that sits on the
// strip's outer seams (html[data-strip="last"] .seam-right, say).
if (q.get('strip')) root.dataset.strip = q.get('strip')!;

const {config, profiles, locale, defaultLocale, kind, profile, slides, index, slide, report, theme} = await loadCard(q);
const W = profile.width, H = profile.height;
// Layout words, the keys for per-layout settings: the card's gallery kind, its feature and its `layout` classes.
const layoutWords = [kind, slide.feature, ...(slide.layout || '').split(/\s+/).filter(Boolean)];

root.lang = locale;
root.dir = (config.rtl || []).includes(locale) ? 'rtl' : 'ltr';
root.dataset.gallery = kind;
if (kind && !/\s/.test(kind)) root.classList.add(kind);
root.classList.add(`frame-${profile.frame || 'phone'}`, W > H ? 'landscape' : 'portrait');
root.style.setProperty('--canvas-width', `${W}px`);
root.style.setProperty('--canvas-height', `${H}px`);
// Where the card sits in its gallery's strip, so a CSS background can run across every card: size it to
// --strip-width and shift it by --card-x (`background:… 0 0/var(--strip-width) 100%; background-position-x:calc(-1 * var(--card-x))`).
root.style.setProperty('--card-index', String(index));
root.style.setProperty('--cards', String(slides.length));
root.style.setProperty('--card-x', `${index * W}px`);
root.style.setProperty('--strip-width', `${slides.length * W}px`);
for (const [name, value] of Object.entries(slide.vars || {})) root.style.setProperty(name, value);

// The card: background art, headline, devices, then a name banner in place of the headline.
const main = document.createElement('main');
main.className = `campaign ${slide.feature} ${slide.layout || ''}`.trim();
main.innerHTML = '<svg class="art" aria-hidden="true"></svg>';
document.body.append(main);
// Its words for CSS (content: attr(data-number)) and for layer text ({title}, {number}).
const words = cardWords(slide, index, slides.length, config.app);
wordAttributes(main, words);
await addLayers(main, slide.layers || [], words);
const title = slide.identity ? null : headline(slide);
if (title) main.append(title);
main.setAttribute('aria-label', slide.alt || `${slide.feature}: ${plainHeadline(slide.title || '')}`);
const load = captureLoader(locale, defaultLocale, report);
const devices = createDevices(main, slide, profile, load);
if (slide.identity) main.append(await identity(slide, config));

const art = main.querySelector<SVGSVGElement>('.art')!;
art.setAttribute('viewBox', `0 0 ${W} ${H}`);
const context: ThemeContext = {W, H, kind, locale, defaultLocale, index, slide, slides, profile, profiles, config, main, art, capture: devices[0]?.img};
// A shader background goes under the art; it is drawn once, into a plain canvas.
const shader = typeof theme.shader === 'function' ? theme.shader(context) : theme.shader;
if (shader) {
  const canvas = drawShader(context, shader, kind === 'readme');
  canvas.className = 'shader';
  canvas.setAttribute('aria-hidden', 'true');
  main.prepend(canvas);
}
if (theme.art) {
  const drawn = theme.art(context);
  if (drawn instanceof Node) art.append(drawn);
  else art.innerHTML = drawn || '';
  cssAttributes(art);
}
if (theme.compose) await theme.compose(context);

const locales = await settleDevices(devices, profiles);
// Borrowed captures in device order, not in the order their requests happened to fail.
report.fallbackCaptures = devices.filter(d => report.fallbackCaptures.includes(d.spec.raw)).map(d => d.spec.raw);
// The editor can try a position without writing gallery.json. Use the same frame sizing and checks for both.
const positions = placementsFor(slide);
// A separate parameter per device keeps previews addressable without writing the listing.
devices.forEach((_, i) => {
  const input = q.get(i ? 'placement' + i : 'placement');
  if (input === 'auto') positions[i] = null;
  else if (input) {
    const parts = input.split(',').map(Number);
    if (parts.length === 3 && parts.every(Number.isFinite) && parts[2] >= 1)
      positions[i] = {left: parts[0], top: parts[1], width: parts[2]};
  }
});
const place = () => devices.forEach(({node}, i) => {
  const position = positions[i];
  if (position) placeDevice(node, position, W, H);
});
place();
sizeFrames(devices, config, layoutWords);
if (theme.layout) await theme.layout(context);
place();
// A comparison theme may crop more than this app allows. Keep the device centered on its original axis.
if (q.get('look') && !positions[0] && devices.length === 1 && layoutWords.includes('big')) {
  const visible = boundsFor(config, layoutWords, slide.bounds)?.visible;
  const node = devices[0].node;
  const box = relative(main, node);
  if (visible && box.top >= 0 && box.top < H && H - box.top < box.height * visible) {
    const width = box.width * (H - box.top) / (box.height * visible) * .98;
    Object.assign(node.style, {width: width + 'px', left: (box.left + (box.width - width) / 2) + 'px', right: 'auto'});
    sizeFrames(devices, config, layoutWords);
  }
}
// Phones and tablets with a --depth are drawn as real 3D devices; three.js loads only for the cards that have one.
const deep = devices.filter(device => ['phone', 'iphone', 'tablet'].includes(device.frame) && depthOf(device.node) > 0).map(device => device.node);
const drawn = deep.length ? await (await import(/* @vite-ignore */ './devices3d.js' as string) as typeof import('./devices3d')).renderDevices(main, deep) : null;
const measured = context.devices = measure(main, devices, locales);
for (const device of measured) device.canvas = drawn?.get(device.node);
labelDevices(main, measured);
context.device = measured[0]?.box;
context.screen = measured[0]?.screen;
await drawCallouts(slide.callouts || [], {main, measured, screen: context.screen, defaultLocale, load, report});
if (theme.decorate) await theme.decorate(context);
// ?fit scales the card to the window, for the editor's previews.
function fitPreview() {
  root.classList.add('fit-scene');
  const fit = () => {
    const s = Math.min(innerWidth / W, innerHeight / H);
    Object.assign(main.style, {transformOrigin: '0 0', transform: `scale(${s})`, left: `${(innerWidth - W * s) / 2}px`, top: `${(innerHeight - H * s) / 2}px`});
  };
  fit();
  addEventListener('resize', fit);
}
try {
  checkBounds(measured, slide, profile, config, layoutWords);
} catch (error) {
  // Keep an invalid draft at the correct scale so the user can drag it back into bounds.
  if (q.has('fit')) fitPreview();
  throw error;
}

// A theme with a background that runs across card seams says so (`continuous: true`, or a list of gallery kinds);
// the exporter then checks that neighbouring cards' touching edges match.
// A theme made of CSS alone says it with `--continuous: 1` (on :root, or on a gallery's class).
const cssContinuous = getComputedStyle(root).getPropertyValue('--continuous').trim();
report.continuous = theme.continuous === undefined ? !!cssContinuous && cssContinuous !== '0'
  : Array.isArray(theme.continuous) ? theme.continuous.includes(kind) : !!theme.continuous;
// The header to fit is whichever the card ends with, the theme's own included.
const header = main.querySelector('header');
if (header) {
  await fitCopy(main, header, {W, H}, config.minFit || .72, report, theme.refit && (() => theme.refit!(context)));
  const widows = findWidows(header);
  if (widows.length) report.widows = widows;
}

if (q.has('fit')) fitPreview();
// Where everything landed, for adjusting a layout by numbers (export --json, the MCP server's render_card).
const box = (element: Element) => { const b = relative(main, element); return {left: Math.round(b.left), top: Math.round(b.top), width: Math.round(b.width), height: Math.round(b.height)}; };
const headerBox = main.querySelector('header');
report.layout = {width: W, height: H, devices: devices.map(d => ({raw: d.spec.raw, ...(d.spec.role && {role: d.spec.role}), ...box(d.node)})),
  ...(headerBox && {header: box(headerBox)}), callouts: [...main.querySelectorAll('.callout')].map(box)};
root.dataset.report = JSON.stringify(report);
root.dataset.ready = 'true';
