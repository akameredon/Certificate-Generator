// Build script — bundles Electron main + preload using esbuild.
// node:sqlite and other Node built-ins are automatically external when
// platform is set to "node", so no native modules are bundled.
import { build } from "esbuild";

const sharedConfig = {
  bundle: true,
  platform: "node",
  target: "node22",   // Electron 36 embeds Node 22
  format: "cjs",
  sourcemap: true,
  // Electron's own modules must always be external
  external: ["electron"],
};

// Electron main process (imports server inline → one bundle)
await build({
  ...sharedConfig,
  entryPoints: ["src/main.ts"],
  outfile: "dist/main.js",
});

// Preload — runs in renderer context, must be separate
await build({
  ...sharedConfig,
  entryPoints: ["src/preload.ts"],
  outfile: "dist/preload.js",
});

console.log("✅  Electron build complete → dist/");
