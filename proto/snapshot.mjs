// Builds a titles-and-links-only snapshot of the SINGULARITY notes for the browser prototype.
import fs from "fs"; import path from "path";
const root = process.argv[2];
const files = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== "Templates") walk(p); } else if (e.name.endsWith(".md")) files.push(p); } })(root);
const atomOf = (rel) => rel.startsWith("Planet 1") ? "crypto" : rel.startsWith("Planet 2") ? "gym" : rel.startsWith("Planet 3") ? "school" : rel.startsWith("Planet 4") ? "music" : "beginning";
const notes = files.map((f) => { const rel = path.relative(root, f); const txt = fs.readFileSync(f, "utf8"); return { id: rel, name: path.basename(f, ".md"), atom: atomOf(rel), words: (txt.replace(/^---[\s\S]*?---/, "").match(/\S+/g) || []).length, mtime: fs.statSync(f).mtimeMs, txt }; });
const byName = new Map(notes.map((n) => [n.name.toLowerCase(), n.id]));
const links = [];
for (const n of notes) for (const m of n.txt.matchAll(/(?<!!)\[\[([^\]|#]+)/g)) { const t = byName.get(m[1].trim().toLowerCase()); if (t && t !== n.id) links.push([n.id, t]); }
const uniq = [...new Map(links.map((l) => [l.join("→"), l])).values()];
fs.writeFileSync(process.argv[3], JSON.stringify({ notes: notes.map(({ txt, ...r }) => r), links: uniq }));
console.log(notes.length, "notes", uniq.length, "links");
