// The capture emulator's state, set for a capture and put back afterwards: display size and density, rotation,
// System UI demo mode (9:41, full battery and Wi-Fi), night mode, the app's language, the clock, animations,
// connectivity and the helper apps that would show up in a capture. Plain adb; agent-device drives the app.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

/** Animation scales, set to 0 or 1 together. */
export const SCALES = ['window_animation_scale', 'transition_animation_scale', 'animator_duration_scale'];
const DEMO = 'com.android.systemui.demo';
/**
 * Packages that would show up in a capture (in app lists, as pop-ups): Android's SafetyCore, contact keys and package
 * verifiers, hidden for the user while capturing (pm install-existing brings one back). agent-device's own helper
 * stays: the tour reads the screen through it.
 */
const HELPERS = /^(.*\.safetycore|.*contactkeys.*|.*\.verifier)$/;

export const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

export class CapturePreflightError extends Error {}

export class Emulator {
  private resized = {size: false, density: false};
  private demoActive = false;
  width = 0;
  height = 0;
  density = 0;
  theme: 'light' | 'dark' = 'light';
  /** The battery level the status bar shows. */
  battery = 100;
  private saved = new Map<string, string>();
  private clockSet = false;
  private removedHelpers = new Set<string>();
  private savedLocales = new Map<string, string>();
  private originalNight: string | undefined;
  private originalNavigation: string | undefined;
  private network: {wifi: string; data: string} | undefined;

  constructor(readonly serial: string) {}

  adb(...words: (string | number)[]): string {
    const run = spawnSync('adb', ['-s', this.serial, ...words.map(String)], {encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 300_000});
    if (run.status !== 0) throw new Error(`adb ${words.join(' ')} failed: ${(run.stderr || run.stdout || '').trim()}`);
    return run.stdout;
  }

  shell(...words: (string | number)[]): string { return this.adb('shell', ...words); }

  /** A shell command that may fail without stopping the capture. */
  try(...words: (string | number)[]): string { try { return this.shell(...words); } catch { return ''; } }

  setting(namespace: 'global' | 'system' | 'secure', key: string, value?: string): string {
    if (value === undefined) { const read = this.shell('settings', 'get', namespace, key).trim(); return read === 'null' ? '' : read; }
    this.shell('settings', 'put', namespace, key, value);
    return value;
  }

  /** Whether the serial is an emulator (a phone is refused). */
  isEmulator(): boolean { return (this.try('getprop', 'ro.kernel.qemu') + this.try('getprop', 'ro.boot.qemu')).includes('1'); }

  private requireEmulator() {
    if (!this.isEmulator()) throw new CapturePreflightError(`${this.serial} is not an emulator. Use a dedicated Android emulator for capture.`);
  }

  /** Remember a setting to put back on restore, then set it. */
  private change(namespace: 'global' | 'system', key: string, value: string) {
    if (!this.saved.has(`${namespace}/${key}`)) this.saved.set(`${namespace}/${key}`, this.setting(namespace, key));
    this.setting(namespace, key, value);
  }

  /** Refuse existing overrides before the tour takes ownership of the emulator. */
  checkReady() {
    this.requireEmulator();
    let display: string;
    try { display = this.shell('wm', 'size') + this.shell('wm', 'density'); }
    catch (error) {
      throw new CapturePreflightError(`Could not check the display on ${this.serial}. Verify the emulator is running and retry.`, {cause: error});
    }
    if (/Override/.test(display))
      throw new CapturePreflightError('The emulator still has a display override. Run `npx screenshot-studio reset` to clear it, or use another emulator.');
  }

  /** Save settings, allow demo mode and hide helpers during capture. */
  prepare(options: {offline: boolean; animations: boolean}) {
    this.originalNight = this.shell('cmd', 'uimode', 'night').match(/\b(auto|no|yes|custom)\b/)?.[1];
    this.originalNavigation = this.try('cmd', 'overlay', 'list').match(/\[x\]\s+(\S*navbar\.\S+)/)?.[1];
    if (options.offline) this.network = {wifi: this.setting('global', 'wifi_on'), data: this.setting('global', 'mobile_data')};
    this.try('input', 'keyevent', 'KEYCODE_WAKEUP');
    this.try('wm', 'dismiss-keyguard');
    this.try('cmd', 'overlay', 'enable-exclusive', '--category', 'com.android.internal.systemui.navbar.gestural');
    this.change('system', 'font_scale', '1.0');
    this.change('global', 'heads_up_notifications_enabled', '0');
    this.change('global', 'auto_time', this.setting('global', 'auto_time') || '1');
    this.change('system', 'accelerometer_rotation', '0');
    this.change('system', 'user_rotation', '0');
    for (const key of SCALES) this.change('global', key, options.animations ? '1' : '0');
    this.change('global', 'sysui_demo_allowed', '1');
    for (const line of this.try('pm', 'list', 'packages').split(/\s+/)) {
      const name = line.replace(/^package:/, '');
      if (HELPERS.test(name) && this.try('pm', 'uninstall', '--user', '0', name).includes('Success')) this.removedHelpers.add(name);
    }
    this.snapshotHelper();
    this.try('pkill', '-f', 'uiautomator');
    this.try('cmd', 'notification', 'snooze', '--for', '3600000', 'all');
    if (options.offline) { this.try('svc', 'wifi', 'disable'); this.try('svc', 'data', 'disable'); }
  }

