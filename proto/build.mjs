import esbuild from "esbuild"; import fs from "fs";
const r = await esbuild.build({ entryPoints: ["proto/main.ts"], bundle: true, format: "iife", target: "es2019", minify: true, write: false, loader: { ".json": "json" } });
const js = r.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const css = fs.readFileSync("src/universe/universe.css", "utf8");
let html = fs.readFileSync("proto/template.html", "utf8");
html = html.replace("/*CSS*/", () => css).replace("/*JS*/", () => js);
fs.mkdirSync("proto/dist", { recursive: true });
fs.writeFileSync("proto/dist/singularity-universe.html", html);
// full standalone page for local testing
fs.writeFileSync("proto/dist/test.html", `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body>${html}</body></html>`);
console.log("bytes", html.length);
