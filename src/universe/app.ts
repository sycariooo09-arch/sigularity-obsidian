// The Living Universe: ties THE ORIGIN, THE MIND and the interface together.
import { Origin } from "./origin";
import { Mind, Selection } from "./mind";
import { ATOMS, AtomId, Graph, NoteNode, UniverseHost, atomById } from "./types";

/** Obsidian restyles every real <button>, so tappable things are divs with role="button". */
export function tap(cls = "", parent?: HTMLElement, text?: string): HTMLElement {
  const e = document.createElement("div");
  e.setAttribute("role", "button");
  e.tabIndex = 0;
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  parent?.appendChild(e);
  return e;
}

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", parent?: HTMLElement, text?: string): HTMLElementTagNameMap[K] {
  if (tag === "button") return tap(cls, parent, text) as unknown as HTMLElementTagNameMap[K];
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  parent?.appendChild(e);
  return e;
}

export class UniverseApp {
  private root: HTMLElement;
  private origin: Origin;
  private mind: Mind;
  private graph: Graph;
  private flash: HTMLElement;
  private crumbs!: HTMLElement;
  private panel!: HTMLElement;
  private panelBody!: HTMLElement;
  private results!: HTMLElement;
  private search!: HTMLInputElement;
  private mapCanvas!: HTMLCanvasElement;
  private toastEl!: HTMLElement;
  private modal!: HTMLElement;
  private mapTimer = 0;
  private ro: ResizeObserver;
  private mode: "origin" | "mind" = "origin";
  private onKey = (e: KeyboardEvent) => this.key(e);

  constructor(container: HTMLElement, private host: UniverseHost, private reduced: boolean) {
    this.graph = host.graph();
    this.root = h("div", "u-root", container);
    if (reduced) this.root.classList.add("u-reduced");
    this.mind = new Mind(this.root, this.graph, reduced);
    this.mind.el.classList.add("u-hidden");
    this.buildUI();
    this.origin = new Origin(this.root, reduced, () => this.enter());
    this.flash = h("div", "u-flash", this.root);
    this.mind.onSelect = (s) => this.renderPanel(s);
    this.mind.onHoverName = (id) => { this.mind.hoverId = id; };
    this.ro = new ResizeObserver(() => { const w = this.root.clientWidth; this.mind.offsetX = w > 900 ? 172 : 0; this.mind.offsetY = w <= 720 ? Math.round(this.root.clientHeight * 0.2) : 0; this.origin.resize(); this.mind.resize(); });
    this.ro.observe(this.root);
    // keys only act while the universe has focus (so typing elsewhere in Obsidian is never hijacked)
    this.root.tabIndex = -1;
    this.root.addEventListener("keydown", (e) => {
      const t = e.target as HTMLElement;
      if ((e.key === "Enter" || e.key === " ") && t.getAttribute?.("role") === "button") { e.preventDefault(); e.stopPropagation(); t.click(); }
    }, true);
    this.root.addEventListener("keydown", this.onKey);
    this.root.addEventListener("pointerdown", (e) => { if ((e.target as HTMLElement).tagName !== "INPUT") this.root.focus({ preventScroll: true }); });
    window.setTimeout(() => this.root.focus({ preventScroll: true }), 50);
    this.origin.start();
    this.renderPanel({ kind: "none" });
  }

  // ------------------------------------------------------------ transitions
  async enter() {
    if (this.mode !== "origin") return;
    this.mode = "mind";
    await this.origin.plunge();
    this.flash.classList.add("is-on");
    this.origin.stop();
    this.origin.el.classList.add("u-hidden");
    this.root.classList.add("u-in-mind");
    this.mind.start();
    this.mind.resize();
    this.mind.intro();
    this.mapTimer = window.setInterval(() => this.drawMap(), 120);
    requestAnimationFrame(() => this.flash.classList.remove("is-on"));
    this.setCrumbs(this.mind.sel);
  }

