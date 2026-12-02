import { App, ItemView, Modal, Notice, Plugin, PluginSettingTab, Setting, TFile, WorkspaceLeaf, debounce, normalizePath } from "obsidian";
import { SingularityHome, TargetId, Host } from "./home";

export const VIEW_TYPE = "singularity-home";

interface Settings {
  openOnStartup: boolean;
  theme: boolean;
  reducedMotion: boolean;
  quality: "auto" | "high" | "low";
  inboxNote: string;
  targets: Record<Exclude<TargetId, "home" | "constellation" | "settings">, string>;
}

const DEFAULTS: Settings = {
  openOnStartup: true,
  theme: true,
  reducedMotion: false,
  quality: "auto",
  inboxNote: "Inbox",
  targets: {
    core: "The Core",
    trading: "🟣 Trading Planet",
    gym: "🔴 Gym Planet",
    school: "🔵 School Planet",
    music: "💜 Music Planet",
    observer: "The Observer",
    archive: "The Archive",
    mission: "Mission Control",
  },
};

export default class SingularityPlugin extends Plugin {
  settings!: Settings;

  async onload() {
    await this.loadSettings();
    this.applyTheme();

    this.registerView(VIEW_TYPE, (leaf) => new SingularityView(leaf, this));

    this.addRibbonIcon("orbit", "Open Singularity", () => this.openHome());

    this.addCommand({ id: "open-home", name: "Open Singularity (home universe)", callback: () => this.openHome() });
    this.addCommand({ id: "quick-capture", name: "Quick capture to Inbox", callback: () => new CaptureModal(this).open() });
    const go: [TargetId, string][] = [
      ["core", "The Core"], ["trading", "Planet: Trading"], ["gym", "Planet: Gym"], ["school", "Planet: School"],
      ["music", "Planet: Music"], ["observer", "The Observer"], ["constellation", "The Constellation (graph)"],
      ["archive", "The Archive"], ["mission", "Mission Control"],
    ];
    for (const [id, name] of go) this.addCommand({ id: `go-${id}`, name: `Go to ${name}`, callback: () => this.navigate(id) });
    this.addCommand({ id: "toggle-theme", name: "Toggle Singularity theme", callback: async () => { this.settings.theme = !this.settings.theme; this.applyTheme(); await this.saveSettings(); } });

    // obsidian://singularity  → back to the universe (used as a link inside notes)
    this.registerObsidianProtocolHandler("singularity", (p) => {
      const to = (p.to || "") as TargetId;
      if (to && to !== "home") this.navigate(to); else this.openHome();
    });

    this.addSettingTab(new SingularitySettingTab(this.app, this));

    this.app.workspace.onLayoutReady(() => {
      if (this.settings.openOnStartup) this.openHome();
    });
  }

  onunload() {
    document.body.classList.remove("singularity-theme");
  }

  applyTheme() {
    document.body.classList.toggle("singularity-theme", this.settings.theme);
  }

  async openHome() {
    const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE);
    if (existing.length) { this.app.workspace.revealLeaf(existing[0]); return; }
    const leaf = this.app.workspace.getLeaf(false);
    await leaf.setViewState({ type: VIEW_TYPE, active: true });
    this.app.workspace.revealLeaf(leaf);
  }

  /** Resolve a note by name or path anywhere in the vault. */
  findNote(name: string): TFile | null {
    const f = this.app.metadataCache.getFirstLinkpathDest(name, "");
    if (f) return f;
    const lower = name.toLowerCase();
    return this.app.vault.getMarkdownFiles().find((x) => x.basename.toLowerCase() === lower) ?? null;
  }

  async navigate(target: TargetId) {
    const ws = this.app.workspace;
    if (target === "home") return this.openHome();
    if (target === "constellation") { this.exec("graph:open"); return; }
    if (target === "settings") {
      const s = (this.app as any).setting;
      s?.open?.(); s?.openTabById?.(this.manifest.id);
      return;
    }
    const name = this.settings.targets[target];
    const file = this.findNote(name);
    if (!file) { new Notice(`Singularity: couldn't find the note "${name}". Check the plugin settings.`); return; }
    const homeLeaf = ws.getLeavesOfType(VIEW_TYPE)[0];
    const leaf = homeLeaf ?? ws.getLeaf(false);
    await leaf.openFile(file);
  }

  exec(id: string) {
    const ok = (this.app as any).commands?.executeCommandById?.(id);
    if (ok === false) new Notice(`Singularity: command "${id}" isn't available. Is that core plugin turned on?`);
  }

  async capture(text: string) {
    let file = this.findNote(this.settings.inboxNote);
    const stamp = window.moment().format("YYYY-MM-DD HH:mm");
    const line = `- [ ] ${text} *(${stamp})*`;
    if (!file) {
      file = await this.app.vault.create(normalizePath(`${this.settings.inboxNote}.md`), `# ⚡ Inbox\n\n${line}\n`);
    } else {
      await this.app.vault.process(file, (d) => (d.endsWith("\n") ? d : d + "\n") + line + "\n");
    }
    new Notice("✦ Captured to Inbox");
  }

  async loadSettings() {
    const data = (await this.loadData()) ?? {};
    this.settings = { ...DEFAULTS, ...data, targets: { ...DEFAULTS.targets, ...(data.targets ?? {}) } };
  }
  async saveSettings() { await this.saveData(this.settings); }

  refreshViews() {
    for (const l of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      const v = l.view as SingularityView;
      v.rebuild?.();
    }
  }
}

