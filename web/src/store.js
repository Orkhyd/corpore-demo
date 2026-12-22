import {
  BONE,
  LINE_IDS,
  MUSCLE,
  ORGAN_IDS,
  PART_IDS,
  ROUND,
  TIMES,
  apply,
  depth,
  doneOn,
  doneToday,
  fromDayNumber,
  habitOf,
  layerOf,
  marks,
  needs,
  passes,
  roll,
  status,
  toDayNumber,
} from "../../shared/state";

export { BONE, MUSCLE, TIMES };
export const PARTS = {
  head: "Head",
  chest: "Chest",
  belly: "Belly",
  armR: "Right arm",
  foreR: "Right forearm",
  handR: "Right hand",
  armL: "Left arm",
  foreL: "Left forearm",
  handL: "Left hand",
  thighR: "Right thigh",
  shinR: "Right shin",
  footR: "Right foot",
  thighL: "Left thigh",
  shinL: "Left shin",
  footL: "Left foot",
};
export const ORGANS = {
  brain: "Brain",
  lungs: "Lungs",
  liver: "Liver",
  stomach: "Stomach",
  kidneys: "Kidneys",
  gut: "Gut",
};
export const nameOf = (p) => PARTS[p] ?? ORGANS[p],
  isOrgan = (p) => ORGAN_IDS.includes(p);
export const LAYERS = ["skin", "muscle", "bone"];

const CACHE = "corpore-state";
const QUEUE = "corpore-queue";
const NIGHT = 4 * 36e5;
const clone = (o) => JSON.parse(JSON.stringify(o));
const today = () => {
  const d = new Date(Date.now() - NIGHT);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
export const kept = (k) => {
  try {
    return JSON.parse(localStorage.getItem(k));
  } catch {
    return null;
  }
};
export const keep = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
};
const uid = () =>
  [...crypto.getRandomValues(new Uint8Array(12))]
    .map((b) => b.toString(36).padStart(2, "0"))
    .join("");

let s = null;
let queue = kept(QUEUE) ?? [];
let link = "ok";
let busy = false;
let again = false;
let fails = 0;
let timer = 0;
const subs = new Set();
const tell = (why) => {
  for (const f of [...subs]) f(why);
};
const heard = new Set();
const get = (id) => habitOf(s, id);
const say = (v) => {
  if (v !== link) link = v;
  for (const f of heard) f(link, queue.length);
};

function take(state) {
  const next = clone(state);
  for (const q of queue) apply(next, q.op, q.day);
  roll(next, today());
  keep(CACHE, state);
  const day = !s || next.day !== s.day;
  const same = s && JSON.stringify(next) === JSON.stringify(s);
  s = next;
  if (!same) tell({ sync: true, day });
}
export async function sync() {
  if (busy) {
    again = true;
    return;
  }
  busy = true;
  clearTimeout(timer);
  const sent = queue.slice(0, 200);
  try {
    const post = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ops: sent }),
      keepalive: sent.length < 60,
    };
    const r = await fetch(sent.length ? "/api/ops" : "/api/state", {
      ...(sent.length ? post : {}),
      redirect: "manual",
      signal: AbortSignal.timeout(15000),
    });
    if (r.type === "opaqueredirect" || r.status === 401 || r.status === 403) {
      fails++;
      say("out");
    } else if (r.status === 400 || r.ok) {
      const gone = new Set(sent.map((q) => q.key));
      queue = queue.filter((q) => !gone.has(q.key));
      keep(QUEUE, queue);
      fails = 0;
      if (r.ok) take((await r.json()).state);
      else {
        console.error(await r.text());
        again = true;
      }
      say("ok");
    } else throw new Error(`HTTP ${r.status}`);
  } catch {
    fails++;
    say("wait");
  }
  busy = false;
  if (fails) timer = setTimeout(sync, Math.min(60000, 2000 * 2 ** Math.min(5, fails - 1)));
  else if (again || queue.length) {
    again = false;
    sync();
  }
}
function act(op, why) {
  if (!apply(s, op)) return false;
  queue.push({ key: uid(), day: s.day, op });
  keep(QUEUE, queue);
  tell(why());
  sync();
  return true;
}
const turn = () => {
  if (s && roll(s, today())) tell({ day: true });
};

