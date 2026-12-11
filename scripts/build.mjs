import { build } from "esbuild";
import { cp, mkdir, rm } from "node:fs/promises";

await rm("dist", { recursive: true, force: true });
await mkdir("dist/licenses", { recursive: true });

// No minification: the shipped bundle stays readable in the browser's own
// debugger, and the size saving would be noise next to the 1.38 MB dictionary.
await build({
  entryPoints: {
    background: "src/background.ts",
    overlay: "src/overlay.ts",
    popup: "src/popup.ts",
  },
  bundle: true,
  format: "iife",
  target: "firefox140",
  outdir: "dist",
  legalComments: "inline",
});

await cp("static", "dist", { recursive: true });
await cp("vendor/migemo-dict/migemo-compact-dict", "dist/migemo-compact-dict");
await cp("vendor/migemo-dict/LICENSE", "dist/licenses/yet-another-migemo-dict-LICENSE");
await cp("vendor/migemo-dict/LICENSE_Mozc", "dist/licenses/LICENSE_Mozc");
await cp("vendor/migemo-dict/LICENSE_UniDic", "dist/licenses/LICENSE_UniDic");
await cp("node_modules/jsmigemo/LICENSE", "dist/licenses/jsmigemo-LICENSE");
await cp("THIRD_PARTY.md", "dist/THIRD_PARTY.md");
await cp("LICENSE", "dist/LICENSE");
console.log("built dist/");
