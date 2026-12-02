import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {atomicJson, readJson} from './project';
import {inside} from './workspace/store';

export const OUTPUT_RECORD = '.studio-outputs.json';

export function imageDigest(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** Update this locale's record. Only a complete gallery set can retire an older output. */
export function recordOutputs(dir: string, written: Map<string, string>, complete: boolean, prune: boolean,
  warn: (message: string, file: string) => void, log: (message: string) => void): void {
  const file = path.join(dir, OUTPUT_RECORD);
  const previous = readJson<Record<string, string>>(file, {});
  const records = new Map(Object.entries(previous));
  for (const [name, digest] of written) records.set(path.relative(dir, name).split(path.sep).join('/'), digest);

  if (complete && Object.keys(previous).length) {
    const root = fs.realpathSync(dir);
    const writtenIds = new Set([...written.keys()].map(name => fs.statSync(name).ino));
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
        fs.unlinkSync(target);
        log(`deleted ${label} (no card writes it any more)`);
      } else {
        records.set(relative, digest);
        warn(`${label} is no longer in the gallery; delete it, or export with --prune`, label);
      }
    }
  }
  if (written.size || records.size !== Object.keys(previous).length) atomicJson(file, Object.fromEntries(records));
}
