"use strict";var E=Object.defineProperty;var F=Object.getOwnPropertyDescriptor;var H=Object.getOwnPropertyNames;var O=Object.prototype.hasOwnProperty;var N=(d,t)=>{for(var e in t)E(d,e,{get:t[e],enumerable:!0})},D=(d,t,e,s)=>{if(t&&typeof t=="object"||typeof t=="function")for(let o of H(t))!O.call(d,o)&&o!==e&&E(d,o,{get:()=>t[o],enumerable:!(s=F(t,o))||s.enumerable});return d};var V=d=>D(E({},"__esModule",{value:!0}),d);var $={};N($,{VIEW_TYPE:()=>w,default:()=>k});module.exports=V($);var l=require("obsidian");var A=`
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`,I=`
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform float uZoom;
uniform float uFade;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i), b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; }
  return v;
}
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

vec3 stars(vec2 p) {
  vec3 col = vec3(0.0);
  for (int l = 0; l < 3; l++) {
    float s = 55.0 + float(l) * 65.0;
    vec2 g = p * s;
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    float h = hash(id + float(l) * 17.0);
    if (h > 0.955) {
      vec2 off = vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5;
      float d = length(f - off * 0.6);
      float tw = 0.65 + 0.35 * sin(uTime * (0.6 + h * 2.0) + h * 40.0);
      float b = smoothstep(0.06, 0.0, d) * tw * (h - 0.955) * 30.0;
      col += b * mix(vec3(0.72, 0.78, 1.0), vec3(1.0, 0.92, 0.88), hash(id + 1.3));
    }
  }
  return col;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
  uv /= uZoom;
  float rh = 0.11;               // event horizon (shadow) radius
  float r = length(uv);

  // --- Background, bent by gravity (gravitational lensing) ---
  float bend = (rh * rh * 1.6) / max(r * r, 1e-4);
  vec2 bg = uv * (1.0 - min(bend, 3.0));
  vec3 col = stars(bg);
  float n1 = fbm(bg * 1.4 + vec2(uTime * 0.004, 0.0));
  float n2 = fbm(bg * 2.8 + vec2(5.2, 1.3) - vec2(0.0, uTime * 0.003));
  col += vec3(0.20, 0.11, 0.42) * pow(n1, 2.8) * 0.55;
  col += vec3(0.07, 0.16, 0.42) * pow(n2, 3.2) * 0.6;
  col += vec3(0.30, 0.18, 0.55) * pow(fbm(bg * 0.7 + 9.0), 4.5) * 0.5;

  // --- Doppler beaming: the side spinning toward us is brighter ---
  float doppler = 1.0 - 0.55 * clamp(uv.x / (rh * 4.5), -1.0, 1.0);

  // --- Lensed image of the far side of the disk: a glowing halo around the shadow ---
  vec2 q = rot(uTime * 0.18) * uv;
  float halo = smoothstep(rh * 1.0, rh * 1.08, r) * smoothstep(rh * 1.75, rh * 1.15, r);
  float haloI = halo * (0.2 + 1.1 * pow(fbm(q * 16.0), 1.6)) * (0.45 + 0.55 * abs(uv.y) / max(r, 1e-3));
  vec3 hot = vec3(1.0, 0.93, 1.0);
  vec3 violet = vec3(0.52, 0.30, 1.0);
  vec3 blue = vec3(0.38, 0.55, 1.0);
  col += mix(violet, hot, 0.45) * haloI * doppler * 1.0;

  // Photon ring: razor-thin bright edge of the shadow
  col += hot * exp(-pow((r - rh * 1.035) / 0.0045, 2.0)) * 1.1;
  col += violet * exp(-pow((r - rh * 1.08) / 0.02, 2.0)) * 0.35;

  // --- The shadow ---
  col *= smoothstep(rh * 0.985, rh * 1.02, r);

  // --- Accretion disk (thin, tilted, differentially rotating) ---
  float k = 0.2;                         // tilt (flattening)
  vec2 dp = vec2(uv.x, uv.y / k);
  float dr = length(dp);
  vec2 dq = rot(uTime * 0.09 / max(dr, 0.05)) * dp;
  float swirl = fbm(dq * 8.0 + vec2(dr * 3.0));
  float band = smoothstep(rh * 1.45, rh * 1.9, dr) * smoothstep(rh * 5.6, rh * 2.3, dr);
  float heat = 1.0 - smoothstep(rh * 1.5, rh * 5.2, dr);
  vec3 diskCol = mix(mix(violet * 0.8, blue, 0.35), violet, heat);
  diskCol = mix(diskCol, hot, pow(heat, 3.0) * 0.85);
  float diskI = band * (0.12 + 1.35 * pow(swirl, 1.6)) * doppler * (0.45 + 1.5 * heat);
  // Far half of the disk is hidden behind the shadow; near half passes in front of it.
  float visible = (uv.y < 0.0) ? 1.0 : smoothstep(rh * 0.98, rh * 1.04, r);
  col += diskCol * diskI * visible * 1.1;

  // Soft glow
  col += violet * 0.012 / max(abs(r - rh * 1.6) + 0.08, 0.02) * 0.22 * doppler;

  // Tone map, vignette, fade
  col = 1.0 - exp(-col * 1.25);
  vec2 sv = gl_FragCoord.xy / uRes - 0.5;
  col *= 1.0 - dot(sv, sv) * 0.9;
  col = pow(col, vec3(0.95));
  gl_FragColor = vec4(col * uFade, 1.0);
}
`;var q=[{id:"trading",label:"Trading",sub:"Planet 01",cls:"sg-p-trading",angle:200,size:78},{id:"gym",label:"Gym",sub:"Planet 02",cls:"sg-p-gym",angle:320,size:70},{id:"school",label:"School",sub:"Planet 03",cls:"sg-p-school",angle:25,size:62},{id:"music",label:"Music",sub:"Planet 04",cls:"sg-p-music",angle:120,size:74}],W=[{id:"home",label:"Home",dot:"#e9e4ff"},{id:"core",label:"The Core",dot:"#ffffff"},{id:"trading",label:"Crypto / Trading",dot:"#8b5cf6"},{id:"gym",label:"Gym",dot:"#ef4444"},{id:"school",label:"School",dot:"#7dd3fc"},{id:"music",label:"Music",dot:"#e879f9"},{id:"observer",label:"The Observer",dot:"#a5b4fc"},{id:"constellation",label:"The Constellation",dot:"#fde68a"},{id:"archive",label:"The Archive",dot:"#cbd5e1"},{id:"mission",label:"Mission Control",dot:"#fbbf24"},{id:"settings",label:"Settings",dot:"#6b7280"}];function i(d,t,e,s){let o=document.createElement(d);return t&&(o.className=t),s!==void 0&&(o.textContent=s),e&&e.appendChild(o),o}var x=class{constructor(t,e,s){this.host=e;this.opts=s;this.gl=null;this.uni={};this.raf=0;this.t0=performance.now();this.zoom=1;this.fade=1;this.busy=!1;this.planetEls=[];this.clockTimer=0;this.lastFrame=0;this.visible=!0;this.onVis=()=>{this.visible=!document.hidden};this.loop=t=>{if(this.raf=requestAnimationFrame(this.loop),!this.visible||this.opts.reducedMotion&&!this.busy||t-this.lastFrame<32)return;this.lastFrame=t;let e=this.elapsed();this.placePlanets(e),this.draw(e)};this.root=i("div","sg-root",t),s.reducedMotion&&this.root.classList.add("sg-reduced"),this.build(),this.initGL(),this.renderWidgets(),this.layout(),this.ro=new ResizeObserver(()=>this.layout()),this.ro.observe(this.root),document.addEventListener("visibilitychange",this.onVis),this.loop(performance.now())}destroy(){var e,s;cancelAnimationFrame(this.raf),window.clearInterval(this.clockTimer),(e=this.ro)==null||e.disconnect(),document.removeEventListener("visibilitychange",this.onVis);let t=(s=this.gl)==null?void 0:s.getExtension("WEBGL_lose_context");t==null||t.loseContext(),this.root.remove()}refresh(){this.renderWidgets()}build(){this.stage=i("div","sg-stage",this.root),this.canvas=i("canvas","sg-canvas",this.stage);let t=i("button","sg-core-hit",this.stage);t.setAttribute("aria-label","Enter The Core"),i("span","sg-core-label",t,"THE CORE"),t.addEventListener("click",()=>this.enterCore());for(let c of q){let v=i("button",`sg-planet-wrap ${c.cls}`,this.stage);v.setAttribute("aria-label",`Enter ${c.label}`);let y=i("div","sg-planet",v);y.style.width=y.style.height=`${c.size}px`,i("div","sg-planet-atmo",y);let P=i("div","sg-planet-label",v);i("div","sg-planet-sub",P,c.sub),i("div","sg-planet-name",P,c.label),v.addEventListener("click",()=>this.enterPlanet(c,v)),this.planetEls.push({def:c,el:v})}let e=i("div","sg-top sg-glass",this.root),s=i("button","sg-icon-btn",e,"\u2630");s.setAttribute("aria-label","Toggle sidebar"),s.addEventListener("click",()=>this.root.classList.toggle("sg-side-open"));let o=i("div","sg-brand",e);i("span","sg-brand-mark",o),i("span","sg-brand-text",o,"SINGULARITY");let a=i("button","sg-search",e);i("span","sg-search-icon",a,"\u2315"),i("span","",a,"Search the universe\u2026"),a.addEventListener("click",()=>this.host.openSearch());let r=i("div","sg-top-right",e),h=i("button","sg-icon-btn",r,"+");h.title="Quick capture",h.setAttribute("aria-label","Quick capture"),h.addEventListener("click",()=>this.toggleCapture(!0));let g=i("button","sg-icon-btn",r,"\u25EB");g.title="Widgets",g.setAttribute("aria-label","Toggle widgets"),g.addEventListener("click",()=>this.root.classList.toggle("sg-widgets-open"));let n=i("button","sg-icon-btn",r,"\u2318");n.title="Command palette",n.setAttribute("aria-label","Command palette"),n.addEventListener("click",()=>this.host.openPalette());let p=i("div","sg-status",r);i("span","sg-status-dot",p);let f=i("span","sg-clock",p),u=()=>{f.textContent=new Date().toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})};u(),this.clockTimer=window.setInterval(u,15e3);let m=i("nav","sg-side sg-glass",this.root);i("div","sg-side-title",m,"NAVIGATION");for(let c of W){let v=i("button","sg-nav",m),y=i("span","sg-nav-dot",v);y.style.background=c.dot,y.style.boxShadow=`0 0 10px ${c.dot}`,i("span","",v,c.label),v.addEventListener("click",()=>{this.root.classList.remove("sg-side-open"),c.id!=="home"&&this.host.navigate(c.id)})}i("div","sg-widgets",this.root).setAttribute("data-widgets",""),i("div","sg-hint",this.root,"Tap the singularity to enter The Core \xB7 Tap a planet to land");let S=i("div","sg-capture sg-glass",this.root),b=i("input","sg-capture-input",S);b.placeholder="Capture a thought, task, or idea\u2026 (Enter to save to Inbox)",b.addEventListener("keydown",async c=>{if(c.key==="Escape"&&this.toggleCapture(!1),c.key==="Enter"&&b.value.trim()){let v=b.value.trim();b.value="",await this.host.capture(v),this.toggleCapture(!1),this.renderWidgets()}}),this.renderWidgets()}toggleCapture(t){this.root.classList.toggle("sg-capture-open",t),t&&window.setTimeout(()=>{var e;return(e=this.root.querySelector(".sg-capture-input"))==null?void 0:e.focus()},50)}renderWidgets(){let t=this.root.querySelector("[data-widgets]");if(!t)return;for(;t.firstChild;)t.removeChild(t.firstChild);let e=i("div","sg-card sg-glass",t);i("div","sg-card-title",e,"MISSION DATE"),i("div","sg-card-big",e,new Date().toLocaleDateString([],{weekday:"long",month:"long",day:"numeric"})),i("button","sg-link",e,"Open Mission Control \u2192").addEventListener("click",()=>this.host.navigate("mission"));let o=i("div","sg-card sg-glass",t);i("div","sg-card-title",o,"RECENT ACTIVITY");let a=this.host.recent();a.length||i("div","sg-muted",o,"No notes yet.");for(let u of a){let m=i("button","sg-recent",o);i("span","sg-recent-name",m,u.name),i("span","sg-recent-time",m,G(u.mtime)),m.addEventListener("click",()=>this.host.openPath(u.path))}let r=this.host.stats(),h=i("div","sg-card sg-glass",t);i("div","sg-card-title",h,"SYSTEM STATUS");let g=i("div","sg-stats",h),n=i("div","sg-stat",g);i("div","sg-stat-n",n,String(r.notes)),i("div","sg-stat-l",n,"stars (notes)");let p=i("div","sg-stat",g);i("div","sg-stat-n",p,String(r.links)),i("div","sg-stat-l",p,"connections");let f=i("div","sg-stat",g);i("div","sg-stat-n",f,this.gl?"GL":"2D"),i("div","sg-stat-l",f,"renderer")}layout(){let t=this.root.getBoundingClientRect(),e=this.opts.quality==="high"?2:this.opts.quality==="low"?.75:1.25,s=Math.min(window.devicePixelRatio||1,e);this.canvas.width=Math.max(1,Math.floor(t.width*s)),this.canvas.height=Math.max(1,Math.floor(t.height*s)),this.placePlanets(this.elapsed()),this.opts.reducedMotion&&this.draw(this.elapsed())}elapsed(){return(performance.now()-this.t0)/1e3}placePlanets(t){let e=this.root.getBoundingClientRect(),s=e.width,o=e.height,a=s/2,r=o/2+10,h=Math.min(s,o),g=Math.min(s*.4,h*.62),n=Math.min(o*.33,h*.36),p=this.opts.reducedMotion?0:.012;for(let{def:f,el:u}of this.planetEls){let m=f.angle*Math.PI/180+t*p,T=(Math.sin(m)+1)/2,S=a+Math.cos(m)*g,b=r+Math.sin(m)*n,c=.72+T*.45;u.style.transform=`translate(${S}px, ${b}px) translate(-50%, -50%) scale(${c.toFixed(3)})`,u.style.zIndex=String(10+Math.round(T*10)),u.style.opacity=(.75+T*.25).toFixed(2)}}enterCore(){if(this.busy)return;this.busy=!0,this.root.classList.add("sg-diving");let t=performance.now(),e=this.opts.reducedMotion?250:1400,s=()=>{let o=Math.min(1,(performance.now()-t)/e),a=o*o*o;this.zoom=1+a*14,this.fade=1-Math.max(0,(o-.6)/.4),this.opts.reducedMotion&&this.draw(this.elapsed()),o<1?requestAnimationFrame(s):(this.host.navigate("core"),this.reset())};requestAnimationFrame(s)}enterPlanet(t,e){if(this.busy)return;this.busy=!0;let s=this.root.getBoundingClientRect(),o=e.getBoundingClientRect(),a=o.left+o.width/2-s.left,r=o.top+o.height/2-s.top;this.stage.style.transformOrigin=`${a}px ${r}px`,this.root.classList.add("sg-landing",`sg-landing-${t.id}`),window.setTimeout(()=>{this.host.navigate(t.id),this.reset()},this.opts.reducedMotion?200:1100)}reset(){window.setTimeout(()=>{this.busy=!1,this.zoom=1,this.fade=1,this.root.className=this.root.className.split(" ").filter(t=>!t.startsWith("sg-landing")&&t!=="sg-diving").join(" "),this.stage.style.transformOrigin="",this.draw(this.elapsed())},400)}initGL(){let t=null;try{t=this.canvas.getContext("webgl",{antialias:!1,alpha:!1,powerPreference:"low-power"})}catch(s){t=null}if(!t){this.root.classList.add("sg-nogl");return}let e=(s,o)=>{let a=t.createShader(s);if(t.shaderSource(a,o),t.compileShader(a),!t.getShaderParameter(a,t.COMPILE_STATUS))throw new Error(t.getShaderInfoLog(a)||"shader error");return a};try{let s=t.createProgram();if(t.attachShader(s,e(t.VERTEX_SHADER,A)),t.attachShader(s,e(t.FRAGMENT_SHADER,I)),t.linkProgram(s),!t.getProgramParameter(s,t.LINK_STATUS))throw new Error(t.getProgramInfoLog(s)||"link error");t.useProgram(s);let o=t.createBuffer();t.bindBuffer(t.ARRAY_BUFFER,o),t.bufferData(t.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),t.STATIC_DRAW);let a=t.getAttribLocation(s,"aPos");t.enableVertexAttribArray(a),t.vertexAttribPointer(a,2,t.FLOAT,!1,0,0);for(let r of["uRes","uTime","uZoom","uFade"])this.uni[r]=t.getUniformLocation(s,r);this.gl=t}catch(s){console.error("[Singularity] WebGL failed, using fallback",s),this.gl=null,this.root.classList.add("sg-nogl")}}draw(t){let e=this.gl;e&&(e.viewport(0,0,this.canvas.width,this.canvas.height),e.uniform2f(this.uni.uRes,this.canvas.width,this.canvas.height),e.uniform1f(this.uni.uTime,this.opts.reducedMotion?12:t),e.uniform1f(this.uni.uZoom,this.zoom),e.uniform1f(this.uni.uFade,this.fade),e.drawArrays(e.TRIANGLES,0,3))}};function G(d){let t=Math.max(0,(Date.now()-d)/1e3);return t<60?"just now":t<3600?`${Math.floor(t/60)}m ago`:t<86400?`${Math.floor(t/3600)}h ago`:`${Math.floor(t/86400)}d ago`}var w="singularity-home",R={openOnStartup:!0,theme:!0,reducedMotion:!1,quality:"auto",inboxNote:"Inbox",targets:{core:"The Core",trading:"\u{1F7E3} Trading Planet",gym:"\u{1F534} Gym Planet",school:"\u{1F535} School Planet",music:"\u{1F49C} Music Planet",observer:"The Observer",archive:"The Archive",mission:"Mission Control"}},k=class extends l.Plugin{async onload(){await this.loadSettings(),this.applyTheme(),this.registerView(w,e=>new L(e,this)),this.addRibbonIcon("orbit","Open Singularity",()=>this.openHome()),this.addCommand({id:"open-home",name:"Open Singularity (home universe)",callback:()=>this.openHome()}),this.addCommand({id:"quick-capture",name:"Quick capture to Inbox",callback:()=>new C(this).open()});let t=[["core","The Core"],["trading","Planet: Trading"],["gym","Planet: Gym"],["school","Planet: School"],["music","Planet: Music"],["observer","The Observer"],["constellation","The Constellation (graph)"],["archive","The Archive"],["mission","Mission Control"]];for(let[e,s]of t)this.addCommand({id:`go-${e}`,name:`Go to ${s}`,callback:()=>this.navigate(e)});this.addCommand({id:"toggle-theme",name:"Toggle Singularity theme",callback:async()=>{this.settings.theme=!this.settings.theme,this.applyTheme(),await this.saveSettings()}}),this.registerObsidianProtocolHandler("singularity",e=>{let s=e.to||"";s&&s!=="home"?this.navigate(s):this.openHome()}),this.addSettingTab(new M(this.app,this)),this.app.workspace.onLayoutReady(()=>{this.settings.openOnStartup&&this.openHome()})}onunload(){document.body.classList.remove("singularity-theme")}applyTheme(){document.body.classList.toggle("singularity-theme",this.settings.theme)}async openHome(){let t=this.app.workspace.getLeavesOfType(w);if(t.length){this.app.workspace.revealLeaf(t[0]);return}let e=this.app.workspace.getLeaf(!1);await e.setViewState({type:w,active:!0}),this.app.workspace.revealLeaf(e)}findNote(t){var o;let e=this.app.metadataCache.getFirstLinkpathDest(t,"");if(e)return e;let s=t.toLowerCase();return(o=this.app.vault.getMarkdownFiles().find(a=>a.basename.toLowerCase()===s))!=null?o:null}async navigate(t){var h,g;let e=this.app.workspace;if(t==="home")return this.openHome();if(t==="constellation"){this.exec("graph:open");return}if(t==="settings"){let n=this.app.setting;(h=n==null?void 0:n.open)==null||h.call(n),(g=n==null?void 0:n.openTabById)==null||g.call(n,this.manifest.id);return}let s=this.settings.targets[t],o=this.findNote(s);if(!o){new l.Notice(`Singularity: couldn't find the note "${s}". Check the plugin settings.`);return}let a=e.getLeavesOfType(w)[0];await(a!=null?a:e.getLeaf(!1)).openFile(o)}exec(t){var s,o;((o=(s=this.app.commands)==null?void 0:s.executeCommandById)==null?void 0:o.call(s,t))===!1&&new l.Notice(`Singularity: command "${t}" isn't available. Is that core plugin turned on?`)}async capture(t){let e=this.findNote(this.settings.inboxNote),s=window.moment().format("YYYY-MM-DD HH:mm"),o=`- [ ] ${t} *(${s})*`;e?await this.app.vault.process(e,a=>(a.endsWith(`
`)?a:a+`
`)+o+`
`):e=await this.app.vault.create((0,l.normalizePath)(`${this.settings.inboxNote}.md`),`# \u26A1 Inbox

${o}
`),new l.Notice("\u2726 Captured to Inbox")}async loadSettings(){var e,s;let t=(e=await this.loadData())!=null?e:{};this.settings={...R,...t,targets:{...R.targets,...(s=t.targets)!=null?s:{}}}}async saveSettings(){await this.saveData(this.settings)}refreshViews(){var t;for(let e of this.app.workspace.getLeavesOfType(w)){let s=e.view;(t=s.rebuild)==null||t.call(s)}}},L=class extends l.ItemView{constructor(e,s){super(e);this.plugin=s}getViewType(){return w}getDisplayText(){return"Singularity"}getIcon(){return"orbit"}async onOpen(){this.contentEl.addClass("sg-view"),this.rebuild();let e=(0,l.debounce)(()=>{var s;return(s=this.home)==null?void 0:s.refresh()},1500,!0);this.registerEvent(this.app.vault.on("modify",e)),this.registerEvent(this.app.vault.on("create",e)),this.registerEvent(this.app.vault.on("delete",e)),this.registerEvent(this.app.vault.on("rename",e))}rebuild(){var r,h,g;(r=this.home)==null||r.destroy(),this.contentEl.empty();let e=this.plugin,s=this.app,o={navigate:n=>e.navigate(n),openPath:n=>{let p=s.vault.getAbstractFileByPath(n);p instanceof l.TFile&&this.leaf.openFile(p)},capture:n=>e.capture(n),recent:()=>s.vault.getMarkdownFiles().filter(n=>!n.path.toLowerCase().includes("templates/")).sort((n,p)=>p.stat.mtime-n.stat.mtime).slice(0,5).map(n=>({name:n.basename,path:n.path,mtime:n.stat.mtime})),stats:()=>{let n=s.vault.getMarkdownFiles().length,p=0,f=s.metadataCache.resolvedLinks;for(let u in f)for(let m in f[u])p+=f[u][m];return{notes:n,links:p}},openSearch:()=>e.exec("switcher:open"),openPalette:()=>e.exec("command-palette:open")},a=(g=(h=window.matchMedia)==null?void 0:h.call(window,"(prefers-reduced-motion: reduce)").matches)!=null?g:!1;this.home=new x(this.contentEl,o,{reducedMotion:e.settings.reducedMotion||a,quality:e.settings.quality})}async onClose(){var e;(e=this.home)==null||e.destroy(),this.home=void 0}},C=class extends l.Modal{constructor(e){super(e.app);this.plugin=e}onOpen(){this.modalEl.addClass("sg-capture-modal"),this.titleEl.setText("\u2726 Quick capture");let e=this.contentEl.createEl("input",{type:"text",placeholder:"Thought, task, or idea\u2026 (Enter to save)"});e.addClass("sg-capture-input"),e.addEventListener("keydown",async s=>{s.key==="Enter"&&e.value.trim()&&(await this.plugin.capture(e.value.trim()),this.close())}),window.setTimeout(()=>e.focus(),30)}onClose(){this.contentEl.empty()}},M=class extends l.PluginSettingTab{constructor(e,s){super(e,s);this.plugin=s}display(){let{containerEl:e}=this,s=this.plugin;e.empty(),e.createEl("h2",{text:"Singularity"}),new l.Setting(e).setName("Open on startup").setDesc("Show the universe every time Obsidian opens.").addToggle(a=>a.setValue(s.settings.openOnStartup).onChange(async r=>{s.settings.openOnStartup=r,await s.saveSettings()})),new l.Setting(e).setName("Singularity theme").setDesc("Deep-space styling for all notes (best with dark mode on).").addToggle(a=>a.setValue(s.settings.theme).onChange(async r=>{s.settings.theme=r,s.applyTheme(),await s.saveSettings()})),new l.Setting(e).setName("Reduce motion").setDesc("Freeze the animation (also follows your iPad's Reduce Motion setting). Saves battery.").addToggle(a=>a.setValue(s.settings.reducedMotion).onChange(async r=>{s.settings.reducedMotion=r,await s.saveSettings(),s.refreshViews()})),new l.Setting(e).setName("Render quality").setDesc("Low = faster and cooler on battery. High = sharpest.").addDropdown(a=>a.addOptions({auto:"Auto",high:"High",low:"Low"}).setValue(s.settings.quality).onChange(async r=>{s.settings.quality=r,await s.saveSettings(),s.refreshViews()})),new l.Setting(e).setName("Inbox note").setDesc("Where quick capture saves.").addText(a=>a.setValue(s.settings.inboxNote).onChange(async r=>{s.settings.inboxNote=r.trim()||"Inbox",await s.saveSettings()})),e.createEl("h3",{text:"Destinations"}),e.createEl("p",{text:"Which note each planet and system opens. Use the note's name.",cls:"setting-item-description"});let o={core:"The Core",trading:"Planet 01 \xB7 Trading",gym:"Planet 02 \xB7 Gym",school:"Planet 03 \xB7 School",music:"Planet 04 \xB7 Music",observer:"The Observer",archive:"The Archive",mission:"Mission Control"};for(let a of Object.keys(o))new l.Setting(e).setName(o[a]).addText(r=>r.setValue(s.settings.targets[a]).onChange(async h=>{s.settings.targets[a]=h.trim(),await s.saveSettings()}))}};
