// Builds the long-form project: index.html + one composition per script segment.
// Layout is 1920x1080 landscape with a persistent move rail, a left type column
// and a right data panel. Every scene carries a slow camera drift so the frame is
// never dead, plus a short gold shutter on each cut.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const script = JSON.parse(readFileSync(join(root, "..", "script.json"), "utf8"));
const durationsPath = join(root, "tools", "voice-durations.json");
const voice = existsSync(durationsPath)
  ? JSON.parse(readFileSync(durationsPath, "utf8"))
  : { segments: [] };
const voiced = new Map(voice.segments.map((s) => [s.id, s.seconds]));

const PAD = { open: 1.15, roadmap: 1.0, move: 0.95, note: 1.0, bumper: 0.85, timeline: 0.95, checklist: 1.15, outro: 1.25 };
const LEAD = 0.32;

let t = 0;
const segs = script.segments.map((s) => {
  const vo = voiced.get(s.id) ?? 24;
  const dur = Number((vo + LEAD + (PAD[s.kind] ?? 1)).toFixed(3));
  const seg = { ...s, voSeconds: vo, start: Number(t.toFixed(3)), duration: dur };
  t = Number((t + dur).toFixed(3));
  return seg;
});
const TOTAL = Number(t.toFixed(3));

const esc = (s = "") => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const moveSegs = segs.filter((s) => s.kind === "move" || s.kind === "timeline");

/* ---------------------------------------------------------------- visuals */

function bars(values, labels) {
  const max = Math.max(...values);
  const w = 700 / values.length;
  return values
    .map((v, i) => {
      const h = Math.round((v / max) * 180);
      return `<g class="bar-g">
        <rect class="bar-bg" x="${30 + i * w + 8}" y="250" width="${w - 16}" height="0" rx="6" opacity=".12"/>
        <rect class="bar" x="${30 + i * w + 8}" y="${250 - h}" width="${w - 16}" height="${h}" rx="6" data-h="${h}"/>
        <text class="bar-v" x="${30 + i * w + w / 2}" y="${250 - h - 18}" text-anchor="middle">${labels[i] ?? ""}</text>
      </g>`;
    })
    .join("");
}

function ring(pct, caption) {
  const r = 100;
  const c = 2 * Math.PI * r;
  return `<g transform="translate(380,140)">
    <circle r="${r}" fill="none" stroke="#1A2A4A" stroke-width="22"/>
    <circle class="ring" r="${r}" fill="none" stroke="var(--accent_color,#D4AF37)" stroke-width="22"
      stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct)}" transform="rotate(-90)"
      data-c="${c}" data-off="${c * (1 - pct)}"/>
    <text class="ring-pct" text-anchor="middle" y="20">${Math.round(pct * 100)}%</text>
    <text class="ring-cap" text-anchor="middle" y="136">${caption}</text>
  </g>`;
}

function slope() {
  return `<g>
    <path class="grid-line" d="M40 70H700M40 140H700M40 210H700"/>
    <path class="path" d="M40 250 L220 200 L400 150 L560 95 L700 60" fill="none"/>
    <circle class="dot" cx="700" cy="60" r="9"/>
    <text class="chart-note" x="404" y="44">lower rate locked</text>
  </g>`;
}

function stepChart() {
  return `<g>
    <path class="grid-line" d="M40 70H700M40 140H700M40 210H700"/>
    <path class="path" d="M40 250 L300 250 L300 170 L500 170 L500 80 L700 80" fill="none"/>
    <circle class="dot" cx="500" cy="80" r="9"/>
    <text class="chart-note" x="512" y="62">0% band starts</text>
  </g>`;
}

function stack() {
  return `<g>
    ${[0, 1, 2, 3]
      .map(
        (i) => `<rect class="stack-s" x="${40 + i * 135}" y="${250 - (i + 1) * 50}" width="120" height="50" rx="8" data-h="50"/>`
      )
      .join("")}
    <text class="chart-note" x="40" y="26">one year, four years of giving</text>
  </g>`;
}

