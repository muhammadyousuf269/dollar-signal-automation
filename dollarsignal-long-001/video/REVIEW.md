# REVIEW — dollarsignal-long-001

**Title:** 12 Year-End Tax Moves That Cut Your 2026 Bill
**Format:** 1920×1080, 30 fps, 8 min 55 s, long-form explainer
**Status:** rendered, loudness-corrected, uploading public.

## Structure

23 timed scenes, generated from `../script.json` and the real voice durations:

| Part | Scenes | Content |
|---|---|---|
| Cold open | s00 | 31 days left, the promise of 12 moves |
| Roadmap | s01 | five groups, one deadline |
| Retirement | s02–s04 | 401(k) $24,500; super catch-up to $35,750; Roth conversion |
| Health | s06–s07 | HSA $8,750; FSA $3,400 with $680 carryover |
| Investments | s09–s11 | loss harvesting $3,000; wash-sale window; 0% gains bracket |
| Giving | s13–s14 | DAF bunching; QCD $111,000 |
| Housekeeping | s16–s17 | safe harbour; RMD at 73 and beneficiaries |
| Priorities | s20–s22 | if you only do three; two mistakes; reset on Jan 2 |
| Close | s18–s19 | 12-move checklist; disclaimer |

Four gold section bumpers sit between the groups.

## Motion design

The short's problem was a single flat plane with tiny nudges. This build has:

- a persistent camera drift on every scene (1.03 → 1.075 over the scene), so no
  frame is ever static;
- masked headline reveals, staggered bullet entrances, and a stat that scales and
  de-blurs into place;
- a different animated chart per move — ramp bars, a ring, a slope, a step chart,
  a stacked pile, a drain, a wash-sale timeline, a flow diagram, a gauge;
- a 12-segment progress rail that fills as the video advances;
- a gold shutter crossing the frame on each cut;
- a full-bleed gold panel that slides in for each section bumper.

Measured on the finished file: consecutive sample frames 0.6 s apart inside one
scene differ on 2.3–2.6 % of pixels (the camera drift), and scene-to-scene samples
differ on 10–25 %. The frame is never dead.

## Thumbnails

Both videos now carry custom thumbnails, built as HyperFrames stills at 1280×720 and
exported to JPEG (152 KB / 103 KB, well under the 2 MB limit).

- Long (`thumbnails/long/`): `12` in gold over `TAX MOVES` / `BEFORE DEC 31`, with a stat
  card for the 2026 401(k) `$24,500` and the 60–63 total `$35,750`. Verified live: the
  public maxres image matches the source with a mean pixel difference of 1.3.
- Short (`thumbnails/short/`): centred `5` / `MOVES` / `BEFORE DEC 31`. YouTube serves a
  Short's thumbnail as a 9:16 centre crop (405×720), so nothing readable sits outside
  x=437–842. Verified live: the shortsAspectRatio image matched the centre crop.

## Checks

`npx hyperframes check`: lint 0 errors, layout 0, contrast 0, motion 0, audio 0,
craft 0 errors. Remaining notes: two lint size warnings (a 907-line captions file
and its 298 timed cues) and runtime warnings from the checker evaluating
sub-composition timelines against the root document — the rendered frames show the
animations running correctly.

## Media

- Voice: Kokoro `am_michael`, 0.94×, 23 clips, loudness-normalised to −16 LUFS each.
- Music: the existing finance bed, crossfade-looped (2.2 s fades, 23 overlapping
  copies) to 535 s, low-passed at 9 kHz, ducked under the voice.
- Captions: 298 cues from whisper word timings on the final mixed voice track.
- Final loudness: −15.5 LUFS integrated, −1.1 dBFS true peak (YouTube targets −14).

## Facts used, verified against IRS 2026 releases

$24,500 employee deferral · $8,000 catch-up · $11,250 super catch-up (60–63) ·
$35,750 total · $8,750 HSA family / $4,400 self / +$1,000 at 55+ · $3,400 health FSA,
$680 carryover, $7,500 dependent care · $3,000 capital-loss offset ($1,500 MFS) ·
30-day wash sale · $111,000 QCD at 70½ · RMD at 73, 25 % penalty / 10 % corrected ·
safe harbour 90 % / 100 % / 110 % over $150,000 AGI · 60 % / 30 % of AGI charitable
limits.
