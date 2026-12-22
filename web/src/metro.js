import { corner, network } from "./network.js";
import { LAYERS, el, esc, fmt, reduced, store } from "./store.js";
import { X, sheets } from "./ui.js";

const INK = { a: "#ff3b1f", b: "#1f6bff", c: "#ffc21a", d: "#00a86b", x: "#fff" };
const NS = "http://www.w3.org/2000/svg";
const W = 16;
const num = (L) => (L.id === "x" ? "+" : store.lines.findIndex((l) => l.id === L.id) + 1);
const heft = (id) => {
  const d = store.depth(id);
  const [a, b] = store.marks(id);
  const p = d < a ? (d / a) * 0.4 : d < b ? 0.4 + ((d - a) / (b - a)) * 0.6 : 1;
  return Math.round(300 + 600 * p);
};
const pen = document.createElement("canvas").getContext("2d");
const wide = (t, size, weight) => {
  pen.font = `${weight} ${size}px "Inter Tight","Helvetica Neue",Arial,sans-serif`;
  return pen.measureText(t).width * 0.985;
};
const fit = (t, weight, room, max, min) =>
  Math.max(min, Math.min(max, (max * room) / wide(t, max, weight)));
const ARROW =
  '<svg viewBox="0 0 40 28" width="40" height="28" aria-hidden="true"><path d="M2 14h34M24 2l12 12-12 12" fill="none" stroke="currentColor" stroke-width="5"/></svg>';

