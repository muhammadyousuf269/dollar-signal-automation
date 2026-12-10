#!/usr/bin/env node
// Honest daily script generator.
//
// "Fully automatic" + finance is a risk. This generator does NOT free-write numbers.
// It builds structurally valid `script.json`s from a topic queue + VERIFIED facts
// (scripts/verified-facts.json) + a fixed disclaimer, then runs an automatic
// self-check that rejects any dollar/percentage number not in the verified set.
// No human step. No invented figures.
//
// Every daily job is long-form (kind "long", 6 minutes minimum), so no topic
// is ever squeezed into a 3-scene short. daily-pipeline.mjs enforces the length.
//
// Output: <outDir>/<slug>/script.json  (+ kind/shape compatible with tools/build.mjs)
//
// NOTE: prose quality is template-based, not a trained model. A real LLM writer
// should slot in HERE, but it must be constrained to `verified-facts.json` and
// must pass `selfCheck()`. Not yet tested end-to-end on CI.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const facts = JSON.parse(readFileSync(join(here, "verified-facts.json"), "utf8"));
const queue = JSON.parse(readFileSync(join(here, "topic-queue.json"), "utf8"));
const narration = JSON.parse(readFileSync(join(here, "narration.json"), "utf8"));

const outRoot = process.argv[2] || "daily-jobs";
const today = new Date().toISOString().slice(0, 10);

const verifiedNums = new Set();
for (const f of Object.values(facts.figures)) verifiedNums.add(String(f.value));
for (const y of facts.allowed_years) verifiedNums.add(String(y));

function selfCheck(obj, label) {
  const text = JSON.stringify(obj);
  // pull every "$1,234" / "$1234" / "123%" style token
  const tokens = text.match(/\$\s?[\d,]+(?:\.\d+)?|\b\d[\d,]*(?:\.\d+)?\s?%/g) || [];
  for (const raw of tokens) {
    const clean = raw.replace(/[$,%\s]/g, "");
    if (!verifiedNums.has(clean)) {
      throw new Error(`SELF-CHECK FAILED [${label}]: number "${raw}" not in verified-facts.json`);
    }
  }
  if (!/not financial advice/i.test(text)) {
    throw new Error(`SELF-CHECK FAILED [${label}]: missing financial-advice disclaimer`);
  }
}

const F = facts.figures;
const DISCLAIMER = facts.disclaimer;

function mkSeg(id, kind, extra) {
  return { id, kind, ...extra };
}

// Each verified figure gets spoken explainer prose from narration.json, so a long
// job carries real content instead of one-line label reads. Missing entries fall
// back to honest generic text rather than silently shortening the video.
function prose(key, fig) {
  const n = narration.facts[key];
  if (n) return n;
  return {
    what: `${fig.label} is one of the verified figures covered in this video. It is set for the current tax year and revised most years, which is why the number on screen matters more than a number you remember from an older year. Confirm it against your own plan documents before you act on it, because a plan can be stricter than the tax code.`,
    act: `Write this number down next to the account it belongs to, and check it again after any job change or coverage change. If it affects your payroll, set the election early in the year and confirm it on your next stub. Use it as a prompt for a conversation with your plan administrator or a qualified tax professional rather than as a decision on its own.`,
    bullets: ["Confirm against your plan documents", "Set elections early in the year"],
  };
}

function buildLong(slug, title, topicFacts) {
  const list = topicFacts.length ? topicFacts : [{ key: "401k_employee_deferral", ...F["401k_employee_deferral"] }];
  const names = list.map((f) => f.label);
  const first = list[0];
  const segments = [];
  let n = 0;
  const id = () => `s${String(n++).padStart(2, "0")}`;

  segments.push(mkSeg(id(), "open", {
    section: "OPEN",
    kicker: "DOLLARSIGNAL",
    headline: title,
    stat: { value: formatVal(first), suffix: "", label: first.label.toUpperCase() },
    vo: `${title}. In the next few minutes we go through ${names.length} of the figures that decide what you keep this year, one at a time, with the exact number and what to do with it. Every figure here is checked against the published government limits for the year. Nothing is estimated, and nothing is invented.`,
  }));
  segments.push(mkSeg(id(), "roadmap", {
    section: "MAP",
    kicker: "WHAT WE COVER",
    headline: "The numbers in this video",
    bullets: names,
    vo: `Here is the path. ${names.map((l, i) => `Number ${i + 1}: ${l}.`).join(" ")} Then we finish with the mistakes that cost people money, and a short checklist you can act on this week.`,
  }));

  let move = 0;
  for (const f of list) {
    move++;
    const p = prose(f.key, f);
    segments.push(mkSeg(id(), "move", {
      section: "THE NUMBER",
      move,
      kicker: `POINT ${move}`,
      headline: f.label,
      bullets: [f.label],
      stat: { value: formatVal(f), suffix: "", label: f.label.toUpperCase() },
      vo: p.what,
    }));
    segments.push(mkSeg(id(), "note", {
      section: "ACTION",
      move,
      kicker: `WHAT TO DO \u00b7 POINT ${move}`,
      headline: `${f.label}: what to do`,
      bullets: p.bullets || [f.label],
      stat: { value: formatVal(f), suffix: "", label: f.label.toUpperCase() },
      vo: p.act,
    }));
  }

  for (const g of [narration.generic.verify, narration.generic.check, narration.generic.mistakes]) {
    segments.push(mkSeg(id(), "note", {
      section: "CAUTION",
      kicker: "BEFORE YOU ACT",
      headline: g.headline,
      bullets: g.bullets,
      stat: { value: "2026", suffix: "", label: "VERIFIED FIGURES" },
      vo: g.vo,
    }));
  }

  segments.push(mkSeg(id(), "checklist", {
    section: "RECAP",
    kicker: "RECAP",
    headline: "Your checklist",
    items: names,
    vo: `Quick recap. ${names.join(". ")}. Save this video, and put the one number that applies to you somewhere you will see it again this week.`,
  }));
  segments.push(mkSeg(id(), "outro", { section: "END", kicker: "DOLLARSIGNAL", headline: "Subscribe", vo: `${DISCLAIMER}`, disclaimer: DISCLAIMER }));

  const doc = { title, kind: "long", segments };
  selfCheck(doc, slug);
  return doc;
}

