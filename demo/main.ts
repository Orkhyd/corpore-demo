import type { Database } from "bun:sqlite";
import wasmUrl from "sql.js/dist/sql-wasm.wasm?url";
import { type DemoClock, createDemoBackend, prepareDemoDb } from "./backend";
import { startDemo } from "./kit/index";

const BROWSER_KEYS = ["corpore-state", "corpore-queue", "corpore-view"];

const clock: DemoClock = {
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  now: () => new Date(),
};

await startDemo({
  storageKey: "corpore-demo:db:v1",
  wasmUrl,
  prepare: (db) => prepareDemoDb(db as unknown as Database, clock),
  createHandler: (db) => createDemoBackend(db as unknown as Database, clock),
  reload: () => {
    for (const key of BROWSER_KEYS) {
      localStorage.removeItem(key);
    }
    location.reload();
  },
});

await import("../web/src/main.js");
