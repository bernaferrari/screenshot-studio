// Screenshot Studio types: every file an app keeps in store-listing/, and the context a theme receives.
// Themes and tours are TypeScript and check themselves against these types:
//   import type {Theme} from 'screenshot-studio';
//   export default {...} satisfies Theme;
// The JSON Schemas in schemas/ are generated from these types (`npm run schemas`): their descriptions are these
// comments, and tags like @pattern or @minimum are rules `check` enforces.

/** How a capture is framed. `none` shows it as the whole image. */
export type FrameKind = 'phone' | 'iphone' | 'tablet' | 'browser' | 'none';

/**
 * A language tag: en-US, pt-BR, zh-Hans.
 * @pattern ^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$
 */
export type Locale = string;

/** store-listing/studio.json */
export interface StudioConfig {
  /** The app's name, used by the editor and README name banners. */
  app?: string;
  /** The app's package or bundle ID. */
  package?: string;
  /**
   * Every language the listing is made in.
   * @minItems 1
   */
  locales?: Locale[];
  /** The reference language other languages fall back to. */
  defaultLocale?: Locale;
  /**
   * Render at this multiple and scale down; 2 keeps rotated or scaled UI crisp.
   * @minimum 1
   * @maximum 4
   */
  supersample?: number;
  /**
   * JPEG quality for cards (default 94).
   * @minimum 1
   * @maximum 100
   */
  jpegQuality?: number;
  /** Languages written right to left. */
  rtl?: Locale[];
  /**
   * The smallest size headlines may shrink to before the export fails (default 0.72).
   * @minimum 0.3
   * @maximum 1
   */
  minFit?: number;
  /** Write <locale>/assets.json, a manifest of every exported card (default true). */
  writeAssets?: boolean;
  /** Contact sheet file name per gallery, or false for none. */
  contactSheets?: Record<string, string | false>;
  /** Bezel and corner radius as fractions of a frame's width; `fixed` lists layouts whose CSS sizes frames. */
  frames?: false | FramesConfig;
  /** How far devices may leave the canvas, globally and per layout word, feature or gallery. */
  bounds?: BoundsRule & {layouts?: Record<string, BoundsRule | false>};
  /** Defaults for README name banners. */
  identity?: Identity;
  /** Real store cards joined edge to edge for a README. */
  readmeStrips?: ReadmeStrip[];
  /** fastlane / F-Droid metadata written by `export --fastlane`. */
  fastlane?: FastlaneConfig;
  /** How `recapture` builds, installs, captures and exports. */
  capture?: CaptureConfig;
}

export interface FramesConfig {
  phone?: FrameRatio;
  iphone?: FrameRatio;
  tablet?: FrameRatio;
  browser?: FrameRatio;
  landscape?: FrameRatio;
  /** Layouts whose CSS sizes their own frames. */
  fixed?: string[];
}
export interface FrameRatio {bezel: number; radius: number}

export interface BoundsRule {
  /** Pixels a frame keeps from the sides and top. */
  margin?: number;
  /**
   * The fraction of a frame that must stay on the canvas.
   * @minimum 0
   * @maximum 1
   */
  visible?: number;
  /** May leave either side. */
  sides?: boolean;
  /** May run off the right: true, or the fraction of its width. */
  right?: boolean | number;
  /** May hang from the top. */
  top?: boolean;
  /** A landscape screen may be cut at the top or bottom. */
  cut?: boolean;
}

/** A README name banner: the app's icon and name. */
export interface Identity {icon?: string; name?: string}

export interface ReadmeStrip {
  file: string;
  kind: string;
  /** @items {"type": "integer", "minimum": 0} */
  cards: number[];
  height?: number;
}

export interface FastlaneConfig {
  dir?: string;
  screenshots?: Record<string, string>;
  screenshotLocales?: 'all' | Locale[];
  locales?: Record<string, string>;
}

