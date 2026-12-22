import {
  BONE,
  LAYERS,
  MUSCLE,
  ORGANS,
  PARTS,
  TIMES,
  cadence,
  dueWord,
  el,
  esc,
  fmt,
  isOrgan,
  nameOf,
  reduced,
  store,
} from "./store.js";
import { sheets } from "./ui.js";

const CX = 1130;
const CY = 1272.5;
const K = "/img/body/";
const ORDER = [
  "thighR",
  "thighL",
  "footR",
  "footL",
  "shinR",
  "shinL",
  "armR",
  "armL",
  "foreR",
  "foreL",
  "handR",
  "handL",
  "belly",
  "chest",
  "head",
];
const AXIS = {
  head: ["crown", "neck", 0.2],
  chest: ["neck", "pelvis", 0.1],
  belly: ["neck", "pelvis", 0.74],
  armR: ["shR", "elR", 0.35],
  foreR: ["elR", "wrR", 0.14],
  handR: ["wrR", "tipR", 0.3],
  armL: ["shL", "elL", 0.35],
  foreL: ["elL", "wrL", 0.14],
  handL: ["wrL", "tipL", 0.3],
  thighR: ["hipR", "knR", 0.34],
  shinR: ["knR", "anR", 0.1],
  footR: ["anR", "toeR", 0.35],
  thighL: ["hipL", "knL", 0.34],
  shinL: ["knL", "anL", 0.1],
  footL: ["anL", "toeL", 0.35],
};
const LEAN = {
  head: 6,
  chest: -5,
  belly: 5,
  armR: -9,
  foreR: 11,
  handR: -14,
  armL: 9,
  foreL: -11,
  handL: 14,
  thighR: 7,
  shinR: -10,
  footR: 14,
  thighL: -7,
  shinL: 10,
  footL: -14,
  heart: 6,
  brain: 5,
  lungs: -5,
  liver: 6,
  stomach: -7,
  kidneys: 4,
  gut: -6,
};
const INNER = ["kidneys", "gut", "liver", "stomach", "brain", "lungs"];
const ARC = 41;
const GRIP = 34;
const SIDE = { brain: 1, lungs: -1, liver: -1, stomach: 1, kidneys: 1, gut: -1 };
const STITCHES = BONE - MUSCLE;

