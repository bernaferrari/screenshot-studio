import fs from 'node:fs';
import path from 'node:path';
import type {Schema} from '../core/validate';
import {HELP, usage} from '../cli/commands';
import {parseCli} from './cli-args';
import {installSkill, SKILL_FILES} from './skill';
import {themes} from './init';

const root = path.resolve(__dirname, '..');
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');
const guides = () => fs.readdirSync(path.join(root, 'docs')).filter(f => f.endsWith('.md')).sort().map(f => f.slice(0, -3));

function sections() {
  const result = new Map<string, string>();
  for (const guide of guides()) {
    const body = read('docs/' + guide + '.md');
    result.set(guide, body);
    for (const section of body.split(/(?=^## )/m).slice(1)) {
      const slug = section.split('\n')[0].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      result.set(guide + '/' + slug, section.trim());
    }
  }
  result.set('skill', read('skills/store-screenshots/SKILL.md'));
  return result;
}

const aliases: Record<string, string> = {layouts: 'themes/layouts', callouts: 'setup/cards', shaders: 'themes/shaders'};
export function documentation(topic?: string) {
  if (topic?.startsWith('examples/')) return {topic, content: JSON.stringify(examples(topic.slice(9)).examples[0], null, 2)};
  const docs = sections();
  if (!topic) return {topics: [...docs.keys(), ...Object.keys(aliases), 'full']};
  const content = topic === 'full' ? read('studio/llms-full.txt')
    : docs.get(Object.hasOwn(aliases, topic) ? aliases[topic] : topic);
  if (!content) throw new Error('Unknown topic "' + topic + '". Run screenshot-studio docs for available topics.');
  return {topic, content};
}

export const layouts = ['big', 'hang', 'duo', 'big tilt', 'big 3d', 'big flat'];
export function examples(name?: string) {
  const single = {feature: 'home', raw: 'phone/01-home.jpg'};
  const box = {x: 52, y: 274, w: 590, h: 216, mag: 1.21, radius: 24};
  const items = [
    ...layouts.map(layout => ({
      name: layout.replace('big ', ''), file: 'gallery.json', topic: 'layouts',
      description: layout === 'duo' ? 'Two phones side by side, with overlapping screens' : layout === 'hang' ? 'Device hanging from the top with copy below' : 'Large device with layout ' + layout,
      snippet: layout === 'duo' ? {feature: single.feature, layout, devices: [{role: 'primary', raw: single.raw}, {role: 'secondary', raw: 'phone/02-coverage.jpg'}]} : {...single, layout},
    })),
    {name: 'panorama', description: 'Continuous gradient across the whole strip', file: 'theme.ts', topic: 'themes/typescript', snippet: read('themes/starter/theme.ts')},
    {name: 'callout', description: 'Magnify a rectangle in capture pixels', file: 'gallery.json', topic: 'callouts', snippet: {...single, layout: 'big', callouts: [{...box}]}},
    {name: 'element-callout', description: 'Follow a UI element across languages. Replace target with a path from the capture’s .nodes.json. The demo includes an illustrative node map.', file: 'gallery.json', topic: 'callouts', snippet: {...single, layout: 'big', callouts: [{...box, target: '0/1', targetMode: 'element'}]}},
  ];
  const selected = name ? items.filter(item => item.name === name) : items;
  if (!selected.length) throw new Error('Choose an example from ' + items.map(i => i.name).join(', '));
  return {examples: selected, themes: themes()};
}

export function searchDocs(query: string) {
  const terms = [...new Set(query.toLowerCase().match(/[\p{L}\p{N}]+/gu))];
  if (!terms.length) throw new Error('Enter words to search, e.g. "two phones side by side".');
  const entries = [...examples().examples.map(e => ['examples/' + e.name, e.description] as const),
    ...[...sections()].filter(([key]) => key.includes('/') || key === 'skill')];
  const matches = entries.map(([topic, body]) => {
    const score = (line: string) => terms.filter(term => line.toLowerCase().includes(term)).length;
    const line = body.split('\n').sort((a, b) => score(b) - score(a))[0];
    return {topic, score: score(topic + ' ' + line), excerpt: line.slice(0, 300)};
  }).filter(m => m.score).sort((a, b) => b.score - a.score).slice(0, 10);
  return {query, matches};
}

export async function manifest() {
  const {toolCatalog} = await import('./mcp');
  const tools = toolCatalog();
  const schemas = new Map(tools.map(t => [t.name, t.outputSchema]));
  const responseSchemas: Record<string, Schema> = {
    manifest: {type: 'object', required: ['version', 'commands', 'tools', 'topics', 'themes']},
    docs: {type: 'object', anyOf: [{required: ['topics']}, {required: ['topic', 'content']}]},
    search: {type: 'object', required: ['query', 'matches']},
    examples: schemas.get('list_examples')!,
    explore: {...schemas.get('explore')!, required: ['image', 'labels', 'results']},
    screen: {type: 'object', required: ['device', 'width', 'height', 'image', 'elements']},
  };
  const commands = Object.fromEntries(Object.entries(HELP).map(([name, command]) => {
    const flags = command.options?.filter(([arg]) => arg.startsWith('--')).map(([arg, description]) => ({
      name: arg.split(' ')[0], type: arg.includes(' ') ? 'string' : 'boolean', description,
    })) ?? [];
    const json = flags.some(f => f.name === '--json');
    return [name, {...command, flags, json, ...(json && {outputSchema: responseSchemas[name] ?? schemas.get(name)})}];
  }));
  return {version: read('studio/VERSION').trim(), commands, tools, ...documentation(), themes: themes()};
}

export async function run(name: string, argv: string[]) {
  if (name === 'skill') {
    const {values} = parseCli(argv, {install: {type: 'string'}}, {usage: usage(name)});
    if (values.install) for (const file of SKILL_FILES) console.log(installSkill(path.resolve(values.install), file), file);
    else console.log(documentation('skill').content);
    return 0;
  }
  const {values, positionals} = parseCli(argv, {json: {type: 'boolean'}, ...(name === 'examples' && {out: {type: 'string' as const}})}, {allowPositionals: true, usage: usage(name)});
  if (positionals.length > (name === 'manifest' ? 0 : 1) && name !== 'search') throw new Error(usage(name));
  const [topic] = positionals;
  const result = name === 'manifest' ? await manifest() : name === 'docs' ? documentation(topic) :
    name === 'search' ? searchDocs(positionals.join(' ')) : examples(topic);
  if (values.out) {
    if (!topic) throw new Error('Choose an example name before --out.');
    const {reference, savePreview} = await import('./preview');
    Object.assign(result, {image: savePreview(await reference(topic), values.out)});
  }
  if (values.json || name === 'manifest' || name === 'examples') console.log(JSON.stringify(result, null, 2));
  else if ('matches' in result) console.log(result.matches.map(m => m.topic + '  ' + m.excerpt).join('\n') || 'No matches. Try screenshot-studio docs.');
  else if ('content' in result) console.log(result.content);
  else if ('topics' in result) console.log(result.topics?.join('\n'));
  return 0;
}
