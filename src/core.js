import * as THREE from 'three';

export function rngFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const LITE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

const hash = (i, j) => {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y);
  let u = x - i, v = y - j;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
export function fbm(x, y, o = 4) {
  let s = 0, a = 0.5;
  for (let k = 0; k < o; k++) { s += a * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= 0.5; }
  return s;
}

export const riverX = z => 13 * Math.sin(z * 0.017 + 0.4) + 5 * Math.sin(z * 0.043 + 1);
export const riverW = z => 9.5 + 15 * Math.exp(-(((z - 42) / 40) ** 2));
export const bankDist = (x, z) => Math.abs(x - riverX(z)) - riverW(z);

export const PADS = {
  pagoda: { x: 44, z: -62, r: 13, h: 12, soft: 9 },
  hall: { x: 71, z: -50, r: 17, h: 12, soft: 12 },
  far: { x: -62, z: -118, r: 9, h: 19, soft: 22 },
  bell: { x: -25, z: 2, r: 6, h: 2.8, soft: 6 },
  h0: { x: -34, z: -51, r: 5.5, h: 2.2, soft: 7 },
  h1: { x: -47, z: -38, r: 5.5, h: 4.2, soft: 8 },
  h2: { x: -37, z: -71, r: 5.5, h: 2.6, soft: 7 },
  h3: { x: 54, z: 14, r: 5.5, h: 2.4, soft: 7 },
  h4: { x: 60, z: -4, r: 5.5, h: 4.2, soft: 8 },
};
export const STAIR = { ax: 17, az: -28, ay: 1.3, bx: 36, bz: -50, by: 12, half: 3.2 };
export const PATH = [[12, -28], [STAIR.ax, STAIR.az], [STAIR.bx, STAIR.bz], [44, -54], [58, -48], [68, -40]];
export const PATH_L = [[-15, -28], [-20, -18], [-24, -4]];

export function segDist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz));
  return [Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), t];
}
export function pathDist(x, z) {
  let m = 1e9;
  for (const P of [PATH, PATH_L]) for (let i = 0; i < P.length - 1; i++) m = Math.min(m, segDist(x, z, P[i], P[i + 1])[0]);
  return m;
}

export const VIEWS = {
  valley: [[5, 7.5, 86], [15, 11.5, -30]],
  torii: [[15, 2.1, 42], [17.5, 7.2, 10]],
  bridge: [[-9, 5.6, -6], [10, 7.5, -40]],
  temple: [[30, 15.5, -28], [50, 21.5, -60]],
  bell: [[-12, 5.4, 15], [-27, 6.2, -1]],
  koi: [[13.5, 6.2, 60.5], [11.6, 0, 51.5]],
  sky: [[-34, 44, 96], [14, 12, -50]],
};

export function height(x, z) {
  const d = bankDist(x, z);
  let y;
  if (d < 0) y = -0.15 - 2.6 * smooth(0, 6, -d);
  else {
    y = -0.15 + 1.1 * smooth(0, 3.5, d) + 0.7 * fbm(x * 0.07, z * 0.07, 3) * smooth(2, 10, d);
    const t = Math.max(0, d - 24 - 14 * noise(x * 0.02 + 5, z * 0.02));
    y += 68 * (1 - Math.exp(-Math.pow(t / 85, 1.6)));
    y += (fbm(x * 0.018, z * 0.018, 5) - 0.45) * Math.min(t * 0.55, 42);
  }
  for (const k in PADS) {
    const p = PADS[k], r = Math.sqrt((x - p.x) ** 2 + (z - p.z) ** 2);
    if (r < p.r + p.soft) y = lerp(p.h, y, smooth(p.r, p.r + p.soft, r));
  }
  const s = STAIR, [sd, st] = segDist(x, z, [s.ax, s.az], [s.bx, s.bz]);
  if (sd < s.half + 5) y = lerp(lerp(s.ay, s.by, st) - 0.25, y, smooth(s.half, s.half + 5, sd));
  return y;
}

const noiseTex = (() => {
  const r = rngFrom(1234), d = new Uint8Array(65536); for (let i = 0; i < d.length; i++) d[i] = r() * 256;
  const t = new THREE.DataTexture(d, 256, 256, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
})();

export const U = {
  uNoise: { value: noiseTex },
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunCol: { value: new THREE.Color() },
  uAmb: { value: new THREE.Color() },
  uFogCol: { value: new THREE.Color() },
  uFogSun: { value: new THREE.Color() },
  uFogD: { value: 0.003 },
  uMist: { value: 0.5 },
  uGlow: { value: 0 },
  uNight: { value: 0 },
  uGust: { value: 0 },
  uHero: { value: new THREE.Vector4(0, 0, 0, 0) },
};

export const ATMOS = /* glsl */`
uniform vec3 uFogCol, uFogSun, uSunDir, uSunCol, uAmb;
uniform sampler2D uNoise;
uniform float uFogD, uMist, uTime, uGlow, uNight;
uniform vec4 uHero;
float peek(vec3 w){ if(uHero.w<.01) return 1.; vec3 a=cameraPosition, b=uHero.xyz-a; float t=clamp(dot(w-a,b)/dot(b,b),0.,1.); if(t>.94) return 1.; float d=length(w-a-b*t), n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); return step(n*.85+.0, (d-.55)/.9 + (1.-uHero.w)); }
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return texture2D(uNoise, (i+f+.5)/256.).r; }
float vfbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*vnoise(p); p=p*2.03+17.1; a*=.5; } return s; }
float rx(float z){ return 13.*sin(z*.017+.4)+5.*sin(z*.043+1.); }
float rw(float z){ float k=(z-42.)/40.; return 9.5+15.*exp(-k*k); }
float caustic(vec2 q, float t){ vec2 p=mod(q*6.2832,6.2832)-250., i=p; float c=1.;
  for(int n=0;n<4;n++){ float s=t*(1.-3.5/float(n+1)); i=p+vec2(cos(s-i.x)+sin(s+i.y),sin(s-i.y)+cos(s+i.x)); c+=1./length(vec2(p.x/(sin(i.x+s)/.005),p.y/(cos(i.y+s)/.005))); }
  c=1.17-pow(c/4.,1.4); return pow(abs(c),8.); }
vec3 fogTint(vec3 v){ float s = max(dot(v,uSunDir),0.); return mix(uFogCol, uFogSun, pow(s,5.)*.85); }
vec3 applyAtmos(vec3 col, vec3 wp){
  vec3 v = wp - cameraPosition; float d = length(v); v /= d;
  float f = 1. - exp(-pow(d*uFogD, 1.45));
  float m = uMist * exp(-max(wp.y-.5,0.)*.085) * (1.-exp(-max(d-25.,0.)*.009));
  return mix(col, fogTint(v), clamp(1.-(1.-f)*(1.-m), 0., 1.));
}
`;

let matId = 0;
export function atmos(m, o = {}) {
  const id = ++matId;
  m.fog = false;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, o.uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP; uniform float uTime, uGust;\n${o.vpars || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vert || ''}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWP = transpose(mat3(viewMatrix)) * mvPosition.xyz + cameraPosition;');
    let f = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP;\n${ATMOS}\n${o.fpars || ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${o.diffuse || ''}`)
      .replace('#include <opaque_fragment>', `${o.light || ''}\n#include <opaque_fragment>\ngl_FragColor.rgb = applyAtmos(gl_FragColor.rgb, vWP);`);
    if (o.map) f = f.replace('#include <map_fragment>', o.map);
    if (o.normal) f = f.replace('#include <normal_fragment_begin>', o.normal);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'atmos' + id;
  return m;
}
