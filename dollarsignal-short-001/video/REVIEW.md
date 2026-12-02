# REVIEW — dollarsignal-short-001 (motion rewrite)

**Status:** rendered and uploaded unlisted — https://www.youtube.com/watch?v=Tk1ixSAiJPQ
(48.0 s, 1080×1920, 30 fps, h264 + aac, 4.6 MB, YouTube shows HD and processed).

## What changed

All seven scenes were rebuilt with a different motion language from the original.
The original used a repeated pattern: a camera settle, then elements fading in with a
small rise. Every scene entered the same way and every element used the same animation.

The rewrite is hard-cut based. Per scene:

| Scene | Motion |
|---|---|
| hook | Number is on screen at 0 s, then a hard wipe writes the kicker down |
| move401k | Number is off-frame below the cut, slams up into place and overshoots twice |
| taxloss | Number lands on the opening frame, then counts; two chart paths draw left to right |
| hsa | Three rows slide in from the right in sequence; check marks stroke on |
| charitable | Bars stamp in at constant speed, collapse, gold bar stomps in |
| fsa | Bar drains to empty; deadline card wipes in at 2.2 s |
| endcard | Gold slab covers the frame, wipes away; mark and lines land alternately from left and right |

Everything landed off-axis or at constant speed. Nothing eases in from zero opacity.

## Verification

`node readreport.cjs` — all sections clean:

```
ok: true | lint 0 errors | layout 0 errors | contrast 0 | motion 0 | audio 0 | craft 0
```

Frames were captured at 23 times across the timeline and checked by pixel count
(pure-navy / gold / near-white) per scene. Every scene now opens with its content
on screen rather than on a blank or a full-width wipe.

That last check turned up a real defect, which is the one thing worth knowing about
this pass: the `seams` wipe was a full-bleed, full-height gold bar. Because the four
cut points sat inside its 0.32 s window, the scene right after each cut painted a
53%-gold frame for the first frame or two — the hook → 401(k) cut in particular
looked like a missing frame. The seam is now a 240 px bar anchored to one edge, so
it can never cover a scene. Widest continuous gold in the render is 103–156 px,
which is scene content (the 401(k) hero number), not a wipe.

## Warnings accepted

- `timeline_track_too_dense` (9) — the files have 6–42 timed elements each. Cosmetic,
  and expected for caption-heavy sub-compositions.
- `clip_media_fit` (6) — voice slots are set slightly longer than the audio by design.

## Render and upload

- `npx hyperframes render --quality delivery` → `dollarsignal-short-001-v3.mp4`.
  ffprobe: 1080×1920, 30 fps, 1440 frames, 48.000 s, h264 + aac, 4.6 MB.
- 21 frames decoded from the finished MP4 at the cuts and mid-scene were re-measured:
  every frame reads navy 79–99% with gold 0.3–11.6%, no blank or all-gold frame.
- Audio: mean −22.5 dB, peak −2.5 dB.
- Uploaded unlisted, ID `Tk1ixSAiJPQ`. YouTube status: processed, HD, unlisted.
- 2026 figures re-verified before publishing against IRS releases: 401(k) $24,500,
  ages 60–63 total $35,750, HSA family $8,750, capital-loss offset $3,000.