  /**
   * agent-device reads the screen through a helper app. Its daemon remembers installing it, so when something else
   * removed it (an older capture tool), it is installed again here from agent-device's own package.
   */
  private snapshotHelper() {
    const pkg = 'com.callstack.agentdevice.snapshothelper';
    if (this.try('pm', 'list', 'instrumentation').includes(pkg)) return;
    this.try('pm', 'install-existing', '--user', '0', pkg);
    if (this.try('pm', 'list', 'instrumentation').includes(pkg)) return;
    for (let dir = __dirname; dir !== path.dirname(dir); dir = path.dirname(dir)) {
      const dist = path.join(dir, 'node_modules', 'agent-device', 'android', 'snapshot-helper', 'dist');
      const apk = fs.existsSync(dist) && fs.readdirSync(dist).find(name => name.endsWith('.apk'));
      if (apk) { this.adb('install', '-r', '-t', path.join(dist, apk)); return; }
    }
    throw new Error(`agent-device's snapshot helper (${pkg}) is missing from the emulator and its APK was not found: reinstall screenshot-studio.`);
  }

  demo(command: string, extras: Record<string, string | number> = {}) {
    if (command === 'enter' || command === 'exit') this.demoActive = command === 'enter';
    this.try('am', 'broadcast', '-a', DEMO, '--es', 'command', command, ...Object.entries(extras).flatMap(([key, value]) => ['--es', key, String(value)]));
  }

  /** Demo mode: 9:41, a full battery, full Wi-Fi, no mobile signal, SIM, airplane icon or notifications. */
  statusBar(battery = this.battery) {
    this.demo('exit');
    this.demo('enter');
    this.demo('clock', {hhmm: '0941'});
    this.demo('battery', {level: battery, plugged: 'false'});
    this.demo('notifications', {visible: 'false'});
    this.demo('network', {wifi: 'show', level: 4, fully: 'true', mobile: 'hide', sims: 0, airplane: 'hide'});
  }

  async resize(width: number, height: number, density: number, settle = 2000) {
    this.demo('exit');
    this.shell('wm', 'size', `${width}x${height}`);
    this.resized.size = true;
    this.shell('wm', 'density', density);
    this.resized.density = true;
    Object.assign(this, {width, height, density});
    await sleep(settle);
    this.statusBar();
  }

  async night(on: boolean, settle = 2000) {
    this.shell('cmd', 'uimode', 'night', on ? 'yes' : 'no');
    this.theme = on ? 'dark' : 'light';
    await sleep(settle);
  }

  async rotate(landscape: boolean, settle = 4000) {
    this.setting('system', 'accelerometer_rotation', '0');
    this.setting('system', 'user_rotation', landscape ? '1' : '0');
    await sleep(settle);
  }

  /** The emulator's clock at today's hh:mm, matching the status bar; the host's time comes back on restore. */
  setClock(hhmm = '09:41') {
    const [hour, minute] = hhmm.split(':').map(Number);
    const moment = new Date();
    moment.setHours(hour, minute, 0, 0);
    this.clockSet = true;
    this.setting('global', 'auto_time', '0');
    this.shell('cmd', 'alarm', 'set-time', moment.getTime());
  }