function gauge(pct) {
  const r = 110;
  const c = Math.PI * r;
  return `<g transform="translate(380,240)">
    <path d="M-${r} 0 A${r} ${r} 0 0 1 ${r} 0" fill="none" stroke="#1A2A4A" stroke-width="22" stroke-linecap="round"/>
    <path class="arc" d="M-${r} 0 A${r} ${r} 0 0 1 ${r} 0" fill="none" stroke="var(--accent_color,#D4AF37)"
      stroke-width="22" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct)}" data-c="${c}"/>
    <text class="ring-pct" text-anchor="middle" y="-24">${Math.round(pct * 100)}%</text>
    <text class="ring-cap" text-anchor="middle" y="44">of last year's tax</text>
  </g>`;
}

function drain() {
  return `<g>
    <rect x="40" y="30" width="600" height="200" rx="14" fill="#12203a" stroke="#24365a"/>
    ${[0, 1, 2, 3, 4]
      .map(
        (i) => `<rect class="drain-b" x="${60 + i * 115}" y="50" width="95" height="160" rx="8" data-i="${i}"/>`
      )
      .join("")}
    <text class="chart-note" x="40" y="270">use it or lose it</text>
  </g>`;
}

function triple() {
  const rows = ["Tax-deductible in", "Tax-free growth", "Tax-free for medical"];
  return `<g>
    ${rows
      .map(
        (r, i) => `<g class="tri-row" transform="translate(40,${30 + i * 80})">
        <circle class="tri-dot" cx="18" cy="14" r="11"/>
        <path class="tri-check" d="M12 14 l5 6 l10 -12" fill="none"/>
        <text class="tri-t" x="48" y="26">${r}</text>
      </g>`
      )
      .join("")}
  </g>`;
}

function flow() {
  return `<g>
    <rect class="flow-a" x="20" y="120" width="190" height="70" rx="10"/>
    <text class="flow-l" x="115" y="165" text-anchor="middle">IRA</text>
    <path class="flow-line" d="M220 155 H380" fill="none"/>
    <rect class="flow-b" x="390" y="120" width="220" height="70" rx="10"/>
    <text class="flow-l" x="500" y="165" text-anchor="middle">CHARITY</text>
    <path class="flow-line2" d="M620 155 H720" fill="none"/>
    <text class="flow-cap" x="20" y="250">never touches taxable income</text>
  </g>`;
}

function timelineWash() {
  return `<g transform="translate(40,0)">
    <line class="tl-line" x1="0" y1="150" x2="660" y2="150"/>
    <line class="tl-window" x1="190" y1="150" x2="470" y2="150"/>
    <g class="tl-mark">
      <line x1="330" y1="100" x2="330" y2="200"/>
      <text x="330" y="230" text-anchor="middle">SALE</text>
    </g>
    <text class="tl-l" x="190" y="80" text-anchor="middle">-30 days</text>
    <text class="tl-l" x="470" y="80" text-anchor="middle">+30 days</text>
    <text class="chart-note" x="330" y="278" text-anchor="middle">no repurchase in this window</text>
  </g>`;
}

const VISUALS = {
  s02: () => bars([12, 18, 21, 23.5, 24.5], ["", "", "", "", "$24.5k"]),
  s03: () => ring(1, "of the 60-63 total"),
  s04: () => slope(),
  s06: () => triple(),
  s07: () => drain(),
  s09: () => bars([0.9, 1.5, 2.2, 2.7, 3.0], ["", "", "", "", "$3k"]),
  s10: () => timelineWash(),
  s11: () => stepChart(),
  s13: () => stack(),
  s14: () => flow(),
  s16: () => gauge(1),
  s17: () => ring(0.73, "RMD age"),
};

/* ------------------------------------------------------------- components */

