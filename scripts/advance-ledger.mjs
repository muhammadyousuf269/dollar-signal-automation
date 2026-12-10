#!/usr/bin/env node
// Advance the topic ledger ONLY for videos that published successfully.
//
// The generator reads the ledger to pick topics but no longer writes it. This
// script runs after the upload step, looks at each job's upload-status.json, and
// adds the topic of every ok:true job. A failed render has no status file, and a
// failed upload writes ok:false, so neither consumes its topic.
//
// When every queued topic is already used, the first successful publish after
// that starts a new cycle: the ledger becomes just the topics published by this
// run. Failures during that run are still left unused for the next attempt.

import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const jobsDir = process.argv[2] || process.env.DAILY_JOBS_DIR || "";
const ledgerKey = process.env.TOPIC_LEDGER || join(here, "topic-ledger.json");
const queueKey = join(here, "topic-queue.json");

if (!jobsDir || !existsSync(jobsDir)) {
  console.error("advance-ledger: jobs dir missing:", jobsDir || "(unset)");
  process.exit(1);
}

// Dated slug "2026-12-09-2026-rmd" -> topic slug "2026-rmd".
function topicOf(slug) {
  return String(slug).replace(/^\d{4}-\d{2}-\d{2}-/, "");
}

const published = [];
for (const entry of readdirSync(jobsDir, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const statusPath = join(jobsDir, entry.name, "video", "upload-status.json");
  if (!existsSync(statusPath)) continue;
  try {
    const status = JSON.parse(readFileSync(statusPath, "utf8"));
    if (status && status.ok === true) published.push(entry.name);
  } catch (e) {
    console.error("advance-ledger: bad status file:", statusPath, e.message);
  }
}

let ledger = [];
try {
  const parsed = JSON.parse(readFileSync(ledgerKey, "utf8"));
  if (Array.isArray(parsed)) ledger = parsed.filter((s) => typeof s === "string");
} catch (e) {}

let queueSlugs = [];
try {
  queueSlugs = (JSON.parse(readFileSync(queueKey, "utf8")).topics || []).map((t) => t.slug).filter(Boolean);
} catch (e) {}

const topics = [...new Set(published.map(topicOf))].filter(Boolean);
if (topics.length === 0) {
  console.log("advance-ledger: nothing published; ledger left at", ledger.length, "used");
  process.exit(0);
}

// All queued topics used already? Then this publish begins a new cycle.
const cycleComplete = queueSlugs.length > 0 && queueSlugs.every((s) => ledger.includes(s));
const updated = cycleComplete ? [...new Set(topics)] : [...new Set([...ledger, ...topics])];

if (updated.length === ledger.length && updated.every((t) => ledger.includes(t))) {
  console.log("advance-ledger: no new topics to add (ledger", ledger.length, "used)");
  process.exit(0);
}

mkdirSync(dirname(ledgerKey), { recursive: true });
writeFileSync(ledgerKey, JSON.stringify(updated, null, 2) + "\n");
console.log(
  `advance-ledger: published ${published.join(", ")}` +
    (cycleComplete ? " (new cycle)" : "") +
    ` -> ledger ${updated.length} used`
);
