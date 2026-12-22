const perms = (l) =>
  l.length < 2
    ? [l]
    : l.flatMap((x, i) => perms([...l.slice(0, i), ...l.slice(i + 1)]).map((p) => [x, ...p]));

function braid(lines, apart) {
  const n = lines.length;
  const at = {};
  for (const [i, L] of lines.entries())
    for (const id of L.stops) {
      at[id] ??= [];
      at[id].push(i);
    }
  const S = lines.map((L) => L.stops.filter((id) => at[id].length > 1 && !apart.has(id)));
  const memo = new Map();
  const best = (order, ptr) => {
    const key = `${order.join("")}|${ptr}`;
    if (memo.has(key)) return memo.get(key);
    let r = { v: 0, ev: [] };
    for (let c = 0; c < n - 1; c++) {
      const [a, b] = [order[c], order[c + 1]];
      const id = S[a][ptr[a]];
      if (!id || S[b][ptr[b]] !== id) continue;
      const p = [...ptr];
      p[a]++;
      p[b]++;
      const o = [...order];
      o[c] = b;
      o[c + 1] = a;
      for (const [to, w] of [
        [o, 1],
        [order, 0.7],
      ]) {
        const q = best(to, p);
        if (q.v + w > r.v + 1e-6)
          r = { v: q.v + w, ev: [{ id, a, b, c, swap: to === o }, ...q.ev] };
      }
    }
    for (let i = 0; i < n; i++)
      if (ptr[i] < S[i].length) {
        const p = [...ptr];
        p[i]++;
        const q = best(order, p);
        if (q.v > r.v + 1e-6) r = q;
      }
    memo.set(key, r);
    return r;
  };
  let top = null;
  for (const o of perms(lines.map((_, i) => i))) {
    let inv = 0;
    o.forEach((x, i) => {
      for (const y of o.slice(i + 1)) if (y < x) inv++;
    });
    const r = best(
      o,
      lines.map(() => 0),
    );
    const v = r.v - inv * 0.01;
    if (!top || v > top.v + 1e-6) top = { v, order: o, ev: r.ev };
  }
  return top;
}

