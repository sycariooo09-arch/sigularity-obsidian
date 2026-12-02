// THE MIND: the inner universe. Atoms (major subjects), note particles, real link lines.
import * as THREE from "three";
import { ATOMS, AtomDef, AtomId, Graph, NoteNode, atomById, hash32, rng } from "./types";

const PV = `
attribute float aSize; attribute vec3 aColor; attribute float aAlpha;
uniform float uScale; uniform float uMax;
varying vec3 vC; varying float vA;
void main(){
  vC = aColor; vA = aAlpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = min(aSize * uScale / max(-mv.z, 1.0), uMax);
  gl_Position = projectionMatrix * mv;
}`;
const PF = `
varying vec3 vC; varying float vA;
void main(){
  vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0;
  if (r > 1.0) discard;
  float a = exp(-r*r*5.0) * 0.85 + exp(-r*r*40.0) * 0.6;
  gl_FragColor = vec4(vC * a * vA, 1.0);
}`;

function pointsMat(max = 256) {
  return new THREE.ShaderMaterial({
    vertexShader: PV, fragmentShader: PF,
    uniforms: { uScale: { value: 400 }, uMax: { value: max } },
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  });
}

interface PtBuf { pos: number[]; col: number[]; size: number[]; alpha: number[]; }
const newBuf = (): PtBuf => ({ pos: [], col: [], size: [], alpha: [] });
function push(b: PtBuf, p: THREE.Vector3 | number[], c: THREE.Color, s: number, a: number) {
  const v = Array.isArray(p) ? p : [p.x, p.y, p.z];
  b.pos.push(v[0], v[1], v[2]); b.col.push(c.r, c.g, c.b); b.size.push(s); b.alpha.push(a);
}
function toPoints(b: PtBuf, mat: THREE.ShaderMaterial) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute("aColor", new THREE.Float32BufferAttribute(b.col, 3));
  g.setAttribute("aSize", new THREE.Float32BufferAttribute(b.size, 1));
  g.setAttribute("aAlpha", new THREE.Float32BufferAttribute(b.alpha, 1));
  const p = new THREE.Points(g, mat);
  p.frustumCulled = false;
  return p;
}
function gauss(r: () => number) { let u = 0; for (let i = 0; i < 4; i++) u += r(); return (u - 2) / 2; }

export type Selection = { kind: "none" } | { kind: "atom"; id: AtomId } | { kind: "note"; id: string };

interface AtomObj { def: AtomDef; group: THREE.Group; rings: THREE.Object3D[]; cloud: THREE.Points; core: THREE.Points; pos: THREE.Vector3; }

export class Mind {
  readonly el: HTMLElement;
  readonly ok: boolean = false;
  private renderer!: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(55, 1, 0.5, 6000);
  private mats: THREE.ShaderMaterial[] = [];
  private atoms = new Map<AtomId, AtomObj>();
  private notes: NoteNode[] = [];
  private notePos = new Map<string, THREE.Vector3>();
  private noteIdx = new Map<string, number>();
  private notePts?: THREE.Points;
  private linkLines?: THREE.LineSegments;
  private dendrites?: THREE.LineSegments;
  private hiLines?: THREE.LineSegments;
  private pulses?: THREE.Points;
  private pulseLinks: [THREE.Vector3, THREE.Vector3, number][] = [];
  private links: [string, string][] = [];
  private births: { p: THREE.Points; t0: number }[] = [];
  private labelLayer: HTMLElement;
  private atomLabels = new Map<AtomId, HTMLElement>();
  private noteLabels: HTMLElement[] = [];
  private raf = 0;
  private running = false;
  private last = 0;
  private t0 = performance.now();
  private lastInput = 0;
  // camera rig
  private target = new THREE.Vector3();
  private theta = 0.6; private phi = 1.15; private dist = 560;
  private fly?: { from: [THREE.Vector3, number, number, number]; to: [THREE.Vector3, number, number, number]; t0: number; dur: number };
  private pointers = new Map<number, { x: number; y: number }>();
  private down?: { x: number; y: number; t: number };
  private moved = 0;
  private pinch0 = 0;
  sel: Selection = { kind: "none" };
  showAllLabels = false;
  onSelect: (s: Selection) => void = () => {};
  onHoverName: (name: string | null) => void = () => {};

