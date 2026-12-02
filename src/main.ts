import { App, ItemView, Modal, Notice, Plugin, PluginSettingTab, Setting, TFile, WorkspaceLeaf, debounce, normalizePath } from "obsidian";
import { UniverseApp } from "./universe/app";
import { AtomId, Graph, NoteNode, UniverseHost } from "./universe/types";

export const VIEW_TYPE = "singularity-universe";

type Dest = "core" | "trading" | "gym" | "school" | "music" | "observer" | "archive" | "mission";

interface Settings {
  openOnStartup: boolean;
  theme: boolean;
  reducedMotion: boolean;
  beginningFolder: string;
  atomFolders: Record<Exclude<AtomId, "beginning">, string>;
  targets: Record<Dest, string>;
}

const DEFAULTS: Settings = {
  openOnStartup: true,
  theme: true,
  reducedMotion: false,
  beginningFolder: "The Beginning",
  // a note belongs to an atom when its path contains this text (or its `atom:` property says so)
  atomFolders: { crypto: "Trading", gym: "Gym", school: "School", music: "Music" },
  targets: {
    core: "The Core", trading: "🟣 Trading Planet", gym: "🔴 Gym Planet", school: "🔵 School Planet",
    music: "💜 Music Planet", observer: "The Observer", archive: "The Archive", mission: "Mission Control",
  },
};

const ATOM_IDS: AtomId[] = ["crypto", "gym", "school", "music", "beginning"];

export default class SingularityPlugin extends Plugin {
  settings!: Settings;

  async onload() {
    await this.loadSettings();
    this.applyTheme();
    this.registerView(VIEW_TYPE, (leaf) => new UniverseView(leaf, this));
    this.addRibbonIcon("orbit", "Open Singularity", () => this.openUniverse());

    this.addCommand({ id: "open-universe", name: "Open the universe (The Origin)", callback: () => this.openUniverse() });
    this.addCommand({ id: "new-thought", name: "New thought in The Beginning", callback: () => new ThoughtModal(this).open() });
    const go: [Dest, string][] = [
      ["core", "The Core"], ["trading", "Crypto dashboard"], ["gym", "Gym dashboard"], ["school", "School dashboard"],
      ["music", "Music dashboard"], ["observer", "The Observer"], ["archive", "The Archive"], ["mission", "Mission Control"],
    ];
    for (const [id, name] of go) this.addCommand({ id: `open-${id}`, name: `Open ${name}`, callback: () => this.openDest(id) });
    this.addCommand({ id: "toggle-theme", name: "Toggle the Singularity theme", callback: async () => { this.settings.theme = !this.settings.theme; this.applyTheme(); await this.saveSettings(); } });

    // obsidian://singularity → back to the universe (used as a link inside notes)
    this.registerObsidianProtocolHandler("singularity", () => this.openUniverse());
    this.addSettingTab(new SingularitySettingTab(this.app, this));
    this.app.workspace.onLayoutReady(() => { if (this.settings.openOnStartup) this.openUniverse(); });
  }

  onunload() { document.body.classList.remove("singularity-theme"); }

  applyTheme() { document.body.classList.toggle("singularity-theme", this.settings.theme); }

  async openUniverse() {
    const ws = this.app.workspace;
    const existing = ws.getLeavesOfType(VIEW_TYPE);
    if (existing.length) { ws.revealLeaf(existing[0]); return; }
    const leaf = ws.getLeaf(false);
    await leaf.setViewState({ type: VIEW_TYPE, active: true });
    ws.revealLeaf(leaf);
  }

  findNote(name: string): TFile | null {
    return this.app.metadataCache.getFirstLinkpathDest(name, "")
      ?? this.app.vault.getMarkdownFiles().find((f) => f.basename.toLowerCase() === name.toLowerCase()) ?? null;
  }

  async openDest(d: Dest) {
    const f = this.findNote(this.settings.targets[d]);
    if (!f) { new Notice(`Singularity: couldn't find "${this.settings.targets[d]}". Check the plugin settings.`); return; }
    await this.app.workspace.getLeaf(false).openFile(f);
  }

  // ---------------- the vault as a graph ----------------
  atomFor(f: TFile): AtomId {
    const fm = this.app.metadataCache.getFileCache(f)?.frontmatter;
    const prop = String(fm?.atom ?? "").toLowerCase().trim();
    if ((ATOM_IDS as string[]).includes(prop)) return prop as AtomId;
    const p = f.path.toLowerCase();
    for (const [id, key] of Object.entries(this.settings.atomFolders)) if (key && p.includes(key.toLowerCase())) return id as AtomId;
    return "beginning";
  }

