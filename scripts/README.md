# scripts/

Intended home for the daily-pipeline helpers on top of the recovered video tools.

## What already exists (recovered, working)

The recovered long-form toolchain in `dollarsignal-long-001/video/tools/` builds one
video from a `script.json`:

1. `node tools/gen_voice.py` — Kokoro TTS per segment → `assets/voice/raw/*.wav` +
   `tools/voice-durations.json` (uses `npx hyperframes@0.10.2 tts`, `HF_VOICE`, `HF_SPEED`).
2. `node tools/build.mjs` — renders `compositions/*.html` + `index.html`, writes
   `tools/timeline.json` (23 scenes for the recovered sample).
3. `node tools/make-full-voice.mjs` — loudness-normalises VO → `assets/voice/final/full.wav`.
4. `npx hyperframes@0.10.2 transcribe ... --engine whisper --model small.en` — `transcript.json`.
5. `node tools/build-captions.mjs` — `compositions/captions.html`.
6. `node tools/make-bed.mjs` — crossfade-loop `assets/bgm/track.mp3` → `assets/bgm/bed.mp3`.
7. `npx hyperframes@0.10.2 render --quality delivery` — MP4.
8. `node tools/youtube-meta.mjs` — title/description/chapters from `tools/timeline.json`.
9. `python youtube_upload.py thumbnail <id> <img>` + `set_thumbnail()` — custom thumbnail.
10. `python youtube_upload.py upload ...` (public) — `upload_video()` + `set_thumbnail`.

Thumbnail tooling lives in `thumbnails/` (HyperFrames 1280×720 stills + JPEG export).

## What is NOT yet wired (honest gaps for daily 2 long + 1 short)

- **Daily topic queue**: no generator. `topic_history.json` exists but nothing pulls new
  non-repeating topics daily.
- **Script generator**: nothing creates new `script.json` per video with finance-safe,
  verified content. Today the pipeline renders an existing `script.json`. "Fully automatic"
  + finance means this step must constrain output to verified figures; it is not built.
- **No-GPU CI reality**: local render used hardware GPU (~26 min/9-min 1080p). GitHub
  free-tier CPU will be slower and may exceed the job budget; plan on 720p and/or shorter
  runtimes, or a paid GPU runner. Not yet measured on a runner.
- **CI provisioning**: Kokoro ONNX + voices + hyperframes + ffmpeg + Chromium must be
  installed in CI; the 27s source `track.mp3` is not in this repo (the full `bed.mp3` is).
- **Secrets**: `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`, `YOUTUBE_TOKEN`
  (OAuth, `youtube.upload`/`youtube`/`youtube.force-ssl`, refreshed `token.json`) must be
  added as GitHub Secrets. Nothing here can inject them; you add them in repo settings.
- **YouTube quota**: ~1,600 units/upload + ~50/thumbnail; 3/day is well under 10,000/day.
- **Short format**: daily Short currently uses the recovered long-style pipeline; a dedicated
  9:16 short template + center-safe thumbnail exists, but a daily short generator is not built.

## Recommended next step

Wire a `daily-publish` job that (a) generates 2 long + 1 short `script.json` with a
fact-constrained prompt, (b) reuses steps 1–9 per video, (c) uploads public. Treat render
cost + the script-accuracy gate as the two things to validate on a real runner first.