  returnToOrigin() {
    if (this.mode !== "mind") return;
    this.mode = "origin";
    this.flash.classList.add("is-on", "is-dark");
    window.setTimeout(() => {
      this.mind.stop();
      this.mind.el.classList.add("u-hidden");
      this.root.classList.remove("u-in-mind");
      window.clearInterval(this.mapTimer);
      this.origin.reset();
      this.origin.el.classList.remove("u-hidden");
      this.origin.start();
      this.flash.classList.remove("is-on", "is-dark");
    }, this.reduced ? 50 : 500);
  }

  // ------------------------------------------------------------ interface
  private buildUI() {
    const ui = h("div", "u-ui", this.root);

    // top bar
    const top = h("div", "u-top", ui);
    const brand = h("button", "u-brand", top);
    h("span", "u-brand-mark", brand);
    h("span", "u-brand-text", brand, "SINGULARITY");
    brand.addEventListener("click", () => this.returnToOrigin());
    this.crumbs = h("nav", "u-crumbs", top);
    const sWrap = h("div", "u-search", top);
    this.search = h("input", "u-search-input", sWrap) as HTMLInputElement;
    this.search.placeholder = "Search your mind";
    this.search.id = "u-search";
    this.search.setAttribute("aria-label", "Search notes and atoms");
    this.results = h("div", "u-results", sWrap);
    this.search.addEventListener("input", () => this.renderResults());
    this.search.addEventListener("keydown", (e) => {
      if (e.key === "Enter") (this.results.querySelector("[role=button]") as HTMLElement | null)?.click();
      if (e.key === "Escape") { this.search.value = ""; this.renderResults(); this.search.blur(); }
    });
    const tools = h("div", "u-tools", top);
    const cap = h("button", "u-btn u-btn-accent", tools, "+ Thought");
    cap.setAttribute("aria-label", "Quick capture");
    cap.addEventListener("click", () => this.openCapture());
    const pal = h("button", "u-btn u-icon", tools, "⌘");
    pal.title = "Command palette (Ctrl/⌘ K)";
    pal.setAttribute("aria-label", "Command palette");
    pal.addEventListener("click", () => this.openPalette());

    // dock (floating sidebar)
    const dock = h("nav", "u-dock", ui);
    for (const a of [...ATOMS.slice(1), ATOMS[0]]) {
      const b = h("button", `u-dock-item u-atom-${a.id}`, dock);
      b.setAttribute("aria-label", a.name);
      h("span", "u-dock-dot", b);
      h("span", "u-dock-tip", b, a.name);
      b.addEventListener("click", () => this.goAtom(a.id));
    }
    const back = h("button", "u-dock-item u-dock-origin", dock);
    back.setAttribute("aria-label", "Return to The Origin");
    h("span", "u-dock-dot", back);
    h("span", "u-dock-tip", back, "The Origin");
    back.addEventListener("click", () => this.returnToOrigin());

    // details panel
    this.panel = h("aside", "u-panel", ui);
    const ph = h("button", "u-panel-grip", this.panel);
    ph.setAttribute("aria-label", "Collapse panel");
    ph.addEventListener("click", () => this.root.classList.toggle("u-panel-min"));
    this.panelBody = h("div", "u-panel-body", this.panel);

    // minimap + zoom
    const map = h("div", "u-map", ui);
    this.mapCanvas = h("canvas", "", map) as HTMLCanvasElement;
    this.mapCanvas.width = 300; this.mapCanvas.height = 220;
    this.mapCanvas.addEventListener("click", (e) => this.mapClick(e));
    const zoom = h("div", "u-zoom", ui);
    const zi = h("button", "u-btn u-icon", zoom, "+"); zi.setAttribute("aria-label", "Zoom in"); zi.addEventListener("click", () => this.mind.zoomBy(0.75));
    const zo = h("button", "u-btn u-icon", zoom, "−"); zo.setAttribute("aria-label", "Zoom out"); zo.addEventListener("click", () => this.mind.zoomBy(1.33));
    const zr = h("button", "u-btn u-icon", zoom, "◎"); zr.setAttribute("aria-label", "Reset view"); zr.addEventListener("click", () => this.mind.reset());

    this.toastEl = h("div", "u-toast", ui);
    this.modal = h("div", "u-modal", ui);
    this.modal.addEventListener("click", (e) => { if (e.target === this.modal) this.closeModal(); });
  }