function formatVal(t) {
  if (t.label.toLowerCase().includes("pct") || t.label.toLowerCase().includes("%")) return String(t.value);
  return "$" + String(t.value);
}

const allFacts = Object.values(F);

// Pick non-repeating topics from the committed ledger. This script only READS
// the ledger: topics are added by scripts/advance-ledger.mjs after a video
// publishes, so a failed render or upload never consumes its topic.
const usedKey = process.env.TOPIC_LEDGER || join(here, "topic-ledger.json");
let used = [];
try {
  const parsed = JSON.parse(readFileSync(usedKey, "utf8"));
  used = Array.isArray(parsed) ? parsed.filter((s) => typeof s === "string") : [];
} catch (e) {}
let pool = (queue.topics || []).filter((t) => !used.includes(t.slug));
if (pool.length === 0 && (queue.topics || []).length) {
  // Every queued topic is used: start a new cycle instead of silently
  // falling back to the hardcoded three that caused the repetition.
  console.warn("topic pool exhausted; starting a new cycle");
  used = [];
  pool = [...(queue.topics || [])];
}
// A day always needs 3 videos. When fewer unused topics are left, fill the
// remaining slots with the topics published longest ago (the ledger is
// append-only, so its order is least-recently-used). A topic never repeats in
// the same day, and the hardcoded fallbacks below are now a last resort only.
if (pool.length < 3) {
  const fill = used
    .map((slug) => (queue.topics || []).find((t) => t.slug === slug))
    .filter((t) => t && !pool.some((p) => p.slug === t.slug));
  while (pool.length < 3 && fill.length) pool.push(fill.shift());
}
// TOPICS=<slug,slug> publishes only those queue topics (on-demand backfill).
const onlyTopics = (process.env.TOPICS || "").split(",").map((s) => s.trim()).filter(Boolean);
if (onlyTopics.length) pool = onlyTopics.map((s) => (queue.topics || []).find((t) => t.slug === s)).filter(Boolean);
function withFacts(t) { return { ...t, facts: (t.factKeys || []).map((k) => (F[k] ? { key: k, ...F[k] } : null)).filter(Boolean) }; }
function pick(offset, n) { return pool.slice(offset, offset + n).map(withFacts); }

const long1 = pick(0, 1)[0] || { slug: "2026-401k", title: "Max your 2026 401(k)", facts: [F["401k_employee_deferral"], F["catchup_50_plus"], F["super_catchup_60_63"], F["total_60_63"]] };
const long2 = pick(1, 1)[0] || { slug: "2026-hsa", title: "Use your 2026 HSA", facts: [F["hsa_family"], F["hsa_self"], F["hsa_age_55"]] };
const long3 = pick(2, 1)[0] || { slug: "2026-fsa", title: "Spend down your health FSA", facts: [F["fsa_health"], F["fsa_carryover"]] };

const chosen = onlyTopics.length ? pool.map(withFacts) : [long1, long2, long3];
if (!chosen.length) {
  console.error("no topics to build; check the queue and the ledger");
  process.exit(1);
}

const jobs = chosen.map((t) => ({
  kind: "long",
  slug: `${today}-${t.slug}`,
  doc: buildLong(`${today}-${t.slug}`, t.title, t.facts.length ? t.facts : [F["401k_employee_deferral"]]),
}));

for (const j of jobs) {
  const dir = join(outRoot, j.slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "script.json"), JSON.stringify(j.doc, null, 2));
  console.log("wrote", j.kind, join(dir, "script.json"));
}
// Do NOT write the ledger here. A topic counts as used only after its video
// actually publishes (see scripts/advance-ledger.mjs + the upload job).
// Which jobs this run produced; the workflow uses it to fan out one CI job per video.
writeFileSync(join(outRoot, "manifest.json"), JSON.stringify(jobs.map((j) => j.slug)));
console.log("done; self-checks passed;", jobs.length, "jobs");
