import {
  LAYERS,
  cadence,
  dueWord,
  el,
  esc,
  fmt,
  isOrgan,
  nameOf,
  reduced,
  store,
  where,
} from "./store.js";
const OFTEN = ["", "Once a day", "Twice a day", "Three times a day", "Four times a day"];

export const X =
  '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M5 5 19 19M19 5 5 19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
const TICK =
  '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="m3 8.6 3.4 3.4L13 4.6" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>';

export const gauge = (id) => {
  const d = store.depth(id);
  const [a, b] = store.marks(id);
  const p =
    d < a
      ? d / a / 3
      : d < b
        ? (1 + (d - a) / (b - a)) / 3
        : Math.min(1, (2 + (d - b) / b / 2) / 3);
  return `<span class="gauge" role="img" aria-label="${store.get(id).cad ? `kept ${fmt.times(d)}` : `${fmt.days(d)} deep`}: ${LAYERS[store.layer(id)]}"><i></i><i></i><i></i><b style="left:${(p * 100).toFixed(1)}%"></b></span>`;
};

export const tally = (id) => {
  const h = store.get(id);
  const n = Math.min(35, h.past.length + 1);
  let g = "";
  for (let i = 0; i < n; i++) {
    const ago = n - 1 - i;
    const w = Math.floor(i / 7);
    const x = 10 + (i % 7) * 21 + (w % 2) * 176;
    const y = 6 + Math.floor(w / 2) * 40;
    const j = (k) => Math.sin(i * 12.9 + k * 78.2) * 1.6;
    g += store.done(id, ago)
      ? `<path d="M${x + j(1)} ${y + j(2)}q${j(3) + 1} 13 ${j(4) - 1} ${27 + j(5)}"/>`
      : `<circle cx="${x + j(1)}" cy="${y + 24}" r="1.5"/>`;
  }
  const rows = Math.ceil(Math.ceil(n / 7) / 2);
  return `<svg class="tally" viewBox="0 0 346 ${rows * 40}" role="img" aria-label="${store.kept(id)} days kept">${g}</svg>`;
};

const ORDER = [1, 2, 3, 4, 5, 6, 0];
const LET = ["S", "M", "T", "W", "T", "F", "S"];
const FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const cadHTML = (c) =>
  `<fieldset class="cad"><legend>${cadence(c)}</legend><div class="cad-days" role="group" aria-label="Certain days">${ORDER.map((d) => `<button type="button" data-d="${d}" aria-label="${FULL[d]}" aria-pressed="${!!c.on?.includes(d)}">${LET[d]}</button>`).join("")}</div><div class="cad-every" role="group" aria-label="Every so many days"><span>or every</span><button type="button" data-n="-1" aria-label="Fewer days">−</button><output>${c.every ?? "–"}</output><button type="button" data-n="1" aria-label="More days">+</button><span>days</span></div></fieldset>`;
const cadWire = (box, get, set) => {
  const f = box.querySelector(".cad:not(.often)");
  if (!f) return;
  f.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    let c = get();
    if (b.dataset.d) {
      const d = +b.dataset.d;
      const on = c.on ?? [];
      c = { on: on.includes(d) ? on.filter((x) => x !== d) : [...on, d] };
      if (!c.on.length) c = { every: 7 };
      if (c.on?.length === 7) return;
    } else {
      const list = [2, 3, 4, 5, 6, 7, 10, 14, 21, 30, 60, 90];
      const i = c.every ? list.indexOf(c.every) : list.indexOf(7) - +b.dataset.n;
      c = { every: list[Math.max(0, Math.min(list.length - 1, i + +b.dataset.n))] };
    }
    set(c);
    const key = b.dataset.d ? `[data-d="${b.dataset.d}"]` : `[data-n="${b.dataset.n}"]`;
    const g = box.querySelector(".cad:not(.often)");
    if (g === f) {
      f.outerHTML = cadHTML(c);
      cadWire(box, get, set);
    }
    box.querySelector(`.cad ${key}`)?.focus({ preventScroll: true });
  };
};

const linesHTML = (on) =>
  `<fieldset class="cad often"><legend>${OFTEN[on.length]}</legend><div class="cad-lines" role="group" aria-label="In these routines">${store.lines.map((l) => `<button type="button" data-l="${l.id}" aria-pressed="${on.includes(l.id)}">${esc(l.name)}</button>`).join("")}</div></fieldset>`;
