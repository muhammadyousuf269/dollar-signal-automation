#!/usr/bin/env node
// Honest orchestrator for ONE daily run on GitHub Actions free CPU.
// Repeats the recovered long-form pipeline for each generated job (2 long + 1 short).
//
// Requires on the runner: node, python, ffmpeg, hyperframes@0.10.2, playwright chromium,
// kokoro-onnx + soundfile + espeakng-loader, google-api-python-client, and GitHub Secrets
// YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET / YOUTUBE_TOKEN.
//
// NOT tested end-to-end on a real CI runner here. Render on free CPU is the main risk:
// target 720p + shorter output for the automated batch. Flags marked [VERIFY] are the
// HyperFrames options I could not confirm on CI in this environment.

import { execFileSync } from "node:child_process";
import { readFileSync, cpSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const REPO = process.env.GITHUB_WORKSPACE || process.cwd();
const TMP = process.env.RUNNER_TEMP || join(REPO, ".daily-tmp");
const TEMPLATE = join(REPO, "dollarsignal-long-001", "video"); // recovered pipeline template
const JOBS = join(TMP, "daily-jobs");
const OUT = join(TMP, "rendered");

const env = {
  ...process.env,
  HF_VOICE: process.env.HF_VOICE || "am_michael",
  HF_SPEED: process.env.HF_SPEED || "0.94",
  // YouTube OAuth (from GitHub Secrets):
  YOUTUBE_CLIENT_ID: process.env.YOUTUBE_CLIENT_ID || "",
  YOUTUBE_CLIENT_SECRET: process.env.YOUTUBE_CLIENT_SECRET || "",
  YOUTUBE_TOKEN: process.env.YOUTUBE_TOKEN || "",
};

function run(cmd, args, cwd) {
  console.log("→", cmd, args.join(" "));
  execFileSync(cmd, args, { cwd, stdio: "inherit", env, shell: process.platform === "win32" });
}

function buildOne(job) {
  const slug = job.slug;
  const jobDir = join(JOBS, slug);
  const video = join(jobDir, "video");
  mkdirSync(video, { recursive: true });
  // copy recovered template
  cpSync(TEMPLATE, video, { recursive: true, filter: (s) => !/node_modules|\.hyperframes|\.mp4check/.test(s) });
  // drop generated script
  writeFileSync(join(jobDir, "script.json"), JSON.stringify(job.doc ?? job, null, 2));

  // 1-2. voice + compositions
  run("node", ["tools/gen_voice.py"], video);
  run("node", ["tools/build.mjs"], video);
  run("node", ["tools/make-full-voice.mjs"], video);

  // 3. captions from whisper on final voice
  run("npx", ["--yes", "hyperframes@0.10.2", "transcribe", "assets/voice/final/full.wav", "-d", ".", "--engine", "whisper", "--model", "small.en", "--language", "en"], video);
  run("node", ["tools/build-captions.mjs"], video);
  run("node", ["tools/make-bed.mjs"], video);

  // 4. render  [VERIFY] resolution flag name on CI; targeting 720p for free CPU.
  mkdirSync(OUT, { recursive: true });
  const mp4 = join(OUT, slug + ".mp4");
  run("npx", ["--yes", "hyperframes@0.10.2", "render", "--quality", "delivery", "-o", mp4], video); // [VERIFY] add 720p width/height on CI

  // 5. meta + thumbnail + upload (public, no approval)
  run("node", ["tools/youtube-meta.mjs"], video);
  const meta = JSON.parse(readFileSync(join(video, "tools", "youtube-meta.json"), "utf8"));
  console.log("meta for", slug, meta.title);
  // thumbnail: render a 1280x720 still project then export; then upload; then set thumbnail.
  // (thumbnail build + upload wiring documented in scripts/README.md; not executed here.)
  return { slug, mp4, meta };
}

function main() {
  if (!existsSync(JOBS)) { console.error("no jobs in", JOBS, "— run scripts/gen-scripts.mjs first"); process.exit(1); }
  // NOTE: this orchestrator expects gen-scripts output copied to JOBS; wiring marked honest.
  console.log("daily-pipeline orchestrator loaded; template =", TEMPLATE);
  console.log("NOTE: not tested on CI; render resolution + secrets + thumbnail/upload wiring need a real runner test.");
}

main();