  private setCrumbs(s: Selection) {
    this.crumbs.textContent = "";
    const add = (label: string, fn?: () => void) => {
      if (this.crumbs.childElementCount) h("span", "u-crumb-sep", this.crumbs, "›");
      const b = h("button", "u-crumb", this.crumbs, label);
      if (fn) b.addEventListener("click", fn); else b.classList.add("is-here");
    };
    add("Origin", () => this.returnToOrigin());
    add("Mind", s.kind === "none" ? undefined : () => this.mind.select({ kind: "none" }));
    if (s.kind === "atom") add(atomById(s.id).name);
    if (s.kind === "note") {
      const n = this.note(s.id)!;
      add(atomById(n.atom).name, () => this.goAtom(n.atom));
      add(n.name);
    }
  }

  private note(id: string) { return this.graph.notes.find((n) => n.id === id); }
  private neighbours(id: string) {
    const out: string[] = [], inn: string[] = [];
    for (const [a, b] of this.graph.links) { if (a === id && b !== id) out.push(b); if (b === id && a !== id) inn.push(a); }
    return { out: [...new Set(out)], inn: [...new Set(inn)] };
  }
  private degree(id: string) { const n = this.neighbours(id); return new Set([...n.out, ...n.inn]).size; }

  goAtom(id: AtomId) {
    if (this.mode === "origin") { this.enter().then(() => window.setTimeout(() => this.mind.select({ kind: "atom", id }), 600)); return; }
    this.mind.select({ kind: "atom", id });
  }
  goNote(id: string) { this.mind.select({ kind: "note", id }); }

  private noteRow(parent: HTMLElement, id: string, extra?: string) {
    const n = this.note(id); if (!n) return;
    const b = h("button", `u-row u-atom-${n.atom}`, parent);
    h("span", "u-row-dot", b);
    h("span", "u-row-name", b, n.name);
    if (extra) h("span", "u-row-meta", b, extra);
    b.addEventListener("click", () => this.goNote(id));
  }

