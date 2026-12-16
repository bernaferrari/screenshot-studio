# AI agents

Start in the app repository with Node.js 22.18 or newer. Give your coding agent access to the project files and a folder of real screenshots. It can use the CLI immediately. MCP adds inline images and structured results.

## Copy a starter prompt

```text
Use Screenshot Studio to make a Google Play gallery from ./shots.
Read the installed skill with npx screenshot-studio skill. Reuse any
existing listing. Inspect the real screens and write one short benefit
per card. Show me three themes on the first screen. Pick the clearest
one, check every card and preview the gallery at thumbnail size.
Review changes before exporting locally. Report any borrowed captures
or warnings and give me the contact sheet path. Do not upload anything.
```

For iOS, ask for an App Store gallery and use `--platform ios` during setup. Without screenshots, start with [Capturing](capture.md) or try `npx screenshot-studio demo --no-open`.

## Connect your agent

Run one of these from the app folder. If your client starts servers elsewhere, pass the app’s absolute path as `listing` on calls. Agents still need file editing access to change copy and layouts.

### Codex

```sh
npx screenshot-studio skill --install .
codex mcp add screenshot-studio -- npx -y screenshot-studio mcp
```

### Claude Code

```sh
claude mcp add screenshot-studio -- npx -y screenshot-studio mcp
```

### Cursor

Merge this entry into the project’s `.cursor/mcp.json`.

```json
{
  "mcpServers": {
    "screenshot-studio": {
      "command": "npx",
      "args": ["-y", "screenshot-studio", "mcp"]
    }
  }
}
```

## See what an agent sees

**You** — “Try the same Wi-Fi screen in Aurora, Paper and Signal. Keep my exports intact.”

**Agent** — “Aurora gives the green score the most contrast. Paper puts the headline on a lighter background. Signal makes the highlighted words the brightest part of the card.”

<p align="center"><img src="images/agent-themes.jpg" width="820" alt="The same WiFi Weakspot home screen rendered in Aurora, Paper and Signal"></p>

**You** — “Can we show the heat map alongside the signal score?”

**Agent** — “The third option uses two captures. The map is visible, but it covers part of the score screen. I’d open with the first option and show the map on card two.”

<p align="center"><img src="images/agent-layouts.jpg" width="820" alt="Three real renders with a large device, a hanging device and two overlapping devices"></p>

Reproduce these examples from a fresh demo directory. Each command prints the location of a new JPEG. Use `--out file.jpg` for a specific new path outside the listing.

```sh
npx screenshot-studio demo --no-open
cd screenshot-studio-demo
npx screenshot-studio explore --themes aurora,paper,signal
npx screenshot-studio explore --layouts big,hang,duo
npx screenshot-studio explore --gallery phone --locale de-DE
npx screenshot-studio explore --card home --compare --json
```

Use `--themes all` or `--layouts all` for the full selection. Layout trials reset explicit device positions on the selected card. Duo uses the next available distinct capture. Each sheet labels the successful variants. Check the JSON results for any that failed. Theme and layout trials use a temporary copy that skips symlinks and node_modules. A custom theme may ignore layout words.

## Discover the installed version

```sh
npx screenshot-studio manifest --json
npx screenshot-studio docs
npx screenshot-studio docs themes/shaders
npx screenshot-studio search "two phones side by side"
npx screenshot-studio examples duo --out duo.jpg
npx screenshot-studio docs full
```

