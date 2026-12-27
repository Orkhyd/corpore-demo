import "./demo.css";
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
  banner: {
    appName: "Corpore",
    tagline: "Habits sink from skin to muscle to bone · three views",
    accent: "#8E2B27",
    tone: "light",
    repoUrl: "https://github.com/Orkhyd/corpore-demo",
    tips: [
      "Tap the title to switch between the Vitruvian body, Terra Cognita’s sea chart and Linea’s underground map.",
      "Place Piano on the body for day 7, from skin to muscle. Place Read for day 30, from muscle to bone.",
      "Tap the Plants label under the kidneys. It’s due today and repeats every five days.",
      "Choose Add in Corpore, pick a free body part and name a habit. Find it on the chart and the line.",
    ],
  },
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
