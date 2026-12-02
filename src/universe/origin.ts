// THE ORIGIN: the entrance. A supernova-remnant style formation drawn by one fragment shader,
// plus the portal transition (pulse, swirl, camera push, star streaks, white-out).

const VERT = `attribute vec2 aPos; void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uT;
uniform float uP;      // portal progress 0..1
uniform float uHover;  // 0..1 when the core is hovered / pressed

float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}
float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<5;i++){ v+=a*noise(p); p=p*2.03+11.7; a*=0.5; } return v; }
float ridged(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<5;i++){ float n=1.0-abs(noise(p)*2.0-1.0); v+=a*n*n; p=p*2.07+3.1; a*=0.5; } return v; }
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }

vec3 nebula(vec2 uv, float t){
  vec2 w = vec2(fbm(uv*2.2 + t*0.012), fbm(uv*2.2 + 7.3 - t*0.012)) - 0.5;
  vec2 p = uv + w*0.11;
  float d = length(p*vec2(1.0, 1.05));
  float R = 0.40;
  float shell = exp(-pow((d-R)/0.12, 2.0));
  float inner = smoothstep(R+0.02, 0.0, d);
  float fil  = ridged(p*5.5 + t*0.004);
  float fil2 = ridged(p*11.0 - 4.0 - t*0.003);
  float cloud = fbm(p*3.0 + 11.0);
  vec3 col = vec3(0.0);
  // deep red halo
  col += vec3(0.60, 0.05, 0.09) * exp(-pow((d-R*0.95)/0.24, 2.0)) * (0.3 + 0.7*cloud) * 0.85;
  // orange / gold filament shell
  col += mix(vec3(1.0,0.42,0.10), vec3(1.0,0.76,0.30), fil2) * pow(fil, 2.2) * shell * 1.55;
  col += vec3(1.0,0.84,0.42) * pow(fil2, 4.0) * shell * 0.95;
  // electric blue outer rim and interior wisps
  float rim = exp(-pow((d-R-0.08)/0.035, 2.0));
  col += vec3(0.16,0.28,1.0) * rim * (0.3 + pow(fil,1.5)) * 1.15;
  col += vec3(0.20,0.26,0.95) * pow(ridged(p*8.0+2.0), 3.0) * smoothstep(R+0.12, R-0.05, d) * 0.38;
  // magenta energy
  vec2 m = p - vec2(0.13, 0.07);
  col += vec3(1.0,0.20,0.92) * exp(-dot(m,m)/0.03) * (0.5 + 0.7*fbm(p*4.0+3.0)) * 1.35;
  // cyan / green patch
  vec2 c = p - vec2(-0.21, -0.13);
  col += vec3(0.25,1.0,0.82) * exp(-dot(c,c)/0.012) * pow(fbm(p*6.0), 1.5) * 0.9;
  // darker pockets inside
  col *= mix(1.0, 0.5 + 0.5*cloud, inner*0.6);
  // the bright core you tap
  float r = length(uv);
  col += vec3(1.0,0.88,0.97) * exp(-r*r/0.0014) * (0.9 + 0.8*uHover);
  col += vec3(1.0,0.38,0.88) * exp(-r*r/0.012) * (0.35 + 0.25*uHover);
  return col;
}

vec3 stars(vec2 p){
  vec3 col = vec3(0.0);
  for (int l=0; l<2; l++){
    float s = (l==0) ? 16.0 : 44.0;
    float th = (l==0) ? 0.80 : 0.88;
    vec2 g = p*s; vec2 id = floor(g); vec2 f = fract(g) - 0.5;
    float h = hash(id + float(l)*13.0);
    if (h > th){
      vec2 o = (vec2(hash(id+1.7), hash(id+5.3)) - 0.5) * 0.6;
      vec2 d = f - o;
      float b = (h-th)/(1.0-th);
      float core = exp(-dot(d,d) * ((l==0) ? 700.0 : 2000.0));
      float spike = 0.0;
      if (l==0) spike = (exp(-abs(d.x)*70.0)*exp(-abs(d.y)*8.0) + exp(-abs(d.y)*70.0)*exp(-abs(d.x)*8.0)) * b * b;
      float tw = 0.75 + 0.25*sin(uT*(1.0+h*3.0) + h*50.0);
      col += mix(vec3(1.0,0.74,0.12), vec3(1.0,0.92,0.7), step(0.985, h)) * (core*1.6 + spike) * b * tw;
    }
  }
  return col;
}

void main(){
  vec2 uv = (gl_FragCoord.xy - 0.5*uRes) / min(uRes.x, uRes.y);
  float P = uP;
  float e = P*P*(3.0-2.0*P);
  // camera push toward the core + gravitational swirl
  float zoom = 1.0 + e*e*10.0;
  vec2 q = uv / zoom;
  q = rot(uT*0.01 + e*e*7.0/(length(q)*12.0 + 0.6)) * q;
  vec3 col = nebula(q * 1.3, uT);
  // pulse before the plunge
  col *= 1.0 + 0.7*smoothstep(0.0,0.2,P)*(1.0-smoothstep(0.35,0.6,P))*(0.5+0.5*sin(uT*16.0));
  // stars stretch toward the centre
  vec3 st = vec3(0.0);
  for (int i=0; i<8; i++){
    float k = float(i)/7.0;
    vec2 sp = rot(uT*0.01) * (uv * (1.0 - k*e*0.45) / (1.0 + e*2.5));
    st += stars(sp * 1.15);
  }
  col += st / mix(8.0, 2.2, e);
  col = 1.0 - exp(-col*1.35);
  vec2 sv = gl_FragCoord.xy/uRes - 0.5;
  col *= 1.0 - dot(sv,sv)*0.7;
  col = mix(col, vec3(1.0,0.95,1.0), smoothstep(0.8, 0.97, P));
  gl_FragColor = vec4(col, 1.0);
}
`;

