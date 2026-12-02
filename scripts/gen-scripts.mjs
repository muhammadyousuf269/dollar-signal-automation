#!/usr/bin/env node
// Honest daily script generator.
//
// "Fully automatic" + finance is a risk. This generator does NOT free-write numbers.
// It builds structurally valid `script.json`s from a topic queue + VERIFIED facts
// (scripts/verified-facts.json) + a fixed disclaimer, then runs an automatic
// self-check that rejects any dollar/percentage number not in the verified set.
// No human step. No invented figures.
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

function buildLong(slug, title, topicFacts) {
  const segments = [];
  let n = 0;
  const id = () => `s${String(n++).padStart(2, "0")}`;
  segments.push(mkSeg(id(), "open", { section: "OPEN", kicker: "DOLLARSIGNAL", headline: title, vo: `${title}. This is a verified, source-checked explainer.`, stat: { value: String(F.capital_loss_offset.value), suffix: "", label: "VERIFIED 2026" } }));
  segments.push(mkSeg(id(), "roadmap", { section: "MAP", kicker: "WHAT WE COVER", headline: "The facts that matter", bullets: topicFacts.map((t) => t.label), vo: "Here are the verified points." }));
  let move = 0;
  for (const t of topicFacts) {
    move++;
    segments.push(mkSeg(id(), "move", {
      section: "FACTS",
      move,
      kicker: `POINT ${move}`,
      headline: t.label,
      bullets: [t.label],
      stat: { value: formatVal(t), suffix: "", label: t.label.toUpperCase() },
      vo: `${t.label}.`,
    }));
  }
  segments.push(mkSeg(id(), "checklist", { section: "RECAP", kicker: "RECAP", headline: "Key takeaways", items: topicFacts.map((t) => t.label), vo: "Recap." }));
  segments.push(mkSeg(id(), "outro", { section: "END", kicker: "DOLLARSIGNAL", headline: "Subscribe", vo: `${DISCLAIMER}`, disclaimer: DISCLAIMER }));
  const doc = { title, segments };
  selfCheck(doc, slug);
  return doc;
}

function formatVal(t) {
  if (t.label.toLowerCase().includes("pct") || t.label.toLowerCase().includes("%")) return String(t.value);
  return "$" + String(t.value);
}

function buildShort(slug, title, topicFacts) {
  const t = topicFacts[0] || F.hsa_family;
  const doc = {
    title,
    kind: "short",
    disclaimer: DISCLAIMER,
    segments: [
      mkSeg("s00", "open", { kicker: "DOLLARSIGNAL", headline: title, vo: title }),
      mkSeg("s01", "move", { kicker: "KEY FACT", headline: t.label, stat: { value: String(t.value), suffix: "", label: t.label.toUpperCase() }, vo: `${t.label}.` }),
      mkSeg("s02", "outro", { kicker: "FOLLOW", headline: "Verified 2026", vo: DISCLAIMER }),
    ],
  };
  selfCheck(doc, slug);
  return doc;
}

const allFacts = Object.values(F);

// pick non-repeating topics from queue for today
const usedKey = join(outRoot, "_used-topics.json");
let used = [];
try { used = JSON.parse(readFileSync(usedKey, "utf8")); } catch (e) {}
const pool = (queue.topics || []).filter((t) => !used.includes(t.slug));
function pick(offset, n) { return pool.slice(offset, offset + n).map((t) => ({ ...t, facts: (t.factKeys || []).map((k) => F[k]).filter(Boolean) })); }

const long1 = pick(0, 1)[0] || { slug: "2026-401k", title: "Max your 2026 401(k)", facts: [F["401k_employee_deferral"], F["catchup_50_plus"], F["super_catchup_60_63"], F["total_60_63"]] };
const long2 = pick(1, 1)[0] || { slug: "2026-hsa", title: "Use your 2026 HSA", facts: [F["hsa_family"], F["hsa_self"], F["hsa_age_55"]] };
const short1 = pick(2, 1)[0] || { slug: "2026-fsa", title: "FSA rules", facts: [F["fsa_health"]] };

const jobs = [
  { kind: "long", slug: `${today}-${long1.slug}`, doc: buildLong(`${today}-${long1.slug}`, long1.title, long1.facts.length ? long1.facts : [F["401k_employee_deferral"]]) },
  { kind: "long", slug: `${today}-${long2.slug}`, doc: buildLong(`${today}-${long2.slug}`, long2.title, long2.facts.length ? long2.facts : [F["hsa_family"]]) },
  { kind: "short", slug: `${today}-${short1.slug}`, doc: buildShort(`${today}-${short1.slug}`, short1.title, short1.facts.length ? short1.facts : [F["fsa_health"]]) },
];

for (const j of jobs) {
  const dir = join(outRoot, j.slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "script.json"), JSON.stringify(j.doc, null, 2));
  console.log("wrote", j.kind, join(dir, "script.json"));
}
used.push(...[long1.slug, long2.slug, short1.slug].filter(Boolean));
mkdirSync(outRoot, { recursive: true });
writeFileSync(usedKey, JSON.stringify(used, null, 2));
console.log("done; self-checks passed;", jobs.length, "jobs");
