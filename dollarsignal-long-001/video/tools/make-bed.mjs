// Builds a full-length music bed by overlapping faded copies of the source track.
// Complementary fades make a true crossfade loop, so there is no click or silent
// gap at any seam and the bed covers the whole cut.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const root = process.cwd();
const tl = JSON.parse(readFileSync(join(root, "tools", "timeline.json"), "utf8"));
const TOTAL = tl.total;
const src = join(root, "assets", "bgm", "track.mp3");
const SEG = 27.0;
const XF = 2.2;
const STEP = SEG - XF;
const copies = Math.ceil(TOTAL / STEP) + 1;

const parts = [`[0:a]asplit=${copies}${Array.from({ length: copies }, (_, i) => `[c${i}]`).join("")}`];
for (let i = 0; i < copies; i++) {
  const at = i * STEP;
  parts.push(
    `[c${i}]atrim=0:${SEG},asetpts=N/SR/TB,` +
      `afade=t=in:st=0:d=${XF},afade=t=out:st=${(SEG - XF).toFixed(2)}:d=${XF},` +
      `adelay=${Math.round(at * 1000)}|${Math.round(at * 1000)}[d${i}]`
  );
}
const mixIn = Array.from({ length: copies }, (_, i) => `[d${i}]`).join("");
const filter =
  parts.join(";") +
  `;${mixIn}amix=inputs=${copies}:normalize=0:dropout_transition=0,` +
  `lowpass=f=9000,atrim=0:${TOTAL},asetpts=N/SR/TB,` +
  `afade=t=in:st=0:d=2,afade=t=out:st=${(TOTAL - 2.5).toFixed(2)}:d=2.5[out]`;

execFileSync(
  "ffmpeg",
  ["-v", "error", "-y", "-i", src, "-filter_complex", filter, "-map", "[out]", "-c:a", "libmp3lame", "-b:a", "192k", join(root, "assets", "bgm", "bed.mp3")],
  { stdio: "inherit", maxBuffer: 1 << 26 }
);
console.log("bed.mp3", TOTAL + "s from", copies, "crossfaded copies");
