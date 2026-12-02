# Thumbnails

Two HyperFrames projects, one per published video. Each renders a static 1280×720 frame
that is exported to JPEG under YouTube's 2 MB limit and pushed with
`python youtube_upload.py thumbnail <video_id> <image>`.

| Project | Video | Output |
|---|---|---|
| `long/` | AgEJKsLVGqY — 12 Year-End Tax Moves | `dollarsignal-long-001.jpg` |
| `short/` | Tk1ixSAiJPQ — 5 Year-End Money Moves | `dollarsignal-short-001.jpg` |

## Regenerate

```powershell
cd thumbnails\long
npx --yes hyperframes@0.10.2 check --json
npx --yes hyperframes@0.10.2 snapshot . --at 1 --no-end -o out
cd ..
& "C:\Users\ALI COMPUTERS\video-tools\Scripts\python.exe" export.py
python "..\youtube_upload.py" thumbnail <video_id> thumbnails\dollarsignal-<slug>.jpg
```

## Design notes

- Navy `#0A1628` ground, gold `#E4C05A` accent, Inter 800/900 — same language as the videos.
- Long: left stack (`12` / TAX MOVES / BEFORE DEC 31) plus a stat card with the 2026 401(k)
  deferral `$24,500` and the 60–63 total `$35,750`.
- Short: **centered** layout. YouTube renders a Short's custom thumbnail as a 9:16 centre
  crop (405×720), so all reading content sits between x=437 and x=842 of the 1280-wide
  canvas. The side rails and the two side stats live outside that crop and only appear in
  the 16:9 surface.
- `check` is clean on both projects (lint, layout, motion, contrast, craft, audio).
