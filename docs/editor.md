# The editor

A local web app for every project you connect.

```sh
npx screenshot-studio studio --open              # in an app: that app, connected automatically
npx screenshot-studio studio 8791                # another port (default 8790)
```

Inside an app it opens `http://127.0.0.1:8790/store-listing/studio/`; anywhere else, the workspace of every connected project at `http://127.0.0.1:8790/studio/`. `--open` opens the browser. Nothing leaves your computer.

<p align="center">
  <img src="images/editor-projects.jpg" width="100%" alt="The workspace: seven connected projects with their cards, language progress and capture counts">
</p>

## Projects

**All projects** shows every connected project with its cards, language progress and capture coverage. A listing opens in its editor; a folder of screenshots without one opens as an image library.

**Add project** takes an app folder (or a folder of screenshots, which becomes an image library) by path or with the folder chooser on macOS. **Find projects** searches a parent folder and lets you pick what to connect. Removing a project only forgets it; its files stay.

The project list lives in `~/.screenshot-studio/projects.json`, shared by every studio server. Use `--registry /path/projects.json` (or `SCREENSHOT_STUDIO_PROJECTS`) for a separate list, and `--add /path/to/app` to connect folders from the command line.

Each project's header has its numbers at a glance: cards and galleries, languages with a complete asset set, captures and exports present (and when the last export ran), and how much is left to fix. A language's **complete asset set** means its copy is filled in and its captures and exports are all present, and layout maps too where a callout needs one. It doesn't mean they're fresh or pass a strict export. Below the header are the project's three sections: **Gallery**, **Languages** and **Review**.

**Live.** The editor follows the project's files. When `theme.css`, `theme.ts`, `gallery.json`, a `copy.json` or a capture changes on disk (you saved in your editor, an agent rewrote the theme, a recapture finished), the affected previews render again in place: the new render loads behind the old one and replaces it when it's ready, so scroll position and zoom stay put. The **Live** badge in the header says whether the editor is following.

<p align="center">
  <img src="images/editor-cards.jpg" width="100%" alt="SDK Monitor's phone cards in the editor">
</p>

## Gallery

One gallery in one language, live from the source files or as exported. **Edge to edge** shows the cards edge to edge, as the store carousel does. Zoom and paging don't reload the artwork.

**Inspect a card** by clicking it. The inspector shows the card's words in the current language, editable beside the reference (**Save words** or Cmd/Ctrl+Enter writes that language's `copy.json`), what the live render and the last export noticed about it, its captures and callouts, its layout words and output file, and its `gallery.json` entry. ← and → move between cards, Esc closes it. **Open in viewer** shows the card full size.

The default gallery preview fits the window. Moving the size slider saves your preferred height.

**Project details** opens the coverage counts and project folder. On narrow screens, **View options** opens the preview source, store preview, joined view and size controls.

**Store preview** shows the gallery as a Google Play store page: the app's icon and name, the cards at the store's thumbnail size on a phone-width page (tablet galleries on a tablet-width one), and with its `developer` under the name and its short description, from `<locale>/listing.json`. Judge legibility here: if a headline is hard to read at this size, it's hard to read in the store.

<p align="center">
  <img src="images/editor-store.jpg" width="420" alt="The store preview: the app's icon, name and developer, the Install button, and its three cards at Play's thumbnail size">
</p>

**Callouts.** Drag over the reference capture to draw a box, or choose **Element** to pick from the capture's layout map. Hover over the capture or search by text, label, resource ID or path. **Parent element** widens the selection. An element callout follows the element's bounds in each language. A missing or ambiguous match fails a strict export. Check localized callouts by eye even when they match.

Drag the magnification or corner radius to preview changes. Open **Precise selection** to edit coordinates in capture pixels. Press Enter or leave a field to apply a typed coordinate. Drawing a new box or changing a coordinate replaces the element anchor with a manual crop. Press Escape during a drag to keep the previous selection. Expand **Callout JSON** to copy it.

On small screens, scroll the controls while the capture stays visible. Saving updates `gallery.json`. Removing callouts clears every device on that card after confirmation.

## Languages

Every language with what it still needs: copy fields (unsaved words included), captures, layout maps and exports. Filter to **Needs work** or **Complete**, or search. **Continue translation** opens the first unfinished language.

