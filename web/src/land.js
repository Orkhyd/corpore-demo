const hash = (a, b = 0) => {
  let h = Math.imul(a + 374761393, 668265263) ^ Math.imul(b + 1274126177, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const noise = (x, y, s) => {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = x - i;
  const v = y - j;
  const a = u * u * (3 - 2 * u);
  const b = v * v * (3 - 2 * v);
  const n = (p, q) => hash(p + s * 57, q - s * 131);
  return (
    ((n(i, j) * (1 - a) + n(i + 1, j) * a) * (1 - b) +
      (n(i, j + 1) * (1 - a) + n(i + 1, j + 1) * a) * b) *
      2 -
    1
  );
};
export { hash, noise };

export const W = 390,
  PER = 30,
  SEA = 65535;
const SPOT = {
  handR: [76, 196],
  head: [186, 168],
  handL: [304, 186],
  foreR: [78, 300],
  chest: [196, 275],
  foreL: [314, 290],
  armR: [84, 402],
  belly: [198, 374],
  armL: [312, 396],
  thighR: [92, 506],
  shinR: [204, 478],
  thighL: [314, 502],
  footR: [92, 608],
  shinL: [206, 584],
  footL: [316, 606],
};
export const REGIONS = Object.keys(SPOT);

export function survey(H) {
  const y0 = 128;
  const y1 = H - 150;
  const fy = (y) => y0 + ((y - 140) / 510) * (y1 - y0);
  const G = 19.6;
  const spots = REGIONS.map((k) => [SPOT[k][0], fy(SPOT[k][1])]);
  const sites = [];
  for (let r = 0, y = 20; y < H + 20; y += G * 0.866, r++)
    for (let x = -20 + ((r % 2) * G) / 2, c = 0; x < W + 20; x += G, c++) {
      const X = x + (hash(r, c) - 0.5) * G * 0.84;
      const Y = y + (hash(c + 900, r) - 0.5) * G * 0.84;
      const n = [X + noise(X / 46, Y / 46, 3) * 17, Y + noise(X / 46, Y / 46, 4) * 17];
      let b = -1;
      let d = 1e9;
      if (X > 30 && X < W - 30 && Y > 116 && Y < y1 + 4)
        spots.forEach((p, i) => {
          const e = Math.hypot(n[0] - p[0], (n[1] - p[1]) * 1.02);
          if (e < d) {
            d = e;
            b = i;
          }
        });
      sites.push({
        x: X,
        y: Y,
        w: (hash(r + 77, c) - 0.45) * 150,
        r: b,
        d,
        i: sites.length,
        rank: -1,
      });
    }
  const cells = REGIONS.map((_, i) =>
    sites
      .filter((s) => s.r === i)
      .sort((a, b) => a.d * (0.75 + hash(a.i, 5) * 0.5) - b.d * (0.75 + hash(b.i, 5) * 0.5))
      .slice(0, PER),
  );
  for (const s of sites) s.r = -1;
  cells.forEach((l, i) =>
    l.forEach((s, k) => {
      s.r = i;
      s.rank = k;
    }),
  );
  const N = W * H;
  const own = new Uint16Array(N);
  const nb = new Uint16Array(N * 3);
  const ed = new Float32Array(N * 3);
  const B = 24;
  const bw = Math.ceil((W + 60) / B);
  const bins = Array.from({ length: bw * Math.ceil((H + 60) / B) }, () => []);
  for (const s of sites)
    bins[Math.floor((s.y + 30) / B) * bw + Math.floor((s.x + 30) / B)]?.push(s);
  const best = new Float64Array(4);
  const who = new Int32Array(4);
  for (let y = 0, i = 0; y < H; y++)
    for (let x = 0; x < W; x++, i++) {
      const X =
        x +
        noise(x / 27, y / 27, 1) * 7 +
        noise(x / 9, y / 9, 2) * 3 +
        noise(x / 3.6, y / 3.6, 7) * 1.1;
      const Y =
        y +
        noise(x / 27, y / 27, 5) * 7 +
        noise(x / 9, y / 9, 6) * 3 +
        noise(x / 3.6, y / 3.6, 8) * 1.1;
      best.fill(1e9);
      who.fill(-1);
      const bx = Math.floor((X + 30) / B);
      const by = Math.floor((Y + 30) / B);
      for (let q = by - 1; q <= by + 1; q++)
        for (let p = bx - 1; p <= bx + 1; p++) {
          const l = bins[q * bw + p];
          if (l && p >= 0 && p < bw)
            for (const s of l) {
              const d = (s.x - X) ** 2 + (s.y - Y) ** 2 - s.w;
              if (d < best[3]) {
                let k = 3;
                while (k && d < best[k - 1]) {
                  best[k] = best[k - 1];
                  who[k] = who[k - 1];
                  k--;
                }
                best[k] = d;
                who[k] = s.i;
              }
            }
        }
      own[i] = who[0];
      const a = sites[who[0]];
      for (let k = 0; k < 3; k++) {
        const b = sites[who[k + 1]];
        nb[i * 3 + k] = who[k + 1];
        ed[i * 3 + k] = b ? (best[k + 1] - best[0]) / (2 * Math.hypot(a.x - b.x, a.y - b.y)) : 9;
      }
    }
  const rough = new Float32Array(N);
  for (let y = 0, i = 0; y < H; y++)
    for (let x = 0; x < W; x++, i++) rough[i] = noise(x / 13, y / 13, 11);
  return { H, sites, cells, spots, own, nb, ed, rough };
}

export function raise(L, depth, names = []) {
  const { H, sites, own, nb, ed, rough } = L;
  const N = W * H;
  const F = new Float32Array(N);
  const up = new Uint8Array(sites.length);
  for (const s of sites) up[s.i] = s.r >= 0 && s.rank < depth[s.r] ? 1 : 0;
  const share = depth.map((d) => (d >= PER ? 1 : Math.max(0, (d - 6) / 24) ** 1.5 * 0.62));
  const joined = (a, b) =>
    Math.max(sites[a].rank, sites[b].rank) < 26 &&
    hash(Math.min(a, b), Math.max(a, b)) < share[sites[a].r];
  const firm = new Float32Array(N);
  for (const n of names) {
    const w = n.w / 2 + 3;
    const h = 12;
    for (let y = Math.max(0, (n.y - h) | 0); y < Math.min(H, n.y + h); y++)
      for (let x = Math.max(0, (n.x - w) | 0); x < Math.min(W, n.x + w); x++) {
        const e = Math.min(w - Math.abs(x - n.x), h - Math.abs(y - n.y)) + rough[y * W + x] * 1.5;
        if (sites[own[y * W + x]].r === n.r) firm[y * W + x] = Math.max(0, Math.min(1, e / 4));
      }
  }
  for (let i = 0; i < N; i++) {
    const a = own[i];
    if (!up[a]) {
      F[i] = -1;
      continue;
    }
    const r = sites[a].r;
    let f = 9;
    for (let k = 0; k < 3; k++) {
      const b = nb[i * 3 + k];
      const e = ed[i * 3 + k];
      const ub = up[b];
      const same = ub && sites[b].r === r;
      if (same && joined(a, b)) continue;
      f = Math.min(f, e + (same ? firm[i] * 3 : 0) - (same ? 0.95 : ub ? 2 : 1.9 + rough[i] * 3.4));
    }
    F[i] = f;
  }
  const D = new Float32Array(N);
  for (let i = 0; i < N; i++) D[i] = F[i] > 0 ? 0 : 99;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      let d = D[i];
      if (x) d = Math.min(d, D[i - 1] + 1);
      if (y) {
        d = Math.min(d, D[i - W] + 1);
        if (x) d = Math.min(d, D[i - W - 1] + Math.SQRT2);
        if (x < W - 1) d = Math.min(d, D[i - W + 1] + Math.SQRT2);
      }
      D[i] = d;
    }
  for (let y = H - 1; y >= 0; y--)
    for (let x = W - 1; x >= 0; x--) {
      const i = y * W + x;
      let d = D[i];
      if (x < W - 1) d = Math.min(d, D[i + 1] + 1);
      if (y < H - 1) {
        d = Math.min(d, D[i + W] + 1);
        if (x < W - 1) d = Math.min(d, D[i + W + 1] + Math.SQRT2);
        if (x) d = Math.min(d, D[i + W - 1] + Math.SQRT2);
      }
      D[i] = d;
    }
  return { F, D, up, coast: coasts(L, F) };
}

function coasts(L, F) {
  const { H, sites, own } = L;
  const next = new Int32Array(W * H * 2).fill(-1);
  const start = [];
  const T = {
    1: [[3, 0]],
    2: [[0, 1]],
    3: [[3, 1]],
    4: [[1, 2]],
    5: [
      [3, 0],
      [1, 2],
    ],
    6: [[0, 2]],
    7: [[3, 2]],
    8: [[2, 3]],
    9: [[2, 0]],
    10: [
      [0, 1],
      [2, 3],
    ],
    11: [[2, 1]],
    12: [[1, 3]],
    13: [[1, 0]],
    14: [[0, 3]],
  };
  for (let y = 0; y < H - 1; y++)
    for (let x = 0; x < W - 1; x++) {
      const i = y * W + x;
      const c =
        (F[i] > 0) | ((F[i + 1] > 0) << 1) | ((F[i + W + 1] > 0) << 2) | ((F[i + W] > 0) << 3);
      if (c === 0 || c === 15) continue;
      const e = [i * 2, (i + 1) * 2 + 1, (i + W) * 2, i * 2 + 1];
      for (const [a, b] of T[c]) {
        next[e[a]] = e[b];
        start.push(e[a]);
      }
    }
  const at = (k) => {
    const i = k >> 1;
    const v = k & 1;
    const j = v ? i + W : i + 1;
    const a = F[i];
    const b = F[j];
    const t = Math.max(0.08, Math.min(0.92, a / (a - b)));
    const x = i % W;
    const y = (i / W) | 0;
    return v ? [x, y + t] : [x + t, y];
  };
  const land = (k) => {
    const i = k >> 1;
    const j = k & 1 ? i + W : i + 1;
    return sites[own[F[i] > 0 ? i : j]].r;
  };
  const out = REGIONS.map(() => new Path2D());
  for (const s of start) {
    if (next[s] < 0) continue;
    const r = land(s);
    const P = [];
    let k = s;
    while (k >= 0 && next[k] >= 0) {
      P.push(at(k));
      const n = next[k];
      next[k] = -1;
      k = n;
    }
    if (P.length < 7) continue;
    const p = out[r];
    p.moveTo(...P[0]);
    for (let i = 1; i < P.length; i++) p.lineTo(...P[i]);
    p.closePath();
  }
  return out;
}

export function sail(L, D, a, b) {
  const q = 5;
  const w = Math.floor(W / q);
  const h = Math.floor(L.H / q);
  const at = (p) =>
    Math.max(0, Math.min(h - 1, Math.floor(p[1] / q))) * w +
    Math.max(0, Math.min(w - 1, Math.floor(p[0] / q)));
  const cost = new Float32Array(w * h);
  const g = new Float32Array(w * h).fill(1e9);
  const from = new Int32Array(w * h).fill(-1);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const d = D[Math.min(L.H - 1, y * q + 2) * W + Math.min(W - 1, x * q + 2)];
      cost[y * w + x] = d < 0.5 ? 14 : d < 3 ? 4 : d < 6 ? 1.6 : 1;
      if (x < 3 || x > w - 4) cost[y * w + x] += 3;
    }
  const S = at(a);
  const E = at(b);
  const heap = [[0, S]];
  g[S] = 0;
  while (heap.length) {
    const [f, i] = heap[0];
    const l = heap.pop();
    if (heap.length) {
      heap[0] = l;
      let k = 0;
      for (;;) {
        let c = 2 * k + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
        if (heap[c][0] >= heap[k][0]) break;
        [heap[c], heap[k]] = [heap[k], heap[c]];
        k = c;
      }
    }
    if (i === E) break;
    if (f > g[i] + 1e-6) continue;
    const x = i % w;
    const y = (i / w) | 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx;
        const Y = y + dy;
        if (!(dx || dy) || X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const j = Y * w + X;
        const n = g[i] + cost[j] * Math.hypot(dx, dy);
        if (n < g[j]) {
          g[j] = n;
          from[j] = i;
          heap.push([n, j]);
          let k = heap.length - 1;
          while (k && heap[(k - 1) >> 1][0] > heap[k][0]) {
            const p = (k - 1) >> 1;
            [heap[p], heap[k]] = [heap[k], heap[p]];
            k = p;
          }
        }
      }
  }
  let P = [];
  for (let i = E; i >= 0; i = from[i]) {
    P.push([(i % w) * q + q / 2, ((i / w) | 0) * q + q / 2]);
    if (i === S) break;
  }
  P.reverse();
  P[0] = a;
  P[P.length - 1] = b;
  for (let n = 0; n < 9; n++)
    P = P.map((p, i) =>
      i && i < P.length - 1
        ? [(P[i - 1][0] + p[0] * 2 + P[i + 1][0]) / 4, (P[i - 1][1] + p[1] * 2 + P[i + 1][1]) / 4]
        : p,
    );
  return P;
}