let last = {};
export function network(lines, box) {
  const n = lines.length;
  const H = box.bot - box.top;
  const g0 = box.gap ?? [114, 130, 130, 114, 88][n];
  const key = JSON.stringify([lines.map((L) => [L.id, L.stops]), H, g0]);
  let g;
  let r;
  let ys;
  let B;
  let sets;
  const before = (k) => (k ? 24 + (k - 1) * r + g / 2 : g / 2 + 8);
  const among = (k) => Math.max(g, k ? g + (k - 1) * r : 0);
  const after = (k) => (k ? g / 2 + (k - 1) * r : 0);
  const lay = () => {
    ys = new Map();
    const seen = lines.map(() => null);
    for (const e of B.ev) {
      let y = 0;
      for (const i of [e.a, e.b]) {
        const s = sets[i];
        const j = s.ev.indexOf(e);
        const k = s.runs[j].length;
        y = Math.max(y, j ? ys.get(seen[i]) + among(k) : before(k));
      }
      ys.set(e, y);
      seen[e.a] = seen[e.b] = e;
    }
    return Math.max(
      ...sets.map((s) => {
        const e = s.ev.at(-1);
        const k = s.runs.at(-1).length;
        return e ? ys.get(e) + after(k) : 24 + (k - 1) * r;
      }),
    );
  };
  const weave = (apart) => {
    B = braid(lines, apart);
    g = g0;
    r = 40;
    sets = lines.map((L, i) => {
      const ev = B.ev.filter((e) => e.a === i || e.b === i);
      const cut = ev.map((e) => L.stops.indexOf(e.id));
      return {
        L,
        ev,
        runs: [...cut, L.stops.length].map((c, j) => L.stops.slice(j ? cut[j - 1] + 1 : 0, c)),
      };
    });
    let need = lay();
    while (need > H && (r > 24 || g > Math.min(g0, 72))) {
      if (r > 24) r -= 2;
      else g -= 4;
      need = lay();
    }
    return need;
  };
  const apart = new Set(last.key === key ? last.apart : []);
  let need = weave(apart);
  while (need > H + 1 && B.ev.length) {
    let best = null;
    for (const id of new Set(B.ev.map((e) => e.id))) {
      const v = weave(new Set([...apart, id]));
      if (!best || v < best[0] - 0.5) best = [v, id];
    }
    apart.add(best[1]);
    need = weave(apart);
  }
  last = { key, apart: [...apart] };
  const slack = Math.max(0, H - need);
  for (const [e, y] of ys) ys.set(e, y + box.top + slack * 0.5);
  const X = (c) => box.x + c * g;
  const order = [...B.order];
  const col = [];
  order.forEach((l, c) => {
    col[l] = c;
  });
  const out = lines.map((L, i) => ({ id: L.id, pts: [[X(col[i]), box.top]], y: {}, meet: {} }));
  for (const e of B.ev) {
    const y = ys.get(e);
    const mid = X(e.c) + g / 2;
    const c0 = [col[e.a], col[e.b]];
    if (e.swap) {
      col[e.a] = c0[1];
      col[e.b] = c0[0];
    }
    [e.a, e.b].forEach((l, j) => {
      out[l].pts.push([X(c0[j]), y - g / 2], [mid, y], [X(col[l]), y + g / 2]);
      out[l].y[e.id] = y;
      out[l].meet[e.id] = [mid, y];
    });
  }
  sets.forEach((s, i) => {
    const o = out[i];
    const put = (ids, a, b) =>
      ids.forEach((id, k) => {
        o.y[id] = ids.length > 1 ? a + ((b - a) * k) / (ids.length - 1) : (a + b) / 2;
      });
    const h = g / 2;
    s.runs.forEach((ids, j) => {
      const k = ids.length;
      const p = s.ev[j - 1];
      const q = s.ev[j];
      if (!k) return;
      if (p && q) {
        const a = ys.get(p);
        const b = ys.get(q);
        const m = Math.max(h, (b - a) / (k + 1));
        put(ids, a + m, b - m);
      } else if (q)
        put(
          ids,
          Math.max(box.top + 24, k > 1 ? ys.get(q) - h - (k - 1) * 58 : 0),
          ys.get(q) - h - (k > 1 ? 0 : 6),
        );
      else if (p) {
        const a = ys.get(p);
        const m = Math.max(h, (box.bot - a) / k);
        put(ids, k > 1 ? a + m : box.bot, box.bot);
      } else
        put(
          ids,
          box.top + 30,
          k > 1 ? Math.min(box.bot, box.top + 30 + (k - 1) * 84) : box.top + 30,
        );
    });
    const e = s.ev.at(-1);
    const tail = s.runs.at(-1);
    o.x = X(col[i]);
    o.end = tail.length ? [o.x, o.y[tail.at(-1)]] : e ? null : [o.x, box.top + 60];
    o.all = [...o.pts, [o.x, 2000]];
    if (o.end) o.pts.push(o.end);
    else o.pts.pop();
  });
  return { lines: out, g, r };
}
export const corner = (Q, r) => {
  const P = Q.filter((p, i) => !i || Math.hypot(p[0] - Q[i - 1][0], p[1] - Q[i - 1][1]) > 0.5);
  let d = `M${P[0]}`;
  for (let i = 1; i < P.length - 1; i++) {
    const [a, b, c] = [P[i - 1], P[i], P[i + 1]];
    const u = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const v = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const k = Math.min(r, u / 2, v / 2);
    d += `L${b[0] + ((a[0] - b[0]) / u) * k} ${b[1] + ((a[1] - b[1]) / u) * k}Q${b} ${b[0] + ((c[0] - b[0]) / v) * k} ${b[1] + ((c[1] - b[1]) / v) * k}`;
  }
  return `${d}L${P.at(-1)}`;
};