export async function mount(root) {
  const meta = await (await fetch(`${K}meta.json`)).json();
  const J = meta.joints;
  root.innerHTML = `
    <div class="bo-table"></div>
    <div class="bo-shade"><div class="bo-paper"></div></div>
    <img class="bo-gold" src="${K}gold.webp" alt="" draggable="false">
    <img class="bo-ink" src="${K}ink.webp" alt="" draggable="false">
    <svg class="bo-geo" aria-hidden="true"></svg>
    <svg class="bo-empty"></svg>
    <header class="bo-head"><h2>Corpore</h2><p><span></span><span></span></p></header>
    <div class="bo-legend" role="group" aria-label="Show one layer"></div>
    <div class="bo-tools"><button class="bo-new"><img src="${K}scissors.webp" alt="">Add</button><button class="bo-list"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M3 6h2M3 12h2M3 18h2M9 6h12M9 12h12M9 18h12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>List</button></div>
    <div class="bo-more" aria-hidden="true"><div></div></div><i class="bo-roll" aria-hidden="true"></i>
    <canvas class="bo-hand" role="img" aria-label="In corpore sano"></canvas><p class="bo-tally"></p>
    <svg class="bo-lead" aria-hidden="true"></svg>
    <div class="bo-body"></div><div class="bo-caps"></div>
    <img class="bo-quill" src="${K}quill.webp" alt="" draggable="false">
    <div class="bo-pages"></div>
    <div class="bo-choose" hidden></div>`;
  const q = (s) => root.querySelector(s);
  const body = q(".bo-body");
  const geo = q(".bo-geo");
  const empty = q(".bo-empty");
  const caps = q(".bo-caps");
  const choose = q(".bo-choose");
  const ink = q(".bo-ink");
  const pages = q(".bo-pages");
  const legend = q(".bo-legend");
  const lead = q(".bo-lead");
  let k = 0.25;
  let oy = 330;
  let H = 820;
  let S = 1;
  let edge = 588;
  let ext = 0;
  let page = 0;
  let ask = false;
  let only = -1;
  let drag = null;
  const px = (X) => 195 + (X - CX) * k;
  const py = (Y) => oy + (Y - CY) * k;

  const sh = sheets(root, "bo-sheet", {
    specimen: (h) =>
      h.cad
        ? `<span class="bo-spec duo"><img src="${K}${h.part}-ivory.webp" alt=""><img src="${K}${h.part}-gold.webp" alt="" style="opacity:${gilt(store.depth(h.id))}"></span>`
        : `<img class="bo-spec" src="${K}${h.part}-${LAYERS[store.layer(h.id)]}.webp" alt="">`,
    fresh: () => {
      ask = true;
      paint();
    },
    added: (id) => {
      page = 99;
      paint();
    },
  });

  function gilt(d) {
    return Math.min(1, 0.06 + (d / TIMES[1]) * 0.94).toFixed(2);
  }
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const scraps = {};
  function scrap(id) {
    if (scraps[id]) return scraps[id];
    const s = {
      id,
      el: el("button", "bo-scrap"),
      cap: el("button", "bo-cap"),
      key: "",
    };
    scraps[id] = s;
    s.in = el("span", "bo-in");
    s.el.append(s.in);
    body.append(s.el);
    caps.append(s.cap);
    wire(s);
    return s;
  }
  function dress(s, part, layer, depth) {
    const org = isOrgan(part);
    const key = [part, layer, org || layer === 1 ? depth : 0].join();
    if (key === s.key) return;
    s.key = key;
    s.part = part;
    if (org) {
      const o = meta.organs[part];
      s.box = o;
      s.pin = [o.x + o.w / 2, o.y + o.h / 2];
      s.in.style.transformOrigin = "50% 0";
      s.in.innerHTML = `<img src="${K}${part}-ivory.webp" alt="" draggable="false"><img src="${K}${part}-gold.webp" alt="" draggable="false" style="opacity:${gilt(depth)}">`;
      return;
    }
    const p = part === "heart" ? meta.heart : meta.parts[part][LAYERS[layer]];
    const clip = p.poly.map(
      ([u, v]) =>
        `${(((u - p.x) / p.w) * 100).toFixed(2)}% ${(((v - p.y) / p.h) * 100).toFixed(2)}%`,
    );
    s.box = p;
    const a = AXIS[part];
    s.pin = a ? lerp(J[a[0]], J[a[1]], a[2]) : [p.x + p.w / 2, p.y + 30];
    let g = "";
    if (part !== "heart" && layer === 0)
      g = `<circle cx="${s.pin[0] + 5}" cy="${s.pin[1] + 9}" r="15" fill="#1b1206" opacity=".35"/><circle cx="${s.pin[0]}" cy="${s.pin[1]}" r="15" fill="#c79a3c"/><circle cx="${s.pin[0]}" cy="${s.pin[1]}" r="15" fill="none" stroke="#6d4d12" stroke-width="3"/><circle cx="${s.pin[0] - 4}" cy="${s.pin[1] - 5}" r="5" fill="#fff3cf"/>`;
    if (layer === 1) {
      const P = p.poly;
      const L = P.map((a, i) => {
        const b = P[(i + 1) % P.length];
        return Math.hypot(b[0] - a[0], b[1] - a[1]);
      });
      const T = L.reduce((a, b) => a + b, 0);
      const sewn = Math.min(STITCHES, depth - MUSCLE + 1);
      for (let i = 0; i < STITCHES; i++) {
        let d = ((i + 0.5) / STITCHES) * T;
        let j = 0;
        while (d > L[j]) d -= L[j++];
        const a = P[j];
        const b = P[(j + 1) % P.length];
        const [x, y] = lerp(a, b, d / L[j]);
        const nx = (b[1] - a[1]) / L[j];
        const ny = -(b[0] - a[0]) / L[j];
        const w = Math.sin(i * 7.3) * 3;
        g +=
          i < sewn
            ? `<path d="M${x - nx * 20 + ny * w} ${y - ny * 20 - nx * w}L${x + nx * 15} ${y + ny * 15}" stroke="#4d0710" stroke-width="10"/><path d="M${x - nx * 20 + ny * w} ${y - ny * 20 - nx * w}L${x + nx * 15} ${y + ny * 15}" stroke="#d3202f" stroke-width="6"/>`
            : `<circle cx="${x - nx * 13}" cy="${y - ny * 13}" r="3.4" fill="#7d2a24"/>`;
      }
    }
    s.in.innerHTML = `<img src="${K}${part === "heart" ? "heart" : `${part}-${LAYERS[layer]}`}.webp" alt="" draggable="false" style="clip-path:polygon(${clip})"><svg viewBox="${p.x} ${p.y} ${p.w} ${p.h}" aria-hidden="true" stroke-linecap="round" fill="none">${g}</svg>`;
    s.in.style.transformOrigin = `${((s.pin[0] - p.x) / p.w) * 100}% ${((s.pin[1] - p.y) / p.h) * 100}%`;
  }
  const cut = (s, a, b, gap) => {
    const n = s.n;
    const tall = s.box.h >= s.box.w;
    const at = (t, side) => (t <= 0 ? -30 : t >= 1 ? 130 : t * 100 + side * 3.5);
    const l = [];
    for (let i = a; i < b; i++) {
      const u = i / n;
      const v = (i + 1) / n;
      const g = i > a ? gap : 0;
      const h = i < b - 1 ? gap : 0;
      l.push([-30, at(u, 1) + g], [130, at(u, -1) + g], [130, at(v, -1) - h], [-30, at(v, 1) - h]);
    }
    return `polygon(${l.map(([x, y]) => (tall ? `${x}% ${y.toFixed(1)}%` : `${y.toFixed(1)}% ${x}%`)).join()})`;
  };
  function half(s, id, z) {
    const on = s.loose && !s.fly && s.n > 1 && s.c > 0;
    if (!on) {
      s.half?.remove();
      s.half = null;
      return;
    }
    const e = s.el;
    if (!s.half) {
      s.half = el("button", "bo-scrap still");
      s.half.onclick = () => sh.habit(id);
      body.append(s.half);
    }
    s.half.innerHTML = `<span class="bo-in" style="clip-path:${cut(s, 0, s.c, 0)};transform-origin:${s.in.style.transformOrigin}">${s.in.innerHTML}</span>`;
    for (const k of ["left", "top", "width", "height"]) s.half.style[k] = e.style[k];
    s.half.style.zIndex = z;
    s.half.style.transform = css(s.home);
    s.half.tabIndex = ask ? -1 : 0;
    s.half.setAttribute("aria-label", `${store.get(id).name}, done ${s.c} of ${s.n} today. Open`);
  }
  function home(s) {
    const lean =
      s.layer === 0 && !s.org ? LEAN[s.part] * 1.6 * (1 - (Math.max(1, s.depth) - 1) / MUSCLE) : 0;
    const a = (lean * Math.PI) / 180;
    const ox = (s.pin[0] - s.box.x - s.box.w / 2) * k;
    const oy = (s.pin[1] - s.box.y - s.box.h / 2) * k;
    return {
      x: ox - (ox * Math.cos(a) - oy * Math.sin(a)),
      y: oy - (ox * Math.sin(a) + oy * Math.cos(a)),
      r: lean,
      f: 1,
    };
  }
  const css = (t) =>
    `translate(${t.x.toFixed(2)}px,${t.y.toFixed(2)}px) rotate(${t.r.toFixed(2)}deg) scale(${t.f.toFixed(3)})`;

  function layout(h, s, e) {
    H = h;
    S = s;
    ext = e;
    const tray = h > 760 ? 232 : 196;
    edge = H - tray;
    k = Math.min(0.238, (edge - 50 - 44) / 1930);
    oy = 46 + meta.circle[2] * k;
    root.style.setProperty("--edge", `${edge}px`);
    const m = meta.ink;
    ink.style.cssText = `left:${px(m.x)}px;top:${py(m.y)}px;width:${m.w * k}px;height:${m.h * k}px`;
    const gr = meta.circle[2] * k;
    q(".bo-gold").style.cssText =
      `left:${px(CX) - gr}px;top:${py(CY) - gr}px;width:${gr * 2}px;height:${gr * 2}px;--hx:${50 + (1172 - CX) / 9.63 / 2}%;--hy:${50 + (1050 - CY) / 9.63 / 2}%`;
    fit();
    const ty = py(1520);
    legend.style.top = `${ty}px`;
    q(".bo-tools").style.top = `${ty}px`;
    paint(false);
  }

  function drawGeo() {
    const [a, b, c, d] = meta.square;
    const y = edge - 41;
    const x0 = Math.max(18, px(a));
    const x1 = Math.min(372, px(c));
    const w = (x1 - x0) / 7;
    const most = Math.max(7, store.all.length);
    let g = `<circle cx="${px(CX)}" cy="${py(CY)}" r="${meta.circle[2] * k}"/><rect x="${px(a)}" y="${py(b)}" width="${(c - a) * k}" height="${(d - b) * k}"/><path d="M${x0} ${y + 14}H${x1}"/>`;
    let t = "";
    for (let i = 0; i <= 7; i++) g += `<path d="M${x0 + i * w} ${y + 4}v13"/>`;
    for (let i = 0; i < 7; i++) {
      const n = store.count(6 - i);
      const now = i === 6 ? "now" : "";
      for (let j = 0; j < n; j++)
        g += `<path class="${now}" d="M${x0 + i * w + ((j + 1) * w) / (most + 1)} ${y + 14}v-${i === 6 ? 9 : 7}"/>`;
      t += `<text x="${x0 + (i + 0.5) * w}" y="${y + 29}" class="${now}">${i === 6 ? "today" : fmt.wd1(store.date(6 - i))}</text>`;
    }
    geo.setAttribute("viewBox", `0 0 390 ${H}`);
    geo.innerHTML = g + t;
    empty.setAttribute("viewBox", `0 0 390 ${H}`);
    empty.innerHTML = store.free
      .map((p) => {
        const P = meta.parts[p].skin.poly;
        const x = P.reduce((s, a) => s + a[0], 0) / P.length;
        const y = P.reduce((s, a) => s + a[1], 0) / P.length;
        return `<g role="button" tabindex="0" data-part="${p}" aria-label="Add a habit to the ${PARTS[p].toLowerCase()}"><path d="M${P.map((a) => `${px(a[0]).toFixed(1)} ${py(a[1]).toFixed(1)}`).join("L")}Z"/><path class="plus" d="M${px(x) - 6} ${py(y)}h12M${px(x)} ${py(y) - 6}v12"/></g>`;
      })
      .join("");
  }
  const pick = (e) => {
    const g = e.target.closest("g");
    if (g) {
      ask = false;
      root.classList.remove("ask");
      sh.fresh({ part: g.dataset.part });
    }
  };
  empty.addEventListener("click", pick);
  empty.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      pick(e);
    }
  });

  function sky() {
    const R = meta.circle[2] * k;
    const L = ((2 * ARC * Math.PI) / 180) * R;
    const l = store.rounds
      .filter((h) => !h.today && !store.status(h.id).due)
      .map((h) => ({ id: h.id, s: store.status(h.id).turn * L }))
      .sort((a, b) => a.s - b.s);
    const gap = Math.min(60, L / Math.max(1, l.length - 1));
    const out = {};
    for (let n = 0; n < 60; n++)
      l.forEach((o, i) => {
        const p = l[i - 1];
        if (p && o.s - p.s < gap) {
          const m = (gap - o.s + p.s) / 2;
          o.s += m;
          p.s -= m;
        }
        o.s = Math.max(0, Math.min(L, o.s));
      });
    for (const o of l) {
      const a = (((o.s / L) * 2 - 1) * ARC * Math.PI) / 180;
      out[o.id] = {
        x: px(CX) + Math.sin(a) * R,
        y: py(CY) - Math.cos(a) * R,
        r: ((a * 180) / Math.PI) * 0.35,
      };
    }
    return out;
  }
  const soon = (u) => (u < 7 ? fmt.wd3(store.date(-u)) : fmt.short(store.date(-u)));
  let notes = [];
  function tell() {
    lead.innerHTML = "";
    if (ask) return;
    const GAP = 30;
    for (const side of [-1, 1]) {
      const l = notes.filter((n) => n.side === side).sort((a, b) => a.y - b.y);
      if (!l.length) continue;
      const at = (n) => n.y - (n.s.part === "brain" ? 24 : 0);
      l.forEach((n, i) => {
        n.Y = i ? Math.max(l[i - 1].Y + GAP, at(n)) : at(n);
      });
      const slack = (l.at(-1).Y - at(l.at(-1))) / 2;
      const X = 195 + side * 74;
      for (const n of l) n.Y -= slack;
      for (const { s, h, x, y, Y } of l) {
        const u = store.status(h.id).until;
        s.cap.hidden = false;
        s.cap.classList.add("back");
        s.cap.style.cssText = `left:${side < 0 ? X - 92 : X}px;width:92px;top:${Y - 15}px;text-align:${side < 0 ? "right" : "left"}`;
        s.cap.innerHTML = `${esc(h.name)}<small>back ${u === 1 ? "tomorrow" : soon(u)}</small>`;
        lead.insertAdjacentHTML(
          "beforeend",
          `<path d="M${X - side * 4} ${Y}L${x} ${y}"/><circle cx="${x}" cy="${y}" r="2"/>`,
        );
      }
    }
  }
  function paint(animate = true) {
    drawGeo();
    const heart = store.heart;
    for (const id in scraps)
      if (id !== "heart" && !store.get(id)) {
        scraps[id].el.remove();
        scraps[id].cap.remove();
        scraps[id].half?.remove();
        delete scraps[id];
      }
    notes = [];
    const up = sky();
    const loose = store.todo.sort((a, b) => !!b.cad - !!a.cad).map((h) => h.id);
    if (store.full && !heart) loose.push("heart");
    const span = 378 + 2 * Math.min(ext, 330);
    const per = 2 * Math.floor(span / 75.6);
    const nPages = Math.max(1, Math.ceil(loose.length / per));
    page = Math.max(0, Math.min(page, nPages - 1));
    const here = loose.slice(page * per, page * per + per);
    const n = here.length;
    const rows = n > Math.max(4, Math.floor(span / 95)) ? 2 : 1;
    const cols = Math.ceil(n / rows);
    const T = edge + 8;
    const areaH = H - T - (nPages > 1 ? 20 : 8);
    for (const id of [...store.all.map((h) => h.id), "heart"]) {
      const s = scrap(id);
      const h = store.get(id);
      s.org = !!h?.cad;
      s.layer = h ? store.layer(id) : 3;
      s.depth = h ? store.depth(id) : 0;
      s.n = h ? store.times(id) : 1;
      s.c = h ? store.did(id) : 0;
      dress(s, h ? h.part : "heart", s.layer, s.depth);
      const p = s.box;
      const w = p.w * k;
      const hh = p.h * k;
      const at = loose.indexOf(id);
      const i = here.indexOf(id);
      const away = id === "heart" && !store.full;
      const e = s.el;
      const was = s.loose;
      const fly = up[id];
      s.loose = at >= 0 || !!fly;
      s.fly = !!fly;
      e.style.left = `${px(p.x)}px`;
      e.style.top = `${py(p.y)}px`;
      e.style.width = `${w}px`;
      e.style.height = `${hh}px`;
      e.classList.toggle("still", !animate);
      e.classList.toggle("loose", at >= 0);
      e.classList.toggle("fly", !!fly);
      e.classList.toggle("gone", away);
      e.classList.toggle("flat", s.layer === 2 && !s.org);
      e.classList.toggle("org", s.org);
      e.classList.toggle(
        "dim",
        only >= 0 && !s.loose && (s.org ? only !== 3 : s.layer !== only) && id !== "heart",
      );
      e.style.zIndex = fly
        ? 23
        : s.loose
          ? 30 + at
          : id === "heart"
            ? 22
            : s.org
              ? 16 + INNER.indexOf(s.part)
              : 1 + ORDER.indexOf(s.part);
      s.home = home(s);
      const from = `${(s.c / s.n) * 100}%`;
      e.style.setProperty("--hit", p.h >= p.w ? `${from} 0 0` : `0 0 0 ${from}`);
      s.in.style.clipPath = at >= 0 && s.n > 1 ? cut(s, s.c, s.n, 2.4) : "";
      half(s, id, 1 + ORDER.indexOf(s.part));
      s.cap.classList.toggle("sky", !!fly);
      s.cap.classList.remove("back");
      s.cap.style.opacity = "";
      if (fly) {
        const u = store.status(id).until;
        const far = Math.min(1, Math.max(0, (u - 1) / 9));
        s.at = {
          x: fly.x - px(p.x) - w / 2,
          y: fly.y - py(p.y) - hh / 2,
          r: fly.r,
          f: (GRIP * (1 - 0.2 * far)) / Math.max(w, hh),
        };
        e.style.transform = css(s.at);
        s.cap.hidden = false;
        s.cap.style.cssText = `left:${Math.max(3, Math.min(315, fly.x - 36))}px;width:72px;top:${fly.y + 17}px`;
        s.cap.innerHTML = `${esc(h.name)}<small>${u === 1 ? "tomorrow" : `due ${soon(u)}`}</small>`;
        e.style.opacity = ask ? "" : 1 - 0.5 * far;
        s.cap.style.opacity = ask ? "" : 1 - 0.22 * far;
      } else if (at >= 0) {
        e.style.opacity = "";
        const c = i >= 0 ? i : 0;
        const r = Math.floor(c / cols);
        const inRow = r === rows - 1 ? n - cols * (rows - 1) : cols;
        const cw = Math.min(span / inRow, Math.max(130, 378 / inRow));
        const ch = areaH / rows;
        const cx =
          i >= 0
            ? 195 + cw * ((c % cols) + 0.5 - inRow / 2)
            : at < page * per
              ? -160 - ext
              : 550 + ext;
        const cy = T + ch * r + (ch - 22) / 2;
        const turn =
          hh > w * 1.4 && rows === 2 && !s.org ? (LEAN[s.part] > 0 ? 62 : -62) : LEAN[s.part];
        const a = (turn * Math.PI) / 180;
        const bw = Math.abs(w * Math.cos(a)) + Math.abs(hh * Math.sin(a));
        const bh = Math.abs(w * Math.sin(a)) + Math.abs(hh * Math.cos(a));
        const f = Math.min((cw - 14) / bw, (ch - 30) / bh, s.org ? 1.7 : 1.42);
        const m = (s.c / s.n / 2) * (hh >= w ? hh : w) * f;
        const [mx, my] =
          hh >= w ? [-Math.sin(a) * m, Math.cos(a) * m] : [Math.cos(a) * m, Math.sin(a) * m];
        s.at = { x: cx - px(p.x) - w / 2 - mx, y: cy - py(p.y) - hh / 2 - my, r: turn, f };
        e.style.transform = css(s.at);
        const late = h ? store.status(id).late : 0;
        s.cap.hidden = i < 0;
        s.cap.style.cssText = `left:${cx - cw / 2}px;width:${cw}px;top:${T + ch * (r + 1) - (late || s.n > 1 ? 35 : 28)}px`;
        s.cap.innerHTML = h
          ? esc(h.name) +
            (late
              ? `<small>${fmt.days(late)} late</small>`
              : s.n > 1
                ? `<small class="more">${s.c ? (s.n - s.c > 1 ? `${s.n - s.c} more` : "once more") : s.n === 2 ? "twice" : `${s.n} times`}</small>`
                : "")
          : "The heart";
      } else {
        e.style.opacity = "";
        s.at = s.home;
        e.style.transform = away ? `translate(0,${H}px)` : css(s.home);
        s.cap.hidden = true;
        if (s.org) {
          const side = SIDE[s.part];
          notes.push({
            s,
            h,
            side,
            x: px(p.x + p.w * (0.5 + side * 0.22)),
            y: py(p.y + p.h * 0.5),
          });
        }
        if (was && animate && !reduced()) {
          const a = s.layer === 0 && !s.org ? LEAN[s.part] : 0;
          s.in.animate(
            a
              ? [
                  { rotate: `${a * 1.6}deg` },
                  { rotate: `${-a * 0.9}deg` },
                  { rotate: `${a * 0.45}deg` },
                  { rotate: `${-a * 0.2}deg` },
                  { rotate: "0deg" },
                ]
              : [{ scale: 1.12 }, { scale: 0.97 }, { scale: 1 }],
            { duration: a ? 1150 : 260, delay: 260, easing: "ease-in-out" },
          );
        }
      }
      const nm = h ? h.name : "the heart";
      e.setAttribute(
        "aria-label",
        fly
          ? `${nm}, due ${dueWord(id)}. Open`
          : s.loose
            ? `Place ${nm}${s.n > 1 ? `, ${s.c} of ${s.n} done` : ""}`
            : `${nm}, done today. Open`,
      );
      e.tabIndex = away || (at >= 0 && i < 0) || ask ? -1 : 0;
    }
    tell();
    const d = store.date();
    const sp = root.querySelectorAll(".bo-head span");
    sp[0].textContent = fmt.week(d);
    sp[1].textContent = fmt.long(d);
    const counts = [0, 0, 0, store.rounds.length];
    for (const h of store.daily) counts[store.layer(h.id)]++;
    legend.innerHTML = ["Skin", "Muscle", "Bone", "Organs"]
      .map(
        (t, i) =>
          `<button data-i="${i}" aria-pressed="${only === i}"><i class="k${i}"></i>${t} ${counts[i]}</button>`,
      )
      .join("");
    for (const b of legend.children)
      b.onclick = () => {
        only = only === +b.dataset.i ? -1 : +b.dataset.i;
        paint();
      };
    pages.innerHTML =
      nPages > 1 && !ask
        ? Array.from(
            { length: nPages },
            (_, i) =>
              `<button aria-label="Table, part ${i + 1}" aria-current="${i === page}"></button>`,
          ).join("")
        : "";
    for (const [i, b] of [...pages.children].entries())
      b.onclick = () => {
        page = i;
        paint();
      };
    root.classList.toggle("ask", ask);
    choose.hidden = !ask;
    if (ask) {
      const o = store.freeOrgans;
      choose.innerHTML = `<p>${store.free.length ? "<b>Every day?</b> Pick a part of him." : "Every part of him is taken."}<br>${o.length ? "<b>Less often?</b> Pick an organ." : "Every organ is taken."}</p><div>${o.map((p) => `<button data-part="${p}"><img src="${K}${p}-ivory.webp" alt="">${ORGANS[p]}</button>`).join("")}</div>`;
      for (const b of choose.querySelectorAll("button"))
        b.onclick = () => {
          ask = false;
          paint();
          sh.fresh({ part: b.dataset.part });
        };
    }
    q(".bo-new").disabled = !store.free.length && !store.freeOrgans.length;
    q(".bo-new").setAttribute("aria-pressed", ask);
    finish(heart, animate);
  }
  q(".bo-new").onclick = () => {
    ask = !ask;
    paint();
  };
  q(".bo-list").onclick = () => {
    ask = false;
    paint();
    sh.list();
  };

  let whole = false;
  let writing = 0;
  let wait = 0;
  const hand = q(".bo-hand");
  const quill = q(".bo-quill");
  const tally = q(".bo-tally");
  const nth = (n) =>
    n + (n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th"));
  const motto = await (await fetch(`${K}motto.json`)).json();
  const [ANG, NIB, THIN] = motto.nib;
  const dry = Object.assign(new Image(), { src: `${K}motto.webp` });
  const lines = Object.assign(new Image(), { src: `${K}motto-lines.webp` });
  const lift = [];
  {
    let T0 = 0;
    motto.s.forEach((f, i) => {
      const p = [];
      for (let j = 0; j < f.length; j += 4)
        p.push([f[j], f[j + 1], f[j + 2], ((ANG + f[j + 3]) * Math.PI) / 180]);
      let len = 0;
      for (let j = 1; j < p.length; j++)
        len += Math.hypot(p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1]);
      T0 += i ? 70 : 0;
      const d = 50 + len / (len > 400 ? 1.15 : 0.92);
      lift.push({ p, t: T0, d });
      T0 += d;
    });
    const q3 = 6500 / T0;
    for (const l of lift) {
      l.t *= q3;
      l.d *= q3;
    }
  }
  function fit() {
    const s = Math.min(378 / motto.w, (H - edge - 40) / motto.h);
    const top = edge + Math.max(4, (H - edge - 34 - motto.h * s) / 2);
    hand.style.cssText = `left:${195 - (motto.w * s) / 2}px;top:${top}px;width:${motto.w * s}px;height:${motto.h * s}px`;
    return s;
  }
  function finish(on, slow) {
    const s = fit();
    if (on === whole) return;
    whole = on;
    root.classList.toggle("whole", on);
    root.classList.remove("told");
    cancelAnimationFrame(writing);
    clearTimeout(wait);
    quill.classList.remove("in");
    if (!on) return;
    tally.textContent = `Your ${nth(store.whole)} whole day`;
    const r = Math.min(3, (devicePixelRatio || 1) * S) * s;
    const g = hand.getContext("2d");
    const mask = document.createElement("canvas");
    const m = mask.getContext("2d");
    hand.width = mask.width = motto.w * r;
    hand.height = mask.height = motto.h * r;
    m.scale(r, r);
    m.lineJoin = "round";
    m.lineWidth = THIN + 3.4;
    const under = document.createElement("canvas");
    const b = under.getContext("2d");
    under.width = hand.width;
    under.height = hand.height;
    const all = () => {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      g.globalCompositeOperation = "source-over";
      g.clearRect(0, 0, hand.width, hand.height);
      g.drawImage(lines, 0, 0, hand.width, hand.height);
      g.drawImage(dry, 0, 0, hand.width, hand.height);
      root.classList.add("told");
    };
    const ready = Promise.allSettled([dry.decode(), lines.decode()]);
    if (!slow || reduced()) {
      ready.then(() => whole && all());
      return;
    }
    const quad = (c, a, b, x) => {
      const e = (NIB * a[2] + x) / 2;
      const f = (NIB * b[2] + x) / 2;
      const ax = Math.cos(a[3]) * e;
      const ay = -Math.sin(a[3]) * e;
      const bx = Math.cos(b[3]) * f;
      const by = -Math.sin(b[3]) * f;
      c.beginPath();
      c.moveTo(a[0] - ax, a[1] - ay);
      c.lineTo(a[0] + ax, a[1] + ay);
      c.lineTo(b[0] + bx, b[1] + by);
      c.lineTo(b[0] - bx, b[1] - by);
      c.closePath();
    };
    let start = 0;
    let k = 0;
    let i = 1;
    const wet = [];
    const ox = Number.parseFloat(hand.style.left);
    const oy2 = Number.parseFloat(hand.style.top);
    const step = (now) => {
      start ||= now;
      const t = now - start;
      while (k < lift.length && t >= lift[k].t) {
        const { p, t: t1, d } = lift[k];
        const u = Math.min(1, (t - t1) / d);
        const e = u * u * (3 - 2 * u) * 0.55 + u * 0.45;
        const to = Math.floor(e * (p.length - 1));
        for (; i <= to; i++) {
          quad(m, p[i - 1], p[i], 2.4);
          m.fill();
          m.stroke();
          wet.push([p[i - 1], p[i], now]);
        }
        if (u < 1) break;
        k++;
        i = 1;
      }
      while (wet.length && now - wet[0][2] > 1100) wet.shift();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = "source-over";
      g.globalAlpha = 1;
      g.clearRect(0, 0, hand.width, hand.height);
      g.drawImage(mask, 0, 0);
      g.globalCompositeOperation = "source-in";
      g.drawImage(dry, 0, 0, hand.width, hand.height);
      g.globalCompositeOperation = "source-atop";
      g.setTransform(r, 0, 0, r, 0, 0);
      for (const [a, b, w] of wet) {
        const f = 1 - (now - w) / 1100;
        g.globalAlpha = f * 0.8;
        g.fillStyle = "#08060a";
        quad(g, a, b, 3);
        g.fill();
        if (f > 0.35) {
          g.globalAlpha = (f - 0.35) * 0.75;
          g.strokeStyle = "#dfe9ee";
          g.lineWidth = 1.7;
          const o = NIB * 0.2;
          g.beginPath();
          g.moveTo(a[0] - o, a[1] - o * 0.2);
          g.lineTo(b[0] - o, b[1] - o * 0.2);
          g.stroke();
        }
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      g.globalCompositeOperation = "source-over";
      b.clearRect(0, 0, hand.width, hand.height);
      motto.geo.forEach(([x, y, R], j) => {
        const u = Math.max(0, Math.min(1, (t - 200 - j * 420) / 1500));
        const e = u < 0.5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2;
        if (!e) return;
        b.save();
        b.beginPath();
        b.moveTo(x * r, y * r);
        b.arc(x * r, y * r, R * r, -Math.PI / 2, -Math.PI / 2 + e * Math.PI * 2);
        b.closePath();
        b.clip();
        b.drawImage(lines, 0, 0, hand.width, hand.height);
        b.restore();
      });
      g.globalCompositeOperation = "destination-over";
      g.drawImage(under, 0, 0);
      const c = lift[Math.min(k, lift.length - 1)];
      const air = k < lift.length && t < c.t;
      const last = lift[Math.max(0, k - 1)].p.at(-1);
      const q2 =
        k >= lift.length
          ? last
          : air
            ? ((v) => {
                const b = c.p[0];
                const a = k ? last : b;
                return [
                  a[0] + (b[0] - a[0]) * v,
                  a[1] + (b[1] - a[1]) * v - Math.sin(v * Math.PI) * 14,
                ];
              })(k ? 1 - (c.t - t) / (c.t - lift[k - 1].t - lift[k - 1].d) : 1)
            : c.p[Math.min(i, c.p.length - 1)];
      quill.style.transform = `translate(${ox + q2[0] * s}px,${oy2 + q2[1] * s}px) rotate(${24 + (q2[0] / motto.w - 0.5) * 10 - (q2[1] / motto.h) * 6}deg)`;
      if (k >= lift.length) {
        quill.classList.remove("in");
        root.classList.add("told");
      }
      if (k < lift.length || wet.length) writing = requestAnimationFrame(step);
      else all();
    };
    wait = setTimeout(() => {
      const f = lift[0].p[0];
      quill.style.transform = `translate(${ox + f[0] * s}px,${oy2 + f[1] * s}px) rotate(24deg)`;
      quill.classList.add("in");
      wait = setTimeout(
        () =>
          ready.then(() => {
            if (whole) writing = requestAnimationFrame(step);
          }),
        330,
      );
    }, 950);
  }

  const place = (id, on) => {
    if (id === "heart") store.crown(on);
    else store.toggle(id, on);
  };
  function wire(s) {
    const e = s.el;
    const id = s.id;
    s.cap.onclick = () => (id === "heart" ? place(id, true) : sh.habit(id));
    e.addEventListener("click", () => {
      if (s.moved) {
        s.moved = false;
        return;
      }
      s.loose && !s.fly ? place(id, true) : id === "heart" ? place(id, false) : sh.habit(id);
    });
    e.addEventListener("pointerdown", (ev) => {
      if (ev.button) return;
      drag = { s, x: ev.clientX, y: ev.clientY, from: { ...s.at }, loose: s.loose };
      s.moved = false;
      try {
        e.setPointerCapture(ev.pointerId);
      } catch {}
    });
    e.addEventListener("pointermove", (ev) => {
      if (drag?.s !== s) return;
      const dx = (ev.clientX - drag.x) / S;
      const dy = (ev.clientY - drag.y) / S;
      if (!s.moved) {
        if (Math.hypot(dx, dy) < 5) return;
        s.moved = true;
        e.classList.add("held");
        e.style.zIndex = 60;
        e.style.opacity = "";
        if (s.org && !drag.loose) {
          s.cap.hidden = true;
          lead.innerHTML = "";
        }
        ghost(s);
      }
      const x = drag.from.x + dx;
      const y = drag.from.y + dy;
      const far = Math.hypot(x - s.home.x, y - s.home.y);
      const t = Math.max(0, Math.min(1, 1 - (far - 40) / 170));
      drag.snap = far < (drag.loose ? 44 : 26);
      e.classList.toggle("snap", drag.snap);
      q(".bo-ghost")?.classList.toggle("near", drag.snap);
      const f = drag.loose ? drag.from.f + (1.06 - drag.from.f) * t : 1.06;
      const r = drag.from.r + (s.home.r - drag.from.r) * t;
      e.style.transform = css(drag.snap ? s.home : { x, y, r, f });
    });
    const up = () => {
      if (drag?.s !== s) return;
      const d = drag;
      drag = null;
      e.classList.remove("held", "snap");
      q(".bo-ghost")?.remove();
      if (!s.moved) return;
      setTimeout(() => {
        s.moved = false;
      }, 0);
      if (d.snap !== d.loose) paint();
      else place(id, d.loose);
    };
    e.addEventListener("pointerup", up);
    e.addEventListener("pointercancel", up);
  }
  function ghost(s) {
    q(".bo-ghost")?.remove();
    const g = document.createElementNS("http://www.w3.org/2000/svg", "path");
    g.setAttribute("class", "bo-ghost");
    const b = s.box;
    const P = b.poly ?? [
      [b.x, b.y + b.h * 0.5],
      [b.x + b.w * 0.2, b.y + b.h * 0.1],
      [b.x + b.w * 0.5, b.y],
      [b.x + b.w * 0.8, b.y + b.h * 0.1],
      [b.x + b.w, b.y + b.h * 0.5],
      [b.x + b.w * 0.8, b.y + b.h * 0.9],
      [b.x + b.w * 0.5, b.y + b.h],
      [b.x + b.w * 0.2, b.y + b.h * 0.9],
    ];
    g.setAttribute(
      "d",
      `M${P.map((a) => `${px(a[0]).toFixed(1)} ${py(a[1]).toFixed(1)}`).join("L")}Z`,
    );
    geo.append(g);
  }
  const table = q(".bo-table");
  let sw = null;
  table.addEventListener("pointerdown", (e) => {
    sw = e.clientX;
  });
  table.addEventListener("pointerup", (e) => {
    if (sw != null && Math.abs(e.clientX - sw) > 40) {
      page += e.clientX < sw ? 1 : -1;
      paint();
    }
    sw = null;
    if (ask) {
      ask = false;
      paint();
    }
  });

  store.on((w) => {
    if (w.day) page = 0;
    paint(!w.sync);
  });
  return { layout, show() {} };
}