export async function mount(root) {
  root.innerHTML = `
    <div class="me-map">
      <header class="me-head"><h2>Linea</h2><p></p><button class="me-list">List</button><button class="me-add">Add</button></header>
      <svg class="me-net me-bw" aria-hidden="true"></svg><div class="me-heads"></div><div class="me-labels"></div><div class="me-time"></div>
    </div>
    <div class="me-rise" aria-hidden="true"></div>
    <svg class="me-net me-ink" aria-hidden="true"><g class="me-col"></g><g class="me-stops"></g><rect class="me-train" x="-15" y="-8" width="30" height="16" rx="8"/></svg>
    <button class="me-sign"><span class="me-top"><i></i><em></em><small></small></span><strong></strong>${ARROW}</button>
    <section class="me-line" hidden></section>
    <section class="me-ride" hidden></section>
    <button class="me-poster" hidden aria-label="Back to the map"></button>`;
  const q = (s) => root.querySelector(s);
  const bw = q(".me-bw");
  const ink = q(".me-col");
  const stops = q(".me-stops");
  const train = q(".me-train");
  const labels = q(".me-labels");
  const heads = q(".me-heads");
  const time = q(".me-time");
  const rise = q(".me-rise");
  const sign = q(".me-sign");
  const lineBox = q(".me-line");
  const rideBox = q(".me-ride");
  const poster = q(".me-poster");
  let H = 820;
  let S = 1;
  let PW = 390;
  let G = {};
  let open = null;
  let run = 0;
  let seen = false;
  let cur = null;
  let ride = null;

  const extra = () => ({
    id: "x",
    name: "Also today",
    stops: store.rounds.filter((h) => store.done(h.id) || store.status(h.id).due).map((h) => h.id),
  });
  const lineBy = (id) => (id === "x" ? extra() : store.lines.find((l) => l.id === id));
  const called = (L, id) =>
    L.id === "x" ? !!store.get(id) && store.done(id) : store.passed(L.id, id);
  const left = (L) => L.stops.filter((id) => !called(L, id));
  const call = (L, id, on = true) =>
    L.id === "x" ? store.toggle(id, on) : store.call(L.id, id, on);
  const tot = () =>
    [...store.lines, extra()].reduce(
      (a, L) => [a[0] + L.stops.length - left(L).length, a[1] + L.stops.length],
      [0, 0],
    );
  const all = () => {
    const [d, n] = tot();
    return n > 0 && d === n;
  };
  const nextLine = () => {
    const c = cur && lineBy(cur);
    return c && left(c).length ? c : [...store.lines, extra()].find((L) => left(L).length);
  };

  const chips = (on) =>
    `<div class="me-chips" role="group" aria-label="On these lines">${store.lines.map((L) => `<button type="button" data-l="${L.id}" aria-pressed="${on.includes(L.id)}"><i>${num(L)}</i>${esc(L.name)}</button>`).join("")}`;
  const names = (l) =>
    l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l.at(-1)}` : (l[0] ?? "");
  const sh = sheets(root, "me-sheet", {
    place: (h) =>
      h.cad
        ? "On the timetable, not every day"
        : h.id
          ? `A stop on ${esc(names(store.linesOf(h.id).map((l) => l.name)))}${["", "", ", twice a day", ", three times a day", ", four times a day"][store.linesOf(h.id).length]}`
          : "A new stop",
    more: (h) => (h.cad ? "" : `${chips(store.linesOf(h.id).map((l) => l.id))}</div>`),
    wireMore: (box, h) => {
      for (const b of box.querySelectorAll(".me-chips button"))
        b.onclick = () => store.board(b.dataset.l, h.id, b.getAttribute("aria-pressed") !== "true");
    },
    fresh: () => fresh(),
    extra: (d) =>
      `${chips(d.cad ? [] : (d.on ?? []))}<button type="button" data-l="o" aria-pressed="${!!d.cad}"><i></i>Not every day</button></div>`,
    wire: (box, d, again) => {
      for (const b of box.querySelectorAll(".me-chips button"))
        b.onclick = () => {
          const o = b.dataset.l === "o";
          const p = o ? store.freeOrgans[0] : store.free[0];
          if (!p) return;
          if (o) {
            d.part = p;
            d.cad ??= { every: 7 };
            d.on = [];
          } else {
            const k = b.dataset.l;
            const on = d.on ?? [];
            if (d.cad) d.part = p;
            d.cad = null;
            d.on = on.includes(k) ? (on.length > 1 ? on.filter((x) => x !== k) : on) : [...on, k];
          }
          again();
        };
    },
  });
  const fresh = (line) => {
    const p = store.free[0];
    const o = store.freeOrgans[0];
    if (p) sh.fresh({ part: p, cad: null, on: [line ?? store.lines[0].id] });
    else if (o) sh.fresh({ part: o, cad: { every: 7 }, on: [] });
  };

  const walk = (d) => {
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d);
    const n = p.getTotalLength();
    const l = [];
    for (let i = 0; i <= n; i++) {
      const a = p.getPointAtLength(i);
      l.push([a.x, a.y]);
    }
    const z = p.getPointAtLength(n);
    l.push([z.x, z.y]);
    return l;
  };
  const poly = (l) => `M${l.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("L")}`;
  const near = (w, y) => {
    const k = w.findIndex((p) => p[1] >= y - 0.01);
    return k < 0 ? w.length - 1 : k;
  };
  const SIGN = () => (H > 740 ? 136 : H < 690 ? 104 : 118);
  const board = () => {
    const out = [[], [], []];
    for (const h of store.rounds) {
      const t = store.status(h.id);
      out[store.done(h.id) || t.due ? 0 : t.until === 1 ? 1 : 2].push([h, t]);
    }
    out[2].sort((a, b) => a[1].until - b[1].until);
    return out;
  };
  const near7 = (t) =>
    t.until < 7 ? fmt.wd3(store.date(-t.until)) : fmt.short(store.date(-t.until));
  function plan() {
    const tight = H < 690;
    const signH = SIGN();
    const rows = Math.max(1, ...board().map((l) => l.length));
    const tt = store.rounds.length ? 34 + rows * 25 + (tight ? 4 : 12) : 0;
    const top = tight ? 114 : 138;
    const bot = H - signH - tt - (tight ? 20 : 30);
    root.style.setProperty("--sign", `${signH}px`);
    root.classList.toggle("tight", tight);
    root.classList.toggle("close", store.lines.length > 3);
    const net = network(store.lines, {
      top,
      bot,
      x: 28,
      gap: tight ? ({ 4: 86 }[store.lines.length] ?? 104) : undefined,
    });
    G = { top, bot, signH, tt, line: {}, g: net.g, net };
    store.lines.forEach((L, i) => {
      const n = net.lines[i];
      const d = corner(n.pts, 20);
      const w = walk(d);
      G.line[L.id] = { ...n, d, w, names: [], s: L.stops.map((id) => near(w, n.y[id])) };
    });
  }
  const track = (id, d) => {
    const p = (w, c, x = "") => `<path d="${d}" stroke="${c}" stroke-width="${w}" ${x}/>`;
    return (
      p(W + 7, "#fff") +
      p(W, "#000") +
      ({ b: p(W - 7, "#fff"), c: p(W - 6, "#fff", 'stroke-dasharray="15 15"'), d: p(3, "#fff") }[
        id
      ] ?? "")
    );
  };

  function paint() {
    plan();
    const box = `0 0 390 ${H}`;
    for (const s of [bw, q(".me-ink")]) s.setAttribute("viewBox", box);
    const d = store.date();
    q(".me-head p").innerHTML = `${fmt.week(d)}<br>${fmt.long(d)}`;
    let a = "";
    let c = "";
    let m = "";
    let h = "";
    let t = "";
    for (const L of store.lines) {
      const g = G.line[L.id];
      const n = left(L).length;
      a += track(L.id, g.d);
      L.stops.forEach((id, i) => {
        if (called(L, id))
          c += `<path d="${poly(g.w.slice(i ? Math.max(0, g.s[i - 1] - 1) : 0, g.s[i] + 2))}" stroke="${INK[L.id]}" data-seg="${L.id}:${id}"/>`;
      });
      t += `<button class="me-bul" data-line="${L.id}" style="left:${g.pts[0][0] - 8}px;top:${G.top - 54}px;width:${Math.min(G.g, 390 - g.pts[0][0]) - 4}px" aria-label="${esc(L.name)} line, ${n ? `${n} to go. Ride it` : "all done. Open it"}"><i>${num(L)}</i><span><b>${esc(L.name)}</b><small>${!L.stops.length ? "no stops" : n ? `${n} ${store.lines.length > 3 ? "left" : "to go"}` : "done"}</small></span></button>`;
    }
    const met = new Set();
    for (const L of store.lines)
      L.stops.forEach((id, i) => {
        const g = G.line[L.id];
        const [x, y] = g.w[g.s[i]];
        const o = store.get(id);
        const mate = g.meet[id];
        const ls = mate ? store.lines.filter((l) => G.line[l.id].meet[id]) : [L];
        if (mate) {
          if (met.has(id)) return;
          met.add(id);
        }
        const on = ls.map((l) => called(l, id));
        const full = on.every(Boolean);
        if (mate)
          m += `<circle cx="${x}" cy="${y}" r="13.5" fill="#fff" stroke="#000" stroke-width="5"/>${ls.map((l, k) => (on[k] ? `<path d="M${x} ${y - 7.5}A7.5 7.5 0 0 ${ls[0] === l ? 0 : 1} ${x} ${y + 7.5}Z" fill="${INK[l.id]}"/>` : "")).join("")}`;
        else
          m += on[0]
            ? `<circle cx="${x}" cy="${y}" r="4.2" fill="#fff"/>`
            : `<circle cx="${x}" cy="${y}" r="9.5" fill="#fff" stroke="#000" stroke-width="4"/>`;
        const w = heft(id);
        const try1 = (dy) => {
          let lx = x + (mate ? (dy ? 16 : 28) : dy ? 15 : 20);
          let end = 386;
          for (const l of ls)
            for (const p of G.line[l.id].w)
              if (Math.abs(p[1] - y - dy) < 10 && Math.abs(p[1] - y) < 40)
                lx = Math.max(lx, p[0] + 16);
          for (const l of store.lines)
            if (!ls.includes(l))
              for (const p of G.line[l.id].w)
                if (Math.abs(p[1] - y - dy) < 12 && p[0] > lx - 6) end = Math.min(end, p[0] - 13);
          return { dy, lx, end, fs: fit(o.name, w, end - lx - 2, 19, 12.5) };
        };
        let at = try1(0);
        if (at.fs < 16)
          for (const dy of y + 26 > G.bot ? [-15] : [-15, 15]) {
            const c = try1(dy);
            if (c.fs > at.fs + 1.5) at = c;
          }
        const { lx, dy, end, fs } = at;
        G.line[L.id].names.push(y + dy);
        h += `<button class="me-stop" data-id="${id}" ${mate ? "" : `data-l="${L.id}"`} aria-pressed="${full}" aria-label="${esc(o.name)}, ${ls.map((l, k) => `${l.name}: ${on[k] ? "done" : "to do"}`).join(", ")}" style="left:${x - 20}px;top:${y + dy - 20}px;padding-left:${lx - x + 20}px;max-width:${end - x + 20}px;font-size:${fs.toFixed(1)}px;font-weight:${w}"><span>${esc(o.name)}</span></button>`;
      });
    bw.innerHTML = a;
    ink.innerHTML = c;
    stops.innerHTML = m;
    labels.innerHTML = h;
    heads.innerHTML = t;
    const cols = board();
    time.style.cssText = `bottom:${G.signH + (H < 690 ? 4 : 10)}px`;
    time.hidden = !store.rounds.length;
    time.innerHTML = ["Today", "Tomorrow", "Later"]
      .map(
        (n, i) =>
          `<div><h3>${n}</h3>${cols[i].map(([o, s, on = store.done(o.id)]) => `<button data-id="${o.id}" class="${i ? "" : "due"}" aria-pressed="${on}" style="font-weight:${heft(o.id)}">${i ? "" : "<i></i>"}<span>${esc(o.name)}</span>${on || i === 2 ? `<small>${on ? '<b aria-hidden="true">→</b> <span class="sr">done, next </span>' : ""}${near7(s)}</small>` : ""}</button>`).join("") || "<p>–</p>"}</div>`,
      )
      .join("");
    const [dn, n] = tot();
    rise.style.height = `${H - edge((H - G.signH) * (1 - (n ? dn / n : 0)))}px`;
    signs();
    if (open) strip();
    if (ride && !ride.busy) board2();
  }

  const edge = (y) => {
    if (y < 1) return 0;
    const rows = [
      [12, 64],
      [G.top - 58, G.top + 2],
      [H - G.signH - G.tt - 6, H - G.signH - 1],
      ...Object.values(G.line).flatMap((g) => g.names.map((v) => [v - 15, v + 15])),
    ].sort((a, b) => a[0] - b[0]);
    const m = [];
    for (const r of rows) {
      const l = m.at(-1);
      if (l && r[0] <= l[1]) l[1] = Math.max(l[1], r[1]);
      else m.push([...r]);
    }
    const hit = m.find((r) => y > r[0] && y < r[1]);
    return hit ? (y - hit[0] < hit[1] - y ? hit[0] : hit[1]) : y;
  };

  const put = (p, r) => {
    const a = (Math.atan2(r[1] - p[1], r[0] - p[0]) * 180) / Math.PI;
    train.setAttribute(
      "transform",
      `translate(${p[0].toFixed(1)} ${p[1].toFixed(1)}) rotate(${a.toFixed(1)})`,
    );
  };
  function go(line, id) {
    cancelAnimationFrame(run);
    run = 0;
    train.style.opacity = 0;
    const g = G.line[line];
    const L = g && lineBy(line);
    const i = L?.stops.indexOf(id) ?? -1;
    const seg = ink.querySelector(`[data-seg="${line}:${id}"]`);
    if (i < 0 || !seg || reduced()) return;
    const w = g.w.slice(i ? g.s[i - 1] : 0, g.s[i] + 1);
    const n = seg.getTotalLength();
    const T = Math.min(900, 300 + w.length * 2.4);
    const t0 = performance.now();
    if (w.length < 2) return;
    seg.style.strokeDasharray = `${n} ${n}`;
    seg.style.strokeDashoffset = n;
    train.style.opacity = 1;
    const f = (now) => {
      const t = Math.max(0, Math.min(1, (now - t0) / T));
      const e = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
      const k = Math.min(w.length - 2, Math.floor(e * (w.length - 1)));
      put(w[k], w[k + 1]);
      seg.style.strokeDashoffset = n * (1 - e);
      if (t < 1) run = requestAnimationFrame(f);
      else {
        run = 0;
        train.style.opacity = 0;
      }
    };
    run = requestAnimationFrame(f);
  }

  let flap = 0;
  const show = (txt) => {
    const e = sign.querySelector("strong");
    if (e.dataset.t === txt) return;
    const was = (e.dataset.t ?? "").padEnd(txt.length);
    e.dataset.t = txt;
    clearInterval(flap);
    e.setAttribute("aria-label", txt);
    if (reduced() || !was.trim()) {
      e.textContent = txt;
      return;
    }
    let k = 0;
    const AZ = "abcdefghijklmnopqrstuvwxyz";
    flap = setInterval(() => {
      k++;
      e.textContent = [...txt]
        .map((c, i) =>
          k > i + 4
            ? c
            : k > i
              ? i
                ? AZ[(k * 7 + i * 5) % 26]
                : AZ[(k * 11) % 26].toUpperCase()
              : (was[i] ?? ""),
        )
        .join("");
      if (k > txt.length + 4) {
        clearInterval(flap);
        e.textContent = txt;
      }
    }, 38);
  };
  const disc = (L) => `background:${INK[L.id]};color:${"cx".includes(L.id) ? "#000" : "#fff"}`;
  function signs() {
    const L = nextLine();
    const [i, em, small] = ["i", "em", "small"].map((s) => sign.querySelector(s));
    const st = sign.querySelector("strong");
    sign.classList.toggle("done", !L);
    sign.dataset.line = L?.id ?? "";
    sign.classList.toggle("blank", !tot()[1]);
    if (!tot()[1]) {
      em.textContent = "No stops yet";
      small.textContent = "";
      st.style.fontSize = "";
      show("Add a habit");
      return;
    }
    if (!L) {
      em.textContent = "Every line has run";
      small.textContent = "";
      st.style.fontSize = "";
      show("Terminus");
      return;
    }
    const id = left(L)[0];
    i.textContent = num(L);
    i.style.cssText = disc(L);
    em.textContent = L.name;
    small.textContent = `${L.stops.indexOf(id) + 1} of ${L.stops.length}`;
    st.style.fontSize = `${fit(store.get(id).name, 700, 296, H < 690 ? 44 : 50, 24)}px`;
    show(store.get(id).name);
  }
  sign.onclick = () =>
    !tot()[1] ? fresh() : sign.dataset.line ? board1(sign.dataset.line) : bill();

  const GAP = 176;
  function board1(id, at) {
    const L = lineBy(id);
    if (!L || !L.stops.length) return;
    cur = id;
    ride = { id, at: at ?? left(L)[0] ?? null, skip: new Set(), busy: false };
    board2();
    rideBox.hidden = false;
    rideBox.offsetWidth;
    rideBox.classList.add("in");
    root.classList.add("deep");
    rideBox.querySelector(".rd-do").focus({ preventScroll: true });
  }
  const off = () => {
    if (!ride) return;
    ride = null;
    rideBox.classList.remove("in");
    root.classList.remove("deep");
    setTimeout(
      () => {
        if (!ride) rideBox.hidden = true;
      },
      reduced() ? 0 : 340,
    );
    sign.focus({ preventScroll: true });
  };
  const ahead = (L, from) => {
    const i = L.stops.indexOf(from);
    const l = [...L.stops.slice(i + 1), ...L.stops.slice(0, i + 1)];
    return l.find((id) => !called(L, id) && !ride.skip.has(id)) ?? null;
  };
  function board2() {
    const L = lineBy(ride.id);
    if (!L || !L.stops.length) return off();
    if (ride.at && (!L.stops.includes(ride.at) || called(L, ride.at))) ride.at = ahead(L, ride.at);
    const y0 = Math.round((H - G.signH) * 0.47);
    const n = L.stops.length;
    const k = ride.at ? L.stops.indexOf(ride.at) : n;
    const rest = [...store.lines, extra()].filter((l) => l.id !== L.id && left(l).length)[0];
    const over = !ride.at;
    const miss = left(L).length;
    rideBox.style.cssText = `--c:${INK[L.id]};--t:${"cx".includes(L.id) ? "#000" : "#fff"};--y0:${y0}px;--g:${GAP}px`;
    rideBox.dataset.l = L.id;
    const flood = over && !miss;
    const was = rideBox.classList.contains("flood");
    if (!flood) rideBox.classList.remove("flood");
    rideBox.innerHTML = `<div class="rd-flood"></div><div class="rd-strip" style="transform:translateY(${-k * GAP}px)">
        ${L.stops.map((id, i) => `<i class="rd-seg ${called(L, id) ? "on" : ""}" style="top:${i ? (i - 1) * GAP : -700}px;height:${i ? GAP : 700}px"></i>`).join("")}
        ${L.stops
          .map((id, i) => {
            const h = store.get(id);
            const w = heft(id);
            const o = L.id === "x" ? [] : store.linesOf(id).filter((l) => l.id !== L.id);
            return `<div class="rd-stop ${called(L, id) ? "on" : ""} ${i === k ? "cur" : ""}" style="top:${i * GAP}px"><i></i><b style="font-size:${fit(h.name, w, 268, 78, 30).toFixed(1)}px;font-weight:${w}">${esc(h.name)}</b><p>${esc(h.note) || "&nbsp;"}${o.length ? `<br><u>Also on ${esc(names(o.map((l) => l.name)))}</u>` : ""}</p></div>`;
          })
          .join("")}
        <div class="rd-stop end ${over ? "cur" : ""}" style="top:${n * GAP}px"><b>End of line</b><p>${miss ? `${esc(names(left(L).map((id) => store.get(id).name)))} still to do` : rest ? `${esc(rest.name)} is next, ${left(rest).length} to go` : "Every line has run"}</p></div></div>
      <header><b>${num(L)}</b><span>${esc(L.name)}</span>${L.id === "x" ? "" : '<button class="rd-edit">Edit</button>'}<button class="me-x" aria-label="Back to the map">${X}</button></header>
      <div class="rd-bar"><button class="rd-do">${over ? (miss ? "Go back" : rest ? esc(rest.name) : "Map") : "Done"}</button>${(over && (rest || miss)) || !over ? `<button class="rd-skip">${over ? "Map" : "Skip"}</button>` : ""}</div>
      <div class="sr" role="status">${over ? "End of line" : `${esc(store.get(ride.at).name)}. ${esc(store.get(ride.at).note)}`}</div>`;
    if (flood && !was) {
      rideBox.offsetWidth;
      rideBox.classList.add("flood");
    }
    const d = (s) => rideBox.querySelector(s);
    d(".me-x").onclick = off;
    if (d(".rd-edit"))
      d(".rd-edit").onclick = () => {
        const id = L.id;
        off();
        enter(id);
      };
    d(".rd-do").onclick = () => {
      if (ride.busy) return;
      if (!ride.at) {
        if (miss) {
          ride.skip.clear();
          const to = left(L)[0];
          slide(L, to);
        } else if (rest) swap(rest.id);
        else off();
        return;
      }
      done(L, ride.at);
    };
    if (d(".rd-skip"))
      d(".rd-skip").onclick = () => {
        if (ride.busy) return;
        if (!ride.at) return off();
        ride.skip.add(ride.at);
        slide(L, ahead(L, ride.at));
      };
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, reduced() ? 0 : ms));
  const swap = (id) => {
    rideBox.animate?.([{ transform: "translateX(100%)" }, { transform: "none" }], {
      duration: reduced() ? 0 : 340,
      easing: "cubic-bezier(.3,.9,.25,1)",
    });
    cur = id;
    ride = { id, at: left(lineBy(id))[0] ?? null, skip: new Set(), busy: false };
    board2();
    rideBox.querySelector(".rd-do").focus({ preventScroll: true });
  };
  async function slide(L, to) {
    const r = ride;
    const k = to ? L.stops.indexOf(to) : L.stops.length;
    r.busy = true;
    const els = rideBox.querySelectorAll(".rd-stop");
    els.forEach((e, i) => e.classList.toggle("cur", i === k));
    rideBox.querySelector(".rd-strip").style.transform = `translateY(${-k * GAP}px)`;
    await wait(560);
    if (ride !== r) return;
    r.busy = false;
    r.at = to;
    board2();
    rideBox.querySelector(".rd-do").focus({ preventScroll: true });
  }
  async function done(L, id) {
    const r = ride;
    const k = L.stops.indexOf(id);
    r.busy = true;
    rideBox.querySelectorAll(".rd-stop")[k].classList.add("on");
    rideBox.querySelectorAll(".rd-seg")[k].classList.add("on", "now");
    navigator.vibrate?.(8);
    call(L, id);
    await wait(300);
    if (ride !== r) return;
    if (all()) {
      await wait(500);
      off();
      return;
    }
    slide(lineBy(r.id), ahead(lineBy(r.id), id));
  }

  function strip() {
    const L = store.lines.find((l) => l.id === open);
    if (!L) return shut();
    const wk = Array.from({ length: 7 }, (_, i) => 6 - i);
    const n = L.stops.length;
    const rh = Math.min(66, (H - 262) / Math.max(1, n));
    const can = store.daily.filter((h) => !L.stops.includes(h.id));
    lineBox.dataset.l = L.id;
    lineBox.style.cssText = `--c:${INK[L.id]};--rh:${rh}px`;
    lineBox.innerHTML = `<button class="me-x" aria-label="Back to the map">${X}</button><div class="me-lh"><i>${num(L)}</i><input id="me-name" aria-label="Line name" maxlength="14" autocomplete="off" spellcheck="false" value="${esc(L.name)}"></div>
      <div class="me-days" aria-hidden="true">${wk.map((a) => `<span>${fmt.wd1(store.date(a))}</span>`).join("")}</div>
      <ol>${L.stops
        .map((id) => {
          const h = store.get(id);
          const on = called(L, id);
          return `<li data-id="${id}" class="${on ? "on" : ""}"><button class="me-tick" aria-pressed="${on}" aria-label="${esc(h.name)}, done on this line"></button><button class="me-nm" style="font-weight:${heft(id)}">${esc(h.name)}<small>${fmt.days(store.depth(id))}, ${LAYERS[store.layer(id)]}</small></button><span class="me-wk" role="img" aria-label="${wk.filter((a) => store.done(id, a)).length} of the last 7 days">${wk.map((a) => `<b class="${store.done(id, a) ? "y" : ""}"></b>`).join("")}</span><button class="me-grip" aria-label="Move ${esc(h.name)}. Use the arrow keys">${"<i></i>".repeat(2)}</button></li>`;
        })
        .join("")}</ol>
      ${lineBox.dataset.add ? `<div class="me-pick"><h3>Add a stop</h3>${can.map((h) => `<button data-id="${h.id}" style="font-weight:${heft(h.id)}">${esc(h.name)}</button>`).join("")}${store.free.length || store.freeOrgans.length ? '<button class="me-fresh">New habit</button>' : ""}</div>` : `<div class="me-acts"><button class="me-more">Add a stop</button>${n || store.lines.length < 2 ? "" : '<button class="me-drop">Close this line</button>'}${store.lines.length < 4 ? '<button class="me-new">New line</button>' : ""}</div>`}`;
    const b = (s) => lineBox.querySelector(s);
    const on = (s, f) => {
      const e = b(s);
      if (e) e.onclick = f;
    };
    on(".me-x", shut);
    b("#me-name").onchange = (e) => store.rename(L.id, e.target.value);
    b("#me-name").onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === "Enter") e.target.blur();
    };
    on(".me-more", () => {
      lineBox.dataset.add = "1";
      strip();
      lineBox.scrollTop = 1e4;
      b(".me-pick button")?.focus({ preventScroll: true });
    });
    on(".me-drop", () => {
      const x = L.id;
      shut();
      store.dropLine(x);
    });
    on(".me-new", () => {
      open = store.addLine();
      paint();
      lineBox.querySelector("#me-name").select();
    });
    on(".me-fresh", () => {
      delete lineBox.dataset.add;
      strip();
      fresh(L.id);
    });
    for (const p of lineBox.querySelectorAll(".me-pick [data-id]"))
      p.onclick = () => {
        delete lineBox.dataset.add;
        store.board(L.id, p.dataset.id, true);
      };
    const rows = [...lineBox.querySelectorAll("li")];
    rows.forEach((r, i) => {
      const id = r.dataset.id;
      r.querySelector(".me-tick").onclick = () => store.call(L.id, id, !called(L, id));
      r.querySelector(".me-nm").onclick = () => sh.habit(id);
      const g = r.querySelector(".me-grip");
      let y0 = null;
      let k = i;
      g.onkeydown = (e) => {
        const d = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
        if (!d) return;
        e.preventDefault();
        store.order(L.id, id, i + d);
        lineBox.querySelector(`[data-id="${id}"] .me-grip`)?.focus();
      };
      g.onpointerdown = (e) => {
        y0 = e.clientY;
        k = i;
        g.setPointerCapture(e.pointerId);
        r.classList.add("held");
      };
      g.onpointermove = (e) => {
        if (y0 == null) return;
        const dy = (e.clientY - y0) / S;
        k = Math.max(0, Math.min(n - 1, i + Math.round(dy / rh)));
        const home = (k - i) * rh;
        const pull = Math.abs(dy - home) < rh * 0.22 ? home : dy;
        r.style.transform = `translateY(${pull}px)`;
        rows.forEach((o, j) => {
          if (o !== r)
            o.style.transform = `translateY(${j > i && j <= k ? -rh : j < i && j >= k ? rh : 0}px)`;
        });
      };
      g.onpointerup = g.onpointercancel = () => {
        if (y0 == null) return;
        y0 = null;
        r.classList.remove("held");
        if (k !== i) store.order(L.id, id, k);
        else r.style.transform = "";
      };
    });
  }
  const enter = (id) => {
    open = id;
    delete lineBox.dataset.add;
    strip();
    lineBox.hidden = false;
    lineBox.offsetWidth;
    lineBox.classList.add("in");
    root.classList.add("deep");
    lineBox.querySelector(".me-x").focus({ preventScroll: true });
  };
  const shut = () => {
    const was = open;
    open = null;
    lineBox.classList.remove("in");
    root.classList.remove("deep");
    setTimeout(
      () => {
        if (!open) lineBox.hidden = true;
      },
      reduced() ? 0 : 340,
    );
    heads.querySelector(`[data-line="${was}"]`)?.focus({ preventScroll: true });
  };

  function bill() {
    const d = store.date();
    const PH = H - G.signH;
    const k = (L) => {
      const l = L.stops.map((id) => Math.min(1, store.depth(id) / 30));
      return l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0.2;
    };
    const ls = store.lines.filter((L) => L.stops.length);
    const gap = Math.min(PW / Math.max(2, ls.length), 150 + Math.min(40, PW - 390));
    const net = network(ls, { top: 0, bot: PH, x: (PW - gap * (ls.length - 1)) / 2, gap });
    const g = ls
      .map(
        (L, i) =>
          `<path d="${corner([[net.lines[i].all[0][0], -60], ...net.lines[i].all.slice(1)], 40)}" stroke="${INK[L.id]}" style="--w:${Math.round(net.g * (0.42 + 0.5 * k(L)))}px"/>`,
      )
      .join("");
    poster.innerHTML = `<svg viewBox="0 0 ${PW} ${PH}" height="${PH}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${g}</svg><span class="me-bh">Terminus</span><span class="me-bt">${fmt.week(d)}<br>${fmt.long(d)}</span><span class="me-bt two">${tot()[1]} stops<br>${ls.length} ${ls.length === 1 ? "line" : "lines"}</span>`;
    poster.hidden = false;
    poster.offsetWidth;
    poster.classList.add("in");
    seen = true;
  }
  poster.onclick = () => {
    poster.classList.remove("in");
    setTimeout(
      () => {
        poster.hidden = true;
      },
      reduced() ? 0 : 300,
    );
  };

  const map = q(".me-map");
  let hold = 0;
  let long = false;
  map.addEventListener("pointerdown", (e) => {
    const b = e.target.closest(".me-map [data-id]");
    long = false;
    clearTimeout(hold);
    if (b)
      hold = setTimeout(() => {
        long = true;
        sh.habit(b.dataset.id);
      }, 480);
  });
  for (const k of ["pointerup", "pointercancel", "pointerleave"])
    map.addEventListener(k, () => clearTimeout(hold));
  map.addEventListener("click", (e) => {
    if (long) {
      long = false;
      return;
    }
    const l = e.target.closest("[data-line]");
    const b = e.target.closest(".me-map [data-id]");
    if (l) {
      const L = lineBy(l.dataset.line);
      return left(L).length ? board1(L.id) : enter(L.id);
    }
    if (!b) return;
    const id = b.dataset.id;
    const h = store.get(id);
    if (h.cad) return !store.done(id) && !store.status(id).due ? sh.habit(id) : store.toggle(id);
    if (b.dataset.l) {
      cur = b.dataset.l;
      return store.call(cur, id, !store.passed(cur, id));
    }
    const L = store.linesOf(id).find((l) => !called(l, id));
    if (L) {
      cur = L.id;
      store.call(L.id, id);
    } else store.toggle(id, false);
  });
  q(".me-list").onclick = () => sh.list();
  q(".me-add").onclick = () => fresh();
  root.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || sh.open) return;
    if (ride) off();
    else if (open) shut();
  });

  store.on((w) => {
    if (w.day) {
      poster.classList.remove("in");
      poster.hidden = true;
      seen = false;
      cur = null;
      if (ride) off();
      cancelAnimationFrame(run);
      train.style.opacity = 0;
    }
    if (!all()) seen = false;
    paint();
    if (w.on) go(w.line ?? store.linesOf(w.id)[0]?.id, w.id);
    if (all() && !seen && w.on) {
      seen = true;
      setTimeout(
        () => {
          if (all()) bill();
        },
        reduced() ? 0 : 1250,
      );
    }
  });
  document.fonts?.ready.then(() => paint());
  return {
    layout(h, s, ext) {
      H = h;
      S = s;
      PW = 390 + ext * 2;
      paint();
    },
    show() {},
  };
}