export class Origin {
  readonly el: HTMLElement;
  private canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | null = null;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private raf = 0;
  private t0 = performance.now();
  private portal = 0;
  private hover = 0;
  private hoverTarget = 0;
  private running = false;
  private last = 0;
  ok = false;

  constructor(parent: HTMLElement, private reduced: boolean, onEnter: () => void) {
    this.el = document.createElement("div");
    this.el.className = "u-origin";
    parent.appendChild(this.el);
    this.canvas = document.createElement("canvas");
    this.canvas.className = "u-origin-canvas";
    this.el.appendChild(this.canvas);

    const hit = document.createElement("div");
    hit.setAttribute("role", "button");
    hit.tabIndex = 0;
    hit.className = "u-origin-core";
    hit.setAttribute("aria-label", "Enter The Origin");
    hit.addEventListener("pointerenter", () => (this.hoverTarget = 1));
    hit.addEventListener("pointerleave", () => (this.hoverTarget = 0));
    hit.addEventListener("click", () => onEnter());
    this.el.appendChild(hit);

    const cap = document.createElement("div");
    cap.className = "u-origin-caption";
    cap.innerHTML = `<div class="u-origin-title">THE ORIGIN</div><div class="u-origin-hint">Tap the light to enter your mind</div>`;
    this.el.appendChild(cap);

    this.initGL();
  }

  private initGL() {
    let gl: WebGLRenderingContext | null = null;
    try { gl = this.canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "high-performance" }) as WebGLRenderingContext | null; } catch { gl = null; }
    if (!gl) { this.el.classList.add("u-nogl"); return; }
    const sh = (type: number, src: string) => {
      const s = gl!.createShader(type)!; gl!.shaderSource(s, src); gl!.compileShader(s);
      if (!gl!.getShaderParameter(s, gl!.COMPILE_STATUS)) throw new Error(gl!.getShaderInfoLog(s) || "shader");
      return s;
    };
    try {
      const p = gl.createProgram()!;
      gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "link");
      gl.useProgram(p);
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(p, "aPos"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      for (const n of ["uRes", "uT", "uP", "uHover"]) this.u[n] = gl.getUniformLocation(p, n);
      this.gl = gl; this.ok = true;
    } catch (e) {
      console.error("[Singularity] Origin shader failed", e);
      this.el.classList.add("u-nogl");
    }
  }

  resize() {
    const r = this.el.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    this.canvas.width = Math.max(1, Math.floor(r.width * dpr));
    this.canvas.height = Math.max(1, Math.floor(r.height * dpr));
    this.draw();
  }

  start() {
    this.running = true;
    this.el.classList.remove("u-hidden");
    this.resize();
    cancelAnimationFrame(this.raf);
    const loop = (now: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      if (document.hidden || now - this.last < 32) return;
      this.last = now;
      this.hover += (this.hoverTarget - this.hover) * 0.12;
      if (!this.reduced || this.portal > 0) this.draw();
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() { this.running = false; cancelAnimationFrame(this.raf); }

  /** Plays the plunge. Resolves at full white-out. */
  plunge(): Promise<void> {
    const dur = this.reduced ? 350 : 2600;
    const start = performance.now();
    this.el.classList.add("u-plunging");
    return new Promise((res) => {
      const step = () => {
        const k = Math.min(1, (performance.now() - start) / dur);
        this.portal = k;
        if (this.reduced) this.draw();
        if (k < 1) requestAnimationFrame(step); else res();
      };
      requestAnimationFrame(step);
    });
  }

  reset() { this.portal = 0; this.el.classList.remove("u-plunging"); this.draw(); }

  private draw() {
    const gl = this.gl; if (!gl) return;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.uniform2f(this.u.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.u.uT, this.reduced && this.portal === 0 ? 20 : (performance.now() - this.t0) / 1000);
    gl.uniform1f(this.u.uP, this.portal);
    gl.uniform1f(this.u.uHover, this.hover);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  destroy() { this.stop(); this.gl?.getExtension("WEBGL_lose_context")?.loseContext(); this.el.remove(); }
}
