/**
 * Screenshot Studio as an MCP server, so an agent can make and check store art the way a person would: look at the
 * listing, check it, render cards, and look at the images. Speaks MCP over stdio (JSON-RPC 2.0, newline-delimited),
 * with no dependencies.
 *   npx screenshot-studio mcp            # in an app; or pass --listing path/to/app
 * Add it to Claude Code: claude mcp add screenshot-studio -- npx screenshot-studio mcp
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import {TourRecording} from './capture/recording';
import {boundsFor} from '../core/layout';
import {sheetFile} from './outputs';
import {reviewListing} from './review';
import {checkListing, formatIssues, imageSize} from './check';
import {exportListing} from './export';
import {findListing, loadListing, readCopy} from './project';
import {launchBrowser} from './playwright';
import {cardsFor, requiredRaws, outputFile, withCopy} from '../core/gallery';
import {inside} from './workspace/store';
import {usage} from '../cli/commands';

const PROTOCOL = '2025-06-18';

interface Tool {
  name: string;
  description: string;
  inputSchema: {type: 'object'; properties: Record<string, unknown>; required?: string[]};
  call(args: Record<string, unknown>): Promise<Content[] | {content: Content[]; isError: true}>;
}
type Content = {type: 'text'; text: string} | {type: 'image'; data: string; mimeType: string};

const text = (value: unknown): Content => ({type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2)});
const listingArg = {listing: {type: 'string', description: 'The app folder or its store-listing folder. Defaults to the one the server was started in.'}};

export function createTools(defaultListing?: string): Tool[] {
  let recording: TourRecording | undefined;
  const where = (args: Record<string, unknown>) => {
    const found = findListing(typeof args.listing === 'string' ? args.listing : defaultListing);
    if (!found) throw new Error('No store-listing/studio.json found. Run `npx screenshot-studio init` in the app first, or pass "listing".');
    return found;
  };
  return [
    {
      name: 'describe_listing',
      description: 'What the listing contains: galleries and their sizes, every card (feature, layout, captures, headline in the default language, output file), languages and the theme files. Start here.',
      inputSchema: {type: 'object', properties: listingArg},
      async call(args) {
        const listing = where(args);
        const {config, profiles, galleries, defaultLocale, locales} = loadListing(listing);
        const copy = readCopy(listing, defaultLocale);
        return [text({
          listing, app: config.app, defaultLocale, locales,
          files: {theme: ['theme.css', 'theme.ts'].filter(f => fs.existsSync(path.join(listing, f))), gallery: 'gallery.json', copy: `${defaultLocale}/copy.json`},
          galleries: Object.fromEntries(Object.keys(galleries).map(kind => [kind, {
            contactSheets: Object.fromEntries(locales.map(locale => {
              const sheet = sheetFile(config, kind, profiles[kind], cardsFor(galleries, kind).length);
              return [locale, sheet ? `${locale}/${sheet}` : null];
            })),
            size: `${profiles[kind].width}×${profiles[kind].height}`, frame: profiles[kind].frame, defaultLocaleOnly: !!profiles[kind].defaultLocaleOnly,
            cards: cardsFor(galleries, kind).map((card, index) => ({
              index, feature: card.feature, layout: card.layout, captures: requiredRaws(card),
              title: withCopy(card, kind, copy, copy).card.title, output: `${defaultLocale}/${outputFile(kind, card, index)}`,
            })),
          }])),
        })];
      },
    },
    {
      name: 'check',
      description: 'Check every file without rendering: schemas, missing or wrong-shaped captures, missing words, store text over limits. Fast; run it after each edit. Returns issues with a fix for each.',
      inputSchema: {type: 'object', properties: listingArg},
      async call(args) {
        const result = checkListing(where(args));
        const content = [text(formatIssues(result)), text({ok: result.ok, issues: result.issues})];
        return result.ok ? content : {content, isError: true};
      },
    },
    {
      name: 'review',
      description: 'Check the current files and render every card without publishing. Returns readiness and prioritized findings.',
      inputSchema: {type: 'object', properties: listingArg},
      async call(args) {
        const review = await reviewListing(where(args));
        const content = [text(review)];
        return review.problems.some(p => p.level === 'error') ? {content, isError: true} : content;
      },
    },
    {
      name: 'explain_card',
      description: 'Resolve inheritance, translated copy, fallback captures and sizes, layout variables and bounds for one card without rendering.',
      inputSchema: {type: 'object', properties: {...listingArg, gallery: {type: 'string'}, card: {type: ['string', 'integer']}, locale: {type: 'string'}}, required: ['gallery', 'card']},
      async call(args) {
        const listing = where(args);
        const {config, profiles, galleries, defaultLocale, locales} = loadListing(listing);
        const kind = String(args.gallery), locale = typeof args.locale === 'string' ? args.locale : defaultLocale;
        if (!Object.hasOwn(galleries, kind) || !locales.includes(locale) || (profiles[kind].defaultLocaleOnly && locale !== defaultLocale))
          throw new Error('Choose a gallery and supported locale from describe_listing.');
        const cards = cardsFor(galleries, kind);
        const index = typeof args.card === 'number' ? args.card : cards.findIndex(c => c.feature === args.card);
        if (!Number.isInteger(index) || !cards[index]) throw new Error(`Choose a card in ${kind}: ${cards.map(c => c.feature).join(', ')}.`);
        const {card, missing} = withCopy(cards[index], kind, readCopy(listing, locale), readCopy(listing, defaultLocale));
        const captures = requiredRaws(card).map(raw => {
          const local = `${locale}/raw/${raw}`;
          const file = fs.existsSync(path.join(listing, local)) ? local : `${defaultLocale}/raw/${raw}`;
          const full = path.resolve(listing, file);
          if (!inside(listing, full) || (fs.existsSync(full) && !inside(fs.realpathSync(listing), fs.realpathSync(full))))
            throw new Error('Choose a capture inside the listing.');
          return {file, borrowed: file !== local, size: fs.statSync(full, {throwIfNoEntry: false})?.isFile() ? imageSize(full) : null};
        });
        const gallery = galleries[kind];
        return [text({kind, index, locale, profile: profiles[kind], card, missing, captures,
          inherits: Array.isArray(gallery) ? null : gallery.inherits, copy: `${locale}/copy.json`, fallback: `${defaultLocale}/copy.json`,
          bounds: boundsFor(config, [kind, card.feature, ...(card.layout || '').split(/\s+/)], card.bounds),
          minFit: config.minFit ?? .72, output: `${locale}/${outputFile(kind, card, index)}`})];
      },
    },
    {
      name: 'render_card',
      description: 'Render one card and return the image, so you can see it. Also returns the renderer\'s notes (copy shrunk to fit, borrowed captures), where every device, the headline and each callout landed in card pixels (layout), or why it failed (copy that doesn\'t fit, a device out of bounds). Use it to iterate on theme.css, gallery.json or copy.json.',
      inputSchema: {type: 'object', properties: {
        ...listingArg,
        gallery: {type: 'string', description: 'The gallery, e.g. phone, tablet7, tablet10, readme.'},
        card: {type: ['string', 'integer'], description: 'The card: its feature name (as describe_listing lists it), or its index in the gallery from 0.'},
        locale: {type: 'string', description: 'The language (default: the default language).'},
      }, required: ['gallery', 'card']},
      async call(args) {
        const listing = where(args);
        const {defaultLocale} = loadListing(listing);
        const locale = typeof args.locale === 'string' ? args.locale : defaultLocale;
        const result = await exportListing({listing, locales: [locale], gallery: String(args.gallery), card: typeof args.card === 'number' ? args.card : String(args.card), log: () => {}});
        if (!result.ok || !result.cards.length) throw new Error(`Render failed: ${result.error || 'no such card'}`);
        const card = result.cards[0];
        return [await image(path.join(listing, card.file), 1400), text({file: card.file, notes: card.notes, layout: card.layout, warnings: result.warnings})];
      },
    },
    {
      name: 'export',
      description: 'Render and check every card (optionally one language or gallery) and write the images. Returns every file written, notes per card, and warnings such as seams that break between cards or images no card writes any more.',
      inputSchema: {type: 'object', properties: {
        ...listingArg,
        locale: {type: 'string', description: 'Only this language.'},
        gallery: {type: 'string', description: 'Only this gallery.'},
        dryRun: {type: 'boolean', description: 'Render and return proposed file operations and visual changes without writing.'},
        strict: {type: 'boolean', description: 'Fail on any warning, and on languages still borrowing the default language\'s words, captures or callout places.'},
      }},
      async call(args) {
        const result = await exportListing({listing: where(args), locales: typeof args.locale === 'string' ? [args.locale] : undefined,
          gallery: typeof args.gallery === 'string' ? args.gallery : undefined, strict: !!args.strict, dryRun: !!args.dryRun, log: () => {}});
        return result.ok ? [text(result)] : {content: [text(result)], isError: true};
      },
    },
    {
      name: 'view_image',
      description: 'Look at an image in the listing: an exported card, a contact sheet (see contactSheets in describe_listing), or a raw capture. The path is relative to the store-listing folder.',
      inputSchema: {type: 'object', properties: {...listingArg, file: {type: 'string', description: 'e.g. en-US/contact-phone.jpg or en-US/raw/phone/01-home.png'}}, required: ['file']},
      async call(args) {
        const listing = where(args);
        const file = path.resolve(listing, String(args.file));
        if (!file.startsWith(listing + path.sep)) throw new Error('The file must be inside the store-listing folder.');
        if (!fs.existsSync(file)) throw new Error(`${args.file} doesn't exist. Export first, or check the path with describe_listing.`);
        if (!inside(fs.realpathSync(listing), fs.realpathSync(file)) || !fs.statSync(file).isFile())
          throw new Error('Choose an image file inside the store-listing folder.');
        return [await image(file, 1600)];
      },
    },
    {
      name: 'record_tour',
      description: 'Start with the capture app ID at its launch screen. Use emulator_tap to navigate, shot to name each scene, then finish for a TypeScript tour draft. Only taps in this MCP session are recorded. No files are written.',
      inputSchema: {type: 'object', properties: {
        action: {type: 'string', enum: ['start', 'shot', 'finish', 'cancel']},
        app: {type: 'string', description: 'Capture package or bundle ID for start.'},
        name: {type: 'string', description: 'Unique scene name for shot, e.g. 01-home.'},
      }, required: ['action']},
      async call(args) {
        if (args.action === 'start') {
          if (recording) throw new Error('Finish or cancel the active recording first.');
          if (typeof args.app !== 'string' || !args.app.trim()) throw new Error('Pass the capture app package or bundle ID.');
          recording = new TourRecording(args.app.trim());
          return [text('Recording emulator_tap calls. Mark each scene with shot.')];
        }
        if (!recording) throw new Error('Start a recording first.');
        if (args.action === 'shot') {
          recording.shot(String(args.name ?? ''));
          return [text(`Marked ${args.name}.`)];
        }
        if (args.action !== 'finish' && args.action !== 'cancel') throw new Error('Choose start, shot, finish or cancel.');
        const result = args.action === 'finish' ? recording.finish() : 'Recording cancelled.';
        recording = undefined;
        return [text(result)];
      },
    },
    {
      name: 'emulator_screen',
      description: 'Look at the capture emulator: a screenshot and every labelled element with its bounds, read exactly as a capture tour reads it. Use it to write or fix the tour (store-listing/capture.tour.ts): each label is what d.tap("…") takes. An Android emulator, or a booted iOS simulator with `simulator`; never a phone.',
      inputSchema: {type: 'object', properties: {serial: {type: 'string', description: 'The emulator (default: the capture emulator, emulator-5578).'},
        simulator: {type: 'string', description: 'iOS instead: a booted simulator, by name or UDID.'},
        app: {type: 'string', description: 'iOS: the app whose screen to read (default: the listing\'s iOS app).'}}},
      async call(args) {
        const {emulator, readScreen, formatScreen} = await import('./emulator');
        const screen = await readScreen(emulator(typeof args.serial === 'string' ? args.serial : undefined, typeof args.simulator === 'string' ? args.simulator : undefined, typeof args.app === 'string' ? args.app : undefined));
        return [await image(screen.png, 1400), text(formatScreen(screen))];
      },
    },
    {
      name: 'emulator_tap',
      description: 'Move around the app on the capture emulator (or a simulator), to find the screens a tour should capture: tap an element by its label (as emulator_screen lists it) or a point "x,y", or "back". Returns the screen after the tap.',
      inputSchema: {type: 'object', properties: {
        target: {type: 'string', description: 'A label, "x,y" in screen pixels, or "back".'},
        serial: {type: 'string', description: 'The emulator (default: the capture emulator, emulator-5578).'},
        simulator: {type: 'string', description: 'iOS instead: a booted simulator, by name or UDID.'},
        app: {type: 'string', description: 'iOS: the app whose screen to read (default: the listing\'s iOS app).'},
      }, required: ['target']},
      async call(args) {
        const {emulator, readScreen, formatScreen, tapScreen} = await import('./emulator');
        const device = emulator(typeof args.serial === 'string' ? args.serial : undefined, typeof args.simulator === 'string' ? args.simulator : undefined, typeof args.app === 'string' ? args.app : undefined);
        recording?.select(JSON.stringify([device.target, device.app]));
        const tapped = await tapScreen(String(args.target), device, action => recording?.tap(action));
        await new Promise(resolve => setTimeout(resolve, 1200));
        const screen = await readScreen(device);
        return [await image(screen.png, 1400), text(`tapped ${tapped}\n${formatScreen(screen)}`)];
      },
    },
  ];
}

/** One headless browser for the session, to scale large images down on any platform. */
let browser: Promise<import('playwright').Browser> | null = null;

