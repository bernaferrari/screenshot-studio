import fs from 'node:fs';
import path from 'node:path';

/** Keep the web download and the npm package in sync. */
export function guideBundle() {
  const root = path.resolve(import.meta.dirname, '..');
  const guides = fs.readdirSync(path.join(root, 'docs')).filter(file => file.endsWith('.md')).sort().map(file => 'docs/' + file);
  guides.push('skills/store-screenshots/SKILL.md');
  return guides.map(file => fs.readFileSync(path.join(root, file), 'utf8')).join('\n\n');
}