/** @additionalProperties true */
export interface CaptureConfig {
  /** Shell command that builds the capture app, run from the repository. */
  build?: string;
  /** Where captures come from: an Android emulator (the default) or an iOS simulator. */
  platform?: 'android' | 'ios';
  /** What to install before capturing: an APK (Android) or a simulator .app (iOS), with its package or bundle ID. */
  install?: CaptureInstall[];
  runs?: CaptureRun[];
  /**
   * Retries per capture run (default 2).
   * @asType integer
   * @minimum 0
   */
  retries?: number;
  /** Per-locale export command with {locale}, instead of the studio's exporter. */
  export?: string;
  /** Shell commands once everything is exported. */
  after?: string[];
  /**
   * The capture emulator (default: CAPTURE_SERIAL, then emulator-5578).
   * @pattern ^emulator-\d+$
   */
  serial?: string;
  /** The emulator image `recapture --boot` starts when none is running. */
  avd?: string;
  /** iOS: the simulator (name or UDID) for profiles that name none. */
  simulator?: string;
}
/**
 * An APK (Android) or a simulator .app (iOS) to install, with its package or bundle ID.
 * @anyOf [{"required": ["apk"]}, {"required": ["app"]}]
 */
export interface CaptureInstall {
  /** Android: the APK to install. */
  apk?: string;
  /** iOS: the simulator .app to install. */
  app?: string;
  package: string;
}
/** One run of the tour (capture.tour.ts). */
export interface CaptureRun {
  /** Values the tour reads as d.options; `${NAME}` in a string reads the environment. */
  options?: Record<string, unknown>;
  /** The capture profiles to run (default: every one). */
  profiles?: string[];
  /** The languages to run: every one (default), the default one, or a list. */
  locales?: 'all' | 'default' | Locale[];
}

/** store-listing/profiles.json: one entry per gallery. */
export type Profiles = Record<string, Profile>;
export interface Profile {
  /**
   * The exported image's width.
   * @asType integer
   * @minimum 1
   */
  width: number;
  /**
   * @asType integer
   * @minimum 1
   */
  height: number;
  /**
   * The device display this gallery's captures are taken at.
   * @asType integer
   * @minimum 1
   */
  captureWidth?: number;
  /**
   * @asType integer
   * @minimum 1
   */
  captureHeight?: number;
  /**
   * @asType integer
   * @minimum 1
   */
  captureDensity?: number;
  frame?: FrameKind;
  /** The gallery's name in the editor. */
  label?: string;
  /** Render once, in the default language (README art, a share image). */
  defaultLocaleOnly?: boolean;
  /** Which capture backend takes this gallery's captures (default android). */
  platform?: 'android' | 'ios' | 'web';
  /** iOS: the simulator (name or UDID) this gallery is captured on. */
  simulator?: string;
}

/** store-listing/gallery.json: each gallery's cards. */
export type Galleries = Record<string, Gallery>;
/** A list of cards, or cards merged over another gallery's cards at the same positions. */
export type Gallery = Card[] | {
  /** Merge each card over this gallery's card at the same position. */
  inherits: string;
  cards: CardOverride[];
};
/** The fields a card changes in the inherited card at its position. */
export type CardOverride = Partial<Card>;

/** Device position in percentages of the canvas. The capture keeps its aspect ratio. */
export interface DevicePlacement {
  left: number;
  top: number;
  /** @minimum 1 */
  width: number;
}

export interface Card {
  /** Override the theme’s primary device position. */
  placement?: DevicePlacement;
  /** Per-device canvas positions in devices order. Null keeps the theme layout. Overrides placement. */
  placements?: (DevicePlacement | null)[];
  /**
   * The card's name; its words are copy.json[feature] (and copy.json["<gallery>/<feature>"]).
   * @pattern ^[A-Za-z0-9][A-Za-z0-9._/-]*$
   */
  feature: string;
  /** Words that become CSS classes on the card. */
  layout?: string;
  /** One capture, from <locale>/raw/. */
  raw?: string;
  frame?: FrameKind;
  /** Several captures. */
  devices?: DeviceSpec[];
  callouts?: Callout[];
  /** Text or art on this card, behind the devices or in front of them: background words, a sticker, a shape. */
  layers?: Layer[];
  /**
   * Output name; .png writes PNG.
   * @pattern \.(jpe?g|png)$
   */
  file?: string;
  /** With a .png file: a 32-bit PNG. */
  transparent?: boolean;
  /** CSS custom properties for this card. */
  vars?: Record<string, string>;
  /** Replace the headline with a name banner. */
  identity?: boolean | Identity;
  bounds?: BoundsRule | false;
  /** false keeps the card to its own "<gallery>/<feature>" words. */
  sharedCopy?: boolean;
  alt?: string;
  /** Words merged in from copy.json. */
  title?: string;
  body?: string;
  tagline?: string;
  /** Anything else reaches the theme as ctx.slide. */
  [key: string]: unknown;
}

