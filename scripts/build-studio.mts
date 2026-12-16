// Builds studio/, the runtime the package ships (served to each app at its store-listing/studio/ address), from src/:
//   studio.cjs   every command and the Node library (src/cli, src/node, src/core), one file
//   render.js    the card renderer (src/renderer/render.ts), loaded by preview.html
//   shapes.js    helpers themes import (src/renderer/shapes.ts)
//   devices3d.js real 3D devices for frames with a --depth (src/renderer/devices3d.ts, with three.js), loaded on demand
//   types.d.ts   types for themes and tools; schemas/ (generated from them) for checks and editor autocomplete
// The editor (studio/index.html, studio/assets/) is built separately by `npm run build:ui`.
import fs from 'node:fs';
import path from 'node:path';
import {guideBundle} from './guide-bundle.mjs';
import {build} from 'rolldown';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'studio');
const KEEP = new Set(['index.html', 'assets']);

// Start clean, except the editor build. studio/ isn't committed: a fresh checkout has none.
fs.mkdirSync(out, {recursive: true});
for (const entry of fs.readdirSync(out)) if (!KEEP.has(entry)) fs.rmSync(path.join(out, entry), {recursive: true, force: true});

const banner = '// Built from https://github.com/bernaferrari/screenshot-studio (src/). Edit the source, not this file.';
// devices3d.js bundles three.js, which asks for its notice to travel with it.
const THREE_NOTICE = `/*! three.js r${JSON.parse(fs.readFileSync(path.join(root, 'node_modules/three/package.json'), 'utf8')).version.split('.')[1]}, https://threejs.org\n${fs.readFileSync(path.join(root, 'node_modules/three/LICENSE'), 'utf8').trim()} */`;
await build({
  input: path.join(root, 'src/cli/main.ts'),
  platform: 'node',
  external: [/^node:/, 'playwright', 'agent-device', 'tailwindcss'],
  output: {file: path.join(out, 'studio.cjs'), format: 'cjs', codeSplitting: false, banner: `#!/usr/bin/env node\n${banner}`},
});
for (const [entry, file] of [['src/renderer/render.ts', 'render.js'], ['src/renderer/shapes.ts', 'shapes.js'], ['src/renderer/devices3d.ts', 'devices3d.js']]) {
  await build({
    input: path.join(root, entry),
    platform: 'browser',
    // The app's own theme sits beside the studio folder and loads at runtime; 3D devices load only when a theme asks.
    external: ['../theme.js', './devices3d.js'],
    output: {file: path.join(out, file), format: 'esm', codeSplitting: false, banner: file === 'devices3d.js' ? `${banner}\n${THREE_NOTICE}` : banner,
      minify: file === 'devices3d.js'},
  });
}
fs.chmodSync(path.join(out, 'studio.cjs'), 0o755);
// Marks the served files (render.js, shapes.js, themes' imports) as ES modules.
fs.writeFileSync(path.join(out, 'package.json'), JSON.stringify({private: true, type: 'module'}, null, 2) + '\n');
// The version the MCP server reports, from package.json.
fs.writeFileSync(path.join(out, 'VERSION'), JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version + '\n');

for (const file of ['preview.html', 'studio.css', 'layouts.css']) fs.copyFileSync(path.join(root, 'src/renderer', file), path.join(out, file));
fs.copyFileSync(path.join(root, 'src/core/types.d.ts'), path.join(out, 'types.d.ts'));
// The helpers' types, for themes that import screenshot-studio/shapes (emitted by tsconfig.shapes.json).
const shapesTypes = path.join(root, '.shapes-types/renderer/shapes.d.ts');
fs.writeFileSync(path.join(out, 'shapes.d.ts'), fs.readFileSync(shapesTypes, 'utf8').replace(/(["'])\.\.\/core\/types(\.js)?\1/g, "'./types.js'"));
// The Node bundle is CommonJS. Keep its declaration tree in a matching package scope
// so both NodeNext and bundler consumers resolve the emitted relative imports.
const declarations = path.join(out, 'declarations');
fs.cpSync(path.join(root, '.shapes-types'), declarations, {recursive: true});
fs.copyFileSync(path.join(root, 'src/core/types.d.ts'), path.join(declarations, 'core/types.d.ts'));
fs.writeFileSync(path.join(declarations, 'package.json'), JSON.stringify({type: 'commonjs'}));
fs.cpSync(path.join(root, 'schemas'), path.join(out, 'schemas'), {recursive: true});

fs.writeFileSync(path.join(out, 'llms-full.txt'), guideBundle());

console.log(`studio/ built: ${fs.readdirSync(out).sort().join(', ')}`);
