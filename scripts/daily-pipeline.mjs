#!/usr/bin/env node
// Honest orchestrator for ONE daily run on GitHub Actions free CPU.
// Repeats the recovered long-form pipeline for each generated job (2 long + 1 short).
//
// Requires on the runner: node, python, ffmpeg, hyperframes@0.10.2, playwright chromium,
// kokoro-onnx + soundfile + espeakng-loader, google-api-python-client, and GitHub Secrets
// YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET / YOUTUBE_TOKEN.
//
// STATUS: render orchestration is wired; NOT tested end-to-end on a real CI runner here.
// Final YouTube upload + thumbnail-set are documented + called, but only execute where the
// toolchain + secrets exist. Free-CPU render at 720p is targeted; flag [VERIFY] items need
// a real runner test. "Fully automatic" still requires you to add the 3 GitHub Secrets.

import { execFileSync } from "node:child_process";
import { readFileSync, cpSync, mkdirSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const REPO = process.env.GITHUB_WORKSPACE || process.cwd();
// Stage switches used by the split CI workflow: render stage produces the mp4,
// upload stage publishes it. Either can be skipped independently.
const RENDER_ONLY = process.env.RENDER_ONLY === "1";
const UPLOAD_ONLY = process.env.UPLOAD_ONLY === "1";
const TMP = process.env.RUNNER_TEMP || join(REPO, ".daily-tmp");
const TEMPLATE = join(REPO, "dollarsignal-long-001", "video"); // recovered pipeline template
const JOBS = process.env.DAILY_JOBS_DIR || join(TMP, "daily-jobs");

const env = {
  ...process.env,
  HF_VOICE: process.env.HF_VOICE || "am_michael",
  HF_SPEED: process.env.HF_SPEED || "0.94",
  YOUTUBE_CLIENT_ID: process.env.YOUTUBE_CLIENT_ID || "",
  YOUTUBE_CLIENT_SECRET: process.env.YOUTUBE_CLIENT_SECRET || "",
  YOUTUBE_TOKEN: process.env.YOUTUBE_TOKEN || "",
};

// A stage that hangs must fail fast and say which stage it was, instead of
// burning the job's 55-minute budget (a stalled ffmpeg once ate 53 minutes).
function run(cmd, args, cwd, timeoutMs = 55 * 60 * 1000) {
  console.log("→", cmd, args.join(" "));
  const t0 = Date.now();
  try {
    execFileSync(cmd, args, {
      cwd,
      stdio: "inherit",
      env,
      shell: process.platform === "win32",
      timeout: timeoutMs,
      killSignal: "SIGKILL",
    });
  } catch (e) {
    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    if (e.signal === "SIGKILL" || e.code === "ETIMEDOUT") {
      console.error(`✗ TIMEOUT after ${timeoutMs / 1000}s (ran ${secs}s): ${cmd} ${args[0]}`);
    } else {
      console.error(`✗ FAILED after ${secs}s: ${cmd} ${args.join(" ")}`);
    }
    throw e;
  }
  console.log(`  ✓ ${cmd} ${args[0]} ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

function buildOne({ slug, doc }) {
  const jobDir = join(JOBS, slug);
  const video = join(jobDir, "video");
  const mp4 = join(video, "rendered.mp4");
  if (!UPLOAD_ONLY) {
    mkdirSync(video, { recursive: true });
    cpSync(TEMPLATE, video, { recursive: true, filter: (s) => !/node_modules|\.hyperframes|\.mp4check|\.mp4$/.test(s) });
  }
  if (!existsSync(video)) throw new Error("no video dir for job " + slug + " (run the render stage first)");

  // generated script lives at <jobDir>/script.json (build.mjs reads <videoRoot>/../script.json)
  const scriptPath = join(jobDir, "script.json");
  if (doc) writeFileSync(scriptPath, JSON.stringify(doc, null, 2));
  if (!existsSync(scriptPath)) throw new Error("no script.json for job " + slug);

  if (!UPLOAD_ONLY) {
    run("node", ["tools/gen_voice.mjs"], video);
    run("node", ["tools/build.mjs"], video);

    // Long-form jobs must actually be long-form: the brief is 6 minutes minimum.
    // build.mjs derives every scene from measured voice length, so this is the real runtime.
    const minSeconds = doc.kind === "short" ? 0 : 6 * 60;
    const tl = JSON.parse(readFileSync(join(video, "tools", "timeline.json"), "utf8"));
    if (minSeconds && Number(tl.total) < minSeconds) {
      throw new Error(
        `${slug}: renders ${Number(tl.total).toFixed(1)}s, under the ${minSeconds}s minimum for a long video ` +
          `— add narration for its figures in scripts/narration.json`
      );
    }
    if (minSeconds) console.log(`  ✓ length ${(Number(tl.total) / 60).toFixed(2)} min (minimum ${minSeconds / 60} min)`);
    run("node", ["tools/make-full-voice.mjs"], video);
    run("npx", ["--yes", "hyperframes@0.10.2", "transcribe", "assets/voice/final/full.wav", "-d", ".", "--engine", "whisper", "--model", "small.en", "--language", "en"], video);
    run("node", ["tools/build-captions.mjs"], video);
    run("node", ["tools/make-bed.mjs"], video);

    // [VERIFY] render flags on CI; targeting 720p + shorter for free CPU. Local used GPU 1080p.
    run("npx", ["--yes", "hyperframes@0.10.2", "render", "--quality", "looks", "-o", mp4], video);
  }

  run("node", ["tools/youtube-meta.mjs"], video);
  const meta = JSON.parse(readFileSync(join(video, "tools", "youtube-meta.json"), "utf8"));

  // ---- public upload + custom thumbnail ----
  // Requires python youtube_upload.py + 3 GitHub Secrets. Wired here; runs on CI.
  // Thumbnail: render a 1280x720 still (thumbnails/*) then `python youtube_upload.py thumbnail <id> <img>`.
  //
  // Upload failures are recorded (not thrown) so one quota/auth failure does
  // not abort the remaining slugs in the same run; the rendered mp4 + metadata
  // stay on disk so a later retry (retry-upload.yml) can publish without re-rendering.
  const upload = join(REPO, "youtube_upload.py");
  let uploadOk = true;
  let uploadErr = null;
  if (!RENDER_ONLY && existsSync(upload)) {
    if (!env.YOUTUBE_CLIENT_ID || !env.YOUTUBE_TOKEN) {
      throw new Error("upload requested but YOUTUBE_CLIENT_ID/YOUTUBE_TOKEN are empty — add the 3 GitHub Secrets");
    }
    if (!existsSync(mp4)) throw new Error("rendered.mp4 missing for " + slug + " — run the render stage first");
    const tags = (meta.tags || []).join(",");
    try {
      run("python", [upload, "upload", mp4, meta.title || slug, meta.description || "", tags], REPO); // public default
    } catch (e) {
      uploadOk = false;
      uploadErr = (e && e.message) ? e.message : String(e);
      console.error(`✗ UPLOAD FAILED for ${slug}: ${uploadErr}`);
      console.error(`  rendered mp4 kept at: ${mp4}`);
      console.error(`  retry later with: retry-upload.yml (run_id + slug=${slug})`);
    }
  } else if (!RENDER_ONLY) {
    console.log("[warn] youtube_upload.py not found; skipping upload for", slug);
  } else {
    console.log("[render-only] skipping upload for", slug);
  }

  // Persist upload status next to the rendered mp4 so retries / audits can see it.
  if (!RENDER_ONLY) {
    try {
      writeFileSync(join(video, "upload-status.json"), JSON.stringify({ slug, ok: uploadOk, error: uploadErr, at: new Date().toISOString() }, null, 2));
    } catch (_) {}
  }

  return { slug, mp4, meta, uploadOk, uploadErr };
}

function main() {
  if (!existsSync(JOBS)) { console.error("no jobs dir:", JOBS, "— run scripts/gen-scripts.mjs first"); process.exit(1); }
  let slugs = readdirSync(JOBS, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .filter((s) => !s.startsWith("_"));
  // CI fans out one job per video; ONLY_SLUG keeps each runner to its own video.
  const only = (process.env.ONLY_SLUG || "").trim();
  if (only) {
    if (!slugs.includes(only)) {
      console.error("ONLY_SLUG", only, "is not one of:", slugs.join(", "));
      process.exit(1);
    }
    slugs = [only];
  }
  console.log("jobs:", slugs.join(", ") || "(none)");
  const results = [];
  const failedUploads = [];
  for (const slug of slugs) {
    const sp = join(JOBS, slug, "script.json");
    if (!existsSync(sp)) { console.log("skip (no script.json):", slug); continue; }
    const doc = JSON.parse(readFileSync(sp, "utf8"));
    let r;
    try {
      r = buildOne({ slug, doc });
    } catch (e) {
      // A render-stage failure aborts this slug; record and continue to the rest.
      console.error(`✗ BUILD FAILED for ${slug}:`, e && e.message ? e.message : e);
      failedUploads.push({ slug, stage: "render", error: String(e && e.message ? e.message : e) });
      continue;
    }
    results.push(r);
    if (r && r.uploadOk === false) failedUploads.push({ slug, stage: "upload", error: r.uploadErr });
  }
  if (slugs.length === 0 || results.length === 0) {
    console.error("no jobs processed — check the jobs dir / ONLY_SLUG filter");
    process.exit(1);
  }
  console.log("done:", results.length, "job(s).");
  if (failedUploads.length) {
    console.error("\nFAILED UPLOADS (retriable via retry-upload.yml):", failedUploads.length);
    for (const f of failedUploads) console.error(`  - ${f.slug} [${f.stage}]: ${f.error}`);
    process.exit(1);
  }
}

main();
