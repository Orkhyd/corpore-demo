import type { Database } from "bun:sqlite";
import { createHash, timingSafeEqual } from "node:crypto";
import { statSync } from "node:fs";
import { resolve, sep } from "node:path";
import { Hono } from "hono";
import type { Context } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { fromDayNumber, isValidDate, toDayNumber } from "../shared/state";
import type { IsoDate, Op, Sent } from "../shared/state";
import { read, write } from "./db";
import { DEFAULT_TZ, localDay } from "./time";

export interface AppOptions {
  db: Database;
  env?: Record<string, string | undefined>;
  now?: () => Date;
}

class HttpError extends Error {
  constructor(
    readonly status: 400 | 404,
    message: string,
  ) {
    super(message);
  }
}

const OPS_MAX = 500;
const LATE_DAYS = 31;
const OP_NAMES = new Set([
  "do",
  "past",
  "set",
  "add",
  "remove",
  "order",
  "board",
  "rename",
  "line",
  "drop",
  "heart",
]);
const COOKIE = "corpore_token";
const YEAR = 31_536_000;

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy":
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
};

function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

function parseSent(value: unknown, today: IsoDate): Sent {
  const { key, day, op } = (value ?? {}) as Partial<Sent>;
  if (typeof key !== "string" || !/^[\w-]{6,64}$/.test(key)) {
    throw new HttpError(400, "each change needs a key");
  }
  if (!isValidDate(day)) {
    throw new HttpError(400, "each change needs a day in YYYY-MM-DD format");
  }
  if (typeof op !== "object" || op === null || !OP_NAMES.has((op as Op).t)) {
    throw new HttpError(400, "unknown change");
  }
  const n = toDayNumber(today);
  const at = Math.max(n - LATE_DAYS, Math.min(n + 1, toDayNumber(day)));
  return { key, day: fromDayNumber(at), op };
}

async function readSent(c: Context, today: IsoDate): Promise<Sent[]> {
  if (!(c.req.header("Content-Type") ?? "").startsWith("application/json")) {
    throw new HttpError(400, "body must be sent as application/json");
  }
  let body: { ops?: unknown };
  try {
    body = await c.req.json();
  } catch {
    throw new HttpError(400, "body must be valid JSON");
  }
  if (!Array.isArray(body?.ops) || body.ops.length > OPS_MAX) {
    throw new HttpError(400, `ops must be a list of at most ${OPS_MAX} changes`);
  }
  return body.ops.map((o) => parseSent(o, today));
}

function staticFile(root: string, pathname: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    throw new HttpError(400, "bad path");
  }
  if (decoded.includes("\0") || decoded.split(/[\\/]/).includes("..")) {
    throw new HttpError(404, "not found");
  }
  const candidate = resolve(root, `.${decoded}`);
  if (candidate !== root && !candidate.startsWith(`${root}${sep}`)) {
    throw new HttpError(404, "not found");
  }
  try {
    return statSync(candidate).isFile() ? candidate : null;
  } catch {
    return null;
  }
}

export function createApp({ db, env = {}, now = () => new Date() }: AppOptions): Hono {
  const app = new Hono();
  const token = env.CORPORE_TOKEN ?? "";
  const tz = env.TZ || DEFAULT_TZ;
  const staticRoot =
    env.STATIC_DIR || env.NODE_ENV === "production"
      ? resolve(env.STATIC_DIR || resolve(import.meta.dir, "..", "web", "dist"))
      : null;

  const today = () => localDay(tz, now());

  app.use("*", async (c, next) => {
    await next();
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      c.header(name, value);
    }
  });

  app.get("/api/health", (c) => c.json({ ok: true }));

  app.get("/api/login", (c) => {
    const given = c.req.query("token") ?? "";
    if (token !== "" && !safeEqual(given, token)) {
      return c.json({ error: "locked" }, 401);
    }
    if (token !== "") {
      setCookie(c, COOKIE, given, {
        httpOnly: true,
        sameSite: "Lax",
        path: "/",
        maxAge: YEAR,
      });
    }
    return c.redirect("/", 302);
  });

  app.use("/api/*", async (c, next) => {
    if (token === "") {
      return next();
    }
    const header = c.req.header("Authorization") ?? "";
    const bearer = header.startsWith("Bearer ") ? header.slice(7) : null;
    const cookie = getCookie(c, COOKIE);
    const ok =
      (bearer !== null && safeEqual(bearer, token)) ||
      (cookie !== undefined && safeEqual(cookie, token));
    if (!ok) {
      return c.json({ error: "locked" }, 401);
    }
    return next();
  });

  app.use("/api/*", async (c, next) => {
    await next();
    c.header("Cache-Control", "no-store");
  });

  app.get("/api/state", (c) => c.json(read(db, today())));

  app.post("/api/ops", async (c) => {
    const day = today();
    const sent = await readSent(c, day);
    return c.json(write(db, sent, day, now().toISOString()));
  });

  app.all("/api/*", () => {
    throw new HttpError(404, "not found");
  });

  if (staticRoot !== null) {
    const root = staticRoot;
    app.on(["GET", "HEAD"], "*", async (c) => {
      const pathname = new URL(c.req.url).pathname;
      const file = staticFile(root, pathname);
      const headers: Record<string, string> = {};
      let path = file;
      if (path === null) {
        if (pathname.startsWith("/assets/")) {
          throw new HttpError(404, "not found");
        }
        path = staticFile(root, "/index.html");
        if (path === null) {
          throw new HttpError(404, "not found");
        }
      }
      const isManifest = path.endsWith(".webmanifest");
      const isCurrent = [resolve(root, "index.html"), resolve(root, "sw.js")].includes(path);
      if (isCurrent || isManifest) {
        headers["Cache-Control"] = "no-cache";
      } else if (pathname.startsWith("/assets/")) {
        headers["Cache-Control"] = "public, max-age=31536000, immutable";
      } else {
        headers["Cache-Control"] = "public, max-age=86400";
      }
      const bunFile = Bun.file(path);
      headers["Content-Type"] = isManifest
        ? "application/manifest+json; charset=utf-8"
        : bunFile.type;
      return new Response(c.req.method === "HEAD" ? null : bunFile, { headers });
    });
  }

  app.notFound((c) => c.json({ error: "not found" }, 404));

  app.onError((err, c) => {
    if (err instanceof HttpError) {
      return c.json({ error: err.message }, err.status);
    }
    console.error(err);
    return c.json({ error: "internal error" }, 500);
  });

  return app;
}
