import { build } from "esbuild";
import { spawnSync } from "node:child_process";

await build({
  entryPoints: ["test/matcher.test.ts", "test/picker.test.ts", "test/background.test.ts"],
  bundle: true,
  format: "esm",
  platform: "node",
  outdir: "test/.built",
  external: ["jsdom"],
});
const r = spawnSync(process.execPath, ["--test", "test/.built/matcher.test.js", "test/.built/picker.test.js", "test/.built/background.test.js"], { stdio: "inherit" });
process.exit(r.status ?? 1);
