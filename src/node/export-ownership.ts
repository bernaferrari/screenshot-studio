import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {readJson} from './project';
import {inside} from './workspace/store';

export const OUTPUT_RECORD = '.studio-outputs.json';

export function imageDigest(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

export interface FileChange {file: string; action: 'create' | 'replace' | 'delete'}

/** Each file is staged on its destination filesystem. */
export class ExportFiles {
  private expected = new Map<string, string | null>();
  private folders = new Map<string, string>();
  private pending = new Map<string, string | null>();

  constructor(private dryRun = false) {}

  changes(report: string): FileChange[] {
    const describe = (file: string, remove = false): FileChange =>
      ({file, action: remove ? 'delete' : fs.existsSync(file) ? 'replace' : 'create'});
    return [...Array.from(this.pending, ([file, staged]) => describe(file, !staged)), describe(report)];
  }

  private folder(file: string): string {
    const parent = this.dryRun ? os.tmpdir() : path.dirname(file);
    let folder = this.folders.get(parent);
    if (!folder) {
      fs.mkdirSync(parent, {recursive: true});
      folder = fs.mkdtempSync(path.join(parent, '.studio-export-'));
      this.folders.set(parent, folder);
    }
    return folder;
  }

  write(file: string, data: string | Buffer) {
    if (this.pending.has(file)) throw new Error(`Several outputs write ${file}. Give each gallery and language a unique destination.`);
    const staged = path.join(this.folder(file), `new-${this.pending.size}${path.extname(file)}`);
    fs.writeFileSync(staged, data);
    this.pending.set(file, staged);
  }

  staged(file: string): string {
    const staged = this.pending.get(file);
    if (!staged) throw new Error(`Missing rendered card ${file}. Export the whole gallery again.`);
    return staged;
  }

  retire(file: string) {
    if (!this.pending.has(file)) this.pending.set(file, null);
  }

  /** Guard a user-managed file against edits made while another language was rendering. */
  expect(file: string, hash: string | null) {
    this.expected.set(file, hash);
  }

  validate() {
    for (const [file, hash] of this.expected) {
      const stat = fs.lstatSync(file, {throwIfNoEntry: false});
      if (stat ? !stat.isFile() || imageDigest(fs.readFileSync(file)) !== hash : hash !== null)
        throw new Error(`${file} changed during export. Review the edit and run export again.`);
    }
    for (const file of this.pending.keys()) {
      const old = fs.lstatSync(file, {throwIfNoEntry: false});
      if (old && !old.isFile()) throw new Error(`Cannot replace ${file}. Choose a regular file for this output.`);
    }
  }

  publish() {
    for (const [file, staged] of this.pending) {
      if (staged) fs.renameSync(staged, file);
      else fs.rmSync(file, {force: true});
    }
  }

  cleanup() {
    for (const folder of this.folders.values()) fs.rmSync(folder, {recursive: true, force: true});
  }
}

/** Update this locale's record. Only a complete gallery set can retire an older output. */
export function recordOutputs(outputs: ExportFiles, dir: string, written: Map<string, string>, complete: boolean, prune: boolean,
  warn: (message: string, file: string) => void, log: (message: string) => void): void {
  const file = path.join(dir, OUTPUT_RECORD);
  const previous = readJson<Record<string, string>>(file, {});
  const records = new Map(Object.entries(previous));
  for (const [name, digest] of written) records.set(path.relative(dir, name).split(path.sep).join('/'), digest);

  if (complete && Object.keys(previous).length) {
    const root = fs.realpathSync(dir);
    const writtenIds = new Set([...written.keys()].map(name => fs.statSync(name, {throwIfNoEntry: false})?.ino));
    for (const [relative, digest] of Object.entries(previous)) {
      const target = path.resolve(dir, relative);
      if (written.has(target)) continue;
      records.delete(relative);
      if (!/\.(png|jpe?g|webp)$/i.test(relative) || path.isAbsolute(relative) || !inside(dir, target)) continue;
      const stat = fs.lstatSync(target, {throwIfNoEntry: false});
      if (!stat?.isFile() || writtenIds.has(stat.ino)) continue;
      const physical = fs.realpathSync(target);
      if (physical !== path.resolve(root, relative) || !inside(root, physical) || inside(path.join(root, 'raw'), physical)) continue;
      if (imageDigest(fs.readFileSync(target)) !== digest) continue;
      const label = path.basename(dir) + '/' + relative;
      if (prune) {
        outputs.expect(target, digest);
        outputs.retire(target);
        log(`pruning ${label} (no card writes it any more)`);
      } else {
        records.set(relative, digest);
        warn(`${label} is no longer in the gallery; delete it, or export with --prune`, label);
      }
    }
  }
  if (written.size || records.size !== Object.keys(previous).length) outputs.write(file, JSON.stringify(Object.fromEntries(records), null, 2) + '\n');
}
