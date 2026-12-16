const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const {spawnSync} = require('node:child_process');
const cli = require.resolve('../studio/studio.cjs');
const {validate, readJson, writeJson} = require(cli);

function folder(t) {
  const app = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-test-'));
  t.after(() => fs.rmSync(app, {recursive: true, force: true}));
  return app;
}
function run(cwd, args, input) {
  const r = spawnSync(process.execPath, [cli, ...args], {cwd, input, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024});
  assert.equal(r.status, 0, r.stderr || r.stdout);
  return r.stdout;
}
function mcp(app, calls) {
  const requests = [{method: 'tools/list'}, ...calls.map(([name, args]) => ({method: 'tools/call', params: {name, arguments: args}}))];
  const input = requests.map((request, id) => JSON.stringify({jsonrpc: '2.0', id, ...request})).join('\n') + '\n';
  const [catalog, ...responses] = run(app, ['mcp'], input).trim().split('\n').map(line => JSON.parse(line).result);
  assert.equal(responses.length, calls.length);
  for (const [i, response] of responses.entries()) {
    const tool = catalog.tools.find(t => t.name === calls[i][0]);
    assert.ok(!response.isError, response.content.find(c => c.type === 'text')?.text);
    assert.deepEqual(validate(response.structuredContent, tool.outputSchema), [], tool.name);
  }
  return responses;
}
function snapshot(root) {
  return Object.fromEntries(fs.readdirSync(root, {recursive: true}).sort().filter(f => fs.statSync(path.join(root, f)).isFile())
    .map(f => [f, crypto.createHash('sha256').update(fs.readFileSync(path.join(root, f))).digest('hex')]));
}

test('the CLI and MCP share an installed catalog, guides and examples before init', t => {
  const app = folder(t);
  const manifest = JSON.parse(run(app, ['manifest', '--json']));
  for (const command of Object.values(manifest.commands)) if (command.json) assert.ok(command.outputSchema, command.usage);
  assert.ok(manifest.commands.explore.flags.some(f => f.name === '--compare' && f.type === 'boolean'));
  assert.equal(manifest.tools.find(t => t.name === 'render_card').annotations.readOnlyHint, true);
  assert.equal(manifest.tools.find(t => t.name === 'export').annotations.readOnlyHint, false);
  assert.match(run(app, ['docs', 'themes/shaders']), /shade/);
  assert.match(run(app, ['docs', 'examples/duo']), /secondary/);
  assert.match(run(app, ['docs', 'full']), /# AI agents/);
  assert.match(run(app, ['docs']), /themes\/layouts/);
  assert.equal(JSON.parse(run(app, ['search', 'two phones side by side', '--json'])).matches[0].topic, 'examples/duo');
  run(app, ['skill', '--install', '.']);
  assert.ok(fs.existsSync(path.join(app, '.agents/skills/store-screenshots/SKILL.md')));
  const [docs, example] = mcp(app, [['get_docs', {topic: 'layouts'}], ['list_examples', {name: 'element-callout', render: true}]]);
  assert.match(docs.structuredContent.content, /duo/);
  assert.ok(example.content.some(c => c.type === 'image'));
  assert.ok(!fs.existsSync(path.join(app, 'store-listing')));
});

test('previews, comparisons and experiments leave the exported baseline and source untouched', {timeout: 120000}, t => {
  const app = folder(t);
  const raw = path.resolve(__dirname, '../templates/demo/en-US/raw/phone');
  const [setup] = mcp(app, [['init_listing', {app: '.', screenshots: raw, name: 'WiFi Weakspot', theme: 'aurora'}]]);
  const listing = setup.structuredContent.listing;
  const copyFile = path.join(listing, 'en-US/copy.json');
  const copy = readJson(path.resolve(__dirname, '../templates/demo/en-US/copy.json'));
  copy['feature-graphic'] = {title: '', tagline: 'Find Wi-Fi weak spots.'};
  writeJson(copyFile, copy);
  mcp(app, [['check', {}], ['export', {gallery: 'phone'}]]);
  copy.home.title = 'See your\n*signal.*';
  writeJson(copyFile, copy);
  const before = snapshot(app);
  const card = {gallery: 'phone', card: 'home'};
  const [render, compare, gallery, layouts, review] = mcp(app, [
    ['render_card', card], ['compare_card', card], ['preview_gallery', {gallery: 'phone'}],
    ['explore', {...card, layouts: 'big,duo'}], ['review', {}],
  ]);
  for (const result of [render, compare, gallery, layouts]) assert.ok(result.content.some(c => c.type === 'image' && c.data.length > 1000));
  assert.ok(render.structuredContent.visualChange.changedPercent > 0);
  assert.deepEqual(compare.structuredContent.labels, ['Last export', 'Current']);
  assert.equal(gallery.structuredContent.labels.length, 3);
  assert.deepEqual(layouts.structuredContent.labels, ['big', 'duo']);
  assert.ok(review.structuredContent.changes.some(c => c.file === render.structuredContent.file && c.visualChange.changedPercent > 0));
  assert.deepEqual(snapshot(app), before);
});