export interface DeviceSpec {
  raw: string;
  /** Becomes a CSS class; the theme places the device by it. */
  role?: string;
  frame?: FrameKind;
  /** A caption over the frame, with *highlight*. */
  label?: string;
  alt?: string;
  /** The profile whose capture ratio this device must have. */
  profile?: string;
  [key: string]: unknown;
}

/** A region of a real capture lifted out and magnified, in capture pixels. */
/**
 * One piece of text or art on a card. The theme styles it by its classes; `style` places it on this card alone.
 * Without `place`, it sits behind the devices and the headline, over the background.
 */
export interface Layer {
  /**
   * Text, in the headline's markup (*highlight*, \n for a new line). `{name}` is the card's word of that name, in each
   * language: {title}, {body}, {tagline}, any other field copy.json gives the card (a {kicker}, say), {feature},
   * {number} and {cards} ("02", "06") and {app}.
   */
  text?: string;
  /**
   * An image in store-listing/ (assets/blob.svg). An .svg is inlined, so the theme's CSS reaches inside it: its fill
   * and stroke can read var(--primary).
   */
  src?: string;
  /** Classes the theme styles, like a card's layout words: "ghost", "sticker big". */
  class?: string;
  /** CSS for this layer on this card: {"left": "40px", "top": "120px", "rotate": "-8deg", "--size": "640px"}. */
  style?: Record<string, string>;
  /** behind (the default) sits over the background and under everything else; front sits over the devices. */
  place?: 'behind' | 'front';
}

export interface Callout {
  x: number;
  y: number;
  /** @exclusiveMinimum 0 */
  w: number;
  /** @exclusiveMinimum 0 */
  h: number;
  /** @exclusiveMinimum 0 */
  mag?: number;
  /** @minimum 0 */
  radius?: number;
  dx?: number;
  dy?: number;
  /**
   * Which device on the card (default 0).
   * @asType integer
   * @minimum 0
   */
  device?: number;
  /** Another capture of the same scene. */
  raw?: string;
  /** Placement in canvas pixels, instead of over the device. */
  place?: {left: number; top: number; width: number};
  role?: string;
  /** A UI element path from the layout map; the callout follows it into every language. */
  target?: string;
  targetId?: string;
  targetClass?: string;
  targetMode?: 'element' | 'box';
}

/** <locale>/copy.json: words per card feature, or "<gallery>/<feature>" for one gallery. */
export type Copy = Record<string, CopyEntry>;
export interface CopyEntry {
  /** The headline: *highlight*, ~old~, [new], \n for a new line. */
  title?: string;
  body?: string;
  alt?: string;
  tagline?: string;
  [field: string]: string | undefined;
}

/** <locale>/listing.json */
export interface Listing {
  title?: string;
  appName?: string;
  shortDescription?: string;
  fullDescription?: string;
  subtitle?: string;
  promotionalText?: string;
  keywords?: string;
  description?: string;
  whatsNew?: string;
  /** The developer name the store shows under the title (the editor's store preview only). */
  developer?: string;
  [field: string]: unknown;
}

/** A capture's layout map, <name>.nodes.json: the app's UI elements in capture pixels. */
export interface UiTree {width?: number; height?: number; nodes: UiNode[]}
export interface UiNode {
  /** Position in the UI tree, stable between languages. */
  path: string;
  /** Bounds: left, top, right, bottom. */
  b: [number, number, number, number];
  text?: string;
  desc?: string;
  id?: string;
  cls?: string;
}

export interface Box {left: number; top: number; width: number; height: number}

/** What a theme's hooks receive. `Fields` are the theme's own card fields (see Theme). */
/** A theme's shader: its GLSL (defining `vec4 shade(vec2 p)`) and any uniforms of its own. */
export interface ShaderSpec {
  source: string;
  uniforms?: Record<string, number | number[] | string>;
}

