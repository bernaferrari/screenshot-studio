<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/hero-dark.jpg">
    <img src="docs/images/hero.jpg" width="100%" alt="Screenshot Studio — App Store and Google Play screenshots for QuietGuard, WiFi Weakspot, Calcula, Keepout and Wordkeep.">
  </picture>
</p>

<p align="center">
  <a href="https://screenshot-studio-free.vercel.app/">Website</a> ·
  <a href="https://screenshot-studio-free.vercel.app/docs/">Quick start</a> ·
  <a href="docs/agents.md">agents.md</a> ·
  <a href="https://www.npmjs.com/package/screenshot-studio"><img src="https://img.shields.io/npm/v/screenshot-studio.svg?color=4551cc" align="absmiddle" alt="Screenshot Studio on npm"></a>
</p>

**Turn real app screens into App Store and Google Play screenshots.** You or your coding agent can design one layout, reuse it across languages, and check every export for clipped devices, low contrast and text that doesn’t fit.

Open the WiFi Weakspot demo locally with Node.js 22.18 or later. No app or emulator required.

```sh
npx screenshot-studio demo
```

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/before-after-dark.jpg">
    <img src="docs/images/before-after.jpg" width="100%" alt="Calcula’s “Watch it take shape” headline in English, German, Japanese and Chinese. An arrow connects the Japanese translation to the finished store screenshot.">
  </picture>
</p>

For Calcula, Screenshot Studio pairs each translated headline with a matching app capture. Notice the Japanese labels inside the phone.

## Start with your own screenshots

Put your images in `screenshots/` in your app repository. Number them in display order, starting with `01-home.png`. Choose an agent or the local editor.

### Ask a coding agent

Open your repository in [Codex, Claude Code or Cursor](docs/agents.md) and try this prompt.

> Use Screenshot Studio to make a Google Play gallery from ./screenshots. Show me the first screen in three themes and let me pick one. Then write a short headline for each card, check the gallery at thumbnail size and flag any missing translations. Export locally without uploading anything.

For iOS, ask for an App Store gallery instead. The [project skill](skills/store-screenshots/SKILL.md) guides the work, and the optional [MCP server](docs/agents.md) lets the agent inspect rendered cards.

### Use the editor

For Google Play, run these commands from your app’s root folder. For the App Store, add `--platform ios` to `init`.

```sh
npx screenshot-studio init --name "My App" \
  --screenshots ./screenshots --theme aurora
npx screenshot-studio studio --open
```

1. Click the first card, edit its headline and select **Save words**.
2. Choose **Position device**. Drag the phone to move it or a corner to resize it.
3. Use **Compare** to see both layouts side by side, then select **Save position**.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/framing-dark.jpg">
    <img src="docs/images/framing.jpg" width="620" alt="WiFi Weakspot in the Position device editor, with the phone selected and controls for alignment, framing, position and width.">
  </picture>
</p>

Open **Store preview** to check that the headlines are readable at thumbnail size. In a second terminal, validate the project and export the cards.

```sh
npx screenshot-studio check
npx screenshot-studio export
```

Open `store-listing/en-US/` for the images and contact sheets, or the corresponding folder for your language. The editor’s **Review** tab shows layout problems and any screens borrowed from another language.

## Reuse one layout across languages

Keep the layout in `store-listing/gallery.json` and each language’s headlines in its own `copy.json`. Supply localized screenshots or [record a tour](docs/capture.md) to retake them with `npx screenshot-studio recapture`.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/callouts-dark.jpg">
    <img src="docs/images/callouts.jpg" width="100%" alt="The WiFi signal panel enlarged in English, German and Chinese. The label changes with the app language.">
  </picture>
</p>

The enlarged signal panel follows the selected UI element when a translation moves it. Pick the element once from the capture’s accessibility tree.

## Choose a look

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/themes-dark.jpg">
    <img src="docs/images/themes.jpg" width="100%" alt="The same WiFi Weakspot screen in Aurora, Porcelain, Signal, Paper, Panels and Mono.">
  </picture>
</p>

Try `npx screenshot-studio demo --theme paper` or [watch the editor switch themes](docs/images/demo.gif). To match your app, [start with three colors](docs/themes.md) and customize the background, type and layout.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/depth-dark.jpg">
    <img src="docs/images/depth.jpg" width="100%" alt="Three WiFi Weakspot screens tilted in white 3D phone frames against pastel backgrounds.">
  </picture>
</p>

Try these 3D frames with `npx screenshot-studio demo --theme porcelain --3d` or [bring your own device model](docs/themes.md#3d-devices).

## Use the same captures in your README

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme-art-dark.jpg">
    <img src="docs/images/readme-art.jpg" width="100%" alt="README graphics for Calcula, WiFi Weakspot, Wordkeep and Lumina, each using its own app theme.">
  </picture>
</p>

See the finished pages for [Calcula](https://github.com/bernaferrari/calcula#readme), [WiFi Weakspot](https://github.com/bernaferrari/wifi-weakspot#readme) and [Wordkeep](https://github.com/bernaferrari/wordkeep#readme).

## Guides

- **Design** · [Plan a gallery](docs/playbook.md) · [Use the editor](docs/editor.md) · [Create a theme](docs/themes.md) · [Generate app icons](docs/icons.md)
- **Automation** · [Set up a project](docs/setup.md) · [Capture screens](docs/capture.md) · [Export languages and fastlane assets](docs/languages-and-export.md)
- **Development** · [Configure agents](docs/agents.md) · [Agent index](llms.txt) · [Contribute](docs/development.md)

Run `npx screenshot-studio --help` for the full command list.

## License

[MIT](LICENSE)