  private renderPanel(s: Selection) {
    this.setCrumbs(s);
    this.root.classList.remove("u-panel-min");
    const p = this.panelBody;
    p.textContent = "";
    const notes = this.graph.notes;
    if (s.kind === "none") {
      h("div", "u-kicker", p, "Your mind");
      h("h2", "u-h", p, "The Living Universe");
      const st = h("div", "u-stats", p);
      const stat = (n: number | string, l: string) => { const d = h("div", "u-stat", st); h("div", "u-stat-n", d, String(n)); h("div", "u-stat-l", d, l); };
      stat(notes.length, "notes"); stat(new Set(this.graph.links.map((l) => l.join("→"))).size, "connections"); stat(ATOMS.length, "atoms");
      h("div", "u-sub", p, "Atoms");
      for (const a of ATOMS) {
        const b = h("button", `u-row u-atom-${a.id}`, p);
        h("span", "u-row-dot", b);
        h("span", "u-row-name", b, a.name);
        h("span", "u-row-meta", b, String(notes.filter((n) => n.atom === a.id).length));
        b.addEventListener("click", () => this.goAtom(a.id));
      }
      const lonely = notes.filter((n) => this.degree(n.id) === 0);
      if (lonely.length) {
        h("div", "u-sub", p, "Unconnected stars");
        h("p", "u-note", p, "These notes don't link to anything yet. Linking them makes your universe smarter.");
        for (const n of lonely.slice(0, 6)) this.noteRow(p, n.id);
      }
      h("div", "u-sub", p, "Recently changed");
      for (const n of [...notes].sort((a, b) => b.mtime - a.mtime).slice(0, 5)) this.noteRow(p, n.id, ago(n.mtime));
      return;
    }
    if (s.kind === "atom") {
      const a = atomById(s.id);
      const mine = notes.filter((n) => n.atom === s.id);
      h("div", `u-kicker u-atom-${a.id}`, p, `Atom ${a.num}`);
      h("h2", "u-h", p, a.name);
      h("p", "u-note", p, a.tagline);
      if (s.id === "beginning") h("p", "u-note", p, "New thoughts are born here. Any note that isn't in another atom lives here until you move it, or until enough related thoughts gather to form a new atom.");
      // bridges to other atoms
      const bridges = new Map<AtomId, number>();
      for (const [x, y] of this.graph.links) {
        const ax = this.note(x)?.atom, ay = this.note(y)?.atom;
        if (ax === s.id && ay && ay !== s.id) bridges.set(ay, (bridges.get(ay) ?? 0) + 1);
        if (ay === s.id && ax && ax !== s.id) bridges.set(ax, (bridges.get(ax) ?? 0) + 1);
      }
      if (bridges.size) {
        h("div", "u-sub", p, "Bridges to other atoms");
        const chips = h("div", "u-chips", p);
        for (const [id, c] of [...bridges].sort((x, y) => y[1] - x[1])) {
          const b = h("button", `u-chip u-atom-${id}`, chips, `${atomById(id).name} · ${c}`);
          b.addEventListener("click", () => this.goAtom(id));
        }
      }
      h("div", "u-sub", p, `${mine.length} ${mine.length === 1 ? "note" : "notes"}`);
      if (!mine.length) h("p", "u-note", p, "Empty for now. Notes you add to this atom will appear as glowing particles around it.");
      for (const n of mine.sort((x, y) => this.degree(y.id) - this.degree(x.id))) this.noteRow(p, n.id, `${this.degree(n.id)} links`);
      return;
    }
    const n = this.note(s.id); if (!n) return;
    const a = atomById(n.atom);
    const nb = this.neighbours(n.id);
    const head = h("button", `u-kicker u-atom-${a.id} u-link`, p, a.name);
    head.addEventListener("click", () => this.goAtom(a.id));
    h("h2", "u-h", p, n.name);
    h("p", "u-note u-mono", p, `${n.words.toLocaleString()} words · changed ${ago(n.mtime)}`);
    const open = h("button", "u-btn u-btn-accent u-wide", p, this.host.live ? "Open note" : "Open note (in Obsidian)");
    open.addEventListener("click", () => { this.host.openNote(n.id); if (!this.host.live) this.toast("In the Obsidian plugin this opens the real note."); });
    h("div", "u-sub", p, `Links to · ${nb.out.length}`);
    if (!nb.out.length) h("p", "u-note", p, "No outgoing links.");
    for (const id of nb.out) this.noteRow(p, id, atomById(this.note(id)!.atom).name);
    h("div", "u-sub", p, `Linked from · ${nb.inn.length}`);
    if (!nb.inn.length) h("p", "u-note", p, "Nothing links here yet.");
    for (const id of nb.inn) this.noteRow(p, id, atomById(this.note(id)!.atom).name);
  }

