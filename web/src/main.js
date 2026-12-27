import "./fonts.css";
import "./shell.css";
import "./body.css";
import "./map.css";
import "./metro.css";
import * as body from "./body.js";
import * as map from "./map.js";
import * as metro from "./metro.js";
import { offline } from "./offline.js";
import { el, keep, kept, onLink, open, sync } from "./store.js";

const SET = [
  { id: "corpore", cls: "body-d", name: "Corpore", mod: body, tint: "#93a8b0" },
  { id: "cognita", cls: "map-d", name: "Terra Cognita", mod: map, tint: "#cfbb9b", pad: 18 },
  { id: "linea", cls: "metro-d", name: "Linea", mod: metro, tint: "#ffffff" },
];
const FONTS = [
  '600 20px "Grenze Gotisch"',
  '400 20px "IM Fell DW Pica"',
  'italic 400 20px "IM Fell DW Pica"',
  '600 20px "Inter Tight"',
  '500 15px "Instrument Sans"',
];
const GROUNDS = [
  "body/sheet.jpg",
  "body/wood.jpg",
  "map/paper.jpg",
  "map/title.webp",
  "map/scale.webp",
  "map/ribbon.webp",
].map((f) => Object.assign(new Image(), { src: `/img/${f}` }));
const loaded = (i) =>
  i.complete ||
  new Promise((r) => {
    i.onload = r;
    i.onerror = r;
  });
const $ = (q) => document.querySelector(q);
const stage = $(".stage");
const link = $(".link");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const known = (id) => SET.find((d) => d.id === id)?.id;
let view = known(location.hash.slice(1)) ?? known(kept("corpore-view")) ?? "corpore";
for (const d of SET) {
  d.fig = el("section", "piece");
  d.fig.setAttribute("aria-label", d.name);
  d.screen = el("div", `screen ${d.cls}`);
  d.fig.append(d.screen);
  stage.append(d.fig);
}
function title(d) {
  const h = d.screen.querySelector("h2") ?? d.screen.appendChild(el("h2"));
  const now = el("button", "vw-now", d.name);
  now.setAttribute("aria-label", `${d.name}. Change view`);
  now.setAttribute("aria-expanded", "false");
  now.insertAdjacentHTML(
    "beforeend",
    '<svg viewBox="0 0 12 8" aria-hidden="true"><path d="M1.5 1.5 6 6l4.5-4.5"/></svg>',
  );
  h.replaceChildren(now);
  const box = el("div", "vw");
  const list = el("nav", "vw-in");
  list.setAttribute("aria-label", "Views");
  for (const o of SET.filter((o) => o !== d)) {
    const b = el("button", `vw-${o.id}`, o.name);
    b.onclick = () => {
      go(o.id);
      o.screen.querySelector(".vw-now").focus({ preventScroll: true });
    };
    list.append(b);
  }
  box.append(list);
  d.screen.append(box);
  d.turn = (on) => {
    box.classList.toggle("in", on);
    now.setAttribute("aria-expanded", on);
  };
  now.onclick = () => {
    d.turn(true);
    list.firstChild.focus({ preventScroll: true });
  };
  box.onclick = (e) => {
    if (e.target === box) d.turn(false);
  };
  d.screen.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !box.classList.contains("in")) return;
    e.stopPropagation();
    d.turn(false);
    now.focus({ preventScroll: true });
  });
}
function size() {
  const vw = stage.clientWidth;
  const vh = stage.clientHeight;
  for (const d of SET) {
    const pad = vw < 560 ? 0 : (d.pad ?? 0);
    const free = vh - pad * 2;
    if (free <= 0 || !vw) return;
    const scale = vw < 480 ? 1.5 : Math.min(1.5, Math.max(0.8, free / 820));
    const s = Math.min(vw / 390, free / 600, scale);
    const h = Math.max(600, Math.round(free / s));
    const side = (vw / s - 390) / 2;
    const ext = side > 0.01 ? Math.ceil(side) + 1 : 0;
    const st = d.fig.style;
    st.setProperty("--s", s);
    st.setProperty("--h", `${h}px`);
    st.setProperty("--ext", `${ext}px`);
    st.setProperty("--pad", `${pad}px`);
    d.api?.layout?.(h, s, ext);
  }
}
function go(id, push = true) {
  view = id;
  keep("corpore-view", id);
  for (const d of SET) {
    d.fig.hidden = d.id !== id;
    d.turn?.(false);
    if (d.id === id) {
      document.documentElement.style.background = d.tint;
      $('meta[name="theme-color"]').content = d.tint;
    }
    d.api?.show?.(d.id === id);
  }
  if (push) history.replaceState(null, "", `#${id}`);
}
onLink((state, waiting) => {
  link.hidden = state === "ok" || (state === "wait" && !waiting);
  link.classList.toggle("out", state === "out");
  link.innerHTML =
    state === "out" ? "Signed out. <button>Sign in</button>" : "Not saved yet, still trying";
  const b = link.querySelector("button");
  if (b)
    b.onclick = () => {
      location.href = "/?signin";
    };
});
addEventListener("hashchange", () => {
  const id = location.hash.slice(1);
  if (id !== view && SET.some((d) => d.id === id)) go(id, false);
});
new ResizeObserver(size).observe(stage);
const credits = $("#credits");
credits.onclick = (e) => {
  if (e.target === credits || e.target.closest("button")) credits.close();
};

if (location.search) history.replaceState(null, "", `/${location.hash}`);
offline();
size();
go(view, false);
const letters = Promise.race([
  Promise.allSettled(FONTS.map((f) => document.fonts.load(f))),
  wait(3000),
]);
if (!(await open())) {
  const p = el("p", "fail", "Corpore can’t reach its server. <button>Try again</button>");
  stage.replaceChildren(p);
  p.querySelector("button").onclick = () => location.reload();
} else {
  await letters;
  await Promise.all(
    SET.map(async (d) => {
      try {
        d.api = await d.mod.mount(d.screen);
      } catch (e) {
        console.error(d.id, e);
        d.screen.replaceChildren(el("p", "fail", "This view could not start in this browser."));
      }
      title(d);
    }),
  );
  await Promise.race([Promise.all(GROUNDS.map(loaded)), wait(3000)]);
  size();
  go(view, false);
  sync();
}
document.documentElement.dataset.ready = "1";