function rail(seg) {
  const active = seg.move ?? (seg.kind === "note" ? 12 : 0);
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const n = i + 1;
    return `<div class="tick${n <= active ? " done" : ""}${n === active ? " on" : ""}"></div>`;
  }).join("");
  const label = seg.move ? `MOVE ${String(seg.move).padStart(2, "0")} / 12 · ${seg.section}` : seg.section;
  return `<div class="rail"><div class="rail-label">${label}</div><div class="ticks">${ticks}</div></div>`;
}

const CHART_OF = {
  s02: "bars",
  s03: "ring",
  s04: "slope",
  s06: "triple",
  s07: "drain",
  s09: "bars",
  s10: "timeline",
  s11: "step",
  s13: "stack",
  s14: "flow",
  s16: "gauge",
  s17: "ring",
};

function statBlock(seg) {
  const s = seg.stat || {};
  const wordy = /[A-Za-z]/.test(s.value || "");
  const value = `${s.prefix ?? ""}${s.value ?? ""}${s.suffix ?? ""}`;
  const size = wordy ? "104px" : value.length > 7 ? "132px" : value.length > 5 ? "164px" : "196px";
  const inner = wordy
    ? `<div class="stat words" style="font-size:${size}"><span>${esc(s.value)}</span><span class="suffix">${esc(
        s.suffix || ""
      )}</span></div>`
    : `<div class="stat" style="font-size:${size}">${esc(value)}</div>`;
  return `<div class="card">
      <div class="card-top"><span class="card-kicker">${esc(s.label || "")}</span><span class="card-brand">DollarSignal</span></div>
      ${inner}
      <svg class="chart" viewBox="0 0 760 300" preserveAspectRatio="xMidYMid meet">${(VISUALS[seg.id] || (() => ""))()}</svg>
    </div>`;
}

function bullets(seg) {
  return `<ul class="points">${(seg.bullets || [])
    .map((b) => `<li><span class="pip"></span><span class="pt">${esc(b)}</span></li>`)
    .join("")}</ul>`;
}

function sceneBody(seg) {
  if (seg.kind === "bumper") {
    const idx = ["HEALTH", "INVESTMENTS", "GIVING", "HOUSEKEEPING"].indexOf(seg.section) + 2;
    return `<div class="bumper-panel"></div>
      <div class="bumper-inner">
        <div class="bumper-num">0${idx}</div>
        <div class="bumper-word">${esc(seg.headline)}</div>
        <div class="bumper-sub">${esc(seg.sub || "")}</div>
      </div>`;
  }
  if (seg.kind === "checklist") {
    return `<div class="kick">${esc(seg.kicker)}</div>
      <h1 class="head sm">${esc(seg.headline)}</h1>
      <div class="check-grid">${seg.items
        .map(
          (it, i) => `<div class="check-item" data-i="${i}">
            <svg viewBox="0 0 26 26"><circle cx="13" cy="13" r="12" fill="none" stroke="#2a3d63" stroke-width="2"/>
            <path class="ci" d="M6 13 l5 6 l9 -13" fill="none" stroke="var(--accent_color,#D4AF37)" stroke-width="3.4" stroke-linecap="round"/></svg>
            <span>${esc(it)}</span></div>`
        )
        .join("")}</div>`;
  }
  if (seg.kind === "outro") {
    return `<div class="outro-wrap">
        <div class="brand-mark"><span class="bm-signal"></span>DollarSignal</div>
        <h1 class="head">${esc(seg.headline)}</h1>
        ${bullets(seg)}
        <div class="disclaimer">${esc(seg.disclaimer || "")}</div>
      </div>`;
  }
  if (seg.kind === "open") {
    return `<div class="kick">${esc(seg.kicker)}</div>
      <h1 class="head">${esc(seg.headline)}</h1>
      ${bullets(seg)}
      ${rail(seg)}`;
  }
  if (seg.kind === "roadmap") {
    return `<div class="kick">${esc(seg.kicker)}</div>
      <h1 class="head sm">${esc(seg.headline)}</h1>
      <div class="chips">${seg.bullets.map((b, i) => `<div class="chip" data-i="${i}">${esc(b)}</div>`).join("")}</div>
      ${rail(seg)}`;
  }
  return `<div class="kick">${esc(seg.kicker)}<span class="kick-rule"></span></div>
    <h1 class="head">${esc(seg.headline)}</h1>
    ${bullets(seg)}
    ${statBlock(seg)}
    ${rail(seg)}`;
}

