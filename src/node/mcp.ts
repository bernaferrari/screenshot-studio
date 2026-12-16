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
import {validate, type Schema} from '../core/validate';
import {boundsFor} from '../core/layout';
import {sheetFile} from './outputs';
import {reviewListing} from './review';
import {checkListing, formatIssues, imageSize} from './check';
import {exportListing} from './export';
import {findListing, loadListing, readCopy} from './project';
import {launchBrowser} from './playwright';
import {cardsFor, requiredRaws, outputFile, withCopy} from '../core/gallery';
import {inside} from './workspace/store';
import {documentation, examples, searchDocs} from './discovery';
import {explore, preview, reference} from './preview';
import {init, themes} from './init';
import {usage} from '../cli/commands';

const PROTOCOL = '2025-06-18';

interface Tool {
  name: string;
  description: string;
  inputSchema: {type: 'object'; properties: Record<string, Schema>; required?: string[]};
  call(args: Record<string, unknown>): Promise<Content[] | {content: Content[]; isError: true}>;
}
type Content = {type: 'text'; text: string; value?: unknown} | {type: 'image'; data: string; mimeType: string};

const text = (value: unknown): Content => ({type: 'text', value, text: typeof value === 'string' ? value : JSON.stringify(value, null, 2)});
const listingArg = {listing: {type: 'string', description: 'The app folder or its store-listing folder. Defaults to the one the server was started in.'}};