  private renderResults() {
    const q = this.search.value.trim().toLowerCase();
    this.results.textContent = "";
    this.results.classList.toggle("is-open", !!q);
    if (!q) return;
    const atoms = ATOMS.filter((a) => a.name.toLowerCase().includes(q));
    const notes = this.graph.notes.filter((n) => n.name.toLowerCase().includes(q)).slice(0, 8);
    if (!atoms.length && !notes.length) { h("div", "u-note u-pad", this.results, "Nothing found. Capture it as a new thought?"); return; }
    for (const a of atoms) {
      const b = h("button", `u-row u-atom-${a.id}`, this.results); h("span", "u-row-dot", b); h("span", "u-row-name", b, a.name); h("span", "u-row-meta", b, "Atom");
      b.addEventListener("click", () => { this.clearSearch(); this.goAtom(a.id); });
    }
    for (const n of notes) {
      const b = h("button", `u-row u-atom-${n.atom}`, this.results); h("span", "u-row-dot", b); h("span", "u-row-name", b, n.name); h("span", "u-row-meta", b, atomById(n.atom).name);
      b.addEventListener("click", () => { this.clearSearch(); if (this.mode === "origin") this.enter().then(() => window.setTimeout(() => this.goNote(n.id), 600)); else this.goNote(n.id); });
    }
  }
  private clearSearch() { this.search.value = ""; this.renderResults(); this.search.blur(); }