const CSS = `
    :root { --navy:#0A1628; --navy2:#0F1F38; --line:#1E3050; --gold:#D4AF37; }
    * { margin:0; padding:0; box-sizing:border-box; }
    #root { position:absolute; inset:0; overflow:hidden; background:var(--navy); color:#fff;
      font-family:Inter,system-ui,sans-serif; }
    .bg { position:absolute; inset:-8%; background:
        radial-gradient(46% 42% at 78% 18%, rgba(212,175,55,.16), transparent 70%),
        radial-gradient(50% 46% at 8% 92%, rgba(35,70,130,.34), transparent 72%),
        linear-gradient(160deg,#0C1A2F 0%,#0A1628 46%,#081221 100%); }
    .grid { position:absolute; inset:0; opacity:.5;
      background-image:radial-gradient(rgba(120,150,200,.22) 1px, transparent 1px);
      background-size:46px 46px; mask-image:radial-gradient(60% 60% at 50% 45%,#000 35%,transparent 100%); }
    .vign { position:absolute; inset:0; box-shadow:inset 0 0 340px 120px rgba(0,0,0,.62); }
    .cam { position:absolute; inset:0; }

    .kick { position:absolute; left:140px; top:236px; font-size:28px; font-weight:800;
      letter-spacing:.26em; color:var(--gold); display:flex; align-items:center; gap:20px; }
    .kick-rule { display:block; width:86px; height:3px; background:var(--gold); opacity:.55; }
    .head { position:absolute; left:140px; right:900px; top:296px; font-size:92px; font-weight:800;
      line-height:1.0; letter-spacing:-.035em; }
    .head.sm { font-size:74px; }
    .points { position:absolute; left:144px; top:540px; width:790px; list-style:none; }
    .points li { display:flex; gap:20px; align-items:flex-start; margin-bottom:26px; }
    .pip { flex:0 0 12px; width:12px; height:12px; margin-top:16px; border-radius:3px; background:var(--gold); }
    .pt { font-size:37px; font-weight:600; color:#DCE6F5; line-height:1.28; }

    .card { position:absolute; right:110px; top:238px; width:760px; height:600px; border-radius:26px;
      background:linear-gradient(165deg,rgba(24,42,70,.92),rgba(11,23,41,.96));
      border:1px solid rgba(212,175,55,.26); box-shadow:0 40px 90px rgba(0,0,0,.45);
      padding:38px 44px 26px; overflow:hidden; }
    .card-top { display:flex; justify-content:space-between; align-items:center; }
    .card-kicker { font-size:28px; font-weight:800; letter-spacing:.16em; color:#8FA6C6; }
    .card-brand { font-size:28px; font-weight:700; color:rgba(212,175,55,.75); }
    .stat { margin-top:26px; font-weight:800; letter-spacing:-.045em; color:var(--gold);
      font-variant-numeric:tabular-nums; line-height:1; }
    .stat.words { display:flex; flex-direction:column; gap:4px; }
    .stat.words .suffix { font-size:.56em; color:#fff; letter-spacing:-.02em; }
    .chart { position:absolute; left:44px; right:44px; bottom:18px; width:calc(100% - 88px); height:300px; }
    .bar { fill:var(--gold); }
    .bar-bg { fill:#7F94B8; }
    .bar-v { fill:#9FB4D4; font-size:32px; font-weight:700; }
    .ring-pct { fill:var(--gold); font-size:62px; font-weight:800; }
    .ring-cap { fill:#8FA6C6; font-size:32px; font-weight:700; letter-spacing:.1em; }
    .grid-line { stroke:#22345A; stroke-width:2; }
    .path { stroke:var(--gold); stroke-width:6; stroke-linecap:round; stroke-linejoin:round; }
    .dot { fill:#fff; }
    .chart-note { fill:#93A8C8; font-size:32px; font-weight:600; }
    .stack-s { fill:var(--gold); opacity:.9; }
    .arc { fill:none; }
    .drain-b { fill:var(--gold); opacity:.92; }
    .tri-dot { fill:#1A2A4A; }
    .tri-check { stroke:var(--gold); stroke-width:3.4; stroke-linecap:round; }
    .tri-t { fill:#E4EDFA; font-size:32px; font-weight:600; }
    .flow-a,.flow-b { fill:rgba(212,175,55,.14); stroke:var(--gold); stroke-width:2.5; }
    .flow-l { fill:#fff; font-size:32px; font-weight:800; letter-spacing:.1em; }
    .flow-line,.flow-line2 { stroke:var(--gold); stroke-width:3; stroke-dasharray:7 7; }
    .flow-cap { fill:#93A8C8; font-size:32px; font-weight:600; }
    .tl-line { stroke:#33476B; stroke-width:4; }
    .tl-window { stroke:var(--gold); stroke-width:12; opacity:.28; stroke-linecap:round; }
    .tl-mark line { stroke:#fff; stroke-width:4; }
    .tl-mark text { fill:#fff; font-size:32px; font-weight:800; letter-spacing:.1em; }
    .tl-l { fill:#93A8C8; font-size:32px; font-weight:700; }

    .chips { position:absolute; left:140px; top:520px; width:820px; display:flex; flex-wrap:wrap; gap:18px; }
    .chip { font-size:32px; font-weight:700; color:#E7EFFA; padding:16px 26px; border-radius:12px;
      background:rgba(26,42,74,.85); border:1px solid #2A3E64; }

    .rail { position:absolute; left:140px; right:110px; bottom:64px; display:flex; align-items:center; gap:28px; }
    .rail-label { font-size:28px; font-weight:800; letter-spacing:.2em; color:#7E93B4; white-space:nowrap; }
    .ticks { flex:1; display:flex; gap:7px; }
    .tick { flex:1; height:5px; border-radius:3px; background:#1D2F4D; }
    .tick.done { background:#4A5F86; }
    .tick.on { background:var(--gold); box-shadow:0 0 18px rgba(212,175,55,.7); }

    .bumper-panel { position:absolute; inset:0; background:linear-gradient(120deg,#D4AF37 0%,#B8912A 100%); }
    .bumper-inner { position:absolute; inset:0; display:flex; flex-direction:column; justify-content:center; padding-left:150px; }
    .bumper-num { font-size:200px; font-weight:800; line-height:.85; color:rgba(10,22,40,.28); letter-spacing:-.05em; }
    .bumper-word { font-size:118px; font-weight:800; color:#0A1628; letter-spacing:-.04em; margin-top:8px; }
    .bumper-sub { font-size:34px; font-weight:600; color:rgba(10,22,40,.78); margin-top:22px; max-width:1100px; }

    .check-grid { position:absolute; left:140px; top:380px; right:110px; display:grid; grid-template-columns:1fr 1fr; gap:20px 60px; }
    .check-item { display:flex; align-items:center; gap:20px; font-size:33px; font-weight:600; color:#E7EFFA; }
    .check-item svg { width:38px; height:38px; flex:0 0 38px; }

    .outro-wrap { position:absolute; left:140px; top:230px; right:140px; }
    .brand-mark { display:flex; align-items:center; gap:18px; font-size:30px; font-weight:800; letter-spacing:.02em; color:#fff; }
    .bm-signal { width:16px; height:16px; border-radius:50%; background:var(--gold); box-shadow:0 0 22px rgba(212,175,55,.9); }
    .outro-wrap .head { position:relative; left:0; right:auto; top:0; margin-top:44px; font-size:104px; }
    .outro-wrap .points { position:relative; left:0; top:0; margin-top:38px; width:auto; }
    .disclaimer { margin-top:44px; font-size:28px; line-height:1.5; color:#8497B4; max-width:1180px; }

    .shutter { position:absolute; left:0; top:0; bottom:0; width:220px; background:var(--gold); opacity:0; z-index:60; }
`;

