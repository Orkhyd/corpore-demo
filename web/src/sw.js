const FILES = __FILES__;
const BOX = "corpore-app";
const at = (path) => `${path}?v=${FILES[path]}`;
const fit = (r, path) =>
  r.ok &&
  !r.redirected &&
  (path === "/" || !(r.headers.get("content-type") ?? "").startsWith("text/html"));

async function mark(r) {
  const sum = await crypto.subtle.digest("SHA-256", await r.arrayBuffer());
  return [...new Uint8Array(sum)]
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
async function bring(box, path) {
  if (await box.match(at(path), { ignoreVary: true })) return;
  let r = await fetch(path);
  if (!fit(r, path) || (await mark(r.clone())) !== FILES[path]) {
    r = await fetch(path, { cache: "reload" });
    if (!fit(r, path)) throw new Error(`no ${path}`);
  }
  if (path === "/") {
    const page = await r.clone().text();
    const parts = page.match(/\/assets\/[\w.-]+/g) ?? [];
    if (!parts.length || parts.some((p) => !FILES[p])) throw new Error("another version");
  }
  await box.put(at(path), r);
}
async function fill() {
  const box = await caches.open(BOX);
  const left = Object.keys(FILES);
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      while (left.length) await bring(box, left.shift());
    }),
  );
  await self.skipWaiting();
}
async function tidy() {
  const box = await caches.open(BOX);
  const live = new Set(Object.keys(FILES).map((p) => new URL(at(p), location.origin).href));
  for (const q of await box.keys()) if (!live.has(q.url)) await box.delete(q);
  await self.clients.claim();
}
async function give(path, request) {
  const box = await caches.open(BOX);
  return (await box.match(at(path), { ignoreVary: true })) ?? fetch(request);
}

self.addEventListener("install", (e) => e.waitUntil(fill()));
self.addEventListener("activate", (e) => e.waitUntil(tidy()));
self.addEventListener("fetch", (e) => {
  const { request } = e;
  const { origin, pathname, search } = new URL(request.url);
  if (request.method !== "GET" || origin !== location.origin || !FILES[pathname]) return;
  if (request.mode === "navigate" && (pathname !== "/" || search)) return;
  e.respondWith(give(pathname, request));
});
