// Turns the whisper transcript into burned-in caption cues.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const raw = JSON.parse(readFileSync(join(root, "transcript.json"), "utf8").replace(/^\uFEFF/, ""));

function collectWords(node, out = []) {
  if (Array.isArray(node)) {
    for (const item of node) collectWords(item, out);
    return out;
  }
  if (node && typeof node === "object") {
    if (typeof node.text === "string" && typeof node.start === "number") {
      out.push({ text: node.text, start: node.start, end: node.end ?? node.start + 0.3 });
      return out;
    }
    for (const key of ["words", "segments", "transcript", "items", "result"]) {
      if (node[key]) collectWords(node[key], out);
    }
  }
  return out;
}

let words = collectWords(raw).filter((w) => String(w.text).trim().length);
words.sort((a, b) => a.start - b.start);
if (!words.length) throw new Error("no words in transcript");

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const r3 = (n) => Number(n.toFixed(3));

const cues = [];
let cur = [];
const flush = () => {
  if (!cur.length) return;
  cues.push({ words: cur.slice(), start: cur[0].start, end: cur[cur.length - 1].end });
  cur = [];
};
for (const w of words) {
  const text = String(w.text).trim();
  const prev = cur[cur.length - 1];
  if (prev) {
    const gap = w.start - prev.end;
    if (cur.length >= 5 || gap > 0.30 || cur[cur.length - 1].text.match(/[.!?]$/)) flush();
  }
  cur.push({ text, start: w.start, end: w.end });
}
flush();

const merged = [];
for (const c of cues) {
  const duration = c.end - c.start;
  if (merged.length && duration < 0.55) {
    const last = merged[merged.length - 1];
    if (c.start - last.end < 0.25 && last.words.length < 7) {
      last.words.push(...c.words);
      last.end = c.end;
      continue;
    }
  }
  merged.push({ ...c });
}

let lastEnd = -1;
for (const c of merged) {
  c.start = Math.max(c.start, lastEnd + 0.02);
  c.end = Math.max(c.end, c.start + 0.35);
  lastEnd = c.end;
}

const clips = merged
  .map((c, i) => {
    const dur = r3(c.end - c.start + 0.06);
    return `    <div id="cap-${i}" class="cap clip" data-start="${r3(c.start)}" data-duration="${dur}" data-track-index="0"><div class="cap-line">${esc(
      c.words.map((w) => w.text).join(" ")
    )}</div></div>`;
  })
  .join("\n");

const tweens = merged
  .map((c, i) => {
    const s = r3(c.start);
    const d = r3(c.end - c.start + 0.06);
    return `      tl.fromTo("#cap-${i} .cap-line", {opacity:0, y:12}, {opacity:1, y:0, duration:.16, ease:"power2.out"}, ${s});
      tl.to("#cap-${i} .cap-line", {opacity:0, y:-6, duration:.12, ease:"power2.in"}, ${r3(s + d - 0.12)});`;
  })
  .join("\n");

const html = `<template>
  <style>
    #root { position:absolute; inset:0; overflow:visible; color:#fff; font-family:Inter,sans-serif; }
    .cap { position:absolute; left:260px; right:260px; top:844px; height:78px; display:flex; align-items:center; justify-content:center; }
    .cap-line { font-size:45px; font-weight:800; line-height:1.08; letter-spacing:-.01em; text-align:center;
      text-shadow:0 4px 16px rgba(0,0,0,.92), 0 0 4px rgba(0,0,0,.8); }
  </style>
  <div id="root" data-composition-id="captions" data-width="1920" data-height="1080">
${clips}
  </div>
  <script>
    (function () {
      var tl = gsap.timeline({ paused: true });
${tweens}
      tl.seek(0);
      window.__timelines = window.__timelines || {};
      window.__timelines["captions"] = tl;
    })();
  </script>
</template>
`;
writeFileSync(join(root, "compositions", "captions.html"), html);
console.log("captions:", merged.length, "cues from", words.length, "words,", merged[merged.length - 1].end.toFixed(1) + "s");
