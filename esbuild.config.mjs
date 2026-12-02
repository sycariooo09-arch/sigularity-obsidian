import esbuild from "esbuild";
const prod = process.argv[2] === "production";
await esbuild.build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: ["obsidian", "electron", "@codemirror/*", "@lezer/*"],
  format: "cjs",
  target: "es2018",
  sourcemap: prod ? false : "inline",
  minify: prod,
  outfile: "main.js",
  logLevel: "info",
});
// Standalone harness bundle (browser preview of the home screen, used for testing)
await esbuild.build({
  entryPoints: ["test/harness.ts"],
  bundle: true,
  format: "iife",
  target: "es2018",
  outfile: "test/harness.js",
  logLevel: "warning",
});