function sceneFile(seg) {
  const camScale = seg.kind === "bumper" ? [1.0, 1.05] : [1.03, 1.075];
  const moveTweens = [];
  const hasKick = ["open", "roadmap", "move", "note", "timeline", "checklist"].includes(seg.kind);
  const hasHead = seg.kind !== "bumper";
  const hasPoints = ["open", "move", "note", "timeline", "outro"].includes(seg.kind);
  const hasCard = ["move", "note", "timeline"].includes(seg.kind);

  if (hasKick) {
    moveTweens.push(`tl.fromTo("#kick", {opacity:0, y:-18}, {opacity:1, y:0, duration:.5, ease:"power3.out"}, .10);`);
  }
  if (hasHead) {
    moveTweens.push(`tl.fromTo(".head", {clipPath:"inset(0 0 100% 0)", y:26}, {clipPath:"inset(0 0 0% 0)", y:0, duration:.72, ease:"power3.out"}, .18);`);
  }
  if (hasPoints) {
    moveTweens.push(`tl.fromTo(".points li", {opacity:0, y:22}, {opacity:1, y:0, duration:.45, stagger:.13, ease:"power2.out"}, .52);`);
  }
  if (hasCard) {
    moveTweens.push(`tl.fromTo(".card", {opacity:0, x:70, scale:.965}, {opacity:1, x:0, scale:1, duration:.62, ease:"power3.out"}, .16);`);
    moveTweens.push(`tl.fromTo(".stat", {opacity:0, scale:.9, filter:"blur(10px)"}, {opacity:1, scale:1, filter:"blur(0px)", duration:.55, ease:"power3.out"}, .40);`);
    const chart = CHART_OF[seg.id];
    if (chart === "bars") {
      moveTweens.push(`tl.fromTo(".bar", {scaleY:0, transformOrigin:"50% 100%"}, {scaleY:1, duration:.85, stagger:.09, ease:"power3.out"}, .55);`);
    }
    if (chart === "ring") {
      moveTweens.push(`tl.fromTo(".ring", {strokeDashoffset:(i,el)=>Number(el.dataset.c)}, {strokeDashoffset:(i,el)=>Number(el.dataset.off), duration:1.15, ease:"power2.inOut"}, .5);`);
    }
    if (chart === "gauge") {
      moveTweens.push(`tl.fromTo(".arc", {strokeDashoffset:(i,el)=>Number(el.dataset.c)}, {strokeDashoffset:0, duration:1.15, ease:"power2.inOut"}, .5);`);
    }
    if (chart === "slope" || chart === "step") {
      moveTweens.push(`tl.fromTo(".path", {strokeDasharray:1400, strokeDashoffset:1400}, {strokeDashoffset:0, duration:1.3, ease:"power2.inOut"}, .45);`);
      moveTweens.push(`tl.fromTo(".dot", {scale:0, transformOrigin:"50% 50%"}, {scale:1, duration:.3, ease:"back.out(2)"}, 1.55);`);
    }
    if (chart === "stack") {
      moveTweens.push(`tl.fromTo(".stack-s", {scaleY:0, transformOrigin:"50% 100%"}, {scaleY:1, duration:.5, stagger:.12, ease:"power3.out"}, .5);`);
    }
    if (chart === "triple") {
      moveTweens.push(`tl.fromTo(".tri-row", {opacity:0, x:34}, {opacity:1, x:0, duration:.5, stagger:.18, ease:"power3.out"}, .5);`);
      moveTweens.push(`tl.fromTo(".tri-check", {strokeDasharray:44, strokeDashoffset:44}, {strokeDashoffset:0, duration:.45, stagger:.18, ease:"power2.out"}, .8);`);
    }
    if (chart === "drain") {
      moveTweens.push(`tl.fromTo(".drain-b", {opacity:1, y:0}, {opacity:.18, y:26, duration:.5, stagger:.1, ease:"power2.in"}, 1.0);`);
    }
    if (chart === "timeline") {
      moveTweens.push(`tl.fromTo(".tl-window", {opacity:0, scaleX:.4, transformOrigin:"50% 50%"}, {opacity:.28, scaleX:1, duration:.7, ease:"power3.out"}, .5);`);
      moveTweens.push(`tl.fromTo(".tl-mark", {opacity:0, scaleY:0, transformOrigin:"50% 50%"}, {opacity:1, scaleY:1, duration:.45, ease:"power3.out"}, .9);`);
    }
    if (chart === "flow") {
      moveTweens.push(`tl.fromTo(".flow-line, .flow-line2", {strokeDashoffset:160}, {strokeDashoffset:0, duration:.8, stagger:.2, ease:"none"}, .7);`);
      moveTweens.push(`tl.fromTo(".flow-a", {opacity:0, x:-20}, {opacity:1, x:0, duration:.45}, .45);`);
      moveTweens.push(`tl.fromTo(".flow-b", {opacity:0, x:-20}, {opacity:1, x:0, duration:.45}, 1.05);`);
    }
  }
  if (seg.kind === "roadmap") {
    moveTweens.push(`tl.fromTo(".chip", {opacity:0, y:26, scale:.94}, {opacity:1, y:0, scale:1, duration:.5, stagger:.1, ease:"power3.out"}, .35);`);
  }
  if (seg.kind === "checklist") {
    moveTweens.push(`tl.fromTo(".check-item", {opacity:0, x:-24}, {opacity:1, x:0, duration:.4, stagger:.055, ease:"power2.out"}, .3);`);
    moveTweens.push(`tl.fromTo(".ci", {strokeDasharray:46, strokeDashoffset:46}, {strokeDashoffset:0, duration:.34, stagger:.055, ease:"power2.out"}, .55);`);
  }
  if (seg.kind === "bumper") {
    moveTweens.push(`tl.fromTo(".bumper-panel", {xPercent:-100}, {xPercent:0, duration:.42, ease:"power4.out"}, 0);`);
    moveTweens.push(`tl.fromTo(".bumper-num", {opacity:0, x:-60}, {opacity:1, x:0, duration:.5, ease:"power3.out"}, .12);`);
    moveTweens.push(`tl.fromTo(".bumper-word", {opacity:0, y:30}, {opacity:1, y:0, duration:.55, ease:"power3.out"}, .2);`);
    moveTweens.push(`tl.fromTo(".bumper-sub", {opacity:0, y:18}, {opacity:1, y:0, duration:.5, ease:"power2.out"}, .36);`);
  }
  if (seg.kind !== "bumper") {
    moveTweens.push(`tl.fromTo(".rail", {opacity:0, y:16}, {opacity:1, y:0, duration:.4, ease:"power2.out"}, .28);`);
  }
  moveTweens.push(`tl.to(".cam", {scale:${camScale[1]}, x:-14, y:-8, duration:${seg.duration}, ease:"none"}, 0);`);
  moveTweens.push(`tl.fromTo(".shutter", {x:-260, opacity:1}, {x:1960, opacity:1, duration:.30, ease:"power2.inOut"}, 0);`);
  moveTweens.push(`tl.set(".shutter", {opacity:0}, .32);`);

  return `<template>
  <style>${CSS}
    #root[data-r="1"] .bg{background:radial-gradient(46% 42% at 24% 20%,rgba(212,175,55,.14),transparent 70%),radial-gradient(50% 46% at 92% 88%,rgba(35,70,130,.3),transparent 72%),linear-gradient(160deg,#0C1A2F,#0A1628 46%,#081221)}
  </style>
  <div id="root" data-composition-id="${seg.id}" data-width="1920" data-height="1080"${seg.kind === "bumper" ? "" : ' data-r="1"'}>
    <div class="bg"></div>
    <div class="grid"></div>
    <div class="cam">
      ${sceneBody(seg)}
    </div>
    <div class="vign"></div>
    <div class="shutter"></div>
  </div>
  <script>
    (function () {
      var tl = gsap.timeline({ paused: true });
      ${moveTweens.join("\n      ")}
      tl.seek(0);
      window.__timelines = window.__timelines || {};
      window.__timelines["${seg.id}"] = tl;
    })();
  </script>
</template>`;
}