**Edit copy** opens a language's words: the reference beside editable fields, with character counts and a visible note wherever a field falls back to the reference, and the saved card previewed alongside. Search by card or phrase, or filter to missing fields. **Save copy** (or Cmd/Ctrl+Enter) writes that language's `copy.json`. Unsaved words are kept in the browser tab across views, projects and reloads; if the file changes on disk under them, you choose which to keep.

<p align="center">
  <img src="images/editor-languages.jpg" width="100%" alt="The languages view: English, German and Chinese, each complete, with copy fields, captures and exports">
</p>

## Review

**Missing images** in Languages and **View files** in Review open the same list of missing screenshots. Search by file, gallery or card name. **Copy matches** copies only the filtered paths. Expand a shared image to open any card that uses it in the selected language. **Recheck files** checks the files on disk. To refresh render findings, run an export.

Everything to fix, in one list: the file check (`npx screenshot-studio check`) and what the last export noticed (copy left untranslated or shrunk, borrowed captures, callouts that didn't follow their element, backgrounds that break between cards, stale files, store text over Play's limits). Each issue shows its file and location, the message and what to do about it, and **Open card** takes you to the card it concerns, inspector open. The review runs again whenever files change. `export` writes `export-report.json` beside `gallery.json` for it.

## Shortcuts

| Keys | Does |
|---|---|
| Cmd/Ctrl+K | Search projects |
| Cmd/Ctrl+B | Toggle the sidebar |
| Cmd/Ctrl+Enter | Save copy, or a card's words in the inspector |
| ← → , Esc | Move between inspected cards, close the inspector |
| ← → , Home, End | Move through the image viewer |
| 0, double-click, pinch | Fit or zoom in the image viewer |
| Esc | Close the viewer |

## Position a device

Inspect a card and choose **Position device** or **Position devices**. On cards with several devices, click one on the canvas or choose its thumbnail to reach a device behind another. Drag to move it or drag a corner to resize it. Use the arrow keys to nudge the selection and hold Shift for larger steps. Guides snap to the canvas center, margins and nearby devices. While dragging, the nearest gaps between frame edges appear in output pixels. These use the frame bounds before rotation. Hold Alt or Option for fine adjustments without snapping.

Choose **Left**, **Center**, **Right** or **Free** for horizontal placement. Open **Framing** to compare **Fit device** and **Zoom in** on your card. Each preview shows the selected device’s width as a percentage of the canvas. **Custom** lets you set your own framing. Enter **X** and **Y** as percentages from the left and top edges of the canvas. Drag **X**, **Y** or **Width** horizontally to adjust the value, or click to type. Hold Shift for larger steps. Press Escape during a drag to cancel it. Resizing keeps the device's aspect ratio and selected alignment.

Double-click a property label or focus its field and press Alt or Option + Backspace to restore its opening value. **Restore** returns the selected device to its saved position. On multi-device cards, **Use theme** clears its override. The keyboard icon lists shortcuts.

Use **Full screen** in either editor to expand the workspace. Escape returns to the dialog with your draft intact.

Choose **Compare** to see the saved card beside the draft. The menu above the saved card previews a bundled theme and may shrink an oversized device to meet visibility rules. This leaves the project theme and draft unchanged. Undo and redo work within the dialog. Cancel discards the draft.

While you drag a 3D device, the editor moves and scales its current drawing. Release to render the new perspective and reveal any areas previously cropped out. The editor keeps the preview visible while the renderer checks the current language. Save becomes available when the new render passes.

Saving applies to all languages. A single device uses `placement` in `gallery.json`. For example, `{"left":20,"top":35,"width":60}` centers it with 20% margins. Multiple devices use `placements` in device order, with `null` for theme positioning. Older cards with one `placement` apply it to the first device. Check other languages and inheriting galleries after saving.

## Reorder cards

Choose **Reorder cards** in the gallery toolbar for a base gallery. On small screens, open **View options** first. Drag a row to the highlighted line or use the arrow buttons, then save. In both the reorder and position dialogs, use Cmd/Ctrl+Z to undo and Cmd/Ctrl+Shift+Z to redo. Overrides in galleries that inherit this order move with their parent cards. Check strips that refer to cards by number, since those numbers still refer to positions.
