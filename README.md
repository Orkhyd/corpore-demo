# Corpore

A habit tracker with three views of the same habits: a body, an old sea chart and an underground map. Live demo: https://corpore-demo.orkhyd.com

## What it does

- **Corpore:** each daily habit is a cutting on Leonardo's Vitruvian Man. It is skin at first, muscle after 7 kept days and bone after 30. Whatever is not daily is an organ on the circle, and it comes down when it is due.
- **Terra Cognita:** every kept day raises a small island, and thirty of them close into land. The scale at the bottom goes back in time.
- **Linea:** routines are underground lines and habits are their stops. Press the sign and ride through them one at a time. A habit on two lines is done once on each.
- **Honest counting:** a missed day takes two away, yesterday can still be corrected, and the day turns at four in the morning.

## How the demo works

The app's real Bun and Hono backend runs in your browser on SQLite WASM (`sql.js`). It opens with fifteen made-up habits, some of them already done today. Two of them, Read and Piano, change layer as soon as you mark them. Everything you change stays in your browser, and the Reset button in the banner brings the made-up habits back.

## Run locally

```
bun install
cd web && bun install && cd ..
bun run demo:build     # static site in web/dist-demo/
```

Serve `web/dist-demo/` with any static server. For the full app with its server, run `bun run build` and then `bun run start`.

## License

The code is MIT, see `LICENSE`. The pictures come from public-domain and CC BY 4.0 sources, credited in the app under List, then Picture credits. The fonts are under the SIL Open Font License, see `demo/licenses`.