  graph(): Graph {
    const files = this.app.vault.getMarkdownFiles().filter((f) => !/(^|\/)templates\//i.test(f.path));
    const ids = new Set(files.map((f) => f.path));
    const notes: NoteNode[] = files.map((f) => ({ id: f.path, name: f.basename, atom: this.atomFor(f), words: Math.round(f.stat.size / 6), mtime: f.stat.mtime }));
    const links: [string, string][] = [];
    const rl = this.app.metadataCache.resolvedLinks;
    for (const src in rl) { if (!ids.has(src)) continue; for (const dst in rl[src]) if (ids.has(dst) && dst !== src) links.push([src, dst]); }
    return { notes, links };
  }

  async newThought(text: string): Promise<NoteNode | null> {
    const folder = normalizePath(this.settings.beginningFolder || "The Beginning");
    if (!this.app.vault.getAbstractFileByPath(folder)) await this.app.vault.createFolder(folder);
    const title = text.replace(/[\\/:*?"<>|#^[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) || "Thought";
    let path = normalizePath(`${folder}/${title}.md`), i = 2;
    while (this.app.vault.getAbstractFileByPath(path)) path = normalizePath(`${folder}/${title} ${i++}.md`);
    const date = window.moment().format("YYYY-MM-DD");
    const f = await this.app.vault.create(path, `---\natom: beginning\ncreated: ${date}\n---\n\n${text}\n`);
    new Notice("✦ A new thought was born in The Beginning");
    return { id: f.path, name: f.basename, atom: "beginning", words: text.split(/\s+/).length, mtime: Date.now() };
  }

  async loadSettings() {
    const d = (await this.loadData()) ?? {};
    this.settings = { ...DEFAULTS, ...d, atomFolders: { ...DEFAULTS.atomFolders, ...(d.atomFolders ?? {}) }, targets: { ...DEFAULTS.targets, ...(d.targets ?? {}) } };
  }
  async saveSettings() { await this.saveData(this.settings); }
  refreshViews(rebuild = false) {
    for (const l of this.app.workspace.getLeavesOfType(VIEW_TYPE)) { const v = l.view as UniverseView; rebuild ? v.build() : v.refresh(); }
  }
}

class UniverseView extends ItemView {
  private u?: UniverseApp;
  constructor(leaf: WorkspaceLeaf, private plugin: SingularityPlugin) { super(leaf); }
  getViewType() { return VIEW_TYPE; }
  getDisplayText() { return "Singularity"; }
  getIcon() { return "orbit"; }

  async onOpen() {
    this.contentEl.addClass("singularity-view");
    this.app.workspace.onLayoutReady(() => this.build());
    const refresh = debounce(() => this.refresh(), 1200, true);
    this.registerEvent(this.app.metadataCache.on("resolved", refresh));
    this.registerEvent(this.app.vault.on("delete", refresh));
    this.registerEvent(this.app.vault.on("rename", refresh));
  }

  build() {
    this.u?.destroy();
    this.contentEl.empty();
    const p = this.plugin;
    const host: UniverseHost = {
      live: true,
      graph: () => p.graph(),
      openNote: (id) => { const f = this.app.vault.getAbstractFileByPath(id); if (f instanceof TFile) this.app.workspace.getLeaf("tab").openFile(f); },
      capture: (text) => p.newThought(text),
    };
    const reduced = p.settings.reducedMotion || (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
    this.u = new UniverseApp(this.contentEl, host, reduced);
  }

  refresh() { this.u?.refresh(); }
  async onClose() { this.u?.destroy(); this.u = undefined; }
}

class ThoughtModal extends Modal {
  constructor(private plugin: SingularityPlugin) { super(plugin.app); }
  onOpen() {
    this.titleEl.setText("✦ A new thought");
    const input = this.contentEl.createEl("input", { type: "text", placeholder: "An idea, a question, something to research… (Enter)" });
    input.style.width = "100%";
    input.addEventListener("keydown", async (e) => {
      if (e.key === "Enter" && input.value.trim()) {
        const n = await this.plugin.newThought(input.value.trim());
        this.close();
        if (n) this.plugin.refreshViews();
      }
    });
    window.setTimeout(() => input.focus(), 30);
  }
  onClose() { this.contentEl.empty(); }
}

class SingularitySettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: SingularityPlugin) { super(app, plugin); }
  display() {
    const { containerEl: c } = this; const p = this.plugin;
    c.empty();
    new Setting(c).setName("Open on startup").setDesc("Show The Origin every time Obsidian opens.")
      .addToggle((t) => t.setValue(p.settings.openOnStartup).onChange(async (v) => { p.settings.openOnStartup = v; await p.saveSettings(); }));
    new Setting(c).setName("Singularity theme").setDesc("Deep-space styling for every note (turn on dark mode).")
      .addToggle((t) => t.setValue(p.settings.theme).onChange(async (v) => { p.settings.theme = v; p.applyTheme(); await p.saveSettings(); }));
    new Setting(c).setName("Reduce motion").setDesc("Calmer, faster transitions and no drifting. Also follows your iPad's Reduce Motion setting.")
      .addToggle((t) => t.setValue(p.settings.reducedMotion).onChange(async (v) => { p.settings.reducedMotion = v; await p.saveSettings(); p.refreshViews(true); }));
    new Setting(c).setName("Atoms").setHeading();
    c.createEl("p", { cls: "setting-item-description", text: "A note joins an atom when its folder path contains this text, or when its properties say atom: crypto / gym / school / music / beginning. Everything else lives in The Beginning." });
    const names: Record<string, string> = { crypto: "Crypto", gym: "Gym", school: "School", music: "Music" };
    for (const k of Object.keys(names) as (keyof Settings["atomFolders"])[]) {
      new Setting(c).setName(names[k]).addText((t) => t.setValue(p.settings.atomFolders[k]).onChange(async (v) => { p.settings.atomFolders[k] = v.trim(); await p.saveSettings(); p.refreshViews(); }));
    }
    new Setting(c).setName("New thoughts folder").setDesc("Where + Thought saves new notes.")
      .addText((t) => t.setValue(p.settings.beginningFolder).onChange(async (v) => { p.settings.beginningFolder = v.trim() || "The Beginning"; await p.saveSettings(); }));
    new Setting(c).setName("Dashboards").setHeading();
    for (const k of Object.keys(p.settings.targets) as Dest[]) {
      new Setting(c).setName(k[0].toUpperCase() + k.slice(1)).addText((t) => t.setValue(p.settings.targets[k]).onChange(async (v) => { p.settings.targets[k] = v.trim(); await p.saveSettings(); }));
    }
  }
}