export interface ThemeContext<Fields extends object = {}> {
  W: number;
  H: number;
  /** The gallery being rendered (phone, tablet7, readme…). */
  kind: string;
  locale: string;
  defaultLocale: string;
  /** This card's position in its gallery. */
  index: number;
  /** This card, with its words. */
  slide: Card & Fields;
  /** Every card in the gallery, with words. */
  slides: (Card & Fields)[];
  profile: Profile;
  profiles: Profiles;
  config: StudioConfig;
  /** The card's element. */
  main: HTMLElement;
  /** The background layer: art() returns its SVG. */
  art: SVGSVGElement;
  /** The first capture's image. */
  capture?: HTMLImageElement;
  /** From layout() on: every device, measured. */
  devices?: RenderedDevice[];
  device?: Box;
  screen?: Box;
}
export interface RenderedDevice {
  spec: DeviceSpec;
  node: HTMLElement;
  img: HTMLImageElement;
  locale: string | null;
  box: Box;
  screen: Box;
  /** A device with a --depth: the canvas it is drawn on in 3D, over the whole card (its flat frame stays, hidden). */
  canvas?: HTMLCanvasElement;
}

/**
 * store-listing/theme.ts's default export. Every hook is optional. `Fields` names the card fields of gallery.json the
 * theme reads beyond the studio's own, so ctx.slide has them typed:
 *   export default {compose({slide, main}) { if (slide.glyph) … }} satisfies Theme<{glyph?: string}>;
 */
export interface Theme<Fields extends object = {}> {
  /**
   * The background layer: SVG markup or nodes. Attributes may use CSS (fill="var(--primary)", stop-color="color-mix(…)");
   * the renderer moves them into style, where CSS applies.
   */
  art?(ctx: ThemeContext<Fields>): string | Node | void;
  /**
   * A GLSL background drawn under the art: the body of `vec4 shade(vec2 p)`'s file, where p is the pixel's place on
   * the whole strip in CSS pixels (y down), so it continues across seams by itself. It gets u_size, u_offset, u_strip,
   * u_index, u_cards, the theme's colors (u_background, u_foreground, u_primary) and noise, fbm, hash and mixOklab;
   * `uniforms` adds more (a number, an array, or a CSS color such as 'var(--accent)'). A function decides per card.
   */
  shader?: string | ShaderSpec | ((ctx: ThemeContext<Fields>) => string | ShaderSpec | void);
  /** Add elements before captures load: a brand mark, panels, notes. */
  compose?(ctx: ThemeContext<Fields>): void | Promise<void>;
  /** Adjust or redraw frames once captures have their size. */
  layout?(ctx: ThemeContext<Fields>): void | Promise<void>;
  /** Final touches with devices measured; throw to fail the export. */
  decorate?(ctx: ThemeContext<Fields>): void | Promise<void>;
  /** Called each time copy shrinks to fit. */
  refit?(ctx: ThemeContext<Fields>): void | Promise<void>;
  /** The background runs across cards (all galleries, or these); the exporter checks the seams. */
  continuous?: boolean | string[];
}

/**
 * store-listing/capture.tour.ts: how to reach each screen the cards need. The studio runs it for every language and
 * capture size (profiles.json entries with captureWidth, captureHeight and captureDensity), sets the emulator up (size,
 * density, 9:41 demo status bar, the app's language, light or dark), saves each scene as
 * <locale>/raw/<profile>/<scene>.png with its layout map, and puts everything back afterwards.
 *   import type {Tour} from 'screenshot-studio';
 *   export default {app: 'com.example.app.storecapture', scenes: {light: {'01-home': null, '02-settings': d => d.tap('Settings')}}} satisfies Tour;
 * A tour gives either `scenes` or `run`.
 */
export type Tour = TourOptions & ({scenes: TourScenes; run?: undefined} | {
  /** Instead of scenes: drive everything yourself, calling d.shot(). For apps that capture with their own test. */
  run: TourStep;
  scenes?: undefined;
});
/**
 * Scenes per theme, in order: each says how to reach its screen from the previous one, then the studio saves it.
 * `null` saves the screen as it is; return `false` to skip a scene for this profile or language.
 */
