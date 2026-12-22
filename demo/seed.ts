import { BONE, depth, emptyState, needs, weekday } from "../shared/state";
import type { Habit, IsoDate, State } from "../shared/state";

interface Daily {
  id: string;
  name: string;
  note: string;
  part: string;
  days: number;
  missed?: number[];
  partly?: number[];
}

interface Round {
  id: string;
  name: string;
  note: string;
  part: string;
  cad: { every: number; since: number } | { on: number[] };
  times: number;
}

const DAILY: Daily[] = [
  {
    id: "water",
    name: "Water first",
    note: "A glass before the coffee",
    part: "belly",
    days: 52,
    missed: [33],
  },
  {
    id: "bed",
    name: "Make the bed",
    note: "Corners and all",
    part: "armR",
    days: 61,
    missed: [20, 41],
  },
  {
    id: "read",
    name: "Read",
    note: "Ten pages, on paper",
    part: "head",
    days: 29,
  },
  {
    id: "floss",
    name: "Floss",
    note: "Morning and night",
    part: "handR",
    days: 24,
    partly: [5, 12],
  },
  {
    id: "walk",
    name: "Walk",
    note: "Once around the lake",
    part: "thighR",
    days: 19,
    missed: [4],
  },
  {
    id: "stretch",
    name: "Stretch",
    note: "Five minutes, back first",
    part: "chest",
    days: 16,
    missed: [9],
  },
  {
    id: "phone",
    name: "Phone away",
    note: "It sleeps in the kitchen",
    part: "foreL",
    days: 13,
  },
  {
    id: "piano",
    name: "Piano",
    note: "Scales, then one song",
    part: "handL",
    days: 6,
  },
  {
    id: "sketch",
    name: "Sketch",
    note: "One line is enough",
    part: "foreR",
    days: 9,
    missed: [2, 3],
  },
  {
    id: "stairs",
    name: "Stairs",
    note: "Never the lift",
    part: "shinL",
    days: 3,
  },
];

const ROUNDS: Round[] = [
  {
    id: "run",
    name: "Run",
    note: "Five easy kilometres",
    part: "lungs",
    cad: { on: [2, 6] },
    times: 14,
  },
  {
    id: "soup",
    name: "Big soup",
    note: "Freeze half of it",
    part: "stomach",
    cad: { on: [0] },
    times: 6,
  },
  {
    id: "plants",
    name: "Plants",
    note: "The fern first, then the rest",
    part: "kidneys",
    cad: { every: 5, since: 5 },
    times: 8,
  },
  {
    id: "compost",
    name: "Compost",
    note: "Down to the shared bin",
    part: "gut",
    cad: { every: 4, since: 6 },
    times: 5,
  },
  {
    id: "letter",
    name: "Letter",
    note: "By hand, to someone far",
    part: "brain",
    cad: { every: 14, since: 9 },
    times: 3,
  },
];

const LINES = [
  { id: "a", name: "Morning", stops: ["water", "bed", "stretch", "floss"] },
  { id: "b", name: "Daytime", stops: ["stairs", "walk", "sketch", "piano"] },
  { id: "c", name: "Night", stops: ["floss", "read", "phone"] },
];

export const DONE_TODAY = ["stretch", "walk", "stairs"];

function dailyPast({ days, missed = [], partly = [] }: Daily): string {
  return Array.from({ length: days }, (_, i) =>
    missed.includes(i + 1) ? "0" : partly.includes(i + 1) ? "h" : "1",
  ).join("");
}

function roundPast({ cad, times }: Round, today: IsoDate): string {
  let past = "";
  let left = times;
  for (let ago = 1; left > 0; ago += 1) {
    const kept =
      "on" in cad
        ? cad.on.includes(weekday(today, ago))
        : ago >= cad.since && (ago - cad.since) % cad.every === 0;
    past += kept ? "1" : "0";
    left -= kept ? 1 : 0;
  }
  return past;
}

export function sampleState(today: IsoDate): State {
  const state = emptyState(today);
  const daily: Habit[] = DAILY.map((d) => ({
    id: d.id,
    name: d.name,
    note: d.note,
    part: d.part,
    cad: null,
    past: dailyPast(d),
  }));
  const rounds: Habit[] = ROUNDS.map((r) => ({
    id: r.id,
    name: r.name,
    note: r.note,
    part: r.part,
    cad: "on" in r.cad ? { on: [...r.cad.on] } : { every: r.cad.every },
    past: roundPast(r, today),
  }));
  state.habits = [...daily, ...rounds];
  state.lines = LINES.map((line) => ({ ...line, stops: [...line.stops] }));
  for (const habit of daily) {
    if (depth(state, habit) >= BONE || DONE_TODAY.includes(habit.id)) {
      state.did[habit.id] = needs(state, habit);
    }
  }
  state.log = [...DONE_TODAY];
  return state;
}
