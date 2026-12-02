// Summarize the newest hyperframes check report in a project directory.
const fs = require("fs");
const path = require("path");
const dir = path.join(process.argv[2] || ".", ".hyperframes", "artifacts", "checks");
const files = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => path.join(dir, f));
files.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
const r = JSON.parse(fs.readFileSync(files[0], "utf8"));
for (const [k, v] of Object.entries(r)) {
  if (v && typeof v === "object" && "ok" in v) {
    console.log(`${k}: ok=${v.ok} errors=${v.errorCount ?? 0} warnings=${v.warningCount ?? 0}`);
    for (const f of (v.findings || []).slice(0, 8)) {
      console.log(`   - [${f.severity || "?"}] ${(f.message || f.code || "").slice(0, 200)}`);
    }
  }
}