class SingularityView extends ItemView {
  private home?: SingularityHome;
  constructor(leaf: WorkspaceLeaf, private plugin: SingularityPlugin) { super(leaf); }
  getViewType() { return VIEW_TYPE; }
  getDisplayText() { return "Singularity"; }
  getIcon() { return "orbit"; }

  async onOpen() {
    this.contentEl.addClass("sg-view");
    this.rebuild();
    const refresh = debounce(() => this.home?.refresh(), 1500, true);
    this.registerEvent(this.app.vault.on("modify", refresh));
    this.registerEvent(this.app.vault.on("create", refresh));
    this.registerEvent(this.app.vault.on("delete", refresh));
    this.registerEvent(this.app.vault.on("rename", refresh));
  }

  rebuild() {
    this.home?.destroy();
    this.contentEl.empty();
    const p = this.plugin;
    const app = this.app;
    const host: Host = {
      navigate: (t) => p.navigate(t),
      openPath: (path) => { const f = app.vault.getAbstractFileByPath(path); if (f instanceof TFile) this.leaf.openFile(f); },
      capture: (text) => p.capture(text),
      recent: () => app.vault.getMarkdownFiles()
        .filter((f) => !f.path.toLowerCase().includes("templates/"))
        .sort((a, b) => b.stat.mtime - a.stat.mtime)
        .slice(0, 5)
        .map((f) => ({ name: f.basename, path: f.path, mtime: f.stat.mtime })),
      stats: () => {
        const notes = app.vault.getMarkdownFiles().length;
        let links = 0;
        const rl = app.metadataCache.resolvedLinks;
        for (const k in rl) for (const j in rl[k]) links += rl[k][j];
        return { notes, links };
      },
      openSearch: () => p.exec("switcher:open"),
      openPalette: () => p.exec("command-palette:open"),
    };
    const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    this.home = new SingularityHome(this.contentEl, host, {
      reducedMotion: p.settings.reducedMotion || prefersReduced,
      quality: p.settings.quality,
    });
  }

  async onClose() { this.home?.destroy(); this.home = undefined; }
}

class CaptureModal extends Modal {
  constructor(private plugin: SingularityPlugin) { super(plugin.app); }
  onOpen() {
    this.modalEl.addClass("sg-capture-modal");
    this.titleEl.setText("✦ Quick capture");
    const input = this.contentEl.createEl("input", { type: "text", placeholder: "Thought, task, or idea… (Enter to save)" });
    input.addClass("sg-capture-input");
    input.addEventListener("keydown", async (e) => {
      if (e.key === "Enter" && input.value.trim()) { await this.plugin.capture(input.value.trim()); this.close(); }
    });
    window.setTimeout(() => input.focus(), 30);
  }
  onClose() { this.contentEl.empty(); }
}

class SingularitySettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: SingularityPlugin) { super(app, plugin); }
  display() {
    const { containerEl } = this;
    const p = this.plugin;
    containerEl.empty();
    containerEl.createEl("h2", { text: "Singularity" });

    new Setting(containerEl).setName("Open on startup").setDesc("Show the universe every time Obsidian opens.")
      .addToggle((t) => t.setValue(p.settings.openOnStartup).onChange(async (v) => { p.settings.openOnStartup = v; await p.saveSettings(); }));
    new Setting(containerEl).setName("Singularity theme").setDesc("Deep-space styling for all notes (best with dark mode on).")
      .addToggle((t) => t.setValue(p.settings.theme).onChange(async (v) => { p.settings.theme = v; p.applyTheme(); await p.saveSettings(); }));
    new Setting(containerEl).setName("Reduce motion").setDesc("Freeze the animation (also follows your iPad's Reduce Motion setting). Saves battery.")
      .addToggle((t) => t.setValue(p.settings.reducedMotion).onChange(async (v) => { p.settings.reducedMotion = v; await p.saveSettings(); p.refreshViews(); }));
    new Setting(containerEl).setName("Render quality").setDesc("Low = faster and cooler on battery. High = sharpest.")
      .addDropdown((d) => d.addOptions({ auto: "Auto", high: "High", low: "Low" }).setValue(p.settings.quality)
        .onChange(async (v) => { p.settings.quality = v as Settings["quality"]; await p.saveSettings(); p.refreshViews(); }));
    new Setting(containerEl).setName("Inbox note").setDesc("Where quick capture saves.")
      .addText((t) => t.setValue(p.settings.inboxNote).onChange(async (v) => { p.settings.inboxNote = v.trim() || "Inbox"; await p.saveSettings(); }));

    containerEl.createEl("h3", { text: "Destinations" });
    containerEl.createEl("p", { text: "Which note each planet and system opens. Use the note's name.", cls: "setting-item-description" });
    const labels: Record<keyof Settings["targets"], string> = {
      core: "The Core", trading: "Planet 01 · Trading", gym: "Planet 02 · Gym", school: "Planet 03 · School",
      music: "Planet 04 · Music", observer: "The Observer", archive: "The Archive", mission: "Mission Control",
    };
    for (const key of Object.keys(labels) as (keyof Settings["targets"])[]) {
      new Setting(containerEl).setName(labels[key])
        .addText((t) => t.setValue(p.settings.targets[key]).onChange(async (v) => { p.settings.targets[key] = v.trim(); await p.saveSettings(); }));
    }
  }
}