  /** The app's own language (Android 13+), checked; empty resets it to the system language. */
  appLocale(pkg: string, locale: string) {
    if (!this.savedLocales.has(pkg)) {
      const current = this.shell('cmd', 'locale', 'get-app-locales', pkg, '--user', 'current').match(/are \[([^\]]*)\]/)?.[1];
      if (current === undefined) throw new Error(`Could not read the original language for ${pkg}; capture has not changed it.`);
      this.savedLocales.set(pkg, current);
    }
    this.shell('cmd', 'locale', 'set-app-locales', pkg, '--user', 'current', '--locales', locale);
    const read = this.shell('cmd', 'locale', 'get-app-locales', pkg, '--user', 'current');
    if (read.match(/are \[([^\]]*)\]/)?.[1] !== locale) throw new Error(`The app's language did not switch to ${locale || 'the system language'}: ${read.trim()}`);
  }

  /** The display as PNG. Some emulators print a warning (several displays) first: the image starts at its signature. */
  screenshot(): Buffer {
    const run = spawnSync('adb', ['-s', this.serial, 'exec-out', 'screencap', '-p'], {maxBuffer: 64 * 1024 * 1024});
    const raw = run.stdout as Buffer;
    const start = raw.indexOf(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    if (run.status !== 0 || start < 0) throw new Error(`${this.serial} sent no screenshot: ${String(run.stderr || raw.subarray(0, 200))}`);
    return raw.subarray(start);
  }

  /** Install an APK. Low storage: reinstall from scratch, then trim caches; another machine's debug key: reinstall. */
  install(apk: string, pkg: string) {
    for (let attempt = 0; attempt < 3; attempt++) {
      let out: string;
      try { out = this.adb('install', '-r', '-t', apk); } catch (error) { out = (error as Error).message; }
      if (out.includes('Success')) return;
      const full = /INSUFFICIENT_STORAGE|not enough space/i.test(out);
      if (full && attempt === 0) this.try('pm', 'uninstall', pkg) || this.adbTry('uninstall', pkg);
      else if (full && attempt === 1) this.try('pm', 'trim-caches', '64G');
      else if (full) throw new Error(`${this.serial} is out of storage, so ${path.basename(apk)} can't be installed. Uninstall apps you don't capture from it (adb -s ${this.serial} uninstall <package>), or wipe its data (Android Studio → Device Manager → Wipe Data).`);
      else if (/UPDATE_INCOMPATIBLE/.test(out) && attempt === 0) this.adbTry('uninstall', pkg);
      else throw new Error(`Installing ${apk} failed: ${out.trim()}`);
    }
    throw new Error(`Installing ${apk} failed after three tries.`);
  }

  private adbTry(...words: string[]) { try { return this.adb(...words); } catch { return ''; } }

  /** Undo what an interrupted run can leave behind: display overrides, demo mode, dark mode, no animations, no network. */
  reset() {
    this.requireEmulator();
    this.demo('exit');
    for (const words of [['wm', 'size', 'reset'], ['wm', 'density', 'reset'], ['cmd', 'uimode', 'night', 'no'], ['svc', 'wifi', 'enable'], ['svc', 'data', 'enable']]) this.try(...words);
    for (const key of SCALES) this.setting('global', key, '1');
    this.setting('global', 'heads_up_notifications_enabled', '1');
    this.setting('global', 'auto_time', '1');
    this.setting('system', 'accelerometer_rotation', '1');
  }

  /** Put everything back, even after a failure; returns what could not be. */
  restore(options: {pkg?: string; uninstall?: boolean}): string[] {
    const failed: string[] = [];
    const step = (name: string, run: () => unknown) => { try { run(); } catch (error) { failed.push(`${name}: ${(error as Error).message}`); } };
    if (options.pkg) step('stop the app', () => this.shell('am', 'force-stop', options.pkg!));
    for (const [pkg, locale] of this.savedLocales) step('app language', () => this.appLocale(pkg, locale));
    if (this.demoActive) step('demo mode', () => this.demo('exit'));
    if (this.originalNight) step('night mode', () => this.shell('cmd', 'uimode', 'night', this.originalNight!));
    if (this.originalNavigation) step('navigation', () => this.shell('cmd', 'overlay', 'enable-exclusive', '--category', this.originalNavigation!));
    if (this.resized.size) step('display size', () => this.shell('wm', 'size', 'reset'));
    if (this.resized.density) step('display density', () => this.shell('wm', 'density', 'reset'));
    if (this.clockSet) step('clock', () => this.shell('cmd', 'alarm', 'set-time', Date.now()));
    for (const [where, value] of this.saved) {
      const [namespace, key] = where.split('/') as ['global' | 'system', string];
      step(key, () => value ? this.setting(namespace, key, value) : this.shell('settings', 'delete', namespace, key));
    }
    for (const pkg of this.removedHelpers) step(`restore ${pkg}`, () => this.shell('pm', 'install-existing', '--user', '0', pkg));
    if (this.network) {
      const {wifi, data} = this.network;
      if (/^[01]$/.test(wifi)) step('Wi-Fi', () => this.shell('svc', 'wifi', wifi === '1' ? 'enable' : 'disable'));
      if (/^[01]$/.test(data)) step('mobile data', () => this.shell('svc', 'data', data === '1' ? 'enable' : 'disable'));
    }
    if (options.uninstall && options.pkg) step('uninstall', () => this.adb('uninstall', options.pkg!));
    return failed;
  }
}
