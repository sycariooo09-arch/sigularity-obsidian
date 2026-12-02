import { VERT, FRAG } from "./shader";

export type TargetId =
  | "home" | "core" | "trading" | "gym" | "school" | "music"
  | "observer" | "constellation" | "archive" | "mission" | "settings";

export interface RecentItem { name: string; path: string; mtime: number; }

/** Everything the home screen needs from the outside world (Obsidian, or a test harness). */
export interface Host {
  navigate(target: TargetId): void;
  openPath(path: string): void;
  capture(text: string): Promise<void>;
  recent(): RecentItem[];
  stats(): { notes: number; links: number };
  openSearch(): void;
  openPalette(): void;
}

export interface HomeOptions {
  reducedMotion: boolean;
  quality: "auto" | "high" | "low";
}

interface PlanetDef { id: TargetId; label: string; sub: string; cls: string; angle: number; size: number; }

const PLANETS: PlanetDef[] = [
  { id: "trading", label: "Trading", sub: "Planet 01", cls: "sg-p-trading", angle: 200, size: 78 },
  { id: "gym", label: "Gym", sub: "Planet 02", cls: "sg-p-gym", angle: 320, size: 70 },
  { id: "school", label: "School", sub: "Planet 03", cls: "sg-p-school", angle: 25, size: 62 },
  { id: "music", label: "Music", sub: "Planet 04", cls: "sg-p-music", angle: 120, size: 74 },
];

const NAV: { id: TargetId; label: string; dot: string }[] = [
  { id: "home", label: "Home", dot: "#e9e4ff" },
  { id: "core", label: "The Core", dot: "#ffffff" },
  { id: "trading", label: "Crypto / Trading", dot: "#8b5cf6" },
  { id: "gym", label: "Gym", dot: "#ef4444" },
  { id: "school", label: "School", dot: "#7dd3fc" },
  { id: "music", label: "Music", dot: "#e879f9" },
  { id: "observer", label: "The Observer", dot: "#a5b4fc" },
  { id: "constellation", label: "The Constellation", dot: "#fde68a" },
  { id: "archive", label: "The Archive", dot: "#cbd5e1" },
  { id: "mission", label: "Mission Control", dot: "#fbbf24" },
  { id: "settings", label: "Settings", dot: "#6b7280" },
];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, parent?: HTMLElement, text?: string) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
}

export class SingularityHome {
  private root: HTMLElement;
  private stage!: HTMLElement;
  private canvas!: HTMLCanvasElement;
  private gl: WebGLRenderingContext | null = null;
  private uni: Record<string, WebGLUniformLocation | null> = {};
  private raf = 0;
  private t0 = performance.now();
  private zoom = 1;
  private fade = 1;
  private busy = false;
  private planetEls: { def: PlanetDef; el: HTMLElement }[] = [];
  private ro?: ResizeObserver;
  private clockTimer = 0;
  private lastFrame = 0;
  private visible = true;
  private onVis = () => { this.visible = !document.hidden; };

  constructor(container: HTMLElement, private host: Host, private opts: HomeOptions) {
    this.root = el("div", "sg-root", container);
    if (opts.reducedMotion) this.root.classList.add("sg-reduced");
    this.build();
    this.initGL();
    this.renderWidgets();
    this.layout();
    this.ro = new ResizeObserver(() => this.layout());
    this.ro.observe(this.root);
    document.addEventListener("visibilitychange", this.onVis);
    this.loop(performance.now());
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    window.clearInterval(this.clockTimer);
    this.ro?.disconnect();
    document.removeEventListener("visibilitychange", this.onVis);
    const ext = this.gl?.getExtension("WEBGL_lose_context");
    ext?.loseContext();
    this.root.remove();
  }

  /** Re-read recent files and stats (call when the vault changes). */
  refresh() { this.renderWidgets(); }

