// Prints a compact summary of the newest check report.
const fs = require("fs");
const path = require("path");
const dir = path.join(process.cwd(), ".hyperframes", "artifacts", "checks");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => path.join(dir, f));
files.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
const r = JSON.parse(fs.readFileSync(files[0], "utf8"));
const rows = [];
for (const [k, v] of Object.entries(r)) {
  if (v && typeof v === "object" && "ok" in v) {
    rows.push(`${k}: ok=${v.ok} errors=${v.errorCount ?? 0} warnings=${v.warningCount ?? 0} info=${v.infoCount ?? 0}`);
    for (const f of (v.findings || []).slice(0, 12)) {
      const msg = f.message || f.code || JSON.stringify(f).slice(0, 160);
      rows.push(`   - [${f.severity || "?"}] ${msg}`);
    }
  }
}
console.log(rows.join("\n"));
