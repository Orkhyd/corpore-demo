export type IsoDate = string;

export type Cadence = { every: number } | { on: number[] } | null;

export interface Habit {
  id: string;
  name: string;
  note: string;
  part: string;
  cad: Cadence;
  past: string;
}

export interface Line {
  id: string;
  name: string;
  stops: string[];
}

export interface State {
  day: IsoDate;
  habits: Habit[];
  lines: Line[];
  did: Record<string, string[]>;
  log: string[];
  heart: boolean;
}

export type Op =
  | { t: "do"; id: string; lines: string[]; on: boolean }
  | { t: "past"; id: string; date: IsoDate; on: boolean }
  | { t: "set"; id: string; name?: string; note?: string; cad?: Cadence }
  | {
      t: "add";
      id: string;
      name: string;
      note: string;
      part: string;
      cad: Cadence;
      lines: string[];
    }
  | { t: "remove"; id: string }
  | { t: "order"; line: string; id: string; at: number }
  | { t: "board"; line: string; id: string; on: boolean }
  | { t: "rename"; line: string; name: string }
  | { t: "line"; line: string; name: string }
  | { t: "drop"; line: string }
  | { t: "heart"; on: boolean };

export interface Sent {
  key: string;
  day: IsoDate;
  op: Op;
}

export interface Status {
  due: boolean;
  late: number;
  until: number;
  turn: number;
}

export const PART_IDS = [
  "head",
  "chest",
  "belly",
  "armR",
  "foreR",
  "handR",
  "armL",
  "foreL",
  "handL",
  "thighR",
  "shinR",
  "footR",
  "thighL",
  "shinL",
  "footL",
];
export const ORGAN_IDS = ["brain", "lungs", "liver", "stomach", "kidneys", "gut"];
export const LINE_IDS = ["a", "b", "c", "d"];
export const ROUND = "x";
export const MUSCLE = 7;
export const BONE = 30;
export const TIMES: [number, number] = [4, 12];

const NAME_MAX = 16;
const NOTE_MAX = 40;
const LINE_MAX = 14;
const KEEP = 3660;
const MS_PER_DAY = 86_400_000;
const EVERY_MAX = 365;

export function toDayNumber(date: IsoDate): number {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return Math.round(Date.UTC(y, m - 1, d) / MS_PER_DAY);
}

export function fromDayNumber(n: number): IsoDate {
  return new Date(n * MS_PER_DAY).toISOString().slice(0, 10);
}

export function isValidDate(date: unknown): date is IsoDate {
  return (
    typeof date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    !Number.isNaN(toDayNumber(date)) &&
    fromDayNumber(toDayNumber(date)) === date
  );
}

export function weekday(day: IsoDate, ago = 0): number {
  return (((toDayNumber(day) - ago + 4) % 7) + 7) % 7;
}

export function emptyState(day: IsoDate): State {
  return {
    day,
    habits: [],
    lines: [
      { id: "a", name: "Morning", stops: [] },
      { id: "b", name: "Home", stops: [] },
      { id: "c", name: "Night", stops: [] },
    ],
    did: {},
    log: [],
    heart: false,
  };
}

export function habitOf(s: State, id: string): Habit | undefined {
  return s.habits.find((h) => h.id === id);
}

export function needs(s: State, h: Habit): string[] {
  if (h.cad) {
    return [ROUND];
  }
  const on = s.lines.filter((l) => l.stops.includes(h.id)).map((l) => l.id);
  return on.length > 0 ? on : [ROUND];
}

export function passes(s: State, h: Habit): string[] {
  const did = s.did[h.id] ?? [];
  return needs(s, h).filter((line) => did.includes(line));
}

export function doneToday(s: State, h: Habit): boolean {
  return passes(s, h).length === needs(s, h).length;
}

export function doneOn(s: State, h: Habit, ago: number): boolean {
  return ago === 0 ? doneToday(s, h) : h.past[ago - 1] === "1";
}

export function marks(h: Habit): [number, number] {
  return h.cad ? TIMES : [MUSCLE, BONE];
}

function spanOf(c: Cadence): number {
  if (!c) {
    return 1;
  }
  return "every" in c ? c.every : 7 / c.on.length;
}