  // ---------------- DOM ----------------
  private build() {
    this.stage = el("div", "sg-stage", this.root);
    this.canvas = el("canvas", "sg-canvas", this.stage);

    const core = el("button", "sg-core-hit", this.stage);
    core.setAttribute("aria-label", "Enter The Core");
    el("span", "sg-core-label", core, "THE CORE");
    core.addEventListener("click", () => this.enterCore());

    for (const def of PLANETS) {
      const wrap = el("button", `sg-planet-wrap ${def.cls}`, this.stage);
      wrap.setAttribute("aria-label", `Enter ${def.label}`);
      const p = el("div", "sg-planet", wrap);
      p.style.width = p.style.height = `${def.size}px`;
      el("div", "sg-planet-atmo", p);
      const lab = el("div", "sg-planet-label", wrap);
      el("div", "sg-planet-sub", lab, def.sub);
      el("div", "sg-planet-name", lab, def.label);
      wrap.addEventListener("click", () => this.enterPlanet(def, wrap));
      this.planetEls.push({ def, el: wrap });
    }

    // Top bar
    const top = el("div", "sg-top sg-glass", this.root);
    const burger = el("button", "sg-icon-btn", top, "☰");
    burger.setAttribute("aria-label", "Toggle sidebar");
    burger.addEventListener("click", () => this.root.classList.toggle("sg-side-open"));
    const brand = el("div", "sg-brand", top);
    el("span", "sg-brand-mark", brand);
    el("span", "sg-brand-text", brand, "SINGULARITY");
    const search = el("button", "sg-search", top);
    el("span", "sg-search-icon", search, "⌕");
    el("span", "", search, "Search the universe…");
    search.addEventListener("click", () => this.host.openSearch());
    const right = el("div", "sg-top-right", top);
    const cap = el("button", "sg-icon-btn", right, "+");
    cap.title = "Quick capture";
    cap.setAttribute("aria-label", "Quick capture");
    cap.addEventListener("click", () => this.toggleCapture(true));
    const wid = el("button", "sg-icon-btn", right, "◫");
    wid.title = "Widgets";
    wid.setAttribute("aria-label", "Toggle widgets");
    wid.addEventListener("click", () => this.root.classList.toggle("sg-widgets-open"));
    const pal = el("button", "sg-icon-btn", right, "⌘");
    pal.title = "Command palette";
    pal.setAttribute("aria-label", "Command palette");
    pal.addEventListener("click", () => this.host.openPalette());
    const status = el("div", "sg-status", right);
    el("span", "sg-status-dot", status);
    const clock = el("span", "sg-clock", status);
    const tick = () => { clock.textContent = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); };
    tick();
    this.clockTimer = window.setInterval(tick, 15000);

    // Sidebar
    const side = el("nav", "sg-side sg-glass", this.root);
    el("div", "sg-side-title", side, "NAVIGATION");
    for (const n of NAV) {
      const b = el("button", "sg-nav", side);
      const d = el("span", "sg-nav-dot", b);
      d.style.background = n.dot;
      d.style.boxShadow = `0 0 10px ${n.dot}`;
      el("span", "", b, n.label);
      b.addEventListener("click", () => {
        this.root.classList.remove("sg-side-open");
        if (n.id !== "home") this.host.navigate(n.id);
      });
    }

    // Widgets
    const w = el("div", "sg-widgets", this.root);
    w.setAttribute("data-widgets", "");

    // Hint
    el("div", "sg-hint", this.root, "Tap the singularity to enter The Core · Tap a planet to land");

    // Quick capture
    const capWrap = el("div", "sg-capture sg-glass", this.root);
    const input = el("input", "sg-capture-input", capWrap) as HTMLInputElement;
    input.placeholder = "Capture a thought, task, or idea… (Enter to save to Inbox)";
    input.addEventListener("keydown", async (e) => {
      if (e.key === "Escape") this.toggleCapture(false);
      if (e.key === "Enter" && input.value.trim()) {
        const v = input.value.trim();
        input.value = "";
        await this.host.capture(v);
        this.toggleCapture(false);
        this.renderWidgets();
      }
    });

