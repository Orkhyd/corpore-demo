import type { Database } from "bun:sqlite";
import { createApp } from "../src/app";
import { createTables, save } from "../src/db";
import { localDay } from "../src/time";
import { sampleState } from "./seed";

export interface DemoClock {
  timeZone: string;
  now: () => Date;
}

export function prepareDemoDb(db: Database, { timeZone, now }: DemoClock): void {
  createTables(db);
  if (!db.query("SELECT 1 FROM state").get()) {
    save(db, { rev: 1, state: sampleState(localDay(timeZone, now())) });
  }
}

export function createDemoBackend(
  db: Database,
  { timeZone, now }: DemoClock,
): (req: Request) => Promise<Response> {
  const app = createApp({ db, env: { TZ: timeZone }, now });
  return async (req) => app.fetch(req);
}