export function depth(s: State, h: Habit, ago = 0): number {
  const slip = Math.ceil(spanOf(h.cad) * 1.5) + 1;
  let v = 0;
  let gap = 0;
  for (let i = h.past.length - 1; i >= Math.max(0, ago - 1); i -= 1) {
    const mark = h.past[i];
    if (mark === "1") {
      v += 1;
      gap = 0;
    } else if (h.cad) {
      gap += 1;
      if (gap === slip) {
        v = Math.max(0, v - 2);
      }
    } else if (mark === "0") {
      v = Math.max(0, v - 2);
    }
  }
  return ago === 0 && doneToday(s, h) ? v + 1 : v;
}

export function layerOf(s: State, h: Habit, ago = 0): number {
  const d = depth(s, h, ago);
  const [muscle, bone] = marks(h);
  if (d >= bone) {
    return 2;
  }
  return d >= muscle ? 1 : 0;
}

export function status(s: State, h: Habit, ago = 0): Status {
  const c = h.cad;
  if (!c) {
    return { due: true, late: 0, until: 0, turn: 1 };
  }
  const born = h.past.length;
  if ("every" in c) {
    let a = ago;
    while (a <= born && !doneOn(s, h, a)) {
      a += 1;
    }
    if (a > born) {
      return { due: true, late: 0, until: 0, turn: 1 };
    }
    const gone = a - ago;
    const until = c.every - gone;
    return {
      due: until <= 0,
      late: Math.max(0, -until),
      until: Math.max(0, until),
      turn: Math.min(1, gone / c.every),
    };
  }
  let next = 7;
  for (let i = 7; i > 0; i -= 1) {
    if (c.on.includes(weekday(s.day, ago - i))) {
      next = i;
    }
  }
  for (let a = ago; a <= ago + 13 && (a <= born || a === ago); a += 1) {
    if (doneOn(s, h, a)) {
      const gone = a - ago;
      return { due: false, late: 0, until: next, turn: gone / (gone + next) };
    }
    if (c.on.includes(weekday(s.day, a))) {
      return { due: true, late: a - ago, until: 0, turn: 1 };
    }
  }
  return {
    due: false,
    late: 0,
    until: next,
    turn: Math.max(0, 1 - next / Math.max(next, spanOf(c))),
  };
}