  // ------------------------------------------------------------ capture & palette
  openCapture() {
    this.modal.textContent = "";
    const box = h("div", "u-dialog", this.modal);
    h("div", "u-kicker u-atom-beginning", box, "The Beginning");
    h("h2", "u-h", box, "A new thought");
    const input = h("input", "u-input", box) as HTMLInputElement;
    input.id = "u-capture";
    input.placeholder = "An idea, a question, something to research…";
    const row = h("div", "u-dialog-row", box);
    h("span", "u-note", row, this.host.live ? "Saved as a new note in The Beginning." : "Prototype: it appears in your universe but isn't saved.");
    const go = h("button", "u-btn u-btn-accent", row, "Create");
    const submit = async () => {
      const v = input.value.trim(); if (!v) return;
      this.closeModal();
      const n = await this.host.capture(v);
      if (!n) return;
      this.graph = this.host.graph();
      if (this.mode === "origin") await this.enter();
      this.mind.addNote(n);
      this.mind.select({ kind: "atom", id: "beginning" });
      this.toast("A new thought was born in The Beginning ✦");
    };
    go.addEventListener("click", submit);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); if (e.key === "Escape") this.closeModal(); });
    this.modal.classList.add("is-open");
    window.setTimeout(() => input.focus(), 30);
  }

  openPalette() {
    const cmds: [string, () => void][] = [
      ...ATOMS.map((a) => [`Go to ${a.name}`, () => this.goAtom(a.id)] as [string, () => void]),
      ["New thought", () => this.openCapture()],
      ["Overview of my mind", () => { if (this.mode === "origin") this.enter(); else this.mind.select({ kind: "none" }); }],
      ["Return to The Origin", () => this.returnToOrigin()],
      ["Show or hide all note names", () => { this.mind.showAllLabels = !this.mind.showAllLabels; }],
    ];
    this.modal.textContent = "";
    const box = h("div", "u-dialog", this.modal);
    const input = h("input", "u-input", box) as HTMLInputElement;
    input.id = "u-palette";
    input.placeholder = "Type a command";
    const list = h("div", "u-cmds", box);
    const render = () => {
      list.textContent = "";
      const q = input.value.toLowerCase();
      for (const [label, fn] of cmds.filter(([l]) => l.toLowerCase().includes(q))) {
        const b = h("button", "u-row", list); h("span", "u-row-name", b, label);
        b.addEventListener("click", () => { this.closeModal(); fn(); });
      }
    };
    input.addEventListener("input", render);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") (list.querySelector("[role=button]") as HTMLElement | null)?.click(); if (e.key === "Escape") this.closeModal(); });
    render();
    this.modal.classList.add("is-open");
    window.setTimeout(() => input.focus(), 30);
  }

  private closeModal() { this.modal.classList.remove("is-open"); this.root.focus({ preventScroll: true }); }

  private key(e: KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); this.openPalette(); return; }
    const typing = (e.target as HTMLElement)?.tagName === "INPUT";
    if (typing) return;
    if (e.key === "Escape") {
      if (this.modal.classList.contains("is-open")) this.closeModal();
      else if (this.mode === "mind") { const s = this.mind.sel; if (s.kind === "note") this.goAtom(this.note(s.id)!.atom); else if (s.kind === "atom") this.mind.select({ kind: "none" }); else this.returnToOrigin(); }
    }
    if (e.key === "Enter" && this.mode === "origin") this.enter();
    if (e.key === "/") { e.preventDefault(); this.search.focus(); }
    if (e.key === "n") { e.preventDefault(); this.openCapture(); }
    if (e.key === "+" || e.key === "=") this.mind.zoomBy(0.8);
    if (e.key === "-") this.mind.zoomBy(1.25);
    const idx = "12345".indexOf(e.key);
    if (idx >= 0) this.goAtom((["crypto", "gym", "school", "music", "beginning"] as AtomId[])[idx]);
  }

  private toast(msg: string) {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add("is-on");
    window.clearTimeout((this.toastEl as any)._t);
    (this.toastEl as any)._t = window.setTimeout(() => this.toastEl.classList.remove("is-on"), 2800);
  }

  // ------------------------------------------------------------ minimap
  private mapXY(x: number, z: number) { const W = this.mapCanvas.width, H = this.mapCanvas.height, s = Math.min(W, H) / 560; return [W / 2 + x * s, H / 2 + z * s]; }
  private drawMap() {
    const c = this.mapCanvas.getContext("2d"); if (!c) return;
    const d = this.mind.mapData();
    const W = this.mapCanvas.width, H = this.mapCanvas.height;
    c.clearRect(0, 0, W, H);
    for (const n of d.notes) { const [x, y] = this.mapXY(n.x, n.z); c.fillStyle = n.color; c.globalAlpha = 0.6; c.fillRect(x - 1.5, y - 1.5, 3, 3); }
    c.globalAlpha = 1;
    for (const a of d.atoms) {
      const [x, y] = this.mapXY(a.x, a.z);
      const g = c.createRadialGradient(x, y, 0, x, y, 16); g.addColorStop(0, a.color); g.addColorStop(1, "transparent");
      c.fillStyle = g; c.beginPath(); c.arc(x, y, 16, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#fff"; c.beginPath(); c.arc(x, y, 2.5, 0, Math.PI * 2); c.fill();
    }
    const [cx, cy] = this.mapXY(d.cam.x, d.cam.z), [tx, ty] = this.mapXY(d.cam.tx, d.cam.tz);
    c.strokeStyle = "rgba(255,255,255,.55)"; c.lineWidth = 1.5; c.setLineDash([3, 3]);
    c.beginPath(); c.moveTo(Math.max(4, Math.min(W - 4, cx)), Math.max(4, Math.min(H - 4, cy))); c.lineTo(tx, ty); c.stroke(); c.setLineDash([]);
    c.strokeStyle = "#fff"; c.beginPath(); c.arc(tx, ty, 6, 0, Math.PI * 2); c.stroke();
  }
  private mapClick(e: MouseEvent) {
    const r = this.mapCanvas.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * this.mapCanvas.width, y = ((e.clientY - r.top) / r.height) * this.mapCanvas.height;
    let best: AtomId | null = null, bd = 1e9;
    for (const a of ATOMS) { const [ax, ay] = this.mapXY(a.pos[0], a.pos[2]); const dd = Math.hypot(ax - x, ay - y); if (dd < bd) { bd = dd; best = a.id; } }
    if (best) this.goAtom(best);
  }

  refresh() { this.graph = this.host.graph(); this.mind.setGraph(this.graph); if (this.mode === "mind") this.renderPanel(this.mind.sel); }

  destroy() {
    window.clearInterval(this.mapTimer);
    this.ro.disconnect();
    this.origin.destroy();
    this.mind.destroy();
    this.root.remove();
  }
}

function ago(ms: number) {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export type { NoteNode };
