// DOSR-AI drawings, ported from the app so the lab shows the real thing:
//   body    — components/BodyMap.tsx + lib/maleBody.ts + lib/sites.ts
//   syringe — app/more/calc.tsx (SyringeBody, "C4 bold")
//   barbell — components/lifts/BarbellLoader.tsx + lib/plates.ts
//   mascot  — components/Mascot.tsx (the jar, idle/happy faces)
//   flame   — components/StreakFlame.tsx (the Signature flame)
window.DOSR = (() => {
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs = {}, parent) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); if (parent) parent.appendChild(n); return n; };
  const text = (attrs, s, parent) => { const t = el("text", attrs, parent); t.textContent = s; return t; };

  // ── Body map ─────────────────────────────────────────────────────────────
  const MALE_FRONT_PATHS = __PATHS__;
  const FIGURE_FILL = "#7c7c86";
  // lib/sites.ts INJECTION_SITES, front view (viewBox 0 0 100 200)
  const SITES = [
    { id: "abd-ul", name: "Upper Left Abdomen", x: 42.8, y: 78.3 },
    { id: "abd-ur", name: "Upper Right Abdomen", x: 57.2, y: 78.3 },
    { id: "abd-ll", name: "Lower Left Abdomen", x: 43.7, y: 91.3 },
    { id: "abd-lr", name: "Lower Right Abdomen", x: 56.3, y: 91.3 },
    { id: "thigh-l", name: "Left Thigh", x: 37, y: 115.5 },
    { id: "thigh-r", name: "Right Thigh", x: 63, y: 115.5 },
    { id: "shoulder-l", name: "Left Shoulder", x: 27, y: 49.7 },
    { id: "shoulder-r", name: "Right Shoulder", x: 73, y: 49.7 },
    { id: "delt-l", name: "Left Deltoid", x: 30.3, y: 42.2 },
    { id: "delt-r", name: "Right Deltoid", x: 69.7, y: 42.2 },
    { id: "vl-l", name: "Left Vastus Lateralis", x: 37.8, y: 103.8 },
    { id: "vl-r", name: "Right Vastus Lateralis", x: 62.2, y: 103.8 },
  ];
  const SITE_STATE_COLOR = { today: "#ef4444", resting: "#f59e0b", ready: "#10b981", fresh: "#22d3ee", overused: "#a855f7" };

  // statuses: { [siteId]: 'today'|'resting'|'ready'|'fresh'|'overused' }
  // selected: the site drawn with the accent ring (the app's selected dot)
  function body(host, { statuses = {}, selected = null, accent = "#10b981", bg = "#070709", only = null, dot = 1 } = {}) {
    host.innerHTML = "";
    host.setAttribute("viewBox", "0 0 100 200");
    for (const d of MALE_FRONT_PATHS) el("path", { d, fill: FIGURE_FILL, "fill-rule": "evenodd" }, host);
    for (const s of SITES) {
      if (only && !only.includes(s.id)) continue;
      const state = statuses[s.id] || "fresh";
      const isSel = s.id === selected;
      const r = (isSel ? 3.4 : 2.5) * dot;
      if (isSel) el("circle", { cx: s.x, cy: s.y, r: r + 2 * dot, fill: "none", stroke: accent, "stroke-width": 0.8 * dot }, host);
      el("circle", { cx: s.x, cy: s.y, r, fill: SITE_STATE_COLOR[state], stroke: isSel ? "#fff" : bg, "stroke-width": (isSel ? 0.6 : 0.4) * dot }, host);
    }
  }

  // ── Syringe (calc.tsx) ───────────────────────────────────────────────────
  const SYRINGES = {
    u100: { id: "u100", name: "U-100 · 1 mL", perMl: 100, cap: 100, step: 2, label: 5 },
    u50: { id: "u50", name: "U-100 · 0.5 mL", perMl: 100, cap: 50, step: 1, mid: 5, label: 10 },
    u30: { id: "u30", name: "U-100 · 0.3 mL", perMl: 100, cap: 30, step: 1, mid: 5, label: 5 },
    "1ml": { id: "1ml", name: "1 mL", perMl: null, cap: 1, step: 0.01, mid: 5, label: 10 },
  };
  const SY = { L: 66, R: 292, top: 40, bot: 76 }, SY_MID = (SY.top + SY.bot) / 2, SY_SHIFT = 66;
  const LENS = { w: 168, h: 82, cy: 46, zoom: 2.6 }, INK = "#000", OUTLINE = 2.2;
  const capColor = (s) => (!s.perMl ? "#52525b" : s.perMl === 40 ? "#dc2626" : "#f97316");
  const wingsPath = (() => { const x = SY.R + 7, t = SY.top - 16, b = SY.bot + 16; return `M${x} ${t + 6} Q${x} ${t} ${x + 5} ${t} H${x + 8} V${b} H${x + 5} Q${x} ${b} ${x} ${b - 6} Z`; })();
  const readingOf = (s, ml) => (s.perMl ? ml * s.perMl : ml);
  const fmtReading = (s, v) => { if (!s.perMl) return v.toFixed(2); const w = Math.round(v); return Math.abs(v - w) < 0.05 ? String(w) : v.toFixed(1); };

  function syringeBody(parent, spec, frac, over, fill) {
    const steps = Math.round(spec.cap / spec.step), fx = SY.L + frac * (SY.R - SY.L), rod = 316 + frac * 30, cap = capColor(spec), h = SY.bot - SY.top;
    const g = el("g", {}, parent);
    const sh = el("g", { transform: "translate(3 3)" }, g);
    el("rect", { x: 61, y: SY.top, width: SY.R - 53, height: h, rx: 7, fill: INK }, sh);
    el("rect", { x: 50, y: SY_MID - 10, width: 11, height: 20, rx: 3, fill: INK }, sh);
    el("path", { d: wingsPath, fill: INK }, sh);
    el("rect", { x: rod, y: SY.top - 4, width: 7, height: h + 8, rx: 3.5, fill: INK }, sh);
    el("path", { d: `M3 ${SY_MID + 1} L9 ${SY_MID - 1} H44 V${SY_MID + 1} Z`, fill: "#d4d4d8", stroke: INK, "stroke-width": 1 }, g);
    el("rect", { x: 42, y: SY_MID - 4.5, width: 9, height: 9, rx: 1.5, fill: "#71717a", stroke: INK, "stroke-width": OUTLINE }, g);
    el("rect", { x: 50, y: SY_MID - 10, width: 11, height: 20, rx: 3, fill: cap, stroke: INK, "stroke-width": OUTLINE }, g);
    el("rect", { x: 61, y: SY.top, width: SY.R - 53, height: h, rx: 7, fill: "#2d2d36", stroke: INK, "stroke-width": OUTLINE }, g);
    if (frac > 0) el("rect", { x: SY.L - 1, y: SY.top + 3, width: fx - SY.L + 1, height: h - 6, rx: 3, fill: over ? "#ef4444" : fill }, g);
    el("rect", { x: fx + 15, y: SY_MID - 5, width: rod - fx - 15, height: 10, fill: "#52525b", stroke: INK, "stroke-width": OUTLINE }, g);
    el("line", { x1: fx + 15, y1: SY_MID, x2: rod, y2: SY_MID, stroke: "#3f3f46", "stroke-width": 1.4 }, g);
    el("rect", { x: rod, y: SY.top - 4, width: 7, height: h + 8, rx: 3.5, fill: "#a1a1aa", stroke: INK, "stroke-width": OUTLINE }, g);
    el("rect", { x: fx, y: SY.top + 2, width: 15, height: h - 4, rx: 3, fill: "#18181b", stroke: INK, "stroke-width": OUTLINE }, g);
    el("line", { x1: fx + 5, y1: SY.top + 3.5, x2: fx + 5, y2: SY.bot - 3.5, stroke: "#3f3f46", "stroke-width": 1.3 }, g);
    el("line", { x1: fx + 10, y1: SY.top + 3.5, x2: fx + 10, y2: SY.bot - 3.5, stroke: "#3f3f46", "stroke-width": 1.3 }, g);
    el("line", { x1: fx, y1: SY.top + 2, x2: fx, y2: SY.bot - 2, stroke: "#ffffff", "stroke-width": 2.4 }, g);
    el("path", { d: wingsPath, fill: "#a1a1aa", stroke: INK, "stroke-width": OUTLINE }, g);
    for (let i = 0; i <= steps; i++) {
      const x = SY.L + (i / steps) * (SY.R - SY.L), big = i % spec.label === 0, mid = !big && spec.mid !== undefined && i % spec.mid === 0, v = i * spec.step;
      el("line", { x1: x, y1: SY.top + 1, x2: x, y2: SY.top + (big ? 14 : mid ? 10 : 6.5), stroke: "#fafafa", "stroke-width": big ? 1.6 : 1 }, g);
      if (big && Math.abs(x - fx) > 8) text({ x, y: SY.top + 25, "font-size": 9, fill: "#fafafa", "font-family": "Geist Mono, monospace", "text-anchor": "middle" }, spec.perMl ? String(Math.round(v)) : String(parseFloat(v.toFixed(2))), g);
    }
    return g;
  }
  // lens: the calculator's magnifier over the reading. Off for the small cards.
  function syringe(host, { spec = "u100", units = 5, accent = "#10b981", lens = false } = {}) {
    host.innerHTML = "";
    const s = SYRINGES[spec] || SYRINGES.u100, ml = s.perMl ? units / s.perMl : units, reading = readingOf(s, ml);
    const over = reading > s.cap + 1e-9, frac = Math.max(0, Math.min(1, reading / s.cap)), fx = SY.L + frac * (SY.R - SY.L);
    if (!lens) {
      host.setAttribute("viewBox", "0 18 360 86");
      syringeBody(host, s, frac, over, accent);
      if (frac > 0 && !over) text({ x: fx, y: SY.bot + 22, "font-size": 13, fill: accent, "font-family": "Geist Mono, monospace", "font-weight": 700, "text-anchor": "middle" }, `${fmtReading(s, reading)} ${s.perMl ? "u" : "mL"}`, host);
      return;
    }
    host.setAttribute("viewBox", "0 0 360 182");
    const cx = Math.max(SY.L + 22, Math.min(SY.R - 20, fx)), lx = cx - LENS.w / 2, ly = LENS.cy - LENS.h / 2, focusY = SY.top + 15;
    const defs = el("defs", {}, host), clip = el("clipPath", { id: "lab-lens" }, defs);
    el("rect", { x: lx, y: ly, width: LENS.w, height: LENS.h, rx: 16 }, clip);
    syringeBody(el("g", { transform: `translate(0 ${SY_SHIFT})` }, host), s, frac, over, accent);
    if (frac > 0 && !over) {
      el("rect", { x: lx + 3, y: ly + 3, width: LENS.w, height: LENS.h, rx: 16, fill: INK }, host);
      el("line", { x1: fx, y1: SY.top + SY_SHIFT - 2, x2: fx, y2: LENS.cy + LENS.h / 2, stroke: INK, "stroke-width": OUTLINE }, host);
      el("rect", { x: lx, y: ly, width: LENS.w, height: LENS.h, rx: 16, fill: "#2d2d36" }, host);
      const cg = el("g", { "clip-path": "url(#lab-lens)" }, host);
      syringeBody(el("g", { transform: `translate(${cx} ${LENS.cy}) scale(${LENS.zoom}) translate(${-fx} ${-focusY})` }, cg), s, frac, over, accent);
      el("rect", { x: lx, y: ly, width: LENS.w, height: LENS.h, rx: 16, fill: "none", stroke: INK, "stroke-width": 2.6 }, host);
      text({ x: fx, y: SY.bot + SY_SHIFT + 24, "font-size": 13, fill: accent, "font-family": "Geist Mono, monospace", "text-anchor": "middle" }, `${fmtReading(s, reading)} ${s.perMl ? "u" : "mL"}`, host);
    }
  }

  // ── Barbell (BarbellLoader.tsx) ──────────────────────────────────────────
  const PLATES = { lb: [[45, 15, 56], [35, 13, 50], [25, 11.5, 43], [10, 9.5, 33], [5, 7.5, 26], [2.5, 6, 20]], kg: [[25, 15, 57], [20, 13.5, 53], [15, 12, 48], [10, 10.5, 42], [5, 8.5, 33], [2.5, 6.5, 25], [1.25, 5, 20]] };
  const BOX_W = 358, BOX_H = 150, CY = 68, LEFT_COLLAR = 101, RIGHT_COLLAR = 257;
  const fmt = (n) => String(Math.round(n * 100) / 100);
  // plates: one side, in the order they were added. newest: index into the
  // sorted stack to outline in accent (the pair that just went on).
  function barbell(host, { unit = "lb", plates = [45, 45], newest = -1, accent = "#10b981", accentHi = "#34d399" } = {}) {
    host.innerHTML = "";
    host.setAttribute("viewBox", `0 0 ${BOX_W} ${BOX_H}`);
    const spec = (w) => PLATES[unit].find((p) => p[0] === w) || [w, 6, 20];
    const sorted = [...plates].sort((a, b) => b - a);
    const tallest = sorted.length ? spec(sorted[0])[2] : 13;
    const sw = 110 + (tallest / 57) * 50;
    el("rect", { x: 179 - sw, y: CY + 60, width: sw * 2, height: 8, rx: 4, fill: "#000", opacity: 0.35 }, host);
    const bar = el("g", { class: "bar-rig" }, host);
    el("rect", { x: 4, y: CY - 6, width: 100, height: 12, rx: 3, fill: "#7a7a84" }, bar);
    el("rect", { x: 254, y: CY - 6, width: 100, height: 12, rx: 3, fill: "#7a7a84" }, bar);
    el("rect", { x: 110, y: CY - 4, width: 138, height: 8, rx: 3, fill: "#8a8a94" }, bar);
    [[124, 162], [196, 234], [172, 186]].forEach(([a, b]) => { for (let x = a; x <= b; x += 4) el("line", { x1: x, y1: CY - 4, x2: x, y2: CY + 4, stroke: "#6b6b75", "stroke-width": 1.2 }, bar); });
    el("rect", { x: 102, y: CY - 13, width: 9, height: 26, rx: 2, fill: "#a1a1aa" }, bar);
    el("rect", { x: 247, y: CY - 13, width: 9, height: 26, rx: 2, fill: "#a1a1aa" }, bar);
    let cum = 0;
    const laid = sorted.map((w, i) => { const [, t, R] = spec(w); const at = cum; cum += t + 1; return { w, t, R, at, i }; });
    const plateView = (p, side) => {
      const x = side === "L" ? LEFT_COLLAR - p.at - p.t : RIGHT_COLLAR + p.at, isNew = p.i === newest;
      const fs = p.t >= 13 ? 10 : p.t >= 10 ? 8.5 : p.t >= 7.5 ? 7 : 0, label = fs ? fmt(p.w) : "";
      const gap = fs ? (label.length * fs * 0.62) / 2 + 4 : 0, half = p.R - 6 - gap;
      const g = el("g", { class: "plate-g", "data-side": side }, bar);
      el("rect", { x, y: CY - p.R, width: p.t, height: p.R * 2, rx: 3, fill: "#26262d", stroke: isNew ? accent : "#44444f", "stroke-width": 1 }, g);
      el("rect", { x: x + 0.5, y: CY - p.R + 0.5, width: p.t - 1, height: 3, rx: 1.5, fill: "rgba(255,255,255,0.06)" }, g);
      if (half > 0) {
        el("rect", { x: x + p.t / 2 - 1.25, y: CY - p.R + 6, width: 2.5, height: half, rx: 1.25, fill: accent }, g);
        el("rect", { x: x + p.t / 2 - 1.25, y: CY + p.R - 6 - half, width: 2.5, height: half, rx: 1.25, fill: accent }, g);
      }
      if (label) text({ x: x + p.t / 2, y: CY, "font-size": fs, "font-family": "Geist Mono, monospace", "font-weight": 800, fill: isNew ? accentHi : "#e4e4e7", "text-anchor": "middle", "dominant-baseline": "central", transform: `rotate(${side === "L" ? -90 : 90} ${x + p.t / 2} ${CY})` }, label, g);
    };
    laid.forEach((p) => plateView(p, "L"));
    laid.forEach((p) => plateView(p, "R"));
    return { total: (plates.reduce((a, b) => a + b, 0)) * 2, laid };
  }

  // ── Mascot (Mascot.tsx) ──────────────────────────────────────────────────
  const DARK = "#ececf0", GLINT = "#1a1a22";
  let gradN = 0;
  function mascot(host, { pose = "idle", accent = "#10b981" } = {}) {
    host.innerHTML = "";
    host.setAttribute("viewBox", "0 0 100 100");
    const id = "jar-grad-" + (++gradN);
    const defs = el("defs", {}, host), lg = el("linearGradient", { id, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el("stop", { offset: "0%", "stop-color": "#1a1a22" }, lg); el("stop", { offset: "100%", "stop-color": "#101015" }, lg);
    const g = el("g", {}, host);
    el("circle", { cx: 50, cy: 60, r: 38, fill: accent, opacity: 0.08 }, g);
    el("circle", { cx: 50, cy: 60, r: 30, fill: accent, opacity: 0.12 }, g);
    el("path", { d: "M30 32 Q30 22 40 22 L60 22 Q70 22 70 32 L70 78 Q70 90 50 90 Q30 90 30 78 Z", fill: `url(#${id})`, stroke: accent, "stroke-width": 1.2, opacity: 0.95 }, g);
    el("path", { d: "M32 70 Q40 67 50 70 Q60 73 68 70 L68 78 Q68 88 50 88 Q32 88 32 78 Z", fill: accent, opacity: 0.22 }, g);
    el("rect", { x: 36, y: 14, width: 28, height: 10, rx: 3, fill: "#22222a", stroke: accent, "stroke-width": 1, opacity: 0.95 }, g);
    el("line", { x1: 40, y1: 19, x2: 60, y2: 19, stroke: accent, "stroke-width": 0.8, opacity: 0.6 }, g);
    const f = el("g", {}, host);
    if (pose === "happy") {
      el("path", { d: "M40 51 Q42 48 44 51", stroke: DARK, "stroke-width": 1.6, fill: "none", "stroke-linecap": "round" }, f);
      el("path", { d: "M56 51 Q58 48 60 51", stroke: DARK, "stroke-width": 1.6, fill: "none", "stroke-linecap": "round" }, f);
      el("path", { d: "M44 60 Q50 65 56 60", stroke: DARK, "stroke-width": 1.5, fill: "none", "stroke-linecap": "round" }, f);
      el("ellipse", { cx: 36, cy: 58, rx: 2.5, ry: 1.4, fill: accent, opacity: 0.35 }, f);
      el("ellipse", { cx: 64, cy: 58, rx: 2.5, ry: 1.4, fill: accent, opacity: 0.35 }, f);
    } else if (pose === "explaining") {
      el("path", { d: "M39 44.5 Q42 43 45 44", stroke: DARK, "stroke-width": 1.3, fill: "none", "stroke-linecap": "round" }, f);
      el("path", { d: "M55 44 Q58 43 61 44.5", stroke: DARK, "stroke-width": 1.3, fill: "none", "stroke-linecap": "round" }, f);
      el("circle", { cx: 42, cy: 50, r: 2.2, fill: DARK }, f); el("circle", { cx: 42.5, cy: 49.5, r: 0.7, fill: GLINT }, f);
      el("circle", { cx: 58, cy: 50, r: 2.2, fill: DARK }, f); el("circle", { cx: 58.5, cy: 49.5, r: 0.7, fill: GLINT }, f);
      el("ellipse", { cx: 50, cy: 61.5, rx: 4, ry: 2.5, fill: DARK }, f);
    } else {
      el("circle", { cx: 42, cy: 50, r: 2.2, fill: DARK }, f); el("circle", { cx: 42.5, cy: 49.5, r: 0.7, fill: GLINT }, f);
      el("circle", { cx: 58, cy: 50, r: 2.2, fill: DARK }, f); el("circle", { cx: 58.5, cy: 49.5, r: 0.7, fill: GLINT }, f);
      el("path", { d: "M44 60 Q50 64 56 60", stroke: DARK, "stroke-width": 1.4, fill: "none", "stroke-linecap": "round" }, f);
      el("ellipse", { cx: 36, cy: 58, rx: 2.5, ry: 1.4, fill: accent, opacity: 0.35 }, f);
      el("ellipse", { cx: 64, cy: 58, rx: 2.5, ry: 1.4, fill: accent, opacity: 0.35 }, f);
    }
  }

  // ── Streak flame (StreakFlame.tsx) ───────────────────────────────────────
  const SIG = "M50 86 C38 86 30.5 76 30.5 63 C30.5 49 41 42.5 44.5 30 C46.6 38 50.5 41.5 55 43.2 C55 33 53 24 57.5 14 C64 27 72 40 72 58 C72 75 62 86 50 86 C44 86 40 81 40 74.5 C40 66.5 47 62 50 53.5 C53.4 61.5 58.5 66 58.5 73.5 C58.5 79 55 82.2 51.2 82.2";
  const SIG_LEN = 280, EMBER = "#c2410c";
  const INK1 = { dark: { line: "#fb923c", heart: "#fed7aa" }, light: { line: "#f97316", heart: "#f97316" } };
  // Returns the inked path so the caller can draw it in (dash offset 280 → 0).
  function flame(host, { lit = false, light = false } = {}) {
    host.innerHTML = "";
    host.setAttribute("viewBox", "0 0 100 100");
    const pencil = light ? "#d6d6dc" : "#2e2e37";
    let ink = null;
    if (!lit) {
      el("path", { d: SIG, fill: "none", stroke: pencil, "stroke-width": 3.2, "stroke-linecap": "round", "stroke-linejoin": "round" }, host);
      el("circle", { cx: 50, cy: 86, r: 3.4, fill: "none", stroke: EMBER, "stroke-width": 1.2, class: "ember-ping" }, host);
      el("circle", { cx: 50, cy: 86, r: 3.4, fill: EMBER }, host);
    } else {
      const c = INK1[light ? "light" : "dark"];
      ink = el("path", { d: SIG, fill: "none", stroke: c.line, "stroke-width": 3.4, "stroke-linecap": "round", "stroke-linejoin": "round", "stroke-dasharray": `${SIG_LEN} ${SIG_LEN}` }, host);
      el("circle", { cx: 51.2, cy: 82.2, r: 2.1, fill: c.heart }, host);
      el("circle", { cx: 50, cy: 86, r: 3.6, fill: c.heart }, host);
    }
    return ink;
  }

  return { body, syringe, barbell, mascot, flame, SITES, SITE_STATE_COLOR, SYRINGES, fmtReading, readingOf, SIG_LEN };
})();
