# Languages and export

## Words per language

Layout is shared in `gallery.json`; words live in `<locale>/copy.json`, keyed by each card's `feature`:

```json
{"price": {"title": "~$1,599~ [$1,349]", "body": "Catch the price drop."},
 "tablet10/price": {"title": "See the [price drop]"}}
```

A `kind/feature` key overrides one gallery. An empty or missing field falls back to the default language's words, with an *untranslated* warning; a missing capture falls back to the default capture, with a *borrowed capture* warning. `check` lists missing captures by language before export. Draft languages stay empty rather than filled with English, so they never count as translated. Sample content (names, places, example pages) stays in English.

```sh
npx screenshot-studio locales                # coverage: words, captures, layout maps
npx screenshot-studio locales --init de-DE   # add a language with empty copy
```

Headlines shrink to fit, down to 72% of their size by default (`minFit` in `studio.json`); past that, shorten the copy. Text wraps into balanced lines, and when a long word still leaves one or two words alone on a last line, the copy shrinks up to 12% more if that pulls them back up. Japanese, Korean, Chinese, Hindi and Bengali get script font fallbacks automatically; a theme can set its own.

Store text (title, short and full description) lives in `<locale>/listing.json`.

## Export

```sh
npx screenshot-studio export                          # every language
npx screenshot-studio export --locale en-US           # one language
npx screenshot-studio export --gallery phone         # one gallery
npx screenshot-studio export --gallery phone --card home   # one card, by its feature, to look at while editing
npx screenshot-studio export --locale de-DE --strict
npx screenshot-studio export --fastlane               # also fastlane / F-Droid metadata
npx screenshot-studio export --json                   # the result as JSON, for tools and agents
```

It writes `<locale>/<gallery>/NN-feature.jpg` (or each card's `file`), a contact sheet per gallery (`<locale>/contact-phone.jpg`: the whole strip, to judge as a set), and `<locale>/assets.json`, then prints a summary per language: untranslated cards, borrowed captures, moved and unresolved callouts, and copy that was shrunk to fit.

| Option | Does |
|---|---|
| `--locale`, `--gallery`, `--card` | Only that language, gallery or card; `--card` takes the card's feature name (with `--gallery`) or its index from 0 |
| `--strict` | Warnings fail the export |
| `--prune` | Deletes previously generated images that are obsolete and still match their recorded contents |
| `--fastlane` | Writes Fastlane images and metadata. See the scope rules below. |
| `--dry-run` | Renders and lists the proposed file operations without publishing, including the report. |
| `--jobs` | How many cards render at once, each in a browser of its own (default: up to 4, one per CPU). The images and the order of the output are the same at any number |
| `--json` | Prints every file written, each card's notes, the warnings and the per-language tally as JSON |

The exporter stages the selected languages together. A rendering error or a failed `--strict` check leaves the previous images, manifests and fastlane files in place. If a write fails during publication, some files may already have changed. Fix the error and rerun the export.

Every publishing export also writes `export-report.json` beside `gallery.json`: the same result, with when it finished and which options it ran with. The editor's Review reads it. An export of some languages, one gallery or one card replaces only what it rendered there (and marks the report `partial`), so the rest of the last full export stays in review. The `lastRun` field counts only the cards and locales rendered by that invocation. Structured `diagnostics` give the file and card coordinates for findings, including when `writeAssets` is disabled. A failed attempt is recorded separately when a successful report already exists.

Each locale keeps its generated image paths and content hashes in `.studio-outputs.json`. A complete export of that locale checks for retired outputs. Images created with an older studio version enter the record when you next render them.

**It fails when:**
- a font doesn't load on a card with copy;
- a capture isn't a real device ratio;
- copy doesn't fit even at `minFit`, copy or a callout leaves the canvas, or copy covers the app;
- a device frame breaks its bounds (see [Setting up an app](setup.md));
- any request fails.

**It warns, and `--strict` fails, when:**
- a headline line or supporting line leaves one or two words on a short last line (under a third of the longest line) even after balancing and that last bit of shrinking: reword or shorten it, since it reads as a mistake at thumbnail size. A line break the copy asks for (`\n`, kept by `white-space: pre-line`) is the writer's and never counts;
- a previously generated image is unchanged and no longer configured (delete them, or export with `--prune`);
- a continuous background breaks between cards;
- text is hard to read against what's behind it: every headline run, supporting line, label, name banner and layer in front is measured against the pixels under it, and its worst tenth must reach 3:1 contrast, WCAG's bar for large text (art, stripes or a layer running behind words are the usual cause). Text under 30% opacity, or marked `aria-hidden`, is decoration and isn't measured;
- `listing.json` is over Play's limits: title 30, short description 80, full description 4,000 characters;
- with `--strict`: untranslated words, borrowed captures or unresolved callouts in a translated language.

Run `npx screenshot-studio check` first: it finds file mistakes in a second, without rendering. Review the artwork before publishing; passing checks don't make a card good.

## README strips

A run of real store cards joined edge to edge, the way the store carousel shows them:

```json
"readmeStrips": [{"file": "readme/strip-1.jpg", "kind": "phone", "cards": [0, 1, 2, 3], "height": 1200}]
```

Strip indexes start at zero and must exist in the named gallery. Use .png, .jpg or .jpeg for strips and contact sheets.

Each card renders with `html[data-strip]` set to `first`, `middle`, `last` or `only`, so a theme can hide art at the strip's outer edges. Render them alone with `--kind strips`.

## fastlane and F-Droid

`--fastlane` writes `fastlane/metadata/android/<locale>/{title,short_description,full_description}.txt` from each language's `listing.json`, and the phone cards as lossless `images/phoneScreenshots/1.png, 2.png…` using these settings.

```json
"fastlane": {
  "dir": "fastlane/metadata/android",
  "screenshots": {"phone": "phoneScreenshots", "tablet7": "images/sevenInchScreenshots"},
  "screenshotLocales": ["en-US"],
  "locales": {"ru-RU": "ru"}
}
```

`screenshotLocales` may be `"all"`; `locales` maps a studio language to fastlane's name for it.

Use a single folder name for each language mapping. Each custom screenshot path must point to a subfolder of that language’s metadata folder, including when it follows a symbolic link. Keep fastlane destinations outside the source listing. Give every gallery a dedicated folder.

Run `npx screenshot-studio export --fastlane --dry-run --json` to inspect `changes` before publishing. A single card or README strip stays local. A gallery export writes only that gallery’s Fastlane screenshots. A full export also writes nonblank store text. Starter placeholders block Fastlane publication.

Keep `<locale>/.studio-fastlane.json` with the listing. It records hashes of published files. A later export can retire obsolete, unchanged screenshots in the selected folders. It keeps unrelated images and warns about them because Fastlane could still upload them. A conflicting edit or a different file at a numbered destination stops publication. Back up and move the conflicting file, or select another destination. This also applies to older projects without a record.

## Review changes before publishing

`npx screenshot-studio review --json` checks the files first. If validation succeeds it renders the listing in temporary storage, compares cards against their current exports and reports findings in order of severity. Errors and warnings give a nonzero exit status. Informational notes and visual changes alone do not block readiness.

`changes` lists new, resized or unreadable previous images and cards with a visible change. The percentage counts pixels where any RGBA channel differs by more than 12 on a thumbnail up to 512 pixels on its longest side. Use it to decide which cards to inspect first. The full-size images and the previous export report stay untouched.
