import { join } from "node:path";
import { createApp } from "./app";
import { openDb } from "./db";

const env = process.env;
const db = openDb(join(env.DATA_DIR || "./data", "corpore.db"));
const app = createApp({ db, env });

export default {
  port: Number(env.PORT ?? 4800),
  hostname: env.HOST ?? "0.0.0.0",
  fetch: app.fetch,
};