    this.renderWidgets();
  }

  private toggleCapture(open: boolean) {
    this.root.classList.toggle("sg-capture-open", open);
    if (open) window.setTimeout(() => (this.root.querySelector(".sg-capture-input") as HTMLInputElement)?.focus(), 50);
  }

  private renderWidgets() {
    const w = this.root.querySelector("[data-widgets]") as HTMLElement;
    if (!w) return;
    while (w.firstChild) w.removeChild(w.firstChild);

    const today = el("div", "sg-card sg-glass", w);
    el("div", "sg-card-title", today, "MISSION DATE");
    el("div", "sg-card-big", today, new Date().toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" }));
    const mc = el("button", "sg-link", today, "Open Mission Control →");
    mc.addEventListener("click", () => this.host.navigate("mission"));

    const rec = el("div", "sg-card sg-glass", w);
    el("div", "sg-card-title", rec, "RECENT ACTIVITY");
    const items = this.host.recent();
    if (!items.length) el("div", "sg-muted", rec, "No notes yet.");
    for (const it of items) {
      const b = el("button", "sg-recent", rec);
      el("span", "sg-recent-name", b, it.name);
      el("span", "sg-recent-time", b, ago(it.mtime));
      b.addEventListener("click", () => this.host.openPath(it.path));
    }

    const st = this.host.stats();
    const sys = el("div", "sg-card sg-glass", w);
    el("div", "sg-card-title", sys, "SYSTEM STATUS");
    const row = el("div", "sg-stats", sys);
    const s1 = el("div", "sg-stat", row); el("div", "sg-stat-n", s1, String(st.notes)); el("div", "sg-stat-l", s1, "stars (notes)");
    const s2 = el("div", "sg-stat", row); el("div", "sg-stat-n", s2, String(st.links)); el("div", "sg-stat-l", s2, "connections");
    const s3 = el("div", "sg-stat", row); el("div", "sg-stat-n", s3, this.gl ? "GL" : "2D"); el("div", "sg-stat-l", s3, "renderer");
  }

  // ---------------- Layout & animation ----------------
  private layout() {
    const r = this.root.getBoundingClientRect();
    const dprCap = this.opts.quality === "high" ? 2 : this.opts.quality === "low" ? 0.75 : 1.25;
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    this.canvas.width = Math.max(1, Math.floor(r.width * dpr));
    this.canvas.height = Math.max(1, Math.floor(r.height * dpr));
    this.placePlanets(this.elapsed());
    if (this.opts.reducedMotion) this.draw(this.elapsed());
  }

  private elapsed() { return (performance.now() - this.t0) / 1000; }

  private placePlanets(t: number) {
    const r = this.root.getBoundingClientRect();
    const W = r.width, H = r.height;
    const cx = W / 2, cy = H / 2 + 10;
    const m = Math.min(W, H);
    const rx = Math.min(W * 0.4, m * 0.62);
    const ry = Math.min(H * 0.33, m * 0.36);
    const speed = this.opts.reducedMotion ? 0 : 0.012; // radians per second: slow and calm
    for (const { def, el: e } of this.planetEls) {
      const a = (def.angle * Math.PI) / 180 + t * speed;
      const depth = (Math.sin(a) + 1) / 2; // 0 = far (top), 1 = near (bottom)
      const x = cx + Math.cos(a) * rx;
      const y = cy + Math.sin(a) * ry;
      const s = 0.72 + depth * 0.45;
      e.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${s.toFixed(3)})`;
      e.style.zIndex = String(10 + Math.round(depth * 10));
      e.style.opacity = (0.75 + depth * 0.25).toFixed(2);
    }
  }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    if (!this.visible) return;
    if (this.opts.reducedMotion && !this.busy) return;
    // Cap at ~30 fps to save battery.
    if (now - this.lastFrame < 32) return;
    this.lastFrame = now;
    const t = this.elapsed();
    this.placePlanets(t);
    this.draw(t);
  };

  // ---------------- Transitions ----------------
  private enterCore() {
    if (this.busy) return;
    this.busy = true;
    this.root.classList.add("sg-diving");
    const start = performance.now();
    const dur = this.opts.reducedMotion ? 250 : 1400;
    const step = () => {
      const k = Math.min(1, (performance.now() - start) / dur);
      const e = k * k * k;
      this.zoom = 1 + e * 14;
      this.fade = 1 - Math.max(0, (k - 0.6) / 0.4);
      if (this.opts.reducedMotion) this.draw(this.elapsed());
      if (k < 1) requestAnimationFrame(step);
      else { this.host.navigate("core"); this.reset(); }
    };
    requestAnimationFrame(step);
  }

  private enterPlanet(def: PlanetDef, wrap: HTMLElement) {
    if (this.busy) return;
    this.busy = true;
    const rr = this.root.getBoundingClientRect();
    const pr = wrap.getBoundingClientRect();
    const ox = pr.left + pr.width / 2 - rr.left;
    const oy = pr.top + pr.height / 2 - rr.top;
    this.stage.style.transformOrigin = `${ox}px ${oy}px`;
    this.root.classList.add("sg-landing", `sg-landing-${def.id}`);
    window.setTimeout(() => { this.host.navigate(def.id); this.reset(); }, this.opts.reducedMotion ? 200 : 1100);
  }

  private reset() {
    window.setTimeout(() => {
      this.busy = false;
      this.zoom = 1;
      this.fade = 1;
      this.root.className = this.root.className.split(" ").filter((c) => !c.startsWith("sg-landing") && c !== "sg-diving").join(" ");
      this.stage.style.transformOrigin = "";
      this.draw(this.elapsed());
    }, 400);
  }

  // ---------------- WebGL ----------------
  private initGL() {
    let gl: WebGLRenderingContext | null = null;
    try {
      gl = this.canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" }) as WebGLRenderingContext | null;
    } catch { gl = null; }
    if (!gl) { this.root.classList.add("sg-nogl"); return; }
    const sh = (type: number, src: string) => {
      const s = gl!.createShader(type)!;
      gl!.shaderSource(s, src);
      gl!.compileShader(s);
      if (!gl!.getShaderParameter(s, gl!.COMPILE_STATUS)) throw new Error(gl!.getShaderInfoLog(s) || "shader error");
      return s;
    };
    try {
      const prog = gl.createProgram()!;
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || "link error");
      gl.useProgram(prog);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, "aPos");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      for (const u of ["uRes", "uTime", "uZoom", "uFade"]) this.uni[u] = gl.getUniformLocation(prog, u);
      this.gl = gl;
    } catch (e) {
      console.error("[Singularity] WebGL failed, using fallback", e);
      this.gl = null;
      this.root.classList.add("sg-nogl");
    }
  }

  private draw(t: number) {
    const gl = this.gl;
    if (!gl) return;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.uniform2f(this.uni.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.uni.uTime, this.opts.reducedMotion ? 12.0 : t);
    gl.uniform1f(this.uni.uZoom, this.zoom);
    gl.uniform1f(this.uni.uFade, this.fade);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

function ago(ms: number): string {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
