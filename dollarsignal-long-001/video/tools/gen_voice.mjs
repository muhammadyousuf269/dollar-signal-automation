// Generates one WAV per script segment with the local Kokoro model, then
// normalises loudness and reports real durations.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { spawn, execSync } from "node:child_process";
import { join } from "node:path";

const root = process.cwd();
const script = JSON.parse(readFileSync(join(root, "..", "script.json"), "utf8"));
const outDir = join(root, "assets", "voice", "raw");
const tmpDir = join(root, ".tts-tmp");
mkdirSync(outDir, { recursive: true });
mkdirSync(tmpDir, { recursive: true });

const VOICE = process.env.HF_VOICE || "am_michael";
const SPEED = process.env.HF_SPEED || "1.02";
const CMD = process.platform === "win32" ? "npx.cmd" : "npx";
const args = (txt, out) => ["--yes", "hyperframes@0.10.2", "tts", "--text-file", txt, "-o", out, "--voice", VOICE, "--speed", SPEED, "--lang", "en-us", "--json"];

const q = (s) => (/[\s"]/.test(s) ? `"${s.replace(/"/g, '\\"')}"` : s);

function run(cmd, argv) {
  return new Promise((resolve) => {
    const line = [cmd, ...argv].map(q).join(" ");
    const p = spawn(line, { cwd: root, shell: true, windowsHide: true });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    p.on("close", (code) => resolve({ code, out }));
  });
}

function probe(file) {
  return Number(
    execSync(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${file}"`).toString().trim()
  );
}

// Install hyperframes once before the workers start: three concurrent `npx --yes`
// calls on a cold cache race on the same temp install dir and abort with ESM
// loader errors, silently dropping segments (seen on CI: s00 + s03).
const warm = await run(CMD, ["--yes", "hyperframes@0.10.2", "--version"]);
if (warm.code !== 0) console.warn("hyperframes warmup exited", warm.code, warm.out.slice(0, 400));

const queue = script.segments.slice();
const results = [];
let active = 0;

async function worker() {
  while (queue.length) {
    const seg = queue.shift();
    const txt = join(tmpDir, seg.id + ".txt");
    const raw = join(outDir, seg.id + ".wav");
    writeFileSync(txt, seg.vo, "utf8");
    const r = await run(CMD, args(txt, raw));
    if (!existsSync(raw)) {
      console.log("FAILED", seg.id, "exit", r.code, r.out.slice(0, 600));
      continue;
    }
    const dur = probe(raw);
    results.push({ id: seg.id, seconds: Number(dur.toFixed(3)) });
    console.log("ok", seg.id, dur.toFixed(2) + "s");
  }
}

const workers = Array.from({ length: 3 }, worker);
await Promise.all(workers);

results.sort((a, b) => script.segments.findIndex((s) => s.id === a.id) - script.segments.findIndex((s) => s.id === b.id));
const done = new Set(results.map((r) => r.id));
const missing = script.segments.filter((s) => !done.has(s.id)).map((s) => s.id);
if (missing.length) {
  // Do not let a failed TTS run look like success: build.mjs would fall back to 24s
  // per scene and make-full-voice.mjs would then die on the missing WAVs.
  console.error(`TTS FAILED for ${missing.length}/${script.segments.length} segment(s): ${missing.join(", ")}`);
  process.exit(1);
}
const total = results.reduce((s, r) => s + r.seconds, 0);
writeFileSync(join(root, "tools", "voice-durations.json"), JSON.stringify({ voice: VOICE, speed: SPEED, total: Number(total.toFixed(3)), segments: results }, null, 2));
console.log("segments", results.length, "total voice", total.toFixed(1) + "s");