export function roll(s: State, day: IsoDate): boolean {
  const days = toDayNumber(day) - toDayNumber(s.day);
  if (days <= 0) {
    return false;
  }
  for (let i = 0; i < days; i += 1) {
    for (const h of s.habits) {
      const some = passes(s, h).length > 0;
      h.past = ((doneToday(s, h) ? "1" : some ? "h" : "0") + h.past).slice(0, KEEP);
    }
    s.did = {};
    for (const h of s.habits) {
      if (!h.cad && depth(s, h) >= BONE) {
        s.did[h.id] = needs(s, h);
      }
    }
  }
  s.day = day;
  s.log = [];
  s.heart = false;
  return true;
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function parseCadence(value: unknown): Cadence | undefined {
  if (value === null) {
    return null;
  }
  if (typeof value !== "object") {
    return undefined;
  }
  const c = value as { every?: unknown; on?: unknown };
  if (Array.isArray(c.on)) {
    const on = [...new Set(c.on)].filter(
      (d): d is number => Number.isInteger(d) && (d as number) >= 0 && (d as number) < 7,
    );
    return on.length > 0 && on.length < 7 ? { on } : undefined;
  }
  const every = c.every;
  return typeof every === "number" && Number.isInteger(every) && every > 1 && every <= EVERY_MAX
    ? { every }
    : undefined;
}

function settle(s: State, id: string): void {
  const h = habitOf(s, id);
  const any = h ? passes(s, h).length > 0 : false;
  if (!any) {
    s.log = s.log.filter((x) => x !== id);
  } else if (!s.log.includes(id)) {
    s.log.push(id);
  }
}

function correct(s: State, h: Habit, date: IsoDate, mark: (was: string) => string): boolean {
  const ago = toDayNumber(s.day) - toDayNumber(date);
  if (ago < 1 || ago > KEEP) {
    return false;
  }
  const past = h.past.padEnd(ago, "0");
  h.past = past.slice(0, ago - 1) + mark(past[ago - 1] ?? "0") + past.slice(ago);
  return true;
}

function mark(s: State, op: Extract<Op, { t: "do" }>, day: IsoDate): boolean {
  const h = habitOf(s, op.id);
  if (!h || !Array.isArray(op.lines)) {
    return false;
  }
  const want = needs(s, h);
  const lines = want.filter((line) => op.lines.includes(line));
  if (lines.length === 0) {
    return false;
  }
  if (day < s.day) {
    return correct(s, h, day, (was) => {
      if (!op.on) {
        return lines.length === want.length || was !== "1" ? "0" : "h";
      }
      return lines.length === want.length || was === "h" ? "1" : was === "1" ? "1" : "h";
    });
  }
  const did = passes(s, h).filter((line) => !lines.includes(line));
  s.did[h.id] = op.on ? [...did, ...lines] : did;
  settle(s, h.id);
  return true;
}

function add(s: State, op: Extract<Op, { t: "add" }>): boolean {
  const cad = parseCadence(op.cad);
  const name = text(op.name, NAME_MAX);
  const kin = cad ? ORGAN_IDS : PART_IDS;
  const free = !s.habits.some((h) => h.part === op.part || h.id === op.id);
  if (cad === undefined || !name || !free || !kin.includes(op.part)) {
    return false;
  }
  if (typeof op.id !== "string" || !/^[a-z0-9]{2,24}$/.test(op.id)) {
    return false;
  }
  if (!cad) {
    const wanted = Array.isArray(op.lines) ? op.lines : [];
    const on = s.lines.filter((l) => wanted.includes(l.id));
    const shortest = s.lines.reduce((a, b) => (b.stops.length < a.stops.length ? b : a));
    for (const l of on.length > 0 ? on : [shortest]) {
      l.stops.push(op.id);
    }
  }
  s.habits.push({
    id: op.id,
    name,
    note: text(op.note, NOTE_MAX),
    part: op.part,
    cad,
    past: "",
  });
  return true;
}

function edit(s: State, op: Extract<Op, { t: "set" }>): boolean {
  const h = habitOf(s, op.id);
  if (!h) {
    return false;
  }
  if (op.cad !== undefined) {
    const cad = parseCadence(op.cad);
    if (!cad || !h.cad) {
      return false;
    }
    h.cad = cad;
  }
  if (op.name !== undefined) {
    h.name = text(op.name, NAME_MAX) || h.name;
  }
  if (op.note !== undefined) {
    h.note = text(op.note, NOTE_MAX);
  }
  return true;
}

function reroute(s: State, op: Op): boolean {
  if (op.t === "line") {
    const name = text(op.name, LINE_MAX);
    if (!name || !LINE_IDS.includes(op.line) || s.lines.some((l) => l.id === op.line)) {
      return false;
    }
    s.lines.push({ id: op.line, name, stops: [] });
    return true;
  }
  if (op.t !== "order" && op.t !== "board" && op.t !== "rename" && op.t !== "drop") {
    return false;
  }
  const line = s.lines.find((l) => l.id === op.line);
  if (!line) {
    return false;
  }
  if (op.t === "rename") {
    line.name = text(op.name, LINE_MAX) || line.name;
    return true;
  }
  if (op.t === "drop") {
    if (line.stops.length > 0 || s.lines.length < 2) {
      return false;
    }
    s.lines = s.lines.filter((l) => l !== line);
    return true;
  }
  const h = habitOf(s, op.id);
  const aboard = line.stops.includes(op.id);
  if (!h || h.cad) {
    return false;
  }
  if (op.t === "order") {
    if (!aboard || !Number.isInteger(op.at)) {
      return false;
    }
    line.stops = line.stops.filter((x) => x !== op.id);
    line.stops.splice(Math.max(0, Math.min(op.at, line.stops.length)), 0, op.id);
    return true;
  }
  if (op.on === aboard || (!op.on && needs(s, h).length < 2)) {
    return false;
  }
  line.stops = op.on ? [...line.stops, op.id] : line.stops.filter((x) => x !== op.id);
  s.did[h.id] = passes(s, h);
  settle(s, h.id);
  return true;
}

export function apply(s: State, op: Op, day: IsoDate = s.day): boolean {
  if (day > s.day) {
    roll(s, day);
  }
  switch (op.t) {
    case "do":
      return mark(s, op, day);
    case "past": {
      const h = habitOf(s, op.id);
      return !!h && isValidDate(op.date) && correct(s, h, op.date, () => (op.on ? "1" : "0"));
    }
    case "set":
      return edit(s, op);
    case "add":
      return add(s, op);
    case "remove": {
      const before = s.habits.length;
      s.habits = s.habits.filter((h) => h.id !== op.id);
      s.log = s.log.filter((x) => x !== op.id);
      delete s.did[op.id];
      for (const l of s.lines) {
        l.stops = l.stops.filter((x) => x !== op.id);
      }
      return s.habits.length < before;
    }
    case "heart":
      if (day < s.day) {
        return false;
      }
      s.heart = op.on === true;
      return true;
    default:
      return reroute(s, op);
  }
}
