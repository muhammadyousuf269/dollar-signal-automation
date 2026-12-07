// Normalises each raw VO clip, then lays them on the timeline into one full-length
// voice track. That track is what whisper transcribes, so caption times match the
// render exactly.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const root = process.cwd();
const tl = JSON.parse(readFileSync(join(root, "tools", "timeline.json"), "utf8"));
const LEAD = 0.32;
const finalDir = join(root, "assets", "voice", "final");
mkdirSync(finalDir, { recursive: true });

for (const s of tl.segments) {
  execFileSync(
    "ffmpeg",
    [
      "-v", "error", "-nostdin", "-y",
      "-i", join(root, "assets", "voice", "raw", s.id + ".wav"),
      "-af", "loudnorm=I=-16:TP=-1.5:LRA=9,aresample=48000",
      "-ac", "1",
      join(finalDir, s.id + ".wav"),
    ],
    { stdio: "inherit" }
  );
}

const inputs = [];
const filters = [];
tl.segments.forEach((s, i) => {
  inputs.push("-i", join(finalDir, s.id + ".wav"));
  const ms = Math.round((s.start + LEAD) * 1000);
  filters.push(`[${i}:a]adelay=${ms}|${ms}[a${i}]`);
});
const mix = tl.segments.map((_, i) => `[a${i}]`).join("");
const filter = `${filters.join(";")};${mix}amix=inputs=${tl.segments.length}:normalize=0:dropout_transition=0,apad,atrim=0:${tl.total}[out]`;

execFileSync(
  "ffmpeg",
  ["-v", "error", "-nostdin", "-y", ...inputs, "-filter_complex", filter, "-map", "[out]", "-ac", "1", "-ar", "48000", join(finalDir, "full.wav")],
  { stdio: "inherit", maxBuffer: 1 << 26 }
);

writeFileSync(join(root, "tools", "voice-timeline.json"), JSON.stringify(tl, null, 2));
console.log("wrote full.wav for", tl.segments.length, "clips over", tl.total + "s");