const shortest = () => store.lines.reduce((a, b) => (b.stops.length < a.stops.length ? b : a)).id;
export function sheets(root, cls, opt = {}) {
  const box = el("div", `sheet ${cls}`);
  box.hidden = box.inert = true;
  root.append(box);
  let mode = null;
  let id = null;
  let draft = null;
  let back = null;
  let fixed = null;
  const wrap = (label, html) => {
    box.innerHTML = `<div class="sh-in" role="dialog" aria-label="${esc(label)}"><button class="sh-x" aria-label="Close">${X}</button><div class="sh-roll">${html}</div></div>`;
    box.querySelector(".sh-x").onclick = close;
  };
  const q = (s) => box.querySelector(s);
  const field = (c, label, value, hold, max) =>
    `<input class="${c}" id="${cls}-${c}" aria-label="${label}" placeholder="${hold}" maxlength="${max}" autocomplete="off" spellcheck="false" value="${esc(value)}">`;
  const draw = () => {
    if (mode === "habit") {
      const h = store.get(id);
      if (!h) return close();
      const on = store.done(id);
      const bone = !h.cad && store.layer(id) === 2;
      const st = store.status(id);
      const ls = store.linesOf(id);
      const y = !h.past
        ? ""
        : h.past[0] !== "1"
          ? "Yesterday is empty. Did you do it?"
          : bone || fixed === id
            ? "Yesterday is counted. Take it off?"
            : "";
      const doing =
        ls.length > 1
          ? `<div class="sh-calls">${ls
              .map((l) => {
                const p = store.passed(l.id, id);
                return `<button class="sh-do" data-l="${l.id}" aria-pressed="${p}">${esc(l.name)}<small>${p ? "done" : "to do"}</small></button>`;
              })
              .join("")}</div>`
          : `<button class="sh-do" aria-pressed="${on}">${on ? (bone ? "Kept today. Did you miss it?" : "Done today. Undo?") : st.due ? "Mark as done today" : `Due ${dueWord(id)}. Done early?`}</button>`;
      wrap(
        h.name,
        `${opt.specimen?.(h) ?? ""}<div class="sh-part">${opt.place?.(h) ?? nameOf(h.part)}</div>${field("sh-name", "Habit name", h.name, "", 16)}${field("sh-note", "What counts", h.note, "What counts as done?", 40)}
        ${h.cad ? cadHTML(h.cad) : opt.more ? "" : linesHTML(ls.map((l) => l.id))}${opt.more?.(h) ?? ""}<div class="sh-deep">${gauge(id)}<p>${where(id)}</p></div>${tally(id)}
        ${doing}${y ? `<button class="sh-cut sh-yest">${y}</button>` : ""}<button class="sh-cut sh-go">Let this habit go</button>`,
      );
      for (const b of box.querySelectorAll(".sh-do"))
        b.onclick = () =>
          b.dataset.l
            ? store.call(b.dataset.l, id, !store.passed(b.dataset.l, id))
            : store.toggle(id);
      opt.wireMore?.(box, h);
      for (const b of box.querySelectorAll(".cad-lines button"))
        b.onclick = () => store.board(b.dataset.l, id, b.getAttribute("aria-pressed") !== "true");
      if (y)
        q(".sh-yest").onclick = () => {
          fixed = id;
          store.yesterday(id, h.past[0] !== "1");
        };
      cadWire(
        box,
        () => store.get(id).cad,
        (c) => store.set(id, { cad: c }),
      );
      q(".sh-go").onclick = (e) => {
        if (e.target.dataset.sure) {
          const x = id;
          close();
          store.remove(x);
        } else {
          e.target.dataset.sure = 1;
          e.target.textContent = `Tap again to remove ${h.name} and its history`;
        }
      };
      q(".sh-name").onchange = (e) => store.set(id, { name: e.target.value });
      q(".sh-note").onchange = (e) => store.set(id, { note: e.target.value });
      for (const f of box.querySelectorAll("input"))
        f.onkeydown = (e) => {
          e.stopPropagation();
          if (e.key === "Enter") f.blur();
          if (e.key === "Escape") close();
        };
    } else if (mode === "new") {
      if (isOrgan(draft.part)) draft.cad ??= { every: 7 };
      else draft.on ??= [shortest()];
      wrap(
        "New habit",
        `<div class="sh-part">${opt.place?.(draft) ?? nameOf(draft.part)}${isOrgan(draft.part) || !opt.extra ? "" : ", every day"}</div>${field("sh-name", "Habit name", "", "New habit", 16)}${field("sh-note", "What counts", "", "What counts as done?", 40)}${isOrgan(draft.part) ? cadHTML(draft.cad) : opt.extra ? "" : linesHTML(draft.on)}${opt.extra?.(draft) ?? ""}<button class="sh-do">Start it</button>`,
      );
      cadWire(
        box,
        () => draft.cad,
        (c) => {
          draft.cad = c;
        },
      );
      opt.wire?.(box, draft, () => {
        const n = q(".sh-name").value;
        const m = q(".sh-note").value;
        draw();
        q(".sh-name").value = n;
        q(".sh-note").value = m;
      });
      const lines = () => {
        for (const b of box.querySelectorAll(".cad-lines button"))
          b.onclick = () => {
            const k = b.dataset.l;
            const l = draft.on;
            draft.on = !l.includes(k) ? [...l, k] : l.length > 1 ? l.filter((x) => x !== k) : l;
            b.closest(".cad").outerHTML = linesHTML(draft.on);
            lines();
            q(`.cad-lines [data-l="${k}"]`).focus({ preventScroll: true });
          };
      };
      lines();
      const go = () => {
        const name = q(".sh-name").value.trim();
        if (!name) return q(".sh-name").focus();
        const o = { ...draft, name, note: q(".sh-note").value.trim() };
        close();
        const n = store.add(o);
        if (n) opt.added?.(n);
      };
      q(".sh-do").onclick = go;
      for (const f of box.querySelectorAll("input"))
        f.onkeydown = (e) => {
          e.stopPropagation();
          if (e.key === "Enter") go();
          if (e.key === "Escape") close();
        };
    } else if (mode === "list") {
      const row = (h) =>
        `<li><button class="li-tick" data-id="${h.id}" aria-pressed="${store.done(h.id)}" aria-label="${esc(h.name)}, done today">${TICK}</button><button class="li-name" data-id="${h.id}"><b>${esc(h.name)}${h.cad ? `<i>${store.done(h.id) ? cadence(h.cad) : dueWord(h.id)}</i>` : store.times(h.id) > 1 ? `<i>${store.did(h.id)} of ${store.times(h.id)} today</i>` : ""}</b><span>${gauge(h.id)}</span></button></li>`;
      const kept = store.daily.filter((h) => store.layer(h.id) === 2 && store.done(h.id));
      const later = store.rounds.filter((h) => !store.done(h.id) && !store.status(h.id).due);
      const ask = store.all.filter((h) => !kept.includes(h) && !later.includes(h));
      wrap(
        "All habits",
        `<h3>Today</h3>${store.all.length ? "" : '<p class="li-why">Nothing here yet.</p>'}<ul>${ask.map(row).join("")}</ul>${kept.length ? `<h3>In your bones</h3><p class="li-why">Counted every day. Untick one if you missed it.</p><ul>${kept.map(row).join("")}</ul>` : ""}${
          later.length
            ? `<h3>Coming round</h3><ul>${later
                .sort((a, b) => store.status(a.id).until - store.status(b.id).until)
                .map(row)
                .join("")}</ul>`
            : ""
        }${store.free.length || store.freeOrgans.length ? '<button class="sh-do li-new">Add a habit</button>' : ""}<button class="sh-cut li-credits">Picture credits</button>`,
      );
      q(".li-credits").onclick = () => document.querySelector("#credits").showModal();
      for (const b of box.querySelectorAll(".li-tick"))
        b.onclick = () => store.toggle(b.dataset.id);
      for (const b of box.querySelectorAll(".li-name"))
        b.onclick = () => {
          const i = b.dataset.id;
          if (opt.open) {
            close();
            opt.open(i);
          } else show("habit", i);
        };
      if (q(".li-new"))
        q(".li-new").onclick = () => {
          close();
          opt.fresh();
        };
    }
  };
  const show = (m, a) => {
    back ??= document.activeElement;
    mode = m;
    fixed = null;
    if (m === "habit") id = a;
    if (m === "new") draft = a;
    draw();
    box.hidden = box.inert = false;
    box.offsetWidth;
    box.classList.add("open");
    (m === "new" ? q(".sh-name") : q(".sh-x")).focus({ preventScroll: true });
  };
  const close = () => {
    box.classList.remove("open");
    box.inert = true;
    mode = null;
    setTimeout(
      () => {
        if (!mode) box.hidden = true;
      },
      reduced() ? 0 : 320,
    );
    back?.focus?.({ preventScroll: true });
    back = null;
  };
  box.addEventListener("pointerdown", (e) => {
    if (e.target === box) close();
  });
  box.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && mode) {
      e.stopPropagation();
      close();
    }
  });
  store.on((w) => {
    if (!mode || mode === "new") return;
    if (w.removed && w.id === id) return;
    const a = document.activeElement;
    const key = box.contains(a) && a.className && [a.className, a.dataset.id, a.dataset.l];
    const top = q(".sh-roll")?.scrollTop;
    draw();
    if (top) q(".sh-roll").scrollTop = top;
    if (key)
      [...box.querySelectorAll(`.${key[0].split(" ")[0]}`)]
        .find((e) => e.dataset.id === key[1] && e.dataset.l === key[2])
        ?.focus({ preventScroll: true });
  });
  return {
    habit: (i) => show("habit", i),
    fresh: (d) => show("new", d),
    list: () => show("list"),
    close,
    get open() {
      return mode;
    },
  };
}
