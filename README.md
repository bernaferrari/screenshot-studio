<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/hero-dark.jpg">
    <img src="docs/images/hero.jpg" width="100%" alt="Screenshot Studio — App Store and Google Play screenshots for QuietGuard, WiFi Weakspot, Calcula, Keepout and Wordkeep.">
  </picture>
</p>

<p align="center">
  <a href="https://screenshot-studio-free.vercel.app/">Website</a> ·
  <a href="https://screenshot-studio-free.vercel.app/docs/">Quick start</a> ·
  <a href="docs/agents.md">Agent setup</a> ·
  <a href="https://www.npmjs.com/package/screenshot-studio">npm</a>
</p>

**Screenshot Studio** turns real iOS and Android captures into App Store and Google Play screenshots. Design a layout once, then export it locally in every language you ship. Keep the copy, layouts and themes in Git alongside your app.

## Try the demo

Run the demo with Node.js 22.18 or later. It opens a three-language gallery in your browser without requiring an app or emulator.

```sh
npx screenshot-studio demo
```

Select the first card, then choose **Position device**. Drag the phone to move it or drag a corner to resize it. Use **Compare** to see the saved layout alongside your changes.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/framing-dark.jpg">
    <img src="docs/images/framing.jpg" width="720" alt="WiFi Weakspot in the Position device editor, with the phone selected and controls for alignment, framing, position and width.">
  </picture>
</p>

## Make your first gallery

Number the files in `screenshots/` in display order, starting with `01-home.png`. From your app’s root folder, run these commands for Google Play. For the App Store, add `--platform ios` to the first command.

```sh
npx screenshot-studio init --name "My App" \
  --screenshots ./screenshots --theme aurora
npx screenshot-studio studio --open
```

Replace the starter headlines in the editor. Open **Store preview** to check how they read at thumbnail size.

In a second terminal, check the project and export the images.

```sh
npx screenshot-studio check
npx screenshot-studio export
```

Open `store-listing/en-US/` to see the finished cards and a contact sheet for each gallery. If you chose another language, open its locale folder instead.

Already using fastlane? [Import existing screenshots](docs/setup.md) with `npx screenshot-studio init` and write the results back with `npx screenshot-studio export --fastlane`.

## One layout across languages

Calcula’s graph uses the same layout in each market. The headline and the words inside the phone both change.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/before-after-dark.jpg">
    <img src="docs/images/before-after.jpg" width="100%" alt="Calcula’s original graph screen beside finished store screenshots in English, German and Japanese.">
  </picture>
</p>

Keep the layout in `store-listing/gallery.json` and the headlines in each language’s `copy.json`. Supply localized captures or [record a tour](docs/capture.md) to retake them with `npx screenshot-studio recapture`. The [export report](docs/languages-and-export.md) flags missing translations and screens borrowed from another language.

## Work with an agent

[Connect Codex, Claude Code or Cursor](docs/agents.md) and give it a folder of real screenshots. Try this prompt in your app repository.

> Use Screenshot Studio to make a Google Play gallery from ./screenshots. Show me three themes on the first screen. Write one short headline per card, check the set at thumbnail size and report any warnings. Export locally without uploading anything.

`init` installs the [project skill](skills/store-screenshots/SKILL.md). To explore before creating a listing, run `npx screenshot-studio manifest --json`. The [MCP server](docs/agents.md) also gives agents inline previews and structured results.

## Choose a look

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/themes-dark.jpg">
    <img src="docs/images/themes.jpg" width="100%" alt="The same WiFi Weakspot screen in Aurora, Porcelain, Signal, Paper, Panels and Mono.">
  </picture>
</p>

Try `npx screenshot-studio demo --theme paper` to restyle the demo, or [watch the editor switch themes](docs/images/demo.gif). A [custom theme](docs/themes.md) can start with three colors from your app. Add a shared background, a shader or a translated layer on a single card.

### Frame the device

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/depth-dark.jpg">
    <img src="docs/images/depth.jpg" width="100%" alt="Three WiFi Weakspot screens tilted in white 3D phone frames against pastel backgrounds.">
  </picture>