/** An image as MCP content: large ones are scaled to fit maxSide and sent as JPEG, so they stay within an agent's limits. */
async function image(source: string | Buffer, maxSide: number): Promise<Content> {
  const data = typeof source === 'string' ? fs.readFileSync(source) : source;
  const mimeType = data.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' ? 'image/png'
    : data[0] === 0xff && data[1] === 0xd8 ? 'image/jpeg'
    : data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP' ? 'image/webp' : null;
  if (!mimeType) throw new Error('Choose a PNG, JPEG or WebP image.');
  if (data.length <= 600_000) return {type: 'image', data: data.toString('base64'), mimeType};
  browser ||= launchBrowser(() => {}).catch(error => { browser = null; throw error; });
  const page = await (await browser).newPage();
  try {
    const jpeg = await page.evaluate(async ({src, maxSide}) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = Object.assign(document.createElement('canvas'), {width: Math.round(img.naturalWidth * scale), height: Math.round(img.naturalHeight * scale)});
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', .85).split(',')[1];
    }, {src: `data:${mimeType};base64,${data.toString('base64')}`, maxSide});
    return {type: 'image', data: jpeg, mimeType: 'image/jpeg'};
  } finally { await page.close(); }
}

interface Request {jsonrpc: '2.0'; id?: number | string | null; method: string; params?: Record<string, unknown>}