export type TourScenes = Partial<Record<'light' | 'dark', Record<string, TourStep | null>>>;
/** What every tour may set, whether it gives scenes or drives the capture with run. */
export interface TourOptions {
  /** The app's package (the capture build's). */
  app: string;
  /** Its launch activity, when the package has several (`.MainActivity` or the full name). */
  activity?: string;
  /**
   * An APK the tour installs itself, relative to store-listing/ (an instrumentation test that captures the app, say).
   * Usually the build's APKs install from studio.json "capture": {"install": [...]} instead.
   */
  install?: string;
  /** Uninstall the app when the tour ends, so it never shows up in another app's app list (default false). */
  uninstall?: boolean;
  /** Profiles whose scenes differ (a README-only size, say): these replace `scenes` for that profile. */
  profiles?: Record<string, TourScenes>;
  /** Before each profile's run of a theme's scenes. Default: launch the app with its data cleared. */
  start?: TourStep;
  /** Once per language, before the first profile (install fixtures, say), and after the last (even when a scene failed). */
  setup?: TourStep;
  teardown?: TourStep;
  /** Scenes that capture a frame of real motion: their layout is read with animations off, then they run for a moment. */
  animated?: string[];
  /** Battery level the demo-mode status bar shows (default 100). */
  battery?: number;
  /** Refuse a screen before it is saved: return false (a fixture that didn't load, say). Applies to every shot. */
  check?: (nodes: UiNode[], d: TourDevice) => boolean | void;
  /** Extra milliseconds before each scene is saved, once the screen has settled (default 0). */
  settle?: number;
  /** Set the app's language for each capture (default true). */
  appLocale?: boolean;
  /** Wi-Fi and mobile data off while capturing (default true). */
  offline?: boolean;
  /** Keep animations on (default true). */
  animations?: boolean;
  /** Record taps in the default language and replay them by position in the others (default true). */
  tapMap?: boolean;
}
export type TourStep = (d: TourDevice) => unknown;

/** What a tour drives: the capture emulator, set up for one language, profile and theme. */
export interface TourDevice {
  app: string;
  /** Where the tour captures: an Android emulator, or iOS simulators (studio.json "capture": {"platform": "ios"}). */
  platform: 'android' | 'ios';
  locale: string;
  defaultLocale: string;
  /** The profile being captured (phone, tablet7…) and its display size in pixels. */
  profile: string;
  width: number;
  height: number;
  theme: 'light' | 'dark';
  /** The emulator's serial, or the simulator's UDID. */
  serial: string;
  /** This language's capture folder, `<listing>/<locale>/raw`, for tours that pull their own captures. */
  raw: string;
  /** The run's options from studio.json ("capture": {"runs": [{"options": {...}}]}). */
  options: Record<string, unknown>;
  // Like an e2e test: every action waits for what it needs (the element to show up, the app to come to the front),
  // then for the screen to settle (two identical frames in a row), so a tour needs no sleeps.

