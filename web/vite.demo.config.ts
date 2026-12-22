import { copyFile, readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { type Plugin, defineConfig } from "vite";

const web = import.meta.dirname;
const demo = resolve(web, "..", "demo");
const outDir = resolve(web, "dist-demo");
const stub = (name: string) => resolve(demo, "stubs", name);

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

function replaceOnce(source: string, from: string, to: string): string {
  if (source.split(from).length !== 2) {
    throw new Error(`Texte attendu une seule fois dans index.html : ${from}`);
  }
  return source.replace(from, to);
}

function demoPage(): Plugin {
  return {
    name: "corpore-demo-page",
    transformIndexHtml: {
      order: "pre",
      handler(html, { server }) {
        const page = replaceOnce(html, 'src="/src/main.js"', 'src="../demo/main.ts"');
        if (server) {
          return page;
        }
        const charset = '<meta charset="UTF-8" />';
        const policy = `<meta http-equiv="Content-Security-Policy" content="${CONTENT_SECURITY_POLICY}" />`;
        return replaceOnce(page, charset, `${charset}\n    ${policy}`);
      },
    },
  };
}

function staticHosting(): Plugin {
  return {
    name: "corpore-demo-hosting",
    apply: "build",
    async generateBundle() {
      const licenses = resolve(demo, "licenses");
      for (const name of await readdir(licenses)) {
        this.emitFile({
          type: "asset",
          fileName: `licenses/${name}`,
          source: await readFile(resolve(licenses, name)),
        });
      }
    },
    async closeBundle() {
      await copyFile(resolve(outDir, "index.html"), resolve(outDir, "404.html"));
    },
  };
}

export default defineConfig({
  base: process.env.DEMO_BASE ?? "/",
  plugins: [demoPage(), staticHosting()],
  resolve: {
    alias: [
      { find: "bun:sqlite", replacement: resolve(demo, "kit", "sqlite.ts") },
      { find: "node:crypto", replacement: stub("node-crypto.ts") },
      { find: "node:fs", replacement: stub("node-fs.ts") },
      { find: "node:path", replacement: stub("node-path.ts") },
      { find: /^\.\/offline\.js$/, replacement: stub("offline.ts") },
    ],
  },
  server: {
    fs: { allow: [resolve(web, "..")] },
  },
  build: {
    outDir,
    emptyOutDir: true,
    target: "es2022",
    assetsInlineLimit: 0,
  },
});