Read the [skill](../skills/store-screenshots/SKILL.md), [documentation index](../llms.txt) or [complete Markdown bundle](https://unpkg.com/screenshot-studio/studio/llms-full.txt). The commands also work before a listing exists. Use the package installed in your app for version-matched guidance.

## The skill

`npx screenshot-studio init` installs the skill at `.agents/skills/store-screenshots/SKILL.md` and `.claude/skills/store-screenshots/SKILL.md` in the app (from `skills/store-screenshots/SKILL.md` here). Claude Code picks it up when you ask for store screenshots, a Play or App Store listing, README images, or a translation of them. It covers setup, which file to edit for what, the loop below, what a good card looks like, and what to check before finishing.
The studio keeps it current: after an update, `check` says when the app's copy is older, and `init` refreshes it
(nothing else in the app changes). Delete its `Installed by screenshot-studio` line to make it your own; then it is left alone.

Codex can discover the copy in `.agents/skills`. Each copy can be customized independently.

## MCP tools

Start with `describe_listing`. When the app has no listing, use `init_listing` with the project folder as `app`. For an existing project, the server can also start with `--listing path/to/app`.

| Tool | Does |
|---|---|
| `get_docs` | List topics, read a topic or search with `query`. |
| `list_examples` | Browse configurations and themes. Include `name` and `render: true` for a real demo image. |
| `init_listing` | Import screenshots, create listing files and install skills. Existing listing files are kept. |
| `explore` | Compare `themes` or `layouts` on one card, as a comma-separated list or `all`. |
| `preview_gallery` | Inspect the current gallery without writing, even if contact sheets are off. |
| `compare_card` | See the previous local export and current render together, or just the current image for a new card. |
| `describe_listing` | The galleries and their sizes, every card (layout, captures, headline, output file), the languages and theme files. Start here. |
| `check` | The file check, in a second: each problem with what to do about it |
| `explain_card` | Inspect a card’s resolved layout, translated words, fallback sources, capture dimensions and bounds. Pass the same arguments as `render_card`. |
| `review` | Render without publishing and see prioritized findings and visual changes. |
| `record_tour` | Collect emulator taps into a TypeScript tour draft. See [Capturing](capture.md). |
| `render_card` | Previews one card without writing (`gallery`, `card` by its feature name or index, optional `locale`) and returns the image, with its notes, where everything landed (`layout`: each device, the headline and each callout in card pixels), or why it failed |
| `export` | Renders and checks everything (optionally one `locale` or `gallery`, `strict`) and writes the images. Set `dryRun` to preview file operations and visual changes without writing. |
| `view_image` | Shows an image in `store-listing/`: a card, a capture, or the path in `describe_listing` under `galleries[gallery].contactSheets[locale]` for the strip (null when disabled) |
| `emulator_screen` | The capture emulator: a screenshot and every element on screen with its label, ID and bounds, the tappable ones marked. The labels are what a tour's `d.tap("…")` takes |
| `emulator_tap` | Taps a label, a point `x,y`, or `back` on the capture emulator and returns the screen after, so an agent can find the screens a tour should capture |

Large images come back scaled down to fit an agent's limits, on any platform. The emulator tools drive emulators only, never a phone; the CLI's `npx screenshot-studio screen [--tap "Settings"] [--json]` does the same.

## The loop

1. **Edit** `theme.css`, `theme.ts`, `gallery.json` or `<locale>/copy.json`.
2. **Check**: `check` (or `npx screenshot-studio check`). Fix every error before rendering.
3. **Preview** with `render_card` or `npx screenshot-studio explore --gallery phone --card home`. Inspect the returned image. The file named by `render_card` is the proposed destination and may still contain an older export.
4. **Compare** with `compare_card` and `preview_gallery`. Check the [playbook](playbook.md), refine the design and run `review` before exporting.
5. **Export** to write local files, then use `view_image` on the contact sheet when available.

**Capturing the app** works the same way: look with `emulator_screen`, move with `emulator_tap`, write what you did as the scenes of `store-listing/capture.tour.ts` (`'02-settings': d => d.tap('Settings')`), and run `npx screenshot-studio recapture`. If the capture emulator isn't running, the error lists the ways forward ([Capturing](capture.md)).

Without MCP, the CLI does the same: `check --json` and `export --json` print results a tool can read, and the agent opens the images itself. Never call a card done without looking at it.

The editor follows the files live, so you can watch an agent's changes land in `npx screenshot-studio studio` as it works ([The editor](editor.md)).
