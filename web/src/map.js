import { PER, REGIONS, W, hash, noise, raise, sail, survey } from "./land.js";
import { ORGANS, PARTS, dueWord, el, esc, fmt, isOrgan, reduced, store } from "./store.js";
import { sheets } from "./ui.js";

const K = "/img/map/";
const INK = "#2a1c12";
const PAPER = "208,187,158";
const PIG = {
  rose: "204,78,96",
  green: "52,142,112",
  yellow: "216,160,28",
  orange: "214,112,44",
  violet: "132,86,146",
  blue: "70,118,160",
};
const TINT = {
  handR: "rose",
  head: "yellow",
  handL: "green",
  foreR: "green",
  chest: "rose",
  foreL: "orange",
  armR: "yellow",
  belly: "green",
  armL: "violet",
  thighR: "orange",
  shinR: "blue",
  thighL: "yellow",
  footR: "violet",
  shinL: "rose",
  footL: "green",
};
const BEAST = ["monster", "boat", "whale"];

export async function mount(root) {
  root.innerHTML = `
    <div class="mp-view"><div class="mp-sheet"><div class="mp-paper"></div><canvas class="mp-wash"></canvas><canvas class="mp-ink"></canvas><svg class="mp-sea" aria-hidden="true"></svg><div class="mp-beasts"></div><div class="mp-names"></div><img class="mp-ship" src="${K}ship.webp" alt="" draggable="false"></div></div>
    <svg class="mp-frame" aria-hidden="true"></svg>
    <header class="mp-title"><h2>Terra Cognita</h2></header>
    <button class="mp-list">List</button><button class="mp-add">Add</button><button class="mp-out">Whole map</button>
    <div class="mp-scale"><p></p><input type="range" min="0" aria-label="Go back in time" id="mp-time"><svg aria-hidden="true"></svg></div>
    <p class="mp-ribbon" aria-live="polite"><span></span></p>`;
  const q = (s) => root.querySelector(s);
  const view = q(".mp-view");
  const sheet = q(".mp-sheet");
  const wash = q(".mp-wash");
  const ink = q(".mp-ink");
  const names = q(".mp-names");
  const beasts = q(".mp-beasts");
  const sea = q(".mp-sea");
  const ship = q(".mp-ship");
  const time = q("#mp-time");
  const ribbon = q(".mp-ribbon");
  await Promise.all(
    ['600 20px "Grenze Gotisch"', 'italic 12px "IM Fell DW Pica"'].map((f) =>
      document.fonts.load(f).catch(() => 0),
    ),
  );
  let H = 820;
  let S = 1;
  let L = null;
  let R = null;
  let ago = 0;
  let ask = false;
  let flood = null;
  let seaFlood = null;
  let tip = null;
  let V = { x: 0, y: 0, z: 1 };
  let drawn = { x: 0, y: 0, z: 1 };
  let shown = true;
  let stale = true;
  const sh = sheets(root, "mp-sheetbox", {
    fresh: () => {
      ask = true;
      ago = 0;
      time.value = time.max;
      build();
    },
  });
  const reg = REGIONS.map((k) => k);
  const habitAt = (r) => store.at(reg[r]);

  function build() {
    if (!shown) {
      stale = true;
      return;
    }
    stale = false;
    const depth = reg.map((p) => {
      const h = store.at(p);
      return h ? Math.min(PER, store.depth(h.id, ago)) : 0;
    });
    R = { depth };
    R = raise(L, depth, spotsFor());
    R.depth = depth;
    R.on = reg.map((p) => {
      const h = store.at(p);
      return !h ? 0 : ago ? +store.done(h.id, ago) : store.share(h.id);
    });
    plan();
    render();
    label();
    route();
  }

  function plan() {
    const D = R.D;
    const used = new Uint8Array(W * L.H);
    const at = (x, y) =>
      x < 14 || y < 14 || x > W - 14 || y > L.H - 14 ? -1 : (y | 0) * W + (x | 0);
    R.text = [];
    R.marks = [];
    R.used = used;
    for (const n of spotsFor()) {
      const w = n.w / 2 + 2;
      for (let y = n.y - 11; y < n.y + 11; y++)
        for (let x = n.x - w; x < n.x + w; x++) {
          const i = at(x, y);
          if (i >= 0) used[i] = 1;
        }
    }
    reg.forEach((p, r) => {
      const h = store.at(p);
      const n = R.depth[r];
      if (!h || !n) return;
      const C = L.cells[r].slice(0, n);
      const cx = C.reduce((s, c) => s + c.x, 0) / n;
      const cy = C.reduce((s, c) => s + c.y, 0) / n;
      const days = store.days(h.id, ago).slice(-n);
      C.forEach((c, k) => {
        const u = hash(c.i, 21);
        const i0 = at(c.x, c.y);
        if (i0 >= 0 && !used[i0])
          R.marks.push([
            c.x,
            c.y,
            u < 0.44 ? "church" : u < 0.72 ? "hill" : u < 0.9 ? "tree" : "dot",
            r,
          ]);
        const d = store.date(days[k] ?? 0);
        const t = `${d.getDate()} ${d.toLocaleDateString("en-GB", { month: "short" })}. ${["neß", "holm", "sound", "head", "wick", "skerry", "bay", "point"][(hash(c.i, 9) * 8) | 0]}`;
        meter.font = 'italic 45px "IM Fell DW Pica"';
        const len = meter.measureText(t).width / 10;
        const base = Math.atan2(c.y - cy, c.x - cx) || hash(c.i, 3) * 6;
        for (const off of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1]) {
          const a = base + off;
          const ux = Math.cos(a);
          const uy = Math.sin(a) * 0.9;
          let s = 0;
          let i = at(c.x, c.y);
          while (s < 26 && i >= 0 && D[i] < 3.2) {
            s += 1;
            i = at(c.x + ux * s, c.y + uy * s);
          }
          if (s >= 26 || i < 0) continue;
          let ok = true;
          for (let e = 0; e <= len && ok; e += 1.5)
            for (const o of [-2.4, 0, 2.4]) {
              const j = at(c.x + ux * (s + e) - uy * o, c.y + uy * (s + e) + ux * o);
              if (j < 0 || D[j] < 1.6 || used[j]) {
                ok = false;
                break;
              }
            }
          if (!ok) continue;
          for (let e = -2; e <= len + 3; e += 1)
            for (let o = -3.2; o <= 3.2; o += 0.8) {
              const j = at(c.x + ux * (s + e) - uy * o, c.y + uy * (s + e) + ux * o);
              if (j >= 0) used[j] = 1;
            }
          R.text.push([c.x + ux * s, c.y + uy * s, Math.atan2(uy, ux), t, len]);
          break;
        }
      });
    });
  }
  const meter = document.createElement("canvas").getContext("2d");
  function spotsFor() {
    const out = [];
    meter.font = '600 20px "Grenze Gotisch"';
    reg.forEach((p, r) => {
      const h = store.at(p);
      const n = R.depth[r];
      if (!h || (ago && !n)) return;
      const C = L.cells[r].slice(0, Math.max(1, n));
      const x = C.reduce((s, c) => s + c.x, 0) / C.length;
      const y = C.reduce((s, c) => s + c.y, 0) / C.length;
      const w = meter.measureText(h.name).width + h.name.length * 0.8 + 20;
      const low = n < 9 ? Math.max(...C.map((c) => c.y)) + 19 : y;
      out.push({
        r,
        h,
        w,
        x: Math.max(18 + w / 2, Math.min(W - 18 - w / 2, x)),
        y: Math.min(L.H - 146, low),
      });
    });
    for (let k = 0; k < 40; k++)
      for (const a of out)
        for (const b of out)
          if (a !== b && Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < 21) {
            const s = a.y <= b.y ? -1 : 1;
            a.y += s;
            b.y -= s;
          }
    return out;
  }

  const OVER = 0.22;
  function fit(c) {
    const m = 1 + OVER * 2;
    const r = Math.min(2, devicePixelRatio || 1) * Math.min(1.4, S);
    const w = Math.round(W * m * r);
    const h = Math.round(L.H * m * r);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const g = c.getContext("2d");
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    g.setTransform(r * V.z, 0, 0, r * V.z, (W * OVER - V.x) * r, (L.H * OVER - V.y) * r);
    g.lineJoin = g.lineCap = "round";
    return g;
  }
  function render() {
    drawn = { ...V };
    drawInk(fit(ink));
    drawWash();
    place();
  }

  const SYM = {
    church(g, x, y) {
      g.moveTo(x - 2.2, y + 1.7);
      g.lineTo(x - 2.2, y);
      g.lineTo(x + 0.1, y - 0.5);
      g.moveTo(x + 0.1, y + 1.7);
      g.lineTo(x + 0.1, y - 2.4);
      g.lineTo(x + 1.1, y - 3.9);
      g.lineTo(x + 2.1, y - 2.4);
      g.lineTo(x + 2.1, y + 1.7);
      g.lineTo(x - 2.2, y + 1.7);
      g.moveTo(x + 1.1, y - 3.9);
      g.lineTo(x + 1.1, y - 5.3);
      g.moveTo(x + 0.5, y - 4.8);
      g.lineTo(x + 1.7, y - 4.8);
      g.moveTo(x + 1.5, y - 1.6);
      g.lineTo(x + 1.5, y + 1.6);
      g.moveTo(x - 1.4, y + 1.6);
      g.lineTo(x - 1.4, y + 0.8);
    },
    hill(g, x, y) {
      for (const [a, s] of [
        [-2.6, 1],
        [1.8, 0.8],
      ]) {
        const X = x + a;
        g.moveTo(X - 3 * s, y + 2);
        g.quadraticCurveTo(X - 1.2 * s, y - 3.2 * s, X + 0.3 * s, y - 2.4 * s);
        g.quadraticCurveTo(X + 1.6 * s, y - 1.6 * s, X + 2.8 * s, y + 2);
        for (let i = 0; i < 4; i++) {
          g.moveTo(X + (0.4 + i * 0.5) * s, y + (-2 + i * 0.8) * s);
          g.lineTo(X + (0.1 + i * 0.62) * s, y + (0.6 + i * 0.4) * s);
        }
      }
    },
    tree(g, x, y) {
      for (const [a, b] of [
        [-2, 0.6],
        [1.6, 0],
        [0.2, 1.8],
      ]) {
        g.moveTo(x + a, y + b + 1.6);
        g.lineTo(x + a, y + b);
        g.moveTo(x + a + 1.1, y + b - 1);
        g.arc(x + a, y + b - 1, 1.1, 0, 7);
        g.moveTo(x + a + 0.4, y + b - 0.4);
        g.lineTo(x + a + 0.9, y + b - 1.2);
      }
    },
    dot(g, x, y) {
      g.moveTo(x + 1, y);
      g.arc(x, y, 1, 0, 7);
    },
  };
  function drawInk(g) {
    const { D, coast } = R;
    g.strokeStyle = g.fillStyle = INK;
    for (const [w, a] of [
      [9, 0.07],
      [6, 0.09],
      [3.6, 0.12],
    ]) {
      g.lineWidth = w;
      g.globalAlpha = a;
      for (const c of coast) g.stroke(c);
    }
    g.globalCompositeOperation = "destination-out";
    g.globalAlpha = 1;
    for (const c of coast) g.fill(c);
    g.globalCompositeOperation = "source-over";
    const p = new Path2D();
    const step = 1.18;
    const reach = 6;
    for (let y = 16; y < L.H - 16; y += step) {
      const o = (y | 0) * W;
      let x0 = -1;
      for (let x = 15; x <= W - 15; x++) {
        const d = D[o + x];
        const lee = D[o + x - 3 - 3 * W] === 0 ? 1.65 : 1;
        const on =
          d > 0.4 && d < reach && d < (2.5 + 1.5 * hash(x >> 1, (y * 7) | 0)) * lee && x < W - 15;
        if (on && x0 < 0) x0 = x;
        else if (!on && x0 >= 0) {
          p.moveTo(x0 - 0.4, y);
          p.lineTo(x - 0.3, y + 0.12);
          x0 = -1;
        }
      }
    }
    g.globalAlpha = 0.82;
    g.lineWidth = 0.42;
    g.stroke(p);
    g.globalAlpha = 0.95;
    g.lineWidth = 0.85;
    for (const c of coast) g.stroke(c);
    g.save();
    g.translate(0.3, 0.35);
    g.lineWidth = 0.55;
    for (const c of coast) g.stroke(c);
    g.restore();
    const m = new Path2D();
    for (const [x, y, k] of R.marks) SYM[k](m, x, y);
    g.globalAlpha = 0.9;
    g.lineWidth = 0.42;
    g.stroke(m);
    g.globalAlpha = 0.92;
    g.font = 'italic 4.5px "IM Fell DW Pica"';
    g.textBaseline = "middle";
    for (const [x, y, a, t, len] of R.text) {
      g.save();
      g.translate(x, y);
      if (Math.cos(a) < 0) {
        g.rotate(a + Math.PI);
        g.textAlign = "right";
      } else {
        g.rotate(a);
        g.textAlign = "left";
      }
      g.fillText(t, 0, 0, len + 2);
      g.restore();
    }
    const dots = new Path2D();
    reg.forEach((_, r) => {
      if (!habitAt(r)) return;
      for (const c of L.cells[r].slice(R.depth[r], R.depth[r] + 7)) {
        if (
          D[(c.y | 0) * W + (c.x | 0)] < 4 ||
          [-4, 0, 4].some((o) => R.used[(c.y | 0) * W + ((c.x + o) | 0)])
        )
          continue;
        for (let i = 0; i < 9; i++) {
          const a = hash(c.i, i) * 6.3;
          const d = Math.sqrt(hash(c.i, i + 40)) * 4.6;
          const x = c.x + Math.cos(a) * d;
          const y = c.y + Math.sin(a) * d * 0.7;
          dots.moveTo(x + 0.32, y);
          dots.arc(x, y, 0.32, 0, 7);
        }
        if (hash(c.i, 60) < 0.4) {
          dots.moveTo(c.x - 1.3, c.y);
          dots.lineTo(c.x + 1.3, c.y);
          dots.moveTo(c.x, c.y - 1.3);
          dots.lineTo(c.x, c.y + 1.3);
        }
      }
    });
    g.globalAlpha = 0.7;
    g.lineWidth = 0.4;
    g.stroke(dots);
    g.fill(dots);
    letterGap(g);
    drawAtolls(g);
    g.globalAlpha = 1;
  }
  function letterGap(g) {
    const k = 1 / (V.z * 0.62 + 0.38);
    g.save();
    g.globalCompositeOperation = "destination-out";
    g.font = '600 20px "Grenze Gotisch"';
    g.textBaseline = "alphabetic";
    g.textAlign = "left";
    g.lineJoin = "round";
    for (const n of spotsFor()) {
      const t = n.h.name;
      const w = g.measureText(t).width + t.length * 0.8 + 25;
      g.save();
      g.translate(n.x, n.y);
      g.scale(k, k);
      g.translate(-w / 2 + 5, 0);
      for (const [lw, a] of [
        [7.5, 0.35],
        [5.4, 0.6],
        [4, 1],
      ]) {
        g.lineWidth = lw;
        g.globalAlpha = a;
        g.beginPath();
        g.moveTo(5.5, -8);
        g.lineTo(5.5, -5);
        g.lineTo(1.6, -1.4);
        g.lineTo(1.6, 5);
        g.lineTo(9.4, 5);
        g.lineTo(9.4, -1.4);
        g.lineTo(5.5, -5);
        g.stroke();
        g.fill();
        for (let i = 0; i < t.length; i++) {
          const x = 15 + g.measureText(t.slice(0, i)).width + i * 0.8;
          g.strokeText(t[i], x, 5.6);
          g.fillText(t[i], x, 5.6);
        }
      }
      g.restore();
    }
    g.restore();
  }
  function paintLand(g, r, k = 1) {
    const c = R.coast[r];
    const P = PIG[TINT[reg[r]]];
    g.save();
    g.fillStyle = `rgba(${P},${0.2 * k})`;
    g.fill(c);
    g.save();
    g.clip(c);
    g.strokeStyle = `rgb(${P})`;
    for (let i = 0; i < 12; i++) {
      g.lineWidth = 20 * 0.82 ** i;
      g.globalAlpha = (0.045 + i * 0.0095) * k;
      g.stroke(c);
    }
    g.restore();
    g.translate(0.5, 0.45);
    g.strokeStyle = `rgb(${P})`;
    g.globalAlpha = 0.3 * k;
    g.lineWidth = 1.7;
    g.stroke(c);
    g.restore();
    if (R.on[r] < 1) return;
    g.save();
    g.fillStyle = "rgba(200,40,30,.82)";
    for (const [x, y, s, q] of R.marks)
      if (q === r && s === "church") {
        g.beginPath();
        g.moveTo(x - 0.1, y + 1.8);
        g.lineTo(x - 0.1, y - 2.3);
        g.lineTo(x + 1.1, y - 4);
        g.lineTo(x + 2.3, y - 2.3);
        g.lineTo(x + 2.3, y + 1.8);
        g.lineTo(x - 2.4, y + 1.8);
        g.lineTo(x - 2.4, y);
        g.fill();
      }
    g.restore();
  }
  const layer = {
    sea: document.createElement("canvas"),
    land: document.createElement("canvas"),
    new: document.createElement("canvas"),
  };
  const seaPath = () => {
    const p = new Path2D();
    p.rect(13, 13, W - 26, L.H - 26);
    for (const c of R.coast) p.addPath(c);
    return p;
  };
  function drawWash() {
    if (!R) return;
    const g = fit(layer.land);
    g.fillStyle = "rgba(247,234,208,.42)";
    for (const c of R.coast) g.fill(c);
    reg.forEach((_, r) => {
      const k = flood?.r === r ? flood.was : R.on[r];
      if (k) paintLand(g, r, k);
    });
    washAtolls(g);
    if (flood) paintLand(fit(layer.new), flood.r, R.on[flood.r] - flood.was);
    if (seaFlood) paintSea();
    reveal();
  }
  function paintSea() {
    const g = fit(layer.sea);
    const all = seaPath();
    g.fillStyle = "rgba(74,148,160,.4)";
    g.fill(all, "evenodd");
    g.save();
    g.clip(all, "evenodd");
    g.strokeStyle = "rgb(34,104,128)";
    for (const [w, a] of [
      [26, 0.07],
      [15, 0.1],
      [7, 0.16],
    ]) {
      g.lineWidth = w;
      g.globalAlpha = a;
      for (const c of R.coast) g.stroke(c);
    }
    g.restore();
  }
  function reveal() {
    const g = fit(wash);
    const put = (c, clip) => {
      g.save();
      if (clip) {
        g.beginPath();
        clip();
        g.clip();
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(c, 0, 0);
      g.restore();
    };
    if (seaFlood)
      put(
        layer.sea,
        seaFlood.t < 1 && (() => g.arc(seaFlood.x, seaFlood.y, seaFlood.t * 950, 0, 7)),
      );
    put(layer.land);
    if (flood)
      put(layer.new, () => {
        const n = 40;
        const rad = flood.t * 125;
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * 6.283;
          const d = rad * (1 + 0.22 * noise(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + flood.r * 3, 3));
          g.lineTo(flood.x + Math.cos(a) * d, flood.y + Math.sin(a) * d);
        }
      });
  }

  const ORG = Object.keys(ORGANS);
  const slot = (k) => {
    const i = ORG.indexOf(k);
    return [230 + (i % 3) * 57, L.H - 112 + ((i / 3) | 0) * 53];
  };
  const ring = (k, n) => {
    const [x, y] = slot(k);
    const p = new Path2D();
    const s = ORG.indexOf(k) * 31;
    for (let i = 0; i < n; i++) {
      const a = -1.57 + (i * Math.PI) / 6 + (hash(s, i) - 0.5) * 0.12;
      const cx = x + Math.cos(a) * 14;
      const cy = y + Math.sin(a) * 11.5;
      const w = 4 + hash(s, i + 20) * 1.1;
      const h = 2.1 + hash(s, i + 40) * 0.8;
      for (let j = 0; j <= 14; j++) {
        const b = (j / 14) * 6.283;
        const m = 1 + 0.26 * noise(Math.cos(b) * 1.5 + i * 3, Math.sin(b) * 1.5 + s, 9);
        const u = Math.cos(b) * w * m;
        const v = Math.sin(b) * h * m;
        const t = a + Math.PI / 2;
        p[j ? "lineTo" : "moveTo"](
          cx + u * Math.cos(t) - v * Math.sin(t),
          cy + (u * Math.sin(t) + v * Math.cos(t)) * 0.9,
        );
      }
      p.closePath();
    }
    return p;
  };
  function drawAtolls(g) {
    g.save();
    g.globalAlpha = 0.9;
    g.lineWidth = 0.6;
    const x0 = 198;
    const y0 = L.H - 143;
    const w = 178;
    const h = 129;
    g.strokeRect(x0, y0, w, h);
    g.lineWidth = 1.3;
    g.strokeRect(x0 + 2.4, y0 + 2.4, w - 4.8, h - 4.8);
    for (const k of ORG) {
      const h = store.at(k);
      const [x, y] = slot(k);
      if (!h) {
        g.globalAlpha = 0.55;
        g.lineWidth = 0.5;
        g.setLineDash([0.4, 2.2]);
        g.beginPath();
        g.ellipse(x, y, 14, 11.5, 0, 0, 7);
        g.stroke();
        g.setLineDash([]);
        continue;
      }
      const p = ring(k, Math.max(1, Math.min(12, store.depth(h.id, ago))));
      for (const [w, a] of [
        [6, 0.1],
        [3.4, 0.16],
      ]) {
        g.globalAlpha = a;
        g.lineWidth = w;
        g.stroke(p);
      }
      g.globalCompositeOperation = "destination-out";
      g.globalAlpha = 1;
      g.fill(p);
      g.globalCompositeOperation = "source-over";
      g.globalAlpha = 0.95;
      g.lineWidth = 0.8;
      g.stroke(p);
    }
    g.restore();
  }
  function washAtolls(g) {
    ORG.forEach((k, i) => {
      const h = store.at(k);
      if (!h) return;
      const p = ring(k, Math.max(1, Math.min(12, store.depth(h.id, ago))));
      const [x, y] = slot(k);
      g.fillStyle = "rgba(247,234,208,.42)";
      g.fill(p);
      if (!store.done(h.id, ago)) return;
      const f = g.createRadialGradient(x, y, 1, x, y, 15);
      f.addColorStop(0, "rgba(38,140,150,.16)");
      f.addColorStop(1, "rgba(38,140,150,.55)");
      g.fillStyle = f;
      g.beginPath();
      g.ellipse(x, y, 14, 11.5, 0, 0, 7);
      g.fill();
      g.fillStyle = `rgba(${PIG.yellow},.75)`;
      g.fill(p);
    });
  }

  function label() {
    const out = [];
    const mark = (on) =>
      `<svg viewBox="0 0 14 18" width="11" height="14" aria-hidden="true"><path d="M7 1v5M5 3h4M3 17V9l4-4 4 4v8z" fill="${on >= 1 ? "#c8281e" : "none"}" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>${on > 0 && on < 1 ? '<path d="M3 17V9l4-4v12z" fill="#c8281e"/>' : ""}</svg>`;
    for (const n of spotsFor())
      out.push({
        id: n.h.id,
        x: n.x,
        y: n.y,
        cls: R.on[n.r] >= 1 ? "on" : "",
        html: mark(R.on[n.r]) + esc(n.h.name),
      });
    for (const h of store.rounds) {
      const [x, y] = slot(h.part);
      const t = store.status(h.id, ago);
      const on = +store.done(h.id, ago);
      out.push({
        id: h.id,
        x,
        y: y + 6,
        cls: `atoll ${on ? "on" : t.due ? "due" : "rest"}`,
        html: `<i>${on || t.due ? mark(on) : ago ? "" : t.until < 7 ? fmt.wd3(store.date(-t.until)) : fmt.short(store.date(-t.until)).replace(" ", "<br>")}</i><b>${esc(h.name)}</b>`,
      });
    }
    if (ask) {
      for (const p of store.free) {
        const [x, y] = L.spots[reg.indexOf(p)];
        out.push({ part: p, x, y, cls: "free", html: "Settle here" });
      }
      for (const p of store.freeOrgans) {
        const [x, y] = slot(p);
        out.push({ part: p, x, y, cls: "free small", html: "Or here" });
      }
    }
    names.innerHTML = out
      .map(
        (o, i) =>
          `<button class="mp-name ${o.cls}" data-i="${i}" ${o.id ? `aria-pressed="${o.cls.includes("on")}"` : ""} style="left:${o.x}px;top:${o.y}px">${o.html}</button>`,
      )
      .join("");
    [...names.children].forEach((b, i) => {
      b.o = out[i];
    });
    const free = store.free;
    beasts.innerHTML = free
      .slice(0, 5)
      .map((p, i) => {
        const [x, y] = L.spots[reg.indexOf(p)];
        const b = BEAST[i];
        return b
          ? `<img src="${K}${b}.webp" alt="" draggable="false" style="left:${x - 40}px;top:${y - 14}px;width:${i === 1 ? 74 : 84}px">`
          : `<span style="left:${x - 50}px;top:${y - 12}px">Mare<br>incognitum</span>`;
      })
      .join("");
    const d = store.date(ago);
    const max = Math.min(365, store.age);
    time.max = max;
    time.value = max - ago;
    q(".mp-scale p").textContent = `${fmt.wd3(d)} ${fmt.long(d)}`;
    q(".mp-scale svg").innerHTML = scale(max);
    root.classList.toggle("ask", ask);
    root.classList.toggle("past", ago > 0);
    sync();
  }
  const scale = (n) => {
    let g = "";
    const w = 128;
    const k = n > 200 ? 30 : n > 70 ? 10 : 5;
    for (let i = 0; i <= n; i += k)
      g += `<path d="M${((i / n) * w).toFixed(1)} 4v${i % (k * 2) ? 3 : 5}"/>`;
    return `${g}<path d="M0 4h${w}"/>${Array.from({ length: Math.ceil(n / k / 2) }, (_, i) => `<path d="M${(((i * 2 * k) / n) * w).toFixed(1)} 5.6h${Math.min((k / n) * w, w - ((i * 2 * k) / n) * w).toFixed(1)}" stroke-width="3"/>`).join("")}`;
  };

  const harbour = [190, 0];
  const pier = (h) => {
    if (isOrgan(h.part)) {
      const [x, y] = slot(h.part);
      return [x - 2, y - 17];
    }
    const r = reg.indexOf(h.part);
    const C = L.cells[r].slice(0, Math.max(1, R.depth[r]));
    const cx = C.reduce((s, c) => s + c.x, 0) / C.length;
    const cy = C.reduce((s, c) => s + c.y, 0) / C.length;
    let b = null;
    let m = 1e9;
    for (let y = Math.max(120, cy - 70); y < Math.min(L.H - 150, cy + 70); y += 3)
      for (let x = Math.max(24, cx - 70); x < Math.min(W - 24, cx + 70); x += 3) {
        const d = R.D[(y | 0) * W + (x | 0)];
        if (d < 7 || d > 30) continue;
        const s = Math.hypot(x - cx, y - cy) + Math.max(0, 19 - d) * 4;
        if (s < m) {
          m = s;
          b = [x, y];
        }
      }
    return b ?? [cx, cy];
  };
  let legs = [];
  let sailing = 0;
  const ROMAN = [
    "",
    "i",
    "ij",
    "iij",
    "iv",
    "v",
    "vi",
    "vij",
    "viij",
    "ix",
    "x",
    "xi",
    "xij",
    "xiij",
    "xiv",
    "xv",
    "xvi",
    "xvij",
    "xviij",
    "xix",
    "xx",
    "xxi",
  ];
  function course(P, seed) {
    const len = [0];
    for (let i = 1; i < P.length; i++)
      len.push(len[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const T = len.at(-1);
    const n = Math.max(3, Math.round(T / 26));
    const key = [];
    for (let k = 0, j = 0; k <= n; k++) {
      const d = (k / n) * T;
      while (j < len.length - 2 && len[j + 1] < d) j++;
      const t = (d - len[j]) / (len[j + 1] - len[j] || 1);
      const x = P[j][0] + (P[j + 1][0] - P[j][0]) * t;
      const y = P[j][1] + (P[j + 1][1] - P[j][1]) * t;
      const a = Math.atan2(P[j + 1][1] - P[j][1], P[j + 1][0] - P[j][0]);
      let w = k && k < n ? noise(k * 0.62 + seed * 7.1, seed, 31) * Math.min(13, 4 + T * 0.05) : 0;
      for (let c = 0; c < 4; c++) {
        const X = x - Math.sin(a) * w;
        const Y = y + Math.cos(a) * w;
        const q =
          R.D[(Math.max(0, Math.min(L.H - 1, Y)) | 0) * W + (Math.max(0, Math.min(W - 1, X)) | 0)];
        if (q > 5 && X > 24 && X < W - 24) break;
        w *= 0.5;
      }
      key.push([x - Math.sin(a) * w, y + Math.cos(a) * w]);
    }
    const out = [];
    const at = (i) => key[Math.max(0, Math.min(n, i))];
    for (let i = 0; i < n; i++)
      for (let u = 0; u < 1; u += 0.06) {
        const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
        const f = (q) =>
          0.5 *
          (2 * b[q] +
            (c[q] - a[q]) * u +
            (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u * u +
            (3 * b[q] - a[q] - 3 * c[q] + d[q]) * u ** 3);
        out.push([f(0), f(1)]);
      }
    out.push(key[n]);
    return out;
  }
  function strokes(P, seed) {
    const out = [];
    let i = 0;
    let d = 0;
    let k = 0;
    const step = () => {
      if (i >= P.length - 1) return false;
      d += Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]);
      i++;
      return true;
    };
    for (; ; k++) {
      const r = (q) => hash(seed * 97 + k, q);
      const end = d + 3 + r(1) * 2.8;
      const a = i;
      while (d < end && step());
      if (i - a < 1) break;
      const m = P[(a + i) >> 1];
      const p = P[a];
      const q = P[i];
      const g = Math.atan2(q[1] - p[1], q[0] - p[0]);
      const o = (r(2) - 0.5) * 0.7;
      const w = 0.54 + r(3) * 0.42;
      const sx = -Math.sin(g);
      const sy = Math.cos(g);
      const J = (m[1] | 0) * W + (m[0] | 0);
      if (!R.used[J] && R.D[J] > 1.2)
        out.push({
          i,
          d: `M${(p[0] + sx * o).toFixed(2)} ${(p[1] + sy * o).toFixed(2)}Q${(m[0] + sx * (w + o)).toFixed(2)} ${(m[1] + sy * (w + o)).toFixed(2)} ${(q[0] - sx * o * 0.4).toFixed(2)} ${(q[1] - sy * o * 0.4).toFixed(2)}Q${(m[0] - sx * (w - o)).toFixed(2)} ${(m[1] - sy * (w - o)).toFixed(2)} ${(p[0] + sx * o).toFixed(2)} ${(p[1] + sy * o).toFixed(2)}z`,
        });
      const gap = d + 2 + r(4) * 1.4;
      while (d < gap && step());
      if (i >= P.length - 1) break;
    }
    return out;
  }
  function route(anim = false) {
    if (ago) {
      sea.innerHTML = "";
      ship.style.opacity = 0;
      return;
    }
    let at = [186, L.H - 158];
    const seen = {};
    legs = store.log.map((id, n) => {
      const h = store.get(id);
      const to = pier(h);
      const k = to.map(Math.round).join();
      seen[k] = (seen[k] ?? 0) + 1;
      const P = course(sail(L, R.D, at, to), n + 1);
      at = to;
      return P;
    });
    sea.setAttribute("viewBox", `0 0 ${W} ${L.H}`);
    const S2 = legs.map((P, n) => strokes(P, n + 1));
    const inks = S2.map((l) => l.map((s) => s.d).join(""));
    const landfall = (P, n) => {
      const [x, y] = P.at(-1);
      const t = ROMAN[n + 1] ?? String(n + 1);
      const w = t.length * 3.4;
      const busy = ([a, b]) => {
        let c = Math.abs(a - 4) * 0.1 + Math.abs(b - 7) * 0.05;
        for (let v = y + b - 6; v < y + b + 2; v += 1)
          for (let u = x + a - 1; u < x + a + w + 1; u += 1) {
            const j = (v | 0) * W + (u | 0);
            c += R.used[j] || !(R.D[j] > 1) || u > W - 22 ? 1 : 0;
          }
        return c;
      };
      const [tx, ty] = [
        [4, 7],
        [4, -1],
        [-w - 4, 7],
        [-w - 4, -1],
        [5, 3],
        [-w - 5, 3],
      ].reduce((a, b) => (busy(b) < busy(a) ? b : a));
      return `<g class="fall"><path d="M${x - 2.6} ${y + 0.3}q2.6 -.7 5.2 -.2M${x + 0.2} ${y - 2.7}q-.5 2.6 .1 5.3"/><text x="${x + tx}" y="${y + ty}">${t}</text></g>`;
    };
    sea.innerHTML = legs
      .map(
        (P, n) =>
          `<path class="leg" d="${inks[n] || "M0 0"}"/>${n < legs.length - 1 ? landfall(P, n) : ""}`,
      )
      .join("");
    const go = (p, f) => {
      ship.style.setProperty("--px", p[0]);
      ship.style.setProperty("--py", p[1]);
      ship.style.setProperty("--f", f);
    };
    ship.style.opacity = 1;
    cancelAnimationFrame(sailing);
    if (!legs.length) return go(at, 1);
    const P = legs.at(-1);
    const l = S2.at(-1);
    const face = P[0][0] > P.at(-1)[0] ? 1 : -1;
    const land = () => go(P.at(-1), face);
    if (!anim || reduced()) return land();
    const last = [...sea.querySelectorAll(".leg")].at(-1);
    const T = Math.min(2400, 500 + P.length * 9);
    const t0 = performance.now();
    const tick = (now) => {
      const t = Math.max(0, Math.min(1, (now - t0) / T));
      const e = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
      const i = Math.min(P.length - 1, Math.floor(e * (P.length - 1)));
      last.setAttribute(
        "d",
        l
          .filter((s) => s.i <= i)
          .map((s) => s.d)
          .join("") || "M0 0",
      );
      go(P[i], face);
      if (t < 1) sailing = requestAnimationFrame(tick);
      else land();
    };
    sailing = requestAnimationFrame(tick);
  }

  const clamp = () => {
    V.z = Math.max(1, Math.min(4, V.z));
    V.x = Math.max(0, Math.min(W * (V.z - 1), V.x));
    V.y = Math.max(0, Math.min(L.H * (V.z - 1), V.y));
  };
  function place() {
    const k = V.z / drawn.z;
    const x = drawn.x * k - V.x;
    const y = drawn.y * k - V.y;
    for (const c of [wash, ink])
      c.style.transform = `translate(${x - W * OVER * k}px,${y - L.H * OVER * k}px) scale(${k})`;
    sync();
  }
  function sync() {
    sheet.style.setProperty("--z", V.z);
    sheet.style.setProperty("--x", `${-V.x}px`);
    sheet.style.setProperty("--y", `${-V.y}px`);
    root.classList.toggle("near", V.z > 1.25);
  }
  let settle = 0;
  const move = () => {
    clamp();
    place();
    clearTimeout(settle);
    settle = setTimeout(render, 140);
  };
  const pts = new Map();
  let g0 = null;
  let press = 0;
  let long = 0;
  const local = (e) => {
    const b = view.getBoundingClientRect();
    return [(e.clientX - b.left) / S, (e.clientY - b.top) / S];
  };
  view.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    pts.set(e.pointerId, local(e));
    try {
      view.setPointerCapture(e.pointerId);
    } catch {}
    const l = [...pts.values()];
    g0 = {
      v: { ...V },
      l: l.map((p) => [...p]),
      moved: pts.size > 1,
      on: e.target.closest(".mp-name")?.o,
    };
    clearTimeout(press);
    long = 0;
    if (pts.size === 1)
      press = setTimeout(() => {
        const h = what(l[0], g0?.on);
        if (h && !g0?.moved) {
          long = 1;
          sh.habit(h.id);
        }
      }, 480);
  });
  view.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId) || !g0) return;
    pts.set(e.pointerId, local(e));
    const l = [...pts.values()];
    if (l.length === 1) {
      const dx = l[0][0] - g0.l[0][0];
      const dy = l[0][1] - g0.l[0][1];
      if (!g0.moved && Math.hypot(dx, dy) < 6) return;
      g0.moved = true;
      clearTimeout(press);
      V.x = g0.v.x - dx;
      V.y = g0.v.y - dy;
    } else if (g0.l.length > 1) {
      const D = (a) => Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]);
      const m = (a) => [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2];
      const a = m(g0.l);
      const b = m(l);
      const z = Math.max(1, Math.min(4, (g0.v.z * D(l)) / Math.max(20, D(g0.l))));
      const k = z / g0.v.z;
      V = { z, x: (g0.v.x + a[0]) * k - b[0], y: (g0.v.y + a[1]) * k - b[1] };
      clearTimeout(press);
    }
    move();
  });
  const lift = (e) => {
    if (!pts.has(e.pointerId)) return;
    const p = pts.get(e.pointerId);
    pts.delete(e.pointerId);
    clearTimeout(press);
    if (pts.size) {
      g0 = { v: { ...V }, l: [...pts.values()].map((q) => [...q]), moved: true };
      return;
    }
    const g = g0;
    g0 = null;
    if (g && !g.moved && !long && e.type === "pointerup") tap(p, g.on);
  };
  view.addEventListener("pointerup", lift);
  view.addEventListener("pointercancel", lift);
  view.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const p = local(e);
      const z = Math.max(1, Math.min(4, V.z * Math.exp(-e.deltaY * 0.0016)));
      const k = z / V.z;
      V = { z, x: (V.x + p[0]) * k - p[0], y: (V.y + p[1]) * k - p[1] };
      move();
    },
    { passive: false },
  );
  names.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      const o = e.target.closest(".mp-name")?.o;
      if (o) {
        e.preventDefault();
        act(o, [o.x, o.y]);
      }
    }
  });
  const world = (p) => [(p[0] + V.x) / V.z, (p[1] + V.y) / V.z];
  function what(p, o) {
    if (o) return o.id ? store.get(o.id) : null;
    const [x, y] = world(p);
    let b = null;
    let m = 17;
    reg.forEach((k, r) => {
      const h = store.at(k);
      if (h)
        for (const c of L.cells[r].slice(0, Math.max(1, R.depth[r]))) {
          const d = Math.hypot(c.x - x, c.y - y);
          if (d < m) {
            m = d;
            b = h;
          }
        }
    });
    for (const h of store.rounds) {
      const [u, v] = slot(h.part);
      if (Math.hypot(u - x, v - y) < 22) b = h;
    }
    return b;
  }
  function tap(p, o) {
    if (o?.part) return act(o, world(p));
    const h = what(p, o);
    if (h) act({ id: h.id }, o ? null : world(p));
    else if (ask) {
      ask = false;
      label();
    } else if (ago) today();
  }
  function act(o, at) {
    if (o.part) {
      ask = false;
      label();
      return sh.fresh({ part: o.part });
    }
    if (ago) return today();
    if (ask) {
      ask = false;
      label();
      return;
    }
    tip = at;
    store.toggle(o.id);
  }
  const today = () => {
    ago = 0;
    time.value = time.max;
    build();
  };
  let ti = 0;
  time.addEventListener("input", () => {
    ago = time.max - time.value;
    cancelAnimationFrame(ti);
    ti = requestAnimationFrame(build);
  });
  q(".mp-list").onclick = () => sh.list();
  q(".mp-add").onclick = () => {
    ask = !ask;
    ago = 0;
    if (V.z > 1) glide({ x: 0, y: 0, z: 1 });
    label();
  };
  q(".mp-out").onclick = () => glide({ x: 0, y: 0, z: 1 });
  function glide(to) {
    const a = { ...V };
    const t0 = performance.now();
    const T = reduced() ? 1 : 380;
    const f = (n) => {
      const t = Math.max(0, Math.min(1, (n - t0) / T));
      const e = 1 - (1 - t) ** 3;
      for (const k of "xyz") V[k] = a[k] + (to[k] - a[k]) * e;
      place();
      t < 1 ? requestAnimationFrame(f) : render();
    };
    requestAnimationFrame(f);
  }

  function run(obj, T, done) {
    const t0 = performance.now();
    if (reduced()) {
      done();
      return;
    }
    const f = (n) => {
      const t = Math.max(0, Math.min(1, (n - t0) / T));
      obj.t = 1 - (1 - t) ** 2;
      if (obj.dead) return;
      reveal();
      t < 1 ? requestAnimationFrame(f) : done();
    };
    requestAnimationFrame(f);
  }
  store.on((w) => {
    if (!L || "heart" in w) return;
    if (w.day) {
      ago = 0;
      ask = false;
      seaFlood = null;
    }
    if (flood) {
      flood.dead = true;
      flood = null;
    }
    const h = w.on !== undefined && store.get(w.id);
    const full = store.full;
    if (!full) seaFlood = null;
    if (!h) {
      build();
      crown();
      return;
    }
    ago = 0;
    if (w.on && !h.cad) {
      const r = reg.indexOf(h.part);
      const c = L.spots[r];
      flood = {
        r,
        x: tip?.[0] ?? c[0],
        y: tip?.[1] ?? c[1],
        t: 0,
        was: (store.did(h.id) - 1) / store.times(h.id),
      };
    }
    tip = null;
    const f = flood;
    build();
    if (!w.on) {
      crown();
      return;
    }
    if (store.did(h.id) === 1 && store.log.at(-1) === h.id) route(true);
    if (f)
      run(f, 900, () => {
        if (flood === f) flood = null;
        drawWash();
        finale();
      });
    else finale();
  });
  function finale() {
    if (!store.full || seaFlood) return crown();
    const a = legs.at(-1)?.at(-1) ?? [195, 400];
    seaFlood = { x: a[0], y: a[1], t: 0 };
    paintSea();
    crown();
    const f = seaFlood;
    run(f, 2600, () => {
      f.t = 1;
      drawWash();
    });
  }
  let bow = 0;
  function crown() {
    clearTimeout(bow);
    root.classList.remove("bow");
    if (store.full) bow = setTimeout(() => root.classList.add("bow"), 5200);
    const on = store.full && !!seaFlood;
    root.classList.toggle("whole", on);
    q(".mp-ribbon span").textContent = on ? "All is known" : "";
    if (store.full && !seaFlood && !flood) {
      seaFlood = { x: 195, y: 400, t: 1 };
      drawWash();
      root.classList.add("whole");
      q(".mp-ribbon span").textContent = "All is known";
    }
  }

  function frame() {
    const g = `<path d="M5.5 5.5h${W - 11}v${H - 11}h${-(W - 11)}z" stroke-width="1.6"/><path d="M8.5 8.5h${W - 17}v${H - 17}h${-(W - 17)}z M13.5 13.5h${W - 27}v${H - 27}h${-(W - 27)}z" stroke-width=".7"/>`;
    const n = 24;
    const m = Math.round((24 * H) / W);
    const a = (W - 27) / n;
    const b = (H - 27) / m;
    let bars = "";
    for (let i = 0; i < n; i += 2)
      bars += `M${13.5 + i * a} 11h${a}M${13.5 + (i + 1) * a} ${H - 11}h${a}`;
    for (let i = 0; i < m; i += 2)
      bars += `M11 ${13.5 + i * b}v${b}M${W - 11} ${13.5 + (i + 1) * b}v${b}`;
    q(".mp-frame").setAttribute("viewBox", `0 0 ${W} ${H}`);
    q(".mp-frame").innerHTML = `${g}<path d="${bars}" stroke-width="3"/>`;
  }
  return {
    layout(h, s) {
      S = s;
      if (L?.H !== h) {
        H = h;
        L = survey(H);
        V = { x: 0, y: 0, z: 1 };
        frame();
        build();
        crown();
      } else if (!stale) render();
    },
    show(on) {
      shown = on;
      if (on && stale && L) {
        build();
        crown();
      }
    },
  };
}