/** `mcp [--listing path]`: serve until stdin closes. */
export async function run(argv: string[]): Promise<number> {
  const {parseCli} = await import('./cli-args');
  parseCli(argv, {}, {usage: usage('mcp')});
  const tools = createTools();
  const send = (message: unknown) => process.stdout.write(JSON.stringify(message) + '\n');
  const version = (() => { try { return fs.readFileSync(path.join(__dirname, 'VERSION'), 'utf8').trim(); } catch { return '1.0'; } })();
  // Anything a command prints must not corrupt the protocol stream.
  console.log = (...parts: unknown[]) => process.stderr.write(parts.join(' ') + '\n');
  const input = readline.createInterface({input: process.stdin});
  for await (const line of input) {
    if (!line.trim()) continue;
    let request: Request;
    try { request = JSON.parse(line); } catch { send({jsonrpc: '2.0', id: null, error: {code: -32700, message: 'Parse error'}}); continue; }
    if (!request || request.jsonrpc !== '2.0' || typeof request.method !== 'string') {
      send({jsonrpc: '2.0', id: null, error: {code: -32600, message: 'Invalid request'}});
      continue;
    }
    const reply = (result: unknown) => request.id !== undefined && send({jsonrpc: '2.0', id: request.id, result});
    const fail = (code: number, message: string) => request.id !== undefined && send({jsonrpc: '2.0', id: request.id, error: {code, message}});
    switch (request.method) {
      case 'initialize':
        reply({protocolVersion: PROTOCOL, capabilities: {tools: {}}, serverInfo: {name: 'screenshot-studio', version},
          instructions: 'Make and check app store screenshots from real app captures. Start with describe_listing, edit theme.css / gallery.json / <locale>/copy.json, then check, render_card to see a card (its layout gives every box in card pixels), and view_image with the contactSheets path returned by describe_listing after export to judge the whole strip. To capture the app itself, emulator_screen shows the capture emulator and the labels a tour taps, and emulator_tap moves around the app.'});
        break;
      case 'notifications/initialized': case 'notifications/cancelled': break;
      case 'ping': reply({}); break;
      case 'tools/list': reply({tools: tools.map(({name, description, inputSchema}) => ({name, description, inputSchema}))}); break;
      case 'tools/call': {
        const tool = tools.find(t => t.name === request.params?.name);
        if (!tool) { fail(-32602, `Unknown tool ${String(request.params?.name)}`); break; }
        try {
          const result = await tool.call((request.params?.arguments as Record<string, unknown>) || {});
          reply(Array.isArray(result) ? {content: result} : result);
        }
        catch (error) { reply({content: [text((error as Error).message)], isError: true}); }
        break;
      }
      default: fail(-32601, `Method not found: ${request.method}`);
    }
  }
  if (browser) await (await browser).close();
  return 0;
}
