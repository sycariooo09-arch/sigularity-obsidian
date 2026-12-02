// Fragment shader for the black hole scene. WebGL1 / GLSL ES 1.0 so it runs on iPad Safari.
export const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

export const FRAG = `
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
`;