  /** Start the app, in front and settled; `clear` wipes its data first (its language is set again); extras become intent extras. */
  launch(options?: {clear?: boolean; activity?: string; extras?: Record<string, string | number | boolean | undefined>; wait?: number}): Promise<void>;
  /**
   * Tap the element whose text (or description, unless textOnly) is `label`, a regular expression matched whole,
   * waiting up to `timeout` for it to show up. `above`/`below` keep to a band of the screen (fractions of its height).
   * Write labels in the default language: tap, waitFor and scrollTo record where they found the element there (the tap
   * map) and find the same element in every other language; `key` tells apart two taps on one label.
   */
  tap(label: string | RegExp, options?: {textOnly?: boolean; above?: number; below?: number; within?: (bounds: [number, number, number, number]) => boolean; timeout?: number; key?: string; wait?: number}): Promise<void>;
  tapAt(x: number, y: number): Promise<void>;
  /** Whether `label` is on screen now (as written, in every language: for checks, not for finding what to tap). */
  isVisible(label: string | RegExp, options?: {textOnly?: boolean; above?: number; below?: number}): Promise<boolean>;
  /** Wait until `label` is on screen (in every language, like tap). */
  waitFor(label: string | RegExp, options?: {textOnly?: boolean; timeout?: number; key?: string}): Promise<void>;
  /** Wait until `test` holds (a seed marker written, say), checking every `interval`; fails with `message` after `timeout`. */
  waitUntil(test: () => unknown, options?: {timeout?: number; interval?: number; message?: string}): Promise<void>;
  /** Wait for the screen to stop changing (every action already does). */
  settle(max?: number): Promise<void>;
  back(): Promise<void>;
  /** Swipe up by `fraction` of the screen height from `start` (down with `up: true`). */
  scroll(fraction?: number, options?: {start?: number; x?: number; up?: boolean; duration?: number}): Promise<void>;
  swipe(x1: number, y1: number, x2: number, y2: number, options?: {duration?: number}): Promise<void>;
  /** Scroll exactly `distance` pixels with a slow drag (no fling); negative scrolls back. */
  drag(distance: number): Promise<void>;
  /** Scroll until the element labelled `label` sits at `top` (a fraction of the screen height); any language, like tap. */
  scrollTo(label: string | RegExp, top: number, options?: {textOnly?: boolean; key?: string}): Promise<void>;
  /** iOS: open a link in the app (its own scheme reaches the running app, in its language). */
  openUrl(url: string): Promise<void>;
  /** iOS: grant or revoke a permission up front, so no system alert covers a scene: d.privacy('grant', 'photos'). */
  privacy(action: 'grant' | 'revoke' | 'reset', service: string): void;
  /** iOS: xcrun simctl, for anything else: d.simctl('io', d.serial, 'recordVideo', …). */
  simctl(...words: (string | number)[]): string;
  /** Android: the app's files folder listing (run-as), to wait for a capture build's seed marker. */
  appFiles(): string;
  /** Android: the activity on top, from dumpsys. */
  topActivity(): string;
  type(text: string): Promise<void>;
  night(on: boolean): Promise<void>;
  /** Android: rotate the display. */
  rotate(landscape: boolean): Promise<void>;
  /** Android: a display size other than the profile's (another orientation, say), with a fresh status bar; shots then expect it. */
  resize(width: number, height: number, density?: number): Promise<void>;
  /** Android: the emulator's clock at hh:mm today (default 9:41, matching the status bar). */
  setClock(hhmm?: string): void;
  /**
   * Save the screen now as <locale>/raw/<profile>/<name>.png with its layout map (scenes do this for you). Returns that
   * path, relative to store-listing/, or null when `tour --only` leaves the scene out.
   */
  shot(name: string, options?: {settle?: number; animated?: boolean; check?: (nodes: UiNode[]) => boolean | void}): Promise<string | null>;
  /** The UI tree now, each element with its path, bounds, text, description, ID and class. */
  tree(): Promise<UiNode[]>;
  /** Run a Screenshot Studio command from the listing, e.g. d.studio('fixtures', 'fixture-apps.json', '--install', d.serial). */
  studio(...args: string[]): void;
  /** Android: adb on the emulator, for anything else: d.shell('pm', 'grant', d.app, 'android.permission.POST_NOTIFICATIONS'). */
  shell(...words: (string | number)[]): string;
  adb(...words: (string | number)[]): string;
  sleep(ms: number): Promise<void>;
}

/** Boxes on the finished card, in card pixels (left, top, width, height). */
export interface CardLayout {
  width: number;
  height: number;
  devices: (Box & {raw: string; role?: string})[];
  header?: Box;
  callouts: Box[];
}

/** What the renderer reports for one card. */
export interface CardReport {
  locale: string;
  missingCopy: string[];
  fallbackCaptures: string[];
  movedCallouts: number[];
  fixedCallouts: number[];
  /** The scale copy was shrunk to (1 = not shrunk, 0 = does not fit). */
  fit: number;
  continuous?: boolean;
  /** Last words left alone on their own line. */
  widows?: string[];
  /** Text whose contrast against the pixels behind it is too low, worst tenth of the background. */
  hardToRead?: {text: string; contrast: number}[];
  /** Where everything landed, in card pixels: for adjusting a layout by numbers rather than by eye. */
  layout?: CardLayout;
}