  constructor(parent: HTMLElement, private graph: Graph, private reduced: boolean) {
    this.el = document.createElement("div");
    this.el.className = "u-mind";
    parent.appendChild(this.el);
    this.labelLayer = document.createElement("div");
    this.labelLayer.className = "u-labels";
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    } catch (e) {
      console.error("[Singularity] WebGL unavailable", e);
      this.el.classList.add("u-nogl");
      return;
    }
    (this as { ok: boolean }).ok = true;
    this.renderer.setClearColor(0x020107, 1);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.el.appendChild(this.renderer.domElement);
    this.el.appendChild(this.labelLayer);
    this.buildBackground();
    for (const a of ATOMS) this.buildAtom(a);
    this.setGraph(graph);
    this.bindInput();
  }

  // ------------------------------------------------------------ build
  private mat(max?: number) { const m = pointsMat(max); this.mats.push(m); return m; }

  private buildBackground() {
    const r = rng(7);
    const far = newBuf();
    const tints = [new THREE.Color("#ffffff"), new THREE.Color("#ffe2a8"), new THREE.Color("#b9c8ff"), new THREE.Color("#ffd0f4")];
    for (let i = 0; i < 4200; i++) {
      const u = r() * 2 - 1, th = r() * Math.PI * 2, rad = 1600 + r() * 1800, s = Math.sqrt(1 - u * u);
      push(far, [Math.cos(th) * s * rad, u * rad, Math.sin(th) * s * rad], tints[Math.floor(r() * 4)], 4 + r() * r() * 26, 0.35 + r() * 0.65);
    }
    this.scene.add(toPoints(far, this.mat(6)));
    // volumetric dust + soft nebula clouds in the reference image's colours
    const dust = newBuf();
    const neb = [new THREE.Color("#ff2fd0"), new THREE.Color("#7b4dff"), new THREE.Color("#ff7a2a"), new THREE.Color("#2f6bff"), new THREE.Color("#2fe0c8")];
    for (let i = 0; i < 2600; i++) {
      const v = new THREE.Vector3(gauss(r), gauss(r) * 0.45, gauss(r)).multiplyScalar(420);
      push(dust, v, neb[Math.floor(r() * neb.length)], 2 + r() * 5, 0.25 + r() * 0.35);
    }
    this.scene.add(toPoints(dust, this.mat(8)));
    const clouds = newBuf();
    for (let i = 0; i < 26; i++) {
      const v = new THREE.Vector3(gauss(r), gauss(r) * 0.4, gauss(r)).multiplyScalar(380);
      push(clouds, v, neb[i % neb.length], 900 + r() * 1400, 0.05 + r() * 0.05);
    }
    this.scene.add(toPoints(clouds, this.mat(900)));
  }

  private buildAtom(def: AtomDef) {
    const g = new THREE.Group();
    const pos = new THREE.Vector3(...def.pos);
    g.position.copy(pos);
    const c1 = new THREE.Color(def.colors[0]), c2 = new THREE.Color(def.colors[1]), white = new THREE.Color("#ffffff");
    const r = rng(hash32(def.id));
    const big = def.id === "beginning";
    // nucleus: a bright core + wide halo
    const core = newBuf();
    push(core, [0, 0, 0], white, big ? 56 : 46, big ? 0.8 : 1);
    push(core, [0, 0, 0], c1, big ? 200 : 170, big ? 0.45 : 0.85);
    push(core, [0, 0, 0], c2, big ? 520 : 420, big ? 0.14 : 0.28);
    const coreP = toPoints(core, this.mat(700));
    g.add(coreP);
    // gas cloud
    const cloud = newBuf();
    const all = ATOMS.map((a) => new THREE.Color(a.colors[0]));
    const n = big ? 1100 : 700, R = big ? 34 : 24;
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(gauss(r), gauss(r), gauss(r)).multiplyScalar(R * (0.6 + r()));
      const col = big ? all[Math.floor(r() * all.length)].clone().lerp(white, 0.2) : c1.clone().lerp(c2, r()).lerp(white, r() * 0.25);
      push(cloud, v, col, 1.5 + r() * r() * 7, (0.35 + r() * 0.5) * (big ? 0.55 : 1));
    }
    const cloudP = toPoints(cloud, this.mat(40));
    g.add(cloudP);
    // electron shells: tilted orbital rings of particles
    const rings: THREE.Object3D[] = [];
    const ringCount = big ? 4 : 3;
    for (let k = 0; k < ringCount; k++) {
      const holder = new THREE.Group();
      holder.rotation.set(r() * Math.PI, r() * Math.PI, r() * Math.PI);
      const ring = newBuf();
      const rad = (big ? 44 : 32) + k * (big ? 9 : 7);
      const m = 220;
      for (let i = 0; i < m; i++) {
        const a = (i / m) * Math.PI * 2;
        push(ring, [Math.cos(a) * rad, Math.sin(a) * rad * 0.98, gauss(r) * 0.6], c1.clone().lerp(white, 0.3), 1.6, 0.55);
      }
      for (let e = 0; e < 2; e++) {
        const a = r() * Math.PI * 2;
        push(ring, [Math.cos(a) * rad, Math.sin(a) * rad, 0], white, 11, 1);
      }
      const rp = toPoints(ring, this.mat(30));
      holder.add(rp);
      holder.userData.spin = (0.12 + r() * 0.25) * (r() > 0.5 ? 1 : -1);
      g.add(holder);
      rings.push(holder);
    }
    this.scene.add(g);
    this.atoms.set(def.id, { def, group: g, rings, cloud: cloudP, core: coreP, pos });

    const lab = document.createElement("div");
    lab.setAttribute("role", "button");
    lab.tabIndex = 0;
    lab.className = `u-atom-label u-atom-${def.id}`;
    lab.innerHTML = `<span class="u-atom-num"></span><span class="u-atom-name"></span><span class="u-atom-count"></span>`;
    (lab.children[0] as HTMLElement).textContent = `ATOM ${def.num}`;
    (lab.children[1] as HTMLElement).textContent = def.name;
    lab.addEventListener("click", (e) => { e.stopPropagation(); this.select({ kind: "atom", id: def.id }); });
    this.labelLayer.appendChild(lab);
    this.atomLabels.set(def.id, lab);
  }

  /** (Re)build note particles and links from the vault graph. Positions are deterministic. */
  setGraph(graph: Graph) {
    this.graph = graph;
    this.notes = graph.notes;
    const ids = new Set(this.notes.map((n) => n.id));
    this.links = graph.links.filter(([a, b]) => ids.has(a) && ids.has(b) && a !== b);
    const byId = new Map(this.notes.map((n) => [n.id, n]));
    const deg = new Map<string, number>();
    for (const [a, b] of this.links) { deg.set(a, (deg.get(a) ?? 0) + 1); deg.set(b, (deg.get(b) ?? 0) + 1); }

    this.notePos.clear(); this.noteIdx.clear();
    const buf = newBuf();
    const white = new THREE.Color("#ffffff");
    this.notes.forEach((n, i) => {
      const r = rng(hash32(n.id));
      const base = new THREE.Vector3(...atomById(n.atom).pos);
      const big = n.atom === "beginning";
      const dir = new THREE.Vector3(gauss(r), gauss(r) * 0.8, gauss(r)).normalize();
      const p = base.clone().add(dir.multiplyScalar((big ? 62 : 48) + r() * (big ? 46 : 36)));
      // drift toward atoms this note links into, so bridges sit between worlds
      const pull = new THREE.Vector3(); let cnt = 0;
      for (const [a, b] of this.links) {
        const o = a === n.id ? b : b === n.id ? a : null;
        if (!o) continue;
        const on = byId.get(o); if (!on || on.atom === n.atom) continue;
        pull.add(new THREE.Vector3(...atomById(on.atom).pos).sub(base)); cnt++;
      }
      if (cnt) p.add(pull.divideScalar(cnt).multiplyScalar(0.22));
      this.notePos.set(n.id, p);
      this.noteIdx.set(n.id, i);
      const c = new THREE.Color(atomById(n.atom).colors[0]).lerp(white, 0.35);
      const size = Math.min(22, 7 + Math.sqrt(n.words) / 5 + (deg.get(n.id) ?? 0) * 1.1);
      push(buf, p, c, size, 0.95);
    });
    if (this.notePts) { this.scene.remove(this.notePts); this.notePts.geometry.dispose(); }
    this.notePts = toPoints(buf, this.mat(60));
    this.scene.add(this.notePts);

    // link lines (note <-> note), coloured by each end
    const lp: number[] = [], lc: number[] = [];
    this.pulseLinks = [];
    for (const [a, b] of this.links) {
      const pa = this.notePos.get(a)!, pb = this.notePos.get(b)!;
      const ca = new THREE.Color(atomById(byId.get(a)!.atom).colors[0]), cb = new THREE.Color(atomById(byId.get(b)!.atom).colors[0]);
      lp.push(pa.x, pa.y, pa.z, pb.x, pb.y, pb.z); lc.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b);
      this.pulseLinks.push([pa, pb, (hash32(a + b) % 1000) / 1000]);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3));
    lg.setAttribute("color", new THREE.Float32BufferAttribute(lc, 3));
    if (this.linkLines) { this.scene.remove(this.linkLines); this.linkLines.geometry.dispose(); }
    this.linkLines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.linkLines.frustumCulled = false;
    this.scene.add(this.linkLines);

    // dendrites: each note tethered to its atom
    const dp: number[] = [], dc: number[] = [];
    for (const n of this.notes) {
      const p = this.notePos.get(n.id)!, a = atomById(n.atom).pos, c = new THREE.Color(atomById(n.atom).colors[0]);
      dp.push(a[0], a[1], a[2], p.x, p.y, p.z); dc.push(c.r * 0.6, c.g * 0.6, c.b * 0.6, c.r, c.g, c.b);
    }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute("position", new THREE.Float32BufferAttribute(dp, 3));
    dg.setAttribute("color", new THREE.Float32BufferAttribute(dc, 3));
    if (this.dendrites) { this.scene.remove(this.dendrites); this.dendrites.geometry.dispose(); }
    this.dendrites = new THREE.LineSegments(dg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.dendrites.frustumCulled = false;
    this.scene.add(this.dendrites);

    // pulses travelling along links
    const pb = newBuf();
    for (const [a, , ] of this.pulseLinks) push(pb, a, new THREE.Color("#ffffff"), 6, 0.9);
    if (this.pulses) { this.scene.remove(this.pulses); this.pulses.geometry.dispose(); }
    this.pulses = toPoints(pb, this.mat(16));
    this.scene.add(this.pulses);

    for (const [id, lab] of this.atomLabels) {
      const c = this.notes.filter((n) => n.atom === id).length;
      (lab.children[2] as HTMLElement).textContent = `${c} ${c === 1 ? "note" : "notes"}`;
    }
    this.applyHighlight();
  }

  /** Birth animation for a freshly captured thought. */
  addNote(n: NoteNode) {
    this.graph = { notes: [...this.graph.notes, n], links: this.graph.links };
    this.setGraph(this.graph);
    const p = this.notePos.get(n.id)!;
    const b = newBuf();
    push(b, p, new THREE.Color("#ffffff"), 30, 1);
    push(b, p, new THREE.Color("#ffb36b"), 120, 0.8);
    const pts = toPoints(b, this.mat(400));
    this.scene.add(pts);
    this.births.push({ p: pts, t0: performance.now() });
  }

  // ------------------------------------------------------------ selection & camera
  select(s: Selection, flyTo = true) {
    this.sel = s;
    if (flyTo) {
      if (s.kind === "atom") this.flyTo(this.atoms.get(s.id)!.pos, s.id === "beginning" ? 300 : 230);
      else if (s.kind === "note") this.flyTo(this.notePos.get(s.id)!, 150);
      else this.flyTo(new THREE.Vector3(), 560);
    }
    this.applyHighlight();
    this.onSelect(s);
  }

  notePosition(id: string) { return this.notePos.get(id); }

  flyTo(target: THREE.Vector3, dist: number) {
    const dur = this.reduced ? 1 : 1300;
    this.fly = { from: [this.target.clone(), this.dist, this.theta, this.phi], to: [target.clone(), dist, this.theta, this.phi], t0: performance.now(), dur };
  }

  zoomBy(f: number) { this.dist = THREE.MathUtils.clamp(this.dist * f, 40, 1400); this.lastInput = performance.now(); }
  reset() { this.select({ kind: "none" }); }

  /** Intro: camera falls in from far away after the portal. */
  intro() {
    this.target.set(0, 0, 0); this.dist = this.reduced ? 560 : 1500; this.theta = 0.2; this.phi = 1.2;
    this.fly = { from: [this.target.clone(), this.dist, this.theta, this.phi], to: [new THREE.Vector3(), 560, 0.6, 1.15], t0: performance.now(), dur: this.reduced ? 1 : 2600 };
  }

  private applyHighlight() {
    if (!this.notePts) return;
    const a = this.notePts.geometry.getAttribute("aAlpha") as THREE.BufferAttribute;
    const s = this.sel;
    const nb = new Set<string>();
    if (s.kind === "note") { nb.add(s.id); for (const [x, y] of this.links) { if (x === s.id) nb.add(y); if (y === s.id) nb.add(x); } }
    this.notes.forEach((n, i) => {
      let v = 0.95;
      if (s.kind === "atom") v = n.atom === s.id ? 1 : 0.25;
      if (s.kind === "note") v = nb.has(n.id) ? 1 : 0.18;
      a.setX(i, v);
    });
    a.needsUpdate = true;
    if (this.linkLines) (this.linkLines.material as THREE.LineBasicMaterial).opacity = s.kind === "none" ? 0.32 : 0.12;
    // bright lines for the selection's own connections
    if (this.hiLines) { this.scene.remove(this.hiLines); this.hiLines.geometry.dispose(); this.hiLines = undefined; }
    const pts: number[] = [];
    for (const [x, y] of this.links) {
      const hit = s.kind === "note" ? (x === s.id || y === s.id) : s.kind === "atom" ? (this.atomOf(x) === s.id || this.atomOf(y) === s.id) : false;
      if (!hit) continue;
      const p = this.notePos.get(x)!, q = this.notePos.get(y)!;
      pts.push(p.x, p.y, p.z, q.x, q.y, q.z);
    }
    if (pts.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
      this.hiLines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffe9fb, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
      this.hiLines.frustumCulled = false;
      this.scene.add(this.hiLines);
    }
  }
  private atomOf(id: string) { const i = this.noteIdx.get(id); return i === undefined ? null : this.notes[i].atom; }

  // ------------------------------------------------------------ input
  private bindInput() {
    const c = this.renderer.domElement;
    c.style.touchAction = "none";
    c.addEventListener("pointerdown", (e) => {
      c.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 1) { this.down = { x: e.clientX, y: e.clientY, t: performance.now() }; this.moved = 0; }
      if (this.pointers.size === 2) this.pinch0 = this.pinchDist();
      this.fly = undefined; this.lastInput = performance.now();
    });
    c.addEventListener("pointermove", (e) => {
      const prev = this.pointers.get(e.pointerId);
      if (!prev) { this.hoverAt(e.clientX, e.clientY); return; }
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.moved += Math.abs(dx) + Math.abs(dy);
      this.lastInput = performance.now();
      if (this.pointers.size === 1) {
        this.theta -= dx * 0.005;
        this.phi = THREE.MathUtils.clamp(this.phi - dy * 0.005, 0.25, Math.PI - 0.25);
      } else if (this.pointers.size === 2) {
        const d = this.pinchDist();
        if (this.pinch0 > 0) this.dist = THREE.MathUtils.clamp(this.dist * (this.pinch0 / d), 40, 1400);
        this.pinch0 = d;
        this.pan(dx / 2, dy / 2);
      }
    });
    const up = (e: PointerEvent) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size === 0 && this.down && this.moved < 8) this.pick(e.clientX, e.clientY);
      if (this.pointers.size < 2) this.pinch0 = 0;
      if (this.pointers.size === 0) this.down = undefined;
    };
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);
    c.addEventListener("wheel", (e) => {
      e.preventDefault();
      if (e.ctrlKey) this.zoomBy(Math.exp(e.deltaY * 0.01));
      else if (e.shiftKey) this.pan(-e.deltaX - e.deltaY, 0);
      else this.zoomBy(Math.exp(e.deltaY * 0.0015));
      this.fly = undefined;
    }, { passive: false });
  }

  private pinchDist() { const p = [...this.pointers.values()]; return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); }

  private pan(dx: number, dy: number) {
    const k = this.dist * 0.0016;
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 1);
    this.target.addScaledVector(right, -dx * k).addScaledVector(up, dy * k);
  }

  private project(v: THREE.Vector3) {
    const p = v.clone().project(this.camera);
    const r = this.el.getBoundingClientRect();
    return { x: (p.x * 0.5 + 0.5) * r.width + r.left, y: (-p.y * 0.5 + 0.5) * r.height + r.top, behind: p.z > 1 };
  }

  private nearest(x: number, y: number): Selection {
    let best: Selection = { kind: "none" }; let bd = 30;
    for (const n of this.notes) {
      const p = this.project(this.notePos.get(n.id)!); if (p.behind) continue;
      const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = { kind: "note", id: n.id }; }
    }
    if (best.kind !== "none") return best;
    let ad = 70;
    for (const [id, a] of this.atoms) {
      const p = this.project(a.pos); if (p.behind) continue;
      const d = Math.hypot(p.x - x, p.y - y); if (d < ad) { ad = d; best = { kind: "atom", id }; }
    }
    return best;
  }

  private pick(x: number, y: number) {
    const s = this.nearest(x, y);
    if (s.kind !== "none") this.select(s);
  }

  private hoverAt(x: number, y: number) {
    const s = this.nearest(x, y);
    this.renderer.domElement.style.cursor = s.kind === "none" ? "grab" : "pointer";
    this.onHoverName(s.kind === "note" ? s.id : null);
  }

  // ------------------------------------------------------------ loop
  resize() {
    const r = this.el.getBoundingClientRect();
    if (!this.ok || !r.width) return;
    this.renderer.setSize(r.width, r.height, false);
    this.renderer.domElement.style.width = "100%"; this.renderer.domElement.style.height = "100%";
    this.camera.aspect = r.width / r.height;
    if (this.offsetX || this.offsetY) this.camera.setViewOffset(r.width, r.height, this.offsetX, this.offsetY, r.width, r.height); else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    const scale = (r.height * this.renderer.getPixelRatio()) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    for (const m of this.mats) m.uniforms.uScale.value = scale;
  }

  start() {
    if (!this.ok) return;
    this.running = true;
    this.el.classList.remove("u-hidden");
    this.resize();
    cancelAnimationFrame(this.raf);
    const loop = (now: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      if (document.hidden || now - this.last < 30) return;
      this.last = now;
      this.frame(now);
    };
    this.raf = requestAnimationFrame(loop);
  }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }

  hoverId: string | null = null;
  /** shift the scene's centre left (px) so the side panel doesn't cover it */
  offsetX = 0;
  offsetY = 0;

  private frame(now: number) {
    const t = (now - this.t0) / 1000;
    if (this.fly) {
      const k = Math.min(1, (now - this.fly.t0) / this.fly.dur);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      this.target.lerpVectors(this.fly.from[0], this.fly.to[0], e);
      this.dist = THREE.MathUtils.lerp(this.fly.from[1], this.fly.to[1], e);
      this.theta = THREE.MathUtils.lerp(this.fly.from[2], this.fly.to[2], e);
      this.phi = THREE.MathUtils.lerp(this.fly.from[3], this.fly.to[3], e);
      if (k >= 1) this.fly = undefined;
    } else if (!this.reduced && now - this.lastInput > 5000) {
      this.theta += 0.0008;
    }
    const sp = Math.sin(this.phi);
    this.camera.position.set(this.target.x + this.dist * sp * Math.sin(this.theta), this.target.y + this.dist * Math.cos(this.phi), this.target.z + this.dist * sp * Math.cos(this.theta));
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();

    if (!this.reduced) {
      for (const a of this.atoms.values()) {
        a.cloud.rotation.y = t * 0.03;
        for (const r of a.rings) r.rotation.z += r.userData.spin * 0.016;
        const pulse = 1 + Math.sin(t * 1.3 + a.pos.x) * 0.06;
        a.core.scale.setScalar(pulse);
      }
      if (this.pulses) {
        const pa = this.pulses.geometry.getAttribute("position") as THREE.BufferAttribute;
        this.pulseLinks.forEach(([p, q, o], i) => {
          const f = (t * 0.18 + o) % 1;
          pa.setXYZ(i, p.x + (q.x - p.x) * f, p.y + (q.y - p.y) * f, p.z + (q.z - p.z) * f);
        });
        pa.needsUpdate = true;
      }
    }
    // births
    this.births = this.births.filter((b) => {
      const k = (now - b.t0) / 1800;
      if (k >= 1) { this.scene.remove(b.p); b.p.geometry.dispose(); return false; }
      b.p.scale.setScalar(1); (b.p.geometry.getAttribute("aAlpha") as THREE.BufferAttribute).set([1 - k, (1 - k) * 0.8]).needsUpdate = true;
      const s = b.p.geometry.getAttribute("aSize") as THREE.BufferAttribute; s.set([30 + k * 60, 120 + k * 380]); s.needsUpdate = true;
      return true;
    });
    this.renderer.render(this.scene, this.camera);
    this.updateLabels();
  }

  private updateLabels() {
    const rect = this.el.getBoundingClientRect();
    for (const [id, lab] of this.atomLabels) {
      const p = this.project(this.atoms.get(id)!.pos);
      lab.style.display = p.behind ? "none" : "";
      lab.style.transform = `translate(${(p.x - rect.left).toFixed(1)}px, ${(p.y - rect.top).toFixed(1)}px)`;
      const focus = this.sel.kind === "atom" && this.sel.id === id;
      lab.classList.toggle("is-focus", focus);
      lab.classList.toggle("is-dim", (this.sel.kind === "atom" && !focus) || this.sel.kind === "note");
    }
    // note labels: selection, its neighbours, the focused atom's notes, hovered note, or all when zoomed in
    const want: string[] = [];
    const s = this.sel;
    if (s.kind === "note") { want.push(s.id); for (const [x, y] of this.links) { if (x === s.id) want.push(y); if (y === s.id) want.push(x); } }
    if (s.kind === "atom") for (const n of this.notes) if (n.atom === s.id) want.push(n.id);
    if (this.showAllLabels || this.dist < 200) for (const n of this.notes) { const p = this.notePos.get(n.id)!; if (p.distanceTo(this.camera.position) < 260) want.push(n.id); }
    if (this.hoverId) want.push(this.hoverId);
    const uniq = [...new Set(want)].slice(0, 60);
    while (this.noteLabels.length < uniq.length) {
      const d = document.createElement("div"); d.className = "u-note-label"; this.labelLayer.appendChild(d); this.noteLabels.push(d);
    }
    this.noteLabels.forEach((d, i) => {
      const id = uniq[i];
      if (!id) { d.style.display = "none"; return; }
      const n = this.notes[this.noteIdx.get(id)!]; const p = this.project(this.notePos.get(id)!);
      if (!n || p.behind) { d.style.display = "none"; return; }
      d.style.display = "";
      d.textContent = n.name;
      d.classList.toggle("is-sel", s.kind === "note" && s.id === id);
      d.style.transform = `translate(${(p.x - rect.left + 10).toFixed(1)}px, ${(p.y - rect.top - 8).toFixed(1)}px)`;
    });
  }

  /** Minimap data: top-down positions. */
  mapData() {
    return {
      atoms: ATOMS.map((a) => ({ id: a.id, x: a.pos[0], z: a.pos[2], color: a.colors[0] })),
      notes: this.notes.map((n) => { const p = this.notePos.get(n.id)!; return { x: p.x, z: p.z, color: atomById(n.atom).colors[0] }; }),
      cam: { x: this.camera.position.x, z: this.camera.position.z, tx: this.target.x, tz: this.target.z },
    };
  }

  destroy() {
    this.stop();
    this.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); });
    for (const m of this.mats) m.dispose();
    this.renderer?.dispose();
    this.el.remove();
  }
}
