export function offline() {
  const sw = navigator.serviceWorker;
  if (!import.meta.env.PROD || !sw) return;
  let had = !!sw.controller;
  let used = false;
  let fresh = false;
  for (const t of ["pointerdown", "keydown"])
    addEventListener(
      t,
      () => {
        used = true;
      },
      { capture: true, once: true },
    );
  sw.addEventListener("controllerchange", () => {
    if (!had) had = true;
    else if (!used) location.reload();
    else fresh = true;
  });
  sw.register("/sw.js", { updateViaCache: "none" })
    .then((reg) =>
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) reg.update().catch(() => {});
        else if (fresh && !document.querySelector(".sheet.open, dialog[open]")) location.reload();
      }),
    )
    .catch((e) => console.warn("offline copy", e.message));
}
