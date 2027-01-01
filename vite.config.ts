/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from "vite";

/** Folds the script and styles into index.html, so the built game is one file that opens anywhere. */
const singleFile = (): Plugin => ({
  name: "single-file",
  enforce: "post",
  generateBundle(_, bundle) {
    const html = bundle["index.html"];
    if (html?.type !== "asset") return;
    let text = String(html.source);
    for (const [name, f] of Object.entries(bundle)) {
      if (f.type === "chunk") {
        text = text.replace(new RegExp(`\\s*<script[^>]*${name}[^>]*></script>`), "");
        text = text.replace("</body>", () => `<script type="module">${f.code.replace(/<\/script/g, "<\\/script")}</script>\n</body>`);
      } else if (name.endsWith(".css")) {
        text = text.replace(new RegExp(`\\s*<link[^>]*${name}[^>]*>`), () => `\n<style>${f.source}</style>`);
      } else continue;
      delete bundle[name];
    }
    html.source = text;
  },
});

export default defineConfig({ base: "./", plugins: [singleFile()], build: { minify: false, modulePreload: false }, test: { testTimeout: 60000 } });
