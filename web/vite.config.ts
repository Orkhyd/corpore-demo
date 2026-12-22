import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Plugin, defineConfig } from "vite";

const SKIP = new Set(["/sw.js", "/icon-512.png", "/icon-maskable-512.png"]);

function offlineCopy(): Plugin {
  let out = "";
  let template = "";
  return {
    name: "corpore-offline-copy",
    apply: "build",
    configResolved(config) {
      out = join(config.root, config.build.outDir);
      template = readFileSync(join(config.root, "src", "sw.js"), "utf8");
    },
    closeBundle() {
      const files: Record<string, string> = {};
      for (const entry of readdirSync(out, { recursive: true, withFileTypes: true })) {
        if (!entry.isFile()) {
          continue;
        }
        const file = join(entry.parentPath, entry.name);
        const path = file.slice(out.length).replaceAll("\\", "/");
        if (!SKIP.has(path)) {
          const sum = createHash("sha256").update(readFileSync(file)).digest("hex").slice(0, 16);
          files[path === "/index.html" ? "/" : path] = sum;
        }
      }
      const sorted = Object.fromEntries(Object.entries(files).sort());
      writeFileSync(join(out, "sw.js"), template.replace("__FILES__", JSON.stringify(sorted)));
    },
  };
}

export default defineConfig({
  plugins: [offlineCopy()],
  server: {
    host: "0.0.0.0",
    port: 5173,
    proxy: {
      "/api": `http://127.0.0.1:${process.env.PORT ?? "4800"}`,
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2022",
    assetsInlineLimit: 0,
  },
});
