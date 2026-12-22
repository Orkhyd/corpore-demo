import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { apply, emptyState, roll } from "../shared/state";
import type { IsoDate, Sent, State } from "../shared/state";

export interface Saved {
  rev: number;
  state: State;
}

export interface Outcome extends Saved {
  dropped: string[];
}

export function createTables(db: Database): void {
  db.run(`CREATE TABLE IF NOT EXISTS state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    rev INTEGER NOT NULL,
    json TEXT NOT NULL
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS ops (
    key TEXT PRIMARY KEY,
    day TEXT NOT NULL,
    at TEXT NOT NULL,
    applied INTEGER NOT NULL,
    json TEXT NOT NULL
  )`);
  db.run("CREATE TABLE IF NOT EXISTS nights (day TEXT PRIMARY KEY, json TEXT NOT NULL)");
}

export function openDb(path: string): Database {
  if (path !== ":memory:") {
    mkdirSync(dirname(path), { recursive: true });
  }
  const db = new Database(path, { create: true });
  db.run("PRAGMA journal_mode = WAL");
  createTables(db);
  return db;
}

function load(db: Database, today: IsoDate): Saved {
  const row = db.query<{ rev: number; json: string }, []>("SELECT rev, json FROM state").get();
  return row ? { rev: row.rev, state: JSON.parse(row.json) } : { rev: 0, state: emptyState(today) };
}

export function save(db: Database, saved: Saved): void {
  db.query(
    "INSERT INTO state (id, rev, json) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET rev = excluded.rev, json = excluded.json",
  ).run(saved.rev, JSON.stringify(saved.state));
}

function keepNight(db: Database, state: State, next: IsoDate): void {
  if (next > state.day) {
    db.query("INSERT OR REPLACE INTO nights (day, json) VALUES (?, ?)").run(
      state.day,
      JSON.stringify(state),
    );
  }
}

export function read(db: Database, today: IsoDate): Saved {
  return db.transaction(() => {
    const saved = load(db, today);
    keepNight(db, saved.state, today);
    if (roll(saved.state, today) || saved.rev === 0) {
      saved.rev += 1;
      save(db, saved);
    }
    return saved;
  })();
}

export function write(db: Database, sent: Sent[], today: IsoDate, at: string): Outcome {
  return db.transaction(() => {
    const saved = load(db, today);
    const dropped: string[] = [];
    const known = db.query<{ applied: number }, [string]>("SELECT applied FROM ops WHERE key = ?");
    const log = db.query("INSERT INTO ops (key, day, at, applied, json) VALUES (?, ?, ?, ?, ?)");
    for (const { key, day, op } of sent) {
      const before = known.get(key);
      if (before) {
        if (!before.applied) {
          dropped.push(key);
        }
        continue;
      }
      keepNight(db, saved.state, day);
      const ok = apply(saved.state, op, day);
      log.run(key, day, at, ok ? 1 : 0, JSON.stringify(op));
      if (!ok) {
        dropped.push(key);
      }
    }
    keepNight(db, saved.state, today);
    roll(saved.state, today);
    saved.rev += 1;
    save(db, saved);
    return { ...saved, dropped };
  })();
}
