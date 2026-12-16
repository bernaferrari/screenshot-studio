const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createWorkspaceStore } = require("../studio/studio.cjs");
const { serve } = require("../studio/studio.cjs");
function fixture(t) {
  const root = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "studio-workspace-")),
  );
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (file, value) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(
      file,
      typeof value === "object" ? JSON.stringify(value) : value,
    );
  };
  const app = (name) => {
    const repo = path.join(root, name),
      listing = path.join(repo, "store-listing");
    write(path.join(listing, "studio.json"), {
      app: name,
      defaultLocale: "en-US",
      locales: ["en-US", "de-DE"],
    });
    write(path.join(listing, "profiles.json"), {
      phone: { width: 400, height: 800, captureWidth: 1080, captureHeight: 2340 },
      tablet7: { width: 800, height: 1200 },
    });
    write(path.join(listing, "gallery.json"), {
      phone: [{ feature: "home", raw: "phone/home.png" }],
      tablet7: { inherits: "phone", cards: [{}] },
    });
    write(path.join(listing, "en-US/copy.json"), {
      home: { title: "Hello", body: "World" },
    });
    write(path.join(listing, "de-DE/copy.json"), {
      home: { title: "Hallo", body: "" },
    });
    fs.cpSync(path.join(__dirname, "fixtures/golden/en-US/raw/phone/01-home.png"), path.join(listing, "en-US/raw/phone/home.png"));
    write(path.join(listing, "en-US/raw/phone/home.nodes.json"), { nodes: [] });
    write(path.join(listing, "en-US/phone/01-home.jpg"), "export");
    write(path.join(listing, "en-US/tablet7/01-home.jpg"), "export");
    return repo;
  };
  return {
    root,
    write,
    app,
    store: createWorkspaceStore({
      registryFile: path.join(root, ".workspace/projects.json"),
    }),
  };
}
test("projects persist, deduplicate canonical folders, and removal preserves their files", async (t) => {
  const f = fixture(t),
    repo = f.app("First");
  const [project] = await f.store.add([path.join(repo, "store-listing")]);
  fs.symlinkSync(repo, path.join(f.root, "alias"));
  assert.equal(
    (await f.store.add([repo, path.join(f.root, "alias")]))[0].id,
    project.id,
  );
  assert.equal((await f.store.list()).length, 1);
  const reopened = createWorkspaceStore({ registryFile: f.store.registryFile });
  assert.equal(reopened.get(project.id).root, repo);
  await reopened.update(project.id, { root: repo, name: "My listing" });
  assert.equal((await reopened.list())[0].name, "My listing");
  await reopened.remove(project.id);
  assert.equal(
    fs.existsSync(path.join(repo, "store-listing/gallery.json")),
    true,
  );
  assert.equal((await reopened.list()).length, 0);
});
test("coverage resolves inherited galleries and counts only actual locale files", async (t) => {
  const f = fixture(t);
  await f.store.add([f.app("Coverage")]);
  const [project] = await f.store.list();
  assert.equal(project.cardCount, 2);
  assert.equal(project.completeLocales, 1);
  assert.deepEqual(
    project.locales.map((l) => [
      l.translated,
      l.captures,
      l.layouts,
      l.exports,
      l.next,
    ]),
    [
      [2, 1, 0, 2, "review"],
      [1, 0, 0, 0, "copy"],
    ],
  );
  assert.equal(project.totals.expectedCaptures, 2); // One unique capture in each language.
  assert.equal(project.totals.expectedLayouts, 0); // No callouts, so no layout map is needed.
  assert.equal(project.totals.expectedExports, 4);
  assert.equal(project.previews.length, 2);
});
test("folder discovery skips build trees and reports connected projects and image libraries", async (t) => {
  const f = fixture(t),
    app = f.app("Found");
  await f.store.add([app]);
  f.app("node_modules/Hidden");
  f.write(path.join(f.root, "Library/screenshots/one.png"), "png");
  f.write(path.join(f.root, "Library/screenshots/two.webp"), "webp");
  const result = await f.store.discover(f.root);
  assert.equal(result.projects.length, 2);
  assert(result.projects.find((p) => p.name === "Found").registeredId);
  const [library] = await f.store.add([path.join(f.root, "Library")]);
  assert.equal(f.store.library(library.id).files.length, 2);
  assert.equal(
    (await f.store.list()).find((p) => p.id === library.id).kind,
    "library",
  );
  fs.rmSync(app, { recursive: true });
  assert.equal(
    (await f.store.list()).find((p) => p.root === app).kind,
    "unavailable",
  );
});
test("independent registry writers preserve both additions and reject duplicate reconnects", async (t) => {
  const f = fixture(t),
    other = createWorkspaceStore({ registryFile: f.store.registryFile });
  const a = f.app("One"),
    b = f.app("Two");
  await Promise.all([f.store.add([a]), other.add([b])]);
  const projects = await f.store.list();
  assert.equal(projects.length, 2);
  await assert.rejects(
    f.store.update(projects[0].id, { root: projects[1].root }),
    (e) => e.status === 409,
  );
  await assert.rejects(
    f.store.add(["/path/that/does/not/exist"]),
    /could not be opened/,
  );
});
test("mounted editors isolate writes, block path escapes, and keep shared UI read only", async (t) => {
  const f = fixture(t),
    a = f.app("A"),
    b = f.app("B");
  const [project] = await f.store.add([a, b]);
  const server = await serve(f.root, 0, {
    workspace: f.store,
    editable: true,
    selectFolder: async () => a,
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`,
    prefix = `/p/${project.id}`;
  const get = async (url) => fetch(base + url),
    put = async (url, value, headers = {}) =>
      fetch(base + url, {
        method: "PUT",
        headers,
        body: JSON.stringify(value),
      });
  assert.equal((await get("/studio/")).status, 200);
  assert.equal(
    (await get(prefix + "/store-listing/studio/assets/studio.js")).status,
    200,
  );
  assert.equal(
    (await put(prefix + "/store-listing/studio/assets/studio.js", {})).status,
    403,
  );
  const value = { home: { title: "Saved in A" } };
  assert.equal(
    (await put(prefix + "/store-listing/de-DE/copy.json", value)).status,
    204,
  );
  assert.deepEqual(
    JSON.parse(fs.readFileSync(path.join(a, "store-listing/de-DE/copy.json"))),
    value,
  );
  assert.equal(
    JSON.parse(fs.readFileSync(path.join(b, "store-listing/de-DE/copy.json")))
      .home.title,
    "Hallo",
  );
  assert.equal((await put(prefix + "/README.md", {})).status, 403);
  assert.equal(
    (
      await put(
        prefix + "/store-listing/de-DE/copy.json",
        {},
        { Origin: "https://elsewhere.test" },
      )
    ).status,
    403,
  );
  assert.equal(
    await new Promise((resolve) =>
      require("node:http").get(
        base + "/api/workspace",
        { headers: { Host: "elsewhere.test" } },
        (res) => {
          res.resume();
          resolve(res.statusCode);
        },
      ),
    ),
    403,
  );
  const outside = path.join(f.root, "secret");
  f.write(outside, "hidden");
  fs.symlinkSync(outside, path.join(a, "leak.txt"));
  assert.equal((await get(prefix + "/leak.txt")).status, 403);
  fs.mkdirSync(path.join(a, "linked-index"));
  fs.symlinkSync(outside, path.join(a, "linked-index/index.html"));
  assert.equal((await get(prefix + "/linked-index/")).status, 403);
  const picked = await fetch(base + "/api/workspace/pick-folder", {
    method: "POST",
  });
  assert.equal((await picked.json()).path, a);
  const listing = await (await get("/api/workspace")).json();
  assert.equal(listing.projects.length, 2);
  const standalone = await serve(a, 0);
  t.after(() => new Promise((resolve) => standalone.close(resolve)));
  assert.equal(
    (await fetch(`http://127.0.0.1:${standalone.address().port}/api/workspace`))
      .status,
    404,
  );
});
test("drafts survive project switches, isolate locales, and detect changed disk copy", async () => {
  const { createDraftStore } = await import("../ui/src/lib/drafts.ts"),
    values = new Map();
  const storage = {
    getItem: (k) => values.get(k),
    setItem: (k, v) => values.set(k, v),
    removeItem: (k) => values.delete(k),
  };
  const a = createDraftStore("/p/a/", storage),
    b = createDraftStore("/p/b/", storage),
    disk = { title: "Original" };
  const draft = a.restore("en-US", disk);
  draft.data = { title: "Draft" };
  a.persist("en-US", draft);
  assert.equal(a.restore("en-US", disk).data.title, "Draft");
  assert.equal(b.restore("en-US", disk).data.title, "Original");
  assert.equal(a.restore("de-DE", disk).data.title, "Original");
  const changed = a.restore("en-US", { title: "Changed on disk" });
  assert.equal(changed.conflict, true);
  a.persist("en-US", changed);
  assert.equal(a.restore("en-US", { title: "Changed on disk" }).conflict, true);
  changed.conflict = false;
  changed.saved = JSON.stringify(changed.data);
  a.persist("en-US", changed);
  assert.equal(values.size, 0);
});

test('copy writes reject stale bases without changing disk', async t => {
  const f = fixture(t), root = f.app('Conflict');
  const [project] = await f.store.add([root]);
  const server = await serve(f.root, 0, {workspace: f.store, editable: true});
  t.after(() => new Promise(resolve => server.close(resolve)));
  const file = path.join(root, 'store-listing/de-DE/copy.json');
  const original = JSON.stringify(JSON.parse(fs.readFileSync(file)));
  const external = {home: {title: 'External change'}};
  fs.writeFileSync(file, JSON.stringify(external));
  const response = await fetch(`http://127.0.0.1:${server.address().port}/p/${project.id}/store-listing/de-DE/copy.json`, {
    method: 'PUT', headers: {'X-Studio-Base': require('node:crypto').createHash('sha256').update(original).digest('hex')}, body: JSON.stringify({home: {title: 'Stale draft'}})
  });
  assert.equal(response.status, 409);
  assert.deepEqual(JSON.parse(fs.readFileSync(file)), external);
  const fresh = await fetch(`http://127.0.0.1:${server.address().port}/p/${project.id}/store-listing/de-DE/copy.json`, {
    method: 'PUT', headers: {'X-Studio-Base': require('node:crypto').createHash('sha256').update(JSON.stringify(external)).digest('hex')}, body: JSON.stringify({home: {title: 'Resolved'}})
  });
  assert.equal(fresh.status, 204);
});

test('coverage excludes reference-only galleries and includes separate callout captures', async t => {
  const f = fixture(t), root = f.app('Coverage'), listing = path.join(root, 'store-listing');
  f.write(path.join(listing, 'profiles.json'), {phone:{width:400,height:800},tablet7:{width:800,height:1200,defaultLocaleOnly:true}});
  f.write(path.join(listing, 'gallery.json'), {phone:[{feature:'home',raw:'phone/home.png',callouts:[{raw:'phone/notice.png'}]}],tablet7:{inherits:'phone',cards:[{}]}});
  await f.store.add([root]);
  const [project] = await f.store.list(), german = project.locales.find(l => l.locale === 'de-DE');
  assert.equal(german.expectedExports, 1);
  assert.equal(german.expectedCaptures, 2);
});

test("a clean draft follows the file on disk; an unsaved one keeps its words and asks", async () => {
  const { rebase, isDirty } = await import("../ui/src/lib/drafts.ts");
  const draft = { data: { home: { title: "A" } }, saved: JSON.stringify({ home: { title: "A" } }), saving: false, error: "", conflict: false };
  assert.equal(rebase(draft, { home: { title: "A" } }), false);
  assert.equal(rebase(draft, { home: { title: "B" } }), true);
  assert.equal(draft.data.home.title, "B");
  assert.equal(isDirty(draft), false);
  draft.data = { home: { title: "Mine" } };
  assert.equal(rebase(draft, { home: { title: "C" } }), true);
  assert.equal(draft.conflict, true);
  assert.equal(draft.data.home.title, "Mine");
  assert.equal(draft.restoreBase, JSON.stringify({ home: { title: "B" } }));
  // The file catching up with the draft settles the conflict.
  assert.equal(rebase(draft, { home: { title: "Mine" } }), true);
  assert.equal(draft.conflict, false);
});

test("the editor hears about listing changes over Server-Sent Events, without studio or export output", async (t) => {
  const f = fixture(t), root = f.app("Live"), listing = path.join(root, "store-listing");
  const [project] = await f.store.add([root]);
  const server = await serve(f.root, 0, { workspace: f.store, editable: true });
  const abort = new AbortController();
  t.after(() => {
    abort.abort();
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  });
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/projects/${project.id}/events`, { signal: abort.signal });
  assert.equal(response.headers.get("content-type"), "text/event-stream");
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let text = "";
  // Fail with what arrived rather than hang, if a change never comes.
  const until = async (pattern) => {
    const deadline = Date.now() + 10_000;
    while (!pattern.test(text)) {
      let timer;
      const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`no ${pattern} within 10s; got:\n${text}`)), Math.max(0, deadline - Date.now())); });
      try {
        const { value, done } = await Promise.race([reader.read(), late]);
        if (done) throw new Error("stream ended");
        text += decoder.decode(value);
      } finally { clearTimeout(timer); }
    }
  };
  await until(/event: ready/);
  // Exports and the studio copy are the studio's own writes; they're not news.
  f.write(path.join(listing, "studio/render.js"), "// copy");
  f.write(path.join(listing, "de-DE/phone/01-home.jpg"), "jpg");
  f.write(path.join(listing, "theme.css"), "body{}");
  f.write(path.join(listing, "de-DE/raw/phone/home.png"), "png");
  // Changes are batched over a short window, so the writes may arrive in more than one event.
  const changed = () => new Set(text.split("event: change\ndata: ").slice(1).flatMap((part) => JSON.parse(part.split("\n")[0]).files));
  await until(/event: change/);
  while (!(changed().has("theme.css") && changed().has("de-DE/raw/phone/home.png"))) await until(new RegExp(`(event: change[\\s\\S]*){${[...text.matchAll(/event: change/g)].length + 1}}`));
  assert.deepEqual([...changed()].sort(), ["de-DE/raw/phone/home.png", "theme.css"]);
});

test("a coalesced event that names only a folder (or nothing) still reports each changed file, once", async (t) => {
  const { changedFiles } = require("../studio/studio.cjs");
  const listing = fs.mkdtempSync(path.join(os.tmpdir(), "studio-events-"));
  t.after(() => fs.rmSync(listing, { recursive: true, force: true }));
  const write = (file, text) => { fs.mkdirSync(path.dirname(path.join(listing, file)), { recursive: true }); fs.writeFileSync(path.join(listing, file), text); };
  write("gallery.json", "{}");
  // A fractional second can round down in utimes on Linux. Keep the inclusive boundary exact.
  const since = Date.UTC(2025, 0, 1);
  const older = new Date(since - 60000);
  fs.utimesSync(path.join(listing, "gallery.json"), older, older);
  write("theme.css", "body{}"); write("de-DE/raw/phone/home.png", "png"); write("de-DE/phone/01-home.jpg", "jpg"); write("studio/render.js", "x");
  for (const file of ["theme.css", "de-DE/raw/phone/home.png", "de-DE/phone/01-home.jpg", "studio/render.js"]) fs.utimesSync(path.join(listing, file), new Date(since), new Date(since));
  // A named file is itself; exports and the studio copy are never news.
  assert.deepEqual(changedFiles(listing, "theme.css", since), ["theme.css"]);
  assert.deepEqual(changedFiles(listing, "de-DE/phone/01-home.jpg", since), []);
  // A folder, or no name: the relevant files in it modified since the watcher started, old ones left out.
  assert.deepEqual(changedFiles(listing, "de-DE", since).sort(), ["de-DE/raw/phone/home.png"]);
  assert.deepEqual(changedFiles(listing, null, since).sort(), ["de-DE/raw/phone/home.png", "theme.css"]);
  // A removed file is a change.
  assert.deepEqual(changedFiles(listing, "copy.json", since), ["copy.json"]);
});

test("the review route joins the file check with the last export's notes and warnings", async (t) => {
  const f = fixture(t), root = f.app("Review"), listing = path.join(root, "store-listing");
  const [project] = await f.store.add([root]);
  const location = {locale: 'de-DE', kind: 'phone', index: 0, file: 'de-DE/phone/01-home.jpg'};
  const note = (code, message) => ({...location, code, message, level: 'warning'});
  const card = {...location, feature: 'home', diagnostics: [note('shrunk', 'copy shrunk to 90%')]};
  const run = {ok: true, finishedAt: '2026-01-01', cards: [card], diagnostics: [],
    lastRun: {cards: 1, locales: ['de-DE']}, locales: [{locale: 'de-DE'}]};
  const failure = {...run, ok: false, error: 'Fonts failed to load: de-DE/phone/01-home.jpg',
    cards: [{...card, diagnostics: [note('untranslated', 'untranslated: body')]}],
    diagnostics: [{...note('widow', 'Welt is left on a short last line'), fix: 'Reword or shorten the copy.'}]};
  f.write(path.join(listing, 'export-report.json'), failure);
  const server = await serve(f.root, 0, { workspace: f.store, editable: true });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const review = await (await fetch(`http://127.0.0.1:${server.address().port}/api/projects/${project.id}/review`)).json();
  assert.equal(review.lastExport.ok, false);
  assert.deepEqual(review.lastExport.locales, ["de-DE"]);
  const byMessage = (text) => review.issues.find((issue) => issue.message.includes(text));
  assert.equal(review.issues[0].level, "error");
  assert.equal(byMessage("Fonts failed").source, "export");
  assert.deepEqual(byMessage("untranslated: body").card, { kind: "phone", index: 0, feature: "home" });
  const widow = byMessage("short last line");
  assert.equal(widow.file, "de-DE/phone/01-home.jpg");
  assert.deepEqual(widow.card, { kind: "phone", index: 0, feature: "home" });
  assert.match(widow.fix, /Reword/);
  f.write(path.join(listing, 'export-report.json'), run);
  const refreshed = await (await fetch(`http://127.0.0.1:${server.address().port}/api/projects/${project.id}/review`)).json();
  assert.equal(refreshed.issues.find(issue => issue.message === 'copy shrunk to 90%').file, card.file);
  assert.equal(refreshed.lastExport.cards, 1);
  f.write(path.join(listing, 'gallery.json'), {phone: [{feature: 'other'}, {feature: 'home'}]});
  f.write(path.join(listing, 'export-report.json'), {...run, lastAttempt: failure});
  const reordered = await (await fetch(`http://127.0.0.1:${server.address().port}/api/projects/${project.id}/review`)).json();
  for (const message of ['untranslated: body', 'copy shrunk to 90%'])
    assert.deepEqual(reordered.issues.find(issue => issue.message === message).card, {kind: 'phone', index: 1, feature: 'home'});
  // A missing capture names its card through the JSON path.
  f.write(path.join(listing, "gallery.json"), { phone: [{ feature: "home", raw: "phone/missing.png" }], tablet7: { inherits: "phone", cards: [{}] } });
  const again = await (await fetch(`http://127.0.0.1:${server.address().port}/api/projects/${project.id}/review`)).json();
  const missing = again.issues.find((issue) => issue.message.includes("missing.png"));
  assert.equal(missing.level, "error");
  assert.equal(missing.path, "phone[0].raw");
  assert.deepEqual(missing.card, { kind: "phone", index: 0, feature: "home" });
});

test("a language needs layout maps only for the captures its callouts lift from", async (t) => {
  const f = fixture(t), repo = f.app("Callouts"), listing = path.join(repo, "store-listing");
  f.write(path.join(listing, "gallery.json"), {phone: [{feature: "home", raw: "phone/home.png", callouts: [{x: 0, y: 0, w: 10, h: 10}]}]});
  fs.rmSync(path.join(listing, "en-US/raw/phone/home.nodes.json"));
  await f.store.add([repo]);
  const [project] = await f.store.list();
  const english = project.locales.find((l) => l.locale === "en-US");
  assert.deepEqual([english.layouts, english.expectedLayouts, english.next, english.complete], [0, 1, "layout", false]);
});

test('gallery saves reject a stale base and preserve the first edit', async t => {
  const {createHash}=require('node:crypto');
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-gallery-conflict-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const listing=path.join(root,'store-listing');fs.mkdirSync(listing);
  const file=path.join(listing,'gallery.json');
  const original={phone:[{feature:'home'}]};fs.writeFileSync(file,JSON.stringify(original));
  const server=await serve(root,0,{editable:true});t.after(()=>server.close());
  const url=`http://127.0.0.1:${server.address().port}/store-listing/gallery.json`;
  const headers={'X-Studio-Base':createHash('sha256').update(JSON.stringify(original)).digest('hex')};
  const first={phone:[{feature:'home',layout:'big'}]};
  assert.equal((await fetch(url,{method:'PUT',headers,body:JSON.stringify(first)})).status,204);
  assert.equal((await fetch(url,{method:'PUT',headers,body:JSON.stringify(original)})).status,409);
  assert.deepEqual(JSON.parse(fs.readFileSync(file)),first);
});

test('PUT rejects non-object and schema-invalid copy and gallery payloads', async t => {
  const f = fixture(t), root = f.app('ValidatePut');
  const [project] = await f.store.add([root]);
  const server = await serve(f.root, 0, {workspace: f.store, editable: true});
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const copyUrl = `http://127.0.0.1:${server.address().port}/p/${project.id}/store-listing/de-DE/copy.json`;
  const galleryUrl = `http://127.0.0.1:${server.address().port}/p/${project.id}/store-listing/gallery.json`;
  assert.equal((await fetch(copyUrl, {method: 'PUT', body: '"just a string"'})).status, 400);
  assert.equal((await fetch(copyUrl, {method: 'PUT', body: '[]'})).status, 400);
  assert.equal((await fetch(copyUrl, {method: 'PUT', body: JSON.stringify({home: 'not-an-object'})})).status, 400);
  assert.equal((await fetch(galleryUrl, {method: 'PUT', body: JSON.stringify({phone: 'invalid'})})).status, 400);
});

test('review shows obsolete outputs with their fixes and uses store-aware listing limits', async t => {
  const f = fixture(t), root = f.app('ReviewStale'), listing = path.join(root, 'store-listing');
  f.write(path.join(listing, 'profiles.json'), {iphone: {width: 1320, height: 2868, frame: 'iphone', platform: 'ios'}});
  f.write(path.join(listing, 'gallery.json'), {iphone: [{feature: 'home', raw: 'iphone/home.png'}]});
  f.write(path.join(listing, 'en-US/listing.json'), {title: 'A'.repeat(40)});
  f.write(path.join(listing, 'export-report.json'), {
    ok: true, cards: [], locales: [{locale: 'en-US'}],
    lastRun: {cards: 0, locales: ['en-US']},
    diagnostics: [{code: 'obsolete', level: 'warning', file: 'en-US/iphone/99-old.jpg',
      message: 'en-US/iphone/99-old.jpg is obsolete', fix: 'Export with --prune.'}],
    finishedAt: '2026-01-01T00:00:00.000Z',
  });
  const [project] = await f.store.add([root]);
  const server = await serve(f.root, 0, {workspace: f.store, editable: true});
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const review = await (await fetch(`http://127.0.0.1:${server.address().port}/api/projects/${project.id}/review`)).json();
  const stale = review.issues.find(i => i.message.includes('99-old.jpg'));
  assert.equal(stale.file, 'en-US/iphone/99-old.jpg');
  assert.match(stale.fix, /--prune/);
  const limit = review.issues.find(i => i.file === 'en-US/listing.json');
  assert.match(limit.fix, /App Store/);
});

test('copy saves preserve a UTF-8 character split across request chunks', async t => {
  const f = fixture(t), root = f.app('Unicode');
  const server = await serve(root, 0, {editable: true});
  t.after(() => server.close());
  const value = {home: {title: '日本語 🗾'}};
  const bytes = Buffer.from(JSON.stringify(value));
  const split = bytes.indexOf(Buffer.from('日')) + 1;
  const url = `http://127.0.0.1:${server.address().port}/store-listing/de-DE/copy.json`;
  const status = await new Promise((resolve, reject) => {
    const request = require('node:http').request(url, {method: 'PUT'}, response => {
      response.resume();
      response.on('end', () => resolve(response.statusCode));
    });
    request.on('error', reject);
    request.write(bytes.subarray(0, split), () => setTimeout(() => request.end(bytes.subarray(split)), 20));
  });
  assert.equal(status, 204);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root, 'store-listing/de-DE/copy.json'))), value);
});