export async function open() {
  const old = kept(CACHE);
  if (old?.habits) take(old);
  const first = sync();
  await (s ? Promise.race([first, new Promise((r) => setTimeout(r, 400))]) : first);
  setInterval(() => {
    turn();
    if (!document.hidden) sync();
  }, 60000);
  for (const [t, e] of [
    [document, "visibilitychange"],
    [window, "online"],
    [window, "pageshow"],
  ])
    t.addEventListener(e, () => {
      if (!document.hidden) {
        turn();
        sync();
      }
    });
  return !!s;
}
export const onLink = (f) => {
  heard.add(f);
  f(link, queue.length);
};

const dateAt = (ago) => {
  const [y, m, d] = fromDayNumber(toDayNumber(s.day) - ago)
    .split("-")
    .map(Number);
  return new Date(y, m - 1, d, 12);
};
const pass = (h, lines, on) =>
  act({ t: "do", id: h.id, lines, on }, () => ({
    id: h.id,
    on,
    line: lines.length === 1 && !h.cad ? lines[0] : undefined,
  }));
const clean = (n, max) => n.trim().slice(0, max);

export const store = {
  on(f) {
    subs.add(f);
    return () => subs.delete(f);
  },
  get all() {
    return s.habits;
  },
  get,
  get daily() {
    return s.habits.filter((h) => !h.cad);
  },
  get rounds() {
    return s.habits.filter((h) => h.cad);
  },
  at: (part) => s.habits.find((h) => h.part === part),
  get free() {
    return PART_IDS.filter((p) => !this.at(p));
  },
  get freeOrgans() {
    return ORGAN_IDS.filter((p) => !this.at(p));
  },
  depth: (id, ago) => depth(s, get(id), ago),
  layer: (id, ago) => layerOf(s, get(id), ago),
  marks: (id) => marks(get(id)),
  kept: (id) => {
    let n = doneToday(s, get(id)) ? 1 : 0;
    for (const c of get(id).past) n += c === "1";
    return n;
  },
  status: (id, ago) => status(s, get(id), ago),
  done: (id, ago = 0) => doneOn(s, get(id), ago),
  times: (id) => needs(s, get(id)).length,
  did: (id) => passes(s, get(id)).length,
  share: (id) => passes(s, get(id)).length / needs(s, get(id)).length,
  get todo() {
    return s.habits.filter((h) => !doneToday(s, h) && status(s, h).due);
  },
  get full() {
    return s.habits.some((h) => doneToday(s, h)) && !this.todo.length;
  },
  count: (ago = 0) => s.habits.filter((h) => doneOn(s, h, ago)).length,
  get whole() {
    let n = this.full ? 1 : 0;
    for (let a = 1; a <= this.age; a++) {
      const l = s.habits.filter((h) => h.past.length >= a);
      if (l.some((h) => doneOn(s, h, a)) && l.every((h) => doneOn(s, h, a) || !status(s, h, a).due))
        n++;
    }
    return n;
  },
  get age() {
    return Math.max(1, ...s.habits.map((h) => h.past.length));
  },
  get log() {
    return s.log.filter(get);
  },
  get heart() {
    return s.heart && this.full;
  },
  crown(on) {
    if (on !== s.heart) act({ t: "heart", on }, () => ({ heart: on }));
  },
  date: (ago = 0) => dateAt(ago),
  days(id, ago = 0) {
    const h = get(id);
    const n = depth(s, h, ago);
    const l = [];
    for (let a = ago; a <= h.past.length && l.length < n; a++) if (doneOn(s, h, a)) l.push(a);
    return l.reverse();
  },
  toggle(id, on = !doneToday(s, get(id))) {
    const h = get(id);
    const did = passes(s, h);
    const left = needs(s, h).filter((l) => !did.includes(l));
    if (on ? left.length : did.length) pass(h, on ? left.slice(0, 1) : did, on);
  },
  yesterday(id, on) {
    act({ t: "past", id, date: fromDayNumber(toDayNumber(s.day) - 1), on }, () => ({
      id,
      set: ["past"],
    }));
  },
  set(id, patch) {
    act({ t: "set", id, ...patch }, () => ({ id, set: Object.keys(patch) }));
  },
  add({ name, note = "", part, cad = null, on = [] }) {
    const id = `h${Date.now().toString(36)}`;
    return (
      act(
        { t: "add", id, name: clean(name, 16), note: clean(note, 40), part, cad, lines: on },
        () => ({ id, added: true }),
      ) && id
    );
  },
  remove(id) {
    act({ t: "remove", id }, () => ({ id, removed: true }));
  },
  get lines() {
    return s.lines;
  },
  linesOf: (id) => s.lines.filter((l) => l.stops.includes(id)),
  passed: (line, id) => !!get(id) && passes(s, get(id)).includes(line),
  call(line, id, on = true) {
    if (on !== this.passed(line, id)) pass(get(id), [line], on);
  },
  order(line, id, at) {
    act({ t: "order", line, id, at }, () => ({ id, moved: true }));
  },
  board(line, id, on) {
    act({ t: "board", line, id, on }, () => ({ id, moved: true }));
  },
  rename(line, name) {
    act({ t: "rename", line, name: clean(name, 14) }, () => ({ line }));
  },
  addLine() {
    const id = LINE_IDS.find((k) => !s.lines.some((l) => l.id === k));
    return id && act({ t: "line", line: id, name: "New line" }, () => ({ line: id }))
      ? id
      : undefined;
  },
  dropLine(line) {
    act({ t: "drop", line }, () => ({ line }));
  },
};

