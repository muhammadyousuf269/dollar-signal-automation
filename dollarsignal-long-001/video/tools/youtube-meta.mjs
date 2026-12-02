// Builds the YouTube title, description (with real chapter timestamps) and tags
// from the same timeline the video renders from.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const tl = JSON.parse(readFileSync(join(root, "tools", "timeline.json"), "utf8"));
const script = JSON.parse(readFileSync(join(root, "..", "script.json"), "utf8"));
const byId = new Map(script.segments.map((s) => [s.id, s]));

const stamp = (s) => {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, "0")}`;
};

const chapters = tl.segments
  .filter((s) => {
    const d = byId.get(s.id);
    return d.kind === "move" || d.kind === "timeline" || d.kind === "note" || d.kind === "checklist" || d.kind === "open";
  })
  .map((s) => {
    const d = byId.get(s.id);
    const label =
      d.kind === "open"
        ? "Start here"
        : d.kind === "checklist"
        ? "The 12-move checklist"
        : d.kind === "note"
        ? d.headline
        : `Move ${d.move}: ${d.headline}`;
    return `${stamp(s.start)} ${label}`;
  });

const description = `${chapters.join("\n")}

Twelve year-end tax moves, in the order that matters, with the 2026 figures:
401(k) employee limit $24,500; ages 60-63 total $35,750; HSA family $8,750; health FSA $3,400 with a $680 carryover cap; capital losses $3,000 against ordinary income; QCD $111,000 from age 70 1/2; RMD age 73; estimated-tax safe harbor 90% / 100% / 110%.

For educational and informational purposes only. This is not financial advice. Always consult a qualified financial advisor before making investment decisions.

#PersonalFinance #Taxes #401k #HSA #YearEnd`;

const meta = {
  title: "12 Year-End Tax Moves That Cut Your 2026 Bill",
  description,
  tags: [
    "year end tax planning",
    "2026 tax changes",
    "401k limit 2026",
    "super catch up 401k",
    "HSA limit 2026",
    "tax loss harvesting",
    "wash sale rule",
    "donor advised fund",
    "qualified charitable distribution",
    "required minimum distribution",
    "estimated taxes safe harbor",
    "personal finance",
  ],
};

writeFileSync(join(root, "tools", "youtube-meta.json"), JSON.stringify(meta, null, 2));
console.log(meta.title);
console.log("chapters:\n" + chapters.join("\n"));
