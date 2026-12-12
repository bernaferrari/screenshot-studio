# Screenshot Studio promo

The 20-second MP4 is ready to share. The demo command on the end card is live text in the render script.

## Rebuild on macOS

The render uses SF Pro Display Bold and Semibold in /Library/Fonts, Menlo from macOS, and FFmpeg with libx264 on PATH. The source images are included in art/. Running the scripts replaces the generated files in this directory.

```sh
uv venv --python 3.12 .venv
uv pip install numpy==2.5.5 skia-python==144.1 pillow==13.0.0
.venv/bin/python score.py
.venv/bin/python film.py --preview
.venv/bin/python film.py
```

The score is synthesized at 120 BPM with a fixed random seed. Edit the scenes in film.py to adjust timing, copy, or art.

| Time | Scene | Source |
| --- | --- | --- |
| 0–6 s | Screenshots become finished cards | Calcula captures and English showcase export |
| 6–10 s | Theme changes | WiFi Weakspot demo exports in Aurora, Paper, and Porcelain |
| 10–14 s | Localized graph cards | Calcula German, Chinese, and Japanese showcase exports |
| 14–17 s | Google Play preview | Studio's editor-store.jpg |
| 17–20 s | Demo command | Studio icon and cards from QuietGuard, WiFi Weakspot, Keepout, Calcula, and Wordkeep |

Run `.venv/bin/python cover.py` for the standalone widescreen poster.