const loc = (d, o) => d.toLocaleDateString("en-GB", o);
export const fmt = {
  long: (d) => loc(d, { day: "numeric", month: "long" }),
  short: (d) => loc(d, { day: "numeric", month: "short" }),
  week: (d) => loc(d, { weekday: "long" }),
  wd3: (d) => loc(d, { weekday: "short" }),
  wd1: (d) => loc(d, { weekday: "narrow" }),
  days: (n) => (n === 1 ? "1 day" : `${n} days`),
  times: (n) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`),
};
export const WD = [
  "Sundays",
  "Mondays",
  "Tuesdays",
  "Wednesdays",
  "Thursdays",
  "Fridays",
  "Saturdays",
];
export const cadence = (c) => {
  if (!c) return "Every day";
  if (c.every)
    return (
      { 1: "Every day", 7: "Once a week", 14: "Every two weeks", 30: "Once a month" }[c.every] ??
      `Every ${c.every} days`
    );
  const l = [...c.on].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  return l.length === 7
    ? "Every day"
    : l.length > 2
      ? l.map((d) => WD[d].slice(0, 3)).join(", ")
      : l.map((d) => WD[d]).join(" and ");
};
export const dueWord = (id) => {
  const t = store.status(id);
  return store.done(id)
    ? "done today"
    : t.late
      ? `${fmt.days(t.late)} late`
      : t.due
        ? "today"
        : t.until === 1
          ? "tomorrow"
          : t.until < 7
            ? fmt.week(store.date(-t.until))
            : fmt.short(store.date(-t.until));
};
export const where = (id) => {
  const h = store.get(id);
  const d = store.depth(id);
  const [a, b] = store.marks(id);
  const n = h.cad ? (k) => `Kept ${fmt.times(k)}.` : (k) => `${fmt.days(k)} deep.`;
  return d >= b
    ? `In your bones. ${n(d)}`
    : d >= a
      ? `${n(d)} ${b - d} more to reach bone.`
      : d
        ? `${n(d)} ${a - d} more to reach muscle.`
        : h.cad
          ? "Not begun. Four rounds to reach muscle."
          : "Not begun. Seven days to reach muscle.";
};
export const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
};
export const esc = (t) =>
  t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
