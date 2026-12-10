// Builds the YouTube title, description (with real chapter timestamps) and tags
// from the same timeline the video renders from.
//
// Everything here is derived from THIS job's script.json: the pipeline runs one
// job per topic, so a hardcoded title/description would publish every video in
// the day with identical metadata.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const tl = JSON.parse(readFileSync(join(root, "tools", "timeline.json"), "utf8"));
const script = JSON.parse(readFileSync(join(root, "..", "script.json"), "utf8"));
const segs = script.segments || [];
const byId = new Map(segs.map((s) => [s.id, s]));

const stamp = (s) => {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, "0")}`;
};

const title = (script.title || segs[0]?.headline || "DollarSignal").trim();

const disclaimer =
  script.disclaimer ||
  segs.find((s) => s.disclaimer)?.disclaimer ||
  "For educational and informational purposes only. This is not financial advice.";

// One readable label per scene; structural scenes get a section name.
function label(d) {
  if (!d) return null;
  if (d.kind === "open") return "Start here";
  if (d.kind === "outro") return "Subscribe";
  if (d.kind === "roadmap") return "What we cover";
  if (d.kind === "checklist") return "Key takeaways";
  if (typeof d.move === "number") return `${d.move}. ${d.headline}`;
  return d.headline || null;
}

// YouTube only honours a chapter list when the video is long enough for each
// chapter to be >= 10s; shorts get no chapter block instead of a bogus one.
const total = Number(tl.total) || 0;
const chapters = (total >= 60 ? tl.segments : [])
  .map((s) => {
    const l = label(byId.get(s.id));
    return l ? `${stamp(s.start)} ${l}` : null;
  })
  .filter(Boolean);
const useChapters = chapters.length >= 3 && chapters[0].startsWith("0:00");

// The figures on screen, taken from this script (already self-checked against
// verified-facts.json by gen-scripts.mjs).
const figures = segs
  // Only the number scenes: the action scene repeats the figure, and the caution
  // scenes carry a standing year, so neither belongs in this list.
  .filter((s) => s.kind === "move" && s.headline && s.stat && String(s.stat.value ?? "").length)
  .map((s) => `• ${s.headline}: ${s.stat.value}${s.stat.suffix || ""}`);

// Hashtags from the topic words only: "401(k)" -> #401k, and filler verbs like
// "use"/"spend"/"max" would otherwise produce useless tags.
const STOPWORDS = new Set([
  "your", "the", "and", "for", "with", "that", "you", "its", "from",
  "2026", "2027", "use", "spend", "max", "down", "up", "how", "what", "why",
  "basics", "rules", "guide", "best", "top", "new", "get", "save",
]);
const topicWords = ((script.title || "").toLowerCase().replace(/[()]/g, "").match(/[a-z0-9]{3,}/g) || []).filter(
  (w) => !STOPWORDS.has(w)
);
const hashtags = [
  "#DollarSignal",
  "#PersonalFinance",
  ...topicWords.slice(0, 2).map((w) => "#" + w[0].toUpperCase() + w.slice(1)),
];

const description = [
  useChapters ? chapters.join("\n") : "",
  figures.length ? `The verified 2026 figures in this video:\n${figures.join("\n")}` : "",
  disclaimer,
  hashtags.join(" "),
]
  .filter(Boolean)
  .join("\n\n");

// Tags: the topic itself, every headline on screen, plus a couple of anchors.
// Section headings make noise as tags; the on-screen headlines are the keywords.
const STRUCTURAL = new Set(["start here", "subscribe", "key takeaways", "what we cover", "the facts that matter", "verified 2026"]);

// YouTube rejects a tag set with punctuation it does not accept or that is too
// long ("invalid video keywords"). Keep each tag to plain words and cap the
// total: the API counts the whole set, including the commas between tags.
function cleanTag(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const MAX_TAG_CHARS = 450;
const MAX_TAGS = 15;
const tagCandidates = [
  title,
  ...segs
    .map((s) => s.headline || "")
    .filter((h) => h.length > 3 && !STRUCTURAL.has(h.toLowerCase())),
  "2026 tax planning",
  "personal finance",
  "dollarsignal",
].filter(Boolean);

const seenTags = new Set();
const tags = [];
let tagChars = 0;
for (const raw of tagCandidates) {
  const tag = cleanTag(raw);
  if (tag.length < 3 || seenTags.has(tag)) continue;
  const extra = tag.length + (tags.length ? 1 : 0);
  if (tagChars + extra > MAX_TAG_CHARS) continue;
  seenTags.add(tag);
  tags.push(tag);
  tagChars += extra;
  if (tags.length >= MAX_TAGS) break;
}

const meta = { title, description, tags };

writeFileSync(join(root, "tools", "youtube-meta.json"), JSON.stringify(meta, null, 2));
console.log(meta.title);
if (useChapters) console.log("chapters:\n" + chapters.join("\n"));
