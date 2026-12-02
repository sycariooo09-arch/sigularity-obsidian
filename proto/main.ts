import { UniverseApp } from "../src/universe/app";
import { Graph, NoteNode, UniverseHost } from "../src/universe/types";
import vault from "./vault.json";

const graph: Graph = vault as Graph;
let n = 0;
const host: UniverseHost = {
  live: false,
  graph: () => graph,
  openNote: () => {},
  capture: async (text) => {
    const note: NoteNode = { id: `The Beginning/thought-${++n}.md`, name: text.slice(0, 60), atom: "beginning", words: text.split(/\s+/).length, mtime: Date.now() };
    graph.notes.push(note);
    return note;
  },
};
const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
const app = new UniverseApp(document.getElementById("app")!, host, reduced);
(window as any).__app = app;

// design notes (prototype only)
const notes = document.getElementById("design")!;
const open = () => notes.classList.add("is-open");
document.querySelectorAll("[data-design]").forEach((b) => b.addEventListener("click", open));
notes.querySelector(".d-close")!.addEventListener("click", () => notes.classList.remove("is-open"));
const tools = document.querySelector(".u-tools");
if (tools) { const b = document.createElement("div"); b.setAttribute("role", "button"); b.tabIndex = 0; b.className = "u-btn u-icon"; b.textContent = "i"; b.title = "Design notes"; b.setAttribute("aria-label", "Design notes"); b.addEventListener("click", open); tools.appendChild(b); }