</p>

Run `npx screenshot-studio demo --theme porcelain --3d` to try these frames. Use `tilt` for perspective, `3d` for an upright phone or [bring your own glTF model](docs/themes.md#3d-devices).

### Highlight a detail

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/callouts-dark.jpg">
    <img src="docs/images/callouts.jpg" width="100%" alt="The WiFi signal panel enlarged in English, German and Chinese. The label changes with the app language.">
  </picture>
</p>

Select an element from the capture’s accessibility tree to magnify it. The callout follows that element when translated text moves it on the screen.

## Review before publishing

`check` validates the project files. During `export`, the renderer also checks the finished images for text overflow, low contrast, clipped devices and gaps between adjacent backgrounds. Open **Review** in the editor to inspect the findings.

Run `npx screenshot-studio review` to compare against existing exports without replacing them. Add `--json` for a report an agent or CI job can read.

## Reuse the artwork

The same captures can become README banners and feature grids. The [icon generator](docs/icons.md) also exports platform icons from one drawing.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme-art-dark.jpg">
    <img src="docs/images/readme-art.jpg" width="100%" alt="README graphics for Calcula, WiFi Weakspot, Wordkeep and Lumina, each using its own app theme.">
  </picture>
</p>

See the published sets from [Kotlin Reforge](https://kotlin-reforge.vercel.app) in [SDK Monitor](https://github.com/bernaferrari/SDKMonitor#readme), [Calcula](https://github.com/bernaferrari/calcula#readme), [Keepout](https://github.com/bernaferrari/keepout#readme), [QuietGuard](https://github.com/bernaferrari/QuietGuard#readme), [ChangeDetection](https://github.com/bernaferrari/ChangeDetection#readme), [Wordkeep](https://github.com/bernaferrari/wordkeep#readme) and [WiFi Weakspot](https://github.com/bernaferrari/wifi-weakspot#readme).

## Reference

<details>
<summary>CLI commands</summary>

| Command | Purpose |
|---|---|
| `manifest --json` | Discover commands, guides and MCP schemas |
| `docs`, `search`, `examples` | Read installed guides, find a topic or render a sample |
| `skill` | Read the agent skill or install it with `--install .` |
| `explore` | Preview a gallery or compare cards, layouts and themes without changing exports |
| `demo` | A finished example from real captures, exported and opened in the editor (`--theme`, `--3d`) |
| `init` | Set up an app from screenshots, or for capture on Android or iOS, with a theme |
| `studio` | The editor |
| `review` | Render and compare with existing images without publishing. Use `--json` for prioritized findings. |
| `check` | Validate project files after each edit |
| `export` | Render and check images. Use `--dry-run` to preview file changes. |
| `recapture` | Build, capture on the emulator or simulator, and export |
| `tour` | Run the capture tour by hand, in one language, while writing it |
| `screen` | Inspect the current screen and its tappable elements |
| `locales` | Check coverage or add a language with `--init de-DE` |
| `icons` | Every app icon from one drawing |
| `mcp` | The MCP server for agents |
| `themes`, `reset` | List themes or undo an interrupted capture |

Every command takes `--help` for its options.

</details>

| Guide | What's in it |
|---|---|
| [Playbook](docs/playbook.md) | Plan, capture and publish a listing |
| [Setting up an app](docs/setup.md) | The files an app keeps, cards and galleries, layouts, themes |
| [Themes](docs/themes.md) | Built-in themes and how to make your own |
| [Capturing](docs/capture.md) | Tours on the Android emulator and iOS simulator, one-command recapture |
| [Languages and export](docs/languages-and-export.md) | Words per language, the export's checks, fastlane |
| [Agents](docs/agents.md) | The skill and MCP server for Claude and other agents; [llms.txt](llms.txt) is the map for any agent |
| [The editor](docs/editor.md) | Gallery, card inspector, store preview, languages, review |
| [App icons](docs/icons.md) | One drawing, every icon an app ships |
| [Development](docs/development.md) | Working on the studio itself |

## License

[MIT](LICENSE)