/* ------------------------------------------------------------- assemble */

const hosts = segs
  .map(
    (s) => `      <div id="${s.id}" data-composition-id="${s.id}" data-composition-src="compositions/${s.id}.html"
        data-start="${s.start}" data-duration="${s.duration}" data-track-index="0" data-track-kind="graphics"
        data-width="1920" data-height="1080"></div>`
  )
  .join("\n");

const audioVo = segs
  .map(
    (s) => `      <audio id="vo-${s.id}" class="clip" data-start="${Number((s.start + LEAD).toFixed(3))}" data-duration="${s.voSeconds}"
        data-track-index="8" data-audio-group="voiceover" data-volume="1" src="assets/voice/final/${s.id}.wav"></audio>`
  )
  .join("\n");

const voiceDurations = segs.map((s) => ({ id: s.id, start: s.start, vo: s.voSeconds, duration: s.duration }));

const index = `<!doctype html>
<html lang="en" data-resolution="landscape"
  data-composition-variables='[
    { "id": "primary_color", "type": "color", "label": "Ground", "default": "#0A1628" },
    { "id": "secondary_color", "type": "color", "label": "Rules", "default": "#1A2A4A" },
    { "id": "accent_color", "type": "color", "label": "Accent", "default": "#D4AF37" },
    { "id": "text_color", "type": "color", "label": "Text", "default": "#FFFFFF" }
  ]'>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800;900&display=swap" rel="stylesheet" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      * { margin:0; padding:0; box-sizing:border-box; }
      html, body { width:1920px; height:1080px; overflow:hidden; background:#0A1628; }
      #root { position:relative; width:100%; height:100%; overflow:hidden; background:var(--primary_color,#0A1628); }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${TOTAL}"
      data-width="1920" data-height="1080" data-motion-blur="on">
${audioVo}

      <audio id="music" class="clip" data-start="0" data-duration="${TOTAL}" data-track-index="9"
        data-audio-group="music" data-volume="1"
        data-automation='{"version":1,"lanes":[{"target":"volume","points":[{"t":0,"v":0},{"t":2,"v":0.20},{"t":${Math.max(
          1,
          TOTAL - 3
        ).toFixed(1)},"v":0.20},{"t":${TOTAL},"v":0}]}]}'
        src="assets/bgm/bed.mp3"></audio>

${hosts}

      <div id="captions" data-composition-id="captions" data-composition-src="compositions/captions.html"
        data-start="0" data-duration="${TOTAL}" data-track-index="3" data-track-kind="captions"
        data-width="1920" data-height="1080" style="z-index:30"></div>
    </div>
    <script>
      window.__timelines = window.__timelines || {};
      window.__timelines["main"] = gsap.timeline({ paused: true });
      window.__timelines["main"].seek(0);
    </script>
  </body>
</html>`;

writeFileSync(join(root, "index.html"), index);
for (const s of segs) writeFileSync(join(root, "compositions", s.id + ".html"), sceneFile(s));
writeFileSync(join(root, "tools", "timeline.json"), JSON.stringify({ total: TOTAL, segments: voiceDurations }, null, 2));
console.log("built", segs.length, "scenes, total", TOTAL.toFixed(1) + "s", "(" + Math.floor(TOTAL / 60) + "m" + Math.round(TOTAL % 60) + "s)");