export function createTools(defaultListing?: string): Tool[] {
  let recording: TourRecording | undefined;
  const where = (args: Record<string, unknown>) => {
    const found = findListing(typeof args.listing === 'string' ? args.listing : defaultListing);
    if (!found) throw new Error('No store-listing/studio.json found. Call init_listing or run `npx screenshot-studio init` in the app first, or pass "listing".');
    return found;
  };
  const selection = {...listingArg, gallery: {type: 'string', description: 'Gallery name from describe_listing.'},
    locale: {type: 'string', description: 'Defaults to the reference language.'}};
  const cardArg = {type: ['string', 'integer'], description: 'Feature name or zero-based index.'};
  return [
    {
      name: 'get_docs',
      description: 'Read the installed guides without a listing. Omit topic for the index, pass layouts, themes/shaders, callouts or skill, or search by query.',
      inputSchema: {type: 'object', properties: {topic: {type: 'string'}, query: {type: 'string'}}},
      async call(args) {
        if (args.query && args.topic) throw new Error('Choose either query or topic.');
        return [text(args.query ? searchDocs(String(args.query)) : documentation(args.topic as string | undefined))];
      },
    },
    {
      name: 'list_examples',
      description: 'List themes and working configuration snippets. Give a name and render=true for a visual example using bundled captures.',
      inputSchema: {type: 'object', properties: {name: {type: 'string'}, render: {type: 'boolean'}}},
      async call(args) {
        const name = args.name as string | undefined;
        if (args.render && !name) throw new Error('Choose one example name to render.');
        const result = examples(name);
        return [text(result), ...(args.render && name ? [await image(await reference(name), 1600)] : [])];
      },
    },
    {
      name: 'init_listing',
      description: 'Create store-listing and install agent skills in an app folder. Existing listing files are kept. Paths are relative to the server working directory.',
      inputSchema: {type: 'object', required: ['app'], properties: {
        app: {type: 'string', description: 'App project folder, e.g. "."'}, name: {type: 'string'}, screenshots: {type: 'string', description: 'Folder of captures or comma-separated file paths.'},
        platform: {type: 'string', enum: ['android', 'ios']}, package: {type: 'string', description: 'Package or bundle ID for a capture tour.'},
        locales: {type: 'array', items: {type: 'string'}}, theme: {type: 'string', enum: themes().map(t => t.name)},
      }},
      async call(args) {
        if (typeof args.app !== 'string' || !args.app.trim()) throw new Error('Pass the app folder as app.');
        return [text(init({app: args.app, name: args.name as string, screenshots: args.screenshots as string,
          theme: args.theme as string, platform: args.platform as 'ios' | 'android', package: args.package as string, locales: args.locales as string[], log() {}}))];
      },
    },
    ...['preview_gallery', 'compare_card', 'explore'].map((name): Tool => ({
      name,
      description: name === 'compare_card' ? 'Compare one card with its last local export, without writing. Returns a labeled image and visualChange.'
        : name === 'preview_gallery' ? 'See current cards edge to edge without exporting, even when contact sheets are disabled.'
        : 'Compare a card across layouts or themes in a temporary copy. Pass one comma-separated list or all. Inspect results for skipped variants.',
      inputSchema: {type: 'object', properties: {...selection, ...(name !== 'preview_gallery' && {card: cardArg}),
        ...(name === 'explore' && {themes: {type: 'string'}, layouts: {type: 'string'}})}, required: name === 'compare_card' ? ['gallery', 'card'] : ['gallery']},
      async call(args) {
        if (name === 'explore' && !args.themes && !args.layouts) throw new Error('Pass themes or layouts, e.g. layouts="all".');
        if (name === 'compare_card' && args.card == null) throw new Error('Choose a card from describe_listing.');
        const {bytes, ...data} = await explore({listing: where(args), gallery: String(args.gallery), locale: args.locale as string,
          card: name === 'preview_gallery' ? undefined : args.card as string | number, compare: name === 'compare_card',
          ...(name === 'explore' && {themes: args.themes as string, layouts: args.layouts as string})});
        return [await image(bytes, 2048), text(data)];
      },
    })),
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
      description: 'Preview one card without writing and return the image, so you can see it. Also returns the renderer\'s notes (copy shrunk to fit, borrowed captures), where every device, the headline and each callout landed in card pixels (layout), or why it failed (copy that doesn\'t fit, a device out of bounds). The file is the proposed export path.',
      inputSchema: {type: 'object', properties: {...selection, card: cardArg}, required: ['gallery', 'card']},
      async call(args) {
        if (args.card == null) throw new Error('Choose a card from describe_listing.');
        const result = await preview({listing: where(args), gallery: String(args.gallery), card: args.card as number | string, locale: args.locale as string});
        return [await image(result.images[0], 1400), text({...result.cards[0], warnings: result.warnings})];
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

// The same output contracts are advertised over stdio and in the CLI manifest.
const outputs: Record<string, Record<string, string>> = {
  get_docs: {topics: 'array', topic: 'string', content: 'string', query: 'string', matches: 'array'},
  list_examples: {examples: 'array', themes: 'array'}, init_listing: {listing: 'string', created: 'array', kept: 'array', locales: 'array'},
  describe_listing: {listing: 'string', galleries: 'object', locales: 'array', files: 'object'},
  check: {ok: 'boolean', issues: 'array'}, review: {ready: 'boolean', changes: 'array', problems: 'array'},
  explain_card: {card: 'object', captures: 'array', locale: 'string', index: 'integer'},
  render_card: {file: 'string', notes: 'array', layout: 'object', warnings: 'array'},
  export: {ok: 'boolean', cards: 'array', warnings: 'array'},
  view_image: {images: 'integer'}, record_tour: {message: 'string'}, emulator_screen: {message: 'string'}, emulator_tap: {message: 'string'},
};
export function toolCatalog(tools = createTools()) {
  return tools.map(({name, description, inputSchema}) => {
    const fields = outputs[name] ?? {labels: 'array', results: 'array'};
    const properties = Object.fromEntries(Object.entries(fields).map(([key, type]) => [key, type === 'array' ? {type, items: {}} : {type}]));
    const readOnlyHint = !['export', 'init_listing', 'emulator_tap', 'record_tour'].includes(name);
    return {name, description, inputSchema, outputSchema: {type: 'object', properties, required: name === 'get_docs' ? [] : Object.keys(fields)},
      annotations: {readOnlyHint, destructiveHint: name === 'export' || name === 'emulator_tap', openWorldHint: name.startsWith('emulator_')}};
  });
}

function response(result: Content[] | {content: Content[]; isError: true}) {
  const blocks = Array.isArray(result) ? result : result.content;
  const content = blocks.map(block => block.type === 'text' ? {type: block.type, text: block.text} : block);
  if (!Array.isArray(result)) return {content, isError: true};
  const data = blocks.findLast(block => block.type === 'text');
  const structuredContent = !data ? {images: blocks.length} : typeof data.value === 'string' ? {message: data.value} : data.value;
  return {content, structuredContent};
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
          instructions: 'Make and check app store screenshots from real app captures. Use get_docs and list_examples for discovery. Start with describe_listing or init_listing for a new project, edit theme.css / gallery.json / <locale>/copy.json, then check, render_card to see a card (its layout gives every box in card pixels), compare_card and preview_gallery before export. Only export writes rendered cards. To capture the app itself, emulator_screen shows the capture emulator and the labels a tour taps, and emulator_tap moves around the app.'});
        break;
      case 'notifications/initialized': case 'notifications/cancelled': break;
      case 'ping': reply({}); break;
      case 'tools/list': reply({tools: toolCatalog(tools)}); break;
      case 'tools/call': {
        const tool = tools.find(t => t.name === request.params?.name);
        if (!tool) { fail(-32602, `Unknown tool ${String(request.params?.name)}`); break; }
        try {
          const args = request.params?.arguments ?? {};
          const [error] = validate(args, tool.inputSchema);
          if (error) throw new Error(`${tool.name} ${error.path} ${error.message}. Check the tool input schema.`);
          const result = await tool.call(args as Record<string, unknown>);
          reply(response(result));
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
