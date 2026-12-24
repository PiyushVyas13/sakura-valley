import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LANTERNS } from './ground.js';
import { pbr } from './pbr.js';
import { buildVillage } from './village.js';
import { atmos, U, lerp, height, riverX, PADS, STAIR, rngFrom } from './core.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeMaterials() {
  const shoji = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#fff3d6'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#3a1c10';
    for (let i = 0; i <= 4; i++) g.fillRect(i * 32 - 2, 0, 4, h);
    for (let i = 0; i <= 5; i++) g.fillRect(0, i * 25.6 - 2, w, 4);
  });
  const S = o => atmos(new THREE.MeshStandardMaterial({ roughness: .8, ...o }));
  const W = pbr('wood'), ST = pbr('stone', 256), PL = pbr('plaster', 128, 1), TI = pbr('tile', 128, 5), TH = pbr('thatch', 128, 3);
  const lit = o => atmos(new THREE.MeshStandardMaterial(o), { light: `float cw = smoothstep(5.5,.2,vWP.y)*smoothstep(-1.5,1.,rw(vWP.z)-abs(vWP.x-rx(vWP.z)));
    if (cw>.01) outgoingLight += diffuseColor.rgb*(uSunCol+uAmb*.4)*caustic(vWP.xz*.17+vWP.y*vec2(.2,.13),uTime*.7+4.)*cw*1.5;` });
  const glowMat = (o, k) => {
    const m = S(o); m.userData.glow = k; return m;
  };
  return {
    red: lit({ ...W, color: 0xd6432a, roughness: .8 }),
    redDark: lit({ ...W, color: 0x8c2a1a }),
    wood: S({ ...W, color: 0x5c3a28 }),
    plank: S({ ...W, color: 0xa06a44 }),
    thatch: S({ ...TH, color: 0xa98a5c, side: THREE.DoubleSide }),
    white: S({ ...PL, color: 0xf6eddc }),
    green: S({ color: 0x2f6b52 }),
    black: S({ color: 0x1d1a1c, roughness: .5 }),
    tile: S({ ...TI, color: 0x5d6b7a, side: THREE.DoubleSide }),
    ridge: S({ color: 0x3b444e, roughness: .6 }),
    gold: S({ color: 0xe0a840, metalness: .55, roughness: .35, emissive: 0x5a3a08, emissiveIntensity: .5 }),
    bronze: S({ color: 0x4f7364, metalness: .5, roughness: .5 }),
    stone: S({ ...ST, color: 0xb9b5a8 }),
    shoji: glowMat({ color: 0xd9c9a4, map: shoji, emissive: 0xffa24a, emissiveMap: shoji }, 1.5),
    lamp: glowMat({ color: 0xffe2b0, emissive: 0xff9a3c }, 5),
  };
}

function slab(mat, w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d); if (mat === 'shoji') return g;
  const uv = g.attributes.uv, D = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]], o = (w * 7.3 + h * 3.1 + d * 5.7) % 1;
  for (let i = 0; i < 24; i++) { const [a, b] = D[i >> 2], u = uv.getX(i) * a / 1.3 + o, v = uv.getY(i) * b / 1.3; a > b ? uv.setXY(i, v, u) : uv.setXY(i, u, v); }
  return g;
}

export class Builder {
  constructor(mats) { this.mats = mats; this.b = {}; this.m = new THREE.Matrix4(); this.stack = []; }
  at(x, y, z, ry, fn, s = 1) {
    this.stack.push(this.m.clone());
    this.m.multiply(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), V(s, s, s)));
    fn(); this.m = this.stack.pop();
  }
  add(mat, g, local) {
    g = g.index ? g.toNonIndexed() : g;
    if (local) g.applyMatrix4(local);
    g.applyMatrix4(this.m);
    (this.b[mat] ||= []).push(g);
  }
  box(mat, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) {
    this.add(mat, slab(mat, w, h, d), new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1)));
  }
  cyl(mat, rt, rb, h, x, y, z, seg = 12, ry = 0) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg); g.rotateY(ry); g.translate(x, y, z); this.add(mat, g);
  }
  sph(mat, r, x, y, z, sy = 1) {
    const g = new THREE.SphereGeometry(r, 12, 8); g.scale(1, sy, 1); g.translate(x, y, z); this.add(mat, g);
  }
  beam(mat, a, b, w, h) {
    const d = b.clone().sub(a), L = d.length(); d.normalize();
    const x = new THREE.Vector3().crossVectors(V(0, 1, 0), d); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize();
    const y = new THREE.Vector3().crossVectors(d, x);
    const m = new THREE.Matrix4().makeBasis(x, y, d).setPosition(a.clone().add(b).multiplyScalar(.5));
    this.add(mat, slab(mat, w, h, L), m);
  }
  tube(mat, pts, r, seg = 10) {
    this.add(mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 6));
  }
  lathe(mat, pts, x, y, z, seg = 20) {
    const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), seg); g.translate(x, y, z); this.add(mat, g);
  }
  finish(parent) {
    for (const k in this.b) {
      const mesh = new THREE.Mesh(mergeGeometries(this.b[k]), this.mats[k]);
      mesh.castShadow = k !== 'lamp'; mesh.receiveShadow = k !== 'lamp';
      parent.add(mesh);
    }
    this.b = {};
  }
}

function grid(fn, nu, nv, flip) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const [x, y, z, s, t] = fn(i / nu, j / nv); pos.push(x, y, z); uv.push(s, t);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    flip ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function hipRoof(B, { ew, ed, tw, td, y, rise, lift, wallW, wallD, tileS = .55, skin = 'tile', raft = 'red', ox = 0, thick = .26 }) {
  if (ox) { let top; B.at(ox, 0, 0, 0, () => { top = hipRoof(B, { ew, ed, tw, td, y, rise, lift, wallW, wallD, tileS, skin, raft, thick }); }); return top; }
  const prof = v => v * (.5 + .5 * v);
  const Y = (u, v) => y + rise * prof(v) + lift * Math.pow(Math.abs(u), 3.2) * (1 - v) ** 2;
  for (let s = 0; s < 4; s++) {
    const E = s % 2 ? ed : ew, T = s % 2 ? td : tw, EO = s % 2 ? ew : ed, TO = s % 2 ? tw : td;
    const p = (u, v, dy = 0) => {
      const a = lerp(E, T, v) * u, o = lerp(EO, TO, v), h = Y(u, v) + dy;
      return s === 0 ? [a, h, o] : s === 1 ? [o, h, -a] : s === 2 ? [-a, h, -o] : [-o, h, a];
    };
    const slope = Math.hypot(EO - TO, rise);
    const surf = (i, j) => { const u = i * 2 - 1, q = p(u, j); return [...q, lerp(E, T, j) * u / tileS, j * slope / tileS]; };
    B.add(skin, grid(surf, 20, 8));
    B.add(raft === 'red' ? 'redDark' : 'wood', grid((i, j) => { const u = i * 2 - 1, v = j * .75; return [...p(u, v, -thick), i * 6, j * 2]; }, 20, 4, true));
    B.add(skin === 'tile' ? 'ridge' : skin, grid((i, j) => [...p(i * 2 - 1, 0, j * (thick + .04) - thick - .01), i * 6, j], 20, 1));
    if (skin === 'tile') B.tube('ridge', Array.from({ length: 7 }, (_, k) => V(...p(1, k / 6, .1))), .17, 12);
    const c = p(1, 0, .2), c2 = p(1, .12, .2);
    if (skin === 'tile') B.beam('ridge', V(...c2), V(...c).add(V(0, .18, 0)), .3, .42);
    const inner = 1 - ((s % 2 ? wallW : wallD) - TO) / (EO - TO || 1);
    const n = Math.round(E * 2 / .62);
    for (let k = 0; k <= n; k++) {
      const u = (k / n) * 1.94 - .97;
      B.beam(raft, V(...p(u, .015, -thick - .1)), V(...p(u, Math.min(.42, inner), -thick - .14)), .13, .17);
    }
  }
  return y + rise;
}

function railing(B, w, d, y, gap = null) {
  const side = (ax, az, bx, bz, open) => {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.round(L / 1.1));
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = lerp(ax, bx, t), z = lerp(az, bz, t);
      if (open && Math.abs(x) < open) continue;
      B.box('red', .11, .8, .11, x, y + .4, z);
    }
    for (const h of [.35, .8]) {
      if (open) {
        B.beam('red', V(ax, y + h, az), V(-open, y + h, az), .1, .1); B.beam('red', V(open, y + h, bz), V(bx, y + h, bz), .1, .1);
      } else B.beam('red', V(ax, y + h, az), V(bx, y + h, bz), .1, .1);
    }
  };
  side(-w, d, w, d, gap); side(-w, -d, w, -d); side(-w, -d, -w, d); side(w, -d, w, d);
}

function brackets(B, w, d, y, step) {
  for (let l = 0; l < 3; l++) {
    const o = .18 + l * .3, yy = y + l * .28;
    for (const s of [-1, 1]) {
      B.box(l % 2 ? 'red' : 'redDark', (w + o) * 2, .17, .2, 0, yy, s * (d + o));
      B.box(l % 2 ? 'red' : 'redDark', .2, .17, (d + o) * 2, s * (w + o), yy, 0);
      for (let x = -w; x <= w + .01; x += step) B.box('white', .24, .16, .34, x, yy - .14, s * (d + o));
      for (let z = -d; z <= d + .01; z += step) B.box('white', .34, .16, .24, s * (w + o), yy - .14, z);
    }
  }
}

function walls(B, w, d, y, h, bays, bayD, open) {
  const wall = (len, n, place, front) => {
    for (let i = 0; i <= n; i++) place('red', .36, h, .36, -len + (2 * len * i) / n, y + h / 2, .02);
    for (let i = 0; i < n; i++) {
      const bw = 2 * len / n, x = -len + bw * (i + .5), mid = (n - 1) / 2, c = Math.abs(i - mid) < (open ? 1.6 : .6);
      place('white', bw, h, .12, x, y + h / 2, 0);
      if (c) place('shoji', bw - .42, h * .78, .1, x, y + h * .4, .07);
      else {
        place('green', bw - .7, h * .42, .1, x, y + h * .52, .05);
        for (let k = 0; k < 6; k++) place('wood', .05, h * .42, .1, x + (k / 5 - .5) * (bw - .8), y + h * .52, .1);
      }
    }
    place('red', 2 * len + .4, .24, .3, 0, y + h * .86, .05);
    place('red', 2 * len + .4, .24, .3, 0, y + .14, .05);
  };
  const sideFn = s => (mat, bw, bh, bd, x, yy, o) => {
    if (s === 0) B.box(mat, bw, bh, bd, x, yy, d + o);
    if (s === 1) B.box(mat, bd, bh, bw, w + o, yy, -x);
    if (s === 2) B.box(mat, bw, bh, bd, -x, yy, -d - o);
    if (s === 3) B.box(mat, bd, bh, bw, -w - o, yy, x);
  };
  wall(w, bays, sideFn(0)); wall(d, bayD, sideFn(1)); wall(w, bays, sideFn(2)); wall(d, bayD, sideFn(3));
}

function pagoda(B, floors) {
  B.box('stone', 12.6, .7, 12.6, 0, .35, 0); B.box('stone', 11.4, .6, 11.4, 0, .95, 0);
  for (let i = 0; i < 4; i++) B.box('stone', 3, .32, .5, 0, 1.1 - i * .32, 5.9 + i * .46);
  let y = 1.25;
  for (let i = 0; i < floors; i++) {
    const w = 3.7 - i * .36, h = i ? 2.05 : 3.1, e = w + 2.75 - i * .1;
    B.box('plank', (w + .95) * 2, .2, (w + .95) * 2, 0, y, 0);
    if (i) railing(B, w + .85, w + .85, y + .1);
    walls(B, w, w, y + .1, h, 3, 3);
    brackets(B, w, w, y + h + .15, (w * 2) / 3);
    const last = i === floors - 1, tw = last ? .35 : w - .55;
    y = hipRoof(B, { ew: e, ed: e, tw, td: tw, y: y + h + .72, rise: last ? 3 : 1.75, lift: .95, wallW: w, wallD: w }) - (last ? 0 : .12);
  }
  B.box('bronze', 1.1, .5, 1.1, 0, y + .1, 0);
  B.sph('bronze', .5, 0, y + .5, 0, .7);
  B.cyl('bronze', .07, .12, 8, 0, y + 4, 0, 8);
  for (let i = 0; i < 9; i++) {
    const g = new THREE.TorusGeometry(.62 - i * .035, .075, 6, 18); g.rotateX(Math.PI / 2); g.translate(0, y + 1.4 + i * .5, 0); B.add('gold', g);
  }
  B.sph('gold', .3, 0, y + 6.7, 0, 1.3); B.sph('gold', .2, 0, y + 7.6, 0, 2);
}

function hall(B) {
  const w = 8.4, d = 5.6;
  B.box('stone', 23, 1, 17, 0, .5, 0); B.box('stone', 21.4, .5, 15.4, 0, 1.2, 0);
  for (let i = 0; i < 6; i++) B.box('stone', 6, .3, .55, 0, 1.3 - i * .28, 7.9 + i * .5);
  const y = 1.7;
  B.box('plank', (w + 1.7) * 2, .26, (d + 1.6) * 2, 0, y, 0);
  railing(B, w + 1.6, d + 1.5, y + .1, 2.6);
  walls(B, w, d, y + .1, 4, 7, 4, true);
  brackets(B, w, d, y + 4.2, (w * 2) / 7);
  const ew = w + 3.6, ed = d + 3.6, tw = w - .9, td = d - 1.1, ry = y + 4.8;
  const y1 = hipRoof(B, { ew, ed, tw, td, y: ry, rise: 2.7, lift: 1.25, wallW: w, wallD: d });
  const R2 = 4.1, gw = tw + 1, prof = v => v * (.72 + .28 * v), zf = v => lerp(td + .25, 0, v);
  const slope = Math.hypot(td, R2);
  for (const s of [1, -1]) {
    B.add('tile', grid((i, v) => { const x = (i * 2 - 1) * gw; return [x * s, y1 - .12 + R2 * prof(v), s * zf(v), x / .55, v * slope / .55]; }, 12, 8));
    for (const e of [1, -1]) {
      const edge = dy => Array.from({ length: 7 }, (_, k) => V(e * gw, y1 + dy + R2 * prof(k / 6), s * zf(k / 6)));
      B.tube('ridge', edge(.02), .2, 10); B.tube('red', edge(-.4), .17, 10); B.tube('gold', edge(-.62), .05, 10);
      for (let k = 1; k < 4; k++) { const v = k / 4; B.box('white', .06, .4, .4, e * (gw - .1), y1 - .75 + R2 * prof(v), s * zf(v)); }
    }
  }
  for (const e of [1, -1]) {
    const sh = new THREE.Shape(); sh.moveTo(-td, 0);
    for (let k = 0; k <= 6; k++) sh.lineTo(-zf(k / 6), R2 * prof(k / 6) - .1);
    for (let k = 6; k >= 0; k--) sh.lineTo(zf(k / 6), R2 * prof(k / 6) - .1);
    const g = new THREE.ShapeGeometry(sh); g.rotateY(e * Math.PI / 2); g.translate(e * (tw + .35), y1 - .1, 0); B.add('white', g);
    for (const z of [-1.5, 0, 1.5]) B.box('red', .16, R2 * (1 - Math.abs(z) / td) * .85, .2, e * (tw + .42), y1 + R2 * (1 - Math.abs(z) / td) * .36, z);
    B.box('red', .18, .24, td * 1.3, e * (tw + .43), y1 + 1, 0);
    B.sph('gold', .32, e * (gw + .08), y1 + R2 - .7, 0, 1.4);
  }
  const top = y1 + R2;
  B.box('ridge', gw * 2 + .5, .6, .55, 0, top + .1, 0); B.box('white', gw * 2 + .3, .12, .6, 0, top + .14, 0); B.box('ridge', gw * 2 + .7, .2, .75, 0, top + .48, 0);
  for (const e of [1, -1]) B.tube('gold', [V(e * gw, top + .4, 0), V(e * (gw + .25), top + 1.1, 0), V(e * (gw - .1), top + 1.65, 0), V(e * (gw - .6), top + 1.75, 0)], .17, 8);
  for (const x of [-1.9, 1.9]) { B.sph('lamp', .42, x, y + 3.1, d + 1.1, 1.35); B.cyl('black', .2, .2, .12, x, y + 3.65, d + 1.1); B.cyl('black', .2, .2, .12, x, y + 2.55, d + 1.1); }
}

function torii(B, W, H, legs) {
  const r = W * .055, bow = t => H * .075 * Math.pow(Math.abs(t), 2.4);
  for (const s of [-1, 1]) {
    B.beam('red', V(s * W * .54, -.3, 0), V(s * W * .47, H, 0), r * 1.75, r * 1.75);
    B.cyl('black', r * 1.35, r * 1.5, H * .1, s * W * .535, H * .04, 0);
    if (legs) for (const z of [-1, 1]) {
      B.cyl('red', r * .6, r * .7, H * .5, s * W * .53, H * .22, z * W * .2, 10);
      B.box('red', r * .5, r * .6, W * .44, s * W * .53, H * .36, 0); B.box('black', r * 1.7, r * .3, r * 1.7, s * W * .53, H * .475, z * W * .2);
    }
  }
  const n = legs ? 28 : 10, L = W * .76;
  const arch = (mat, len, h, d, y, k) => {
    const g = new THREE.BoxGeometry(len * 2, h, d, n, 1, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + y + bow(p.getX(i) / L) * k);
    g.computeVertexNormals(); B.add(mat, g);
  };
  arch('red', L, r * 1.2, r * 1.9, H, 1); arch('black', L * 1.05, r * .95, r * 2.6, H + r * 1.05, 1);
  B.box('red', W * 1.34, r * 1.5, r * 1.1, 0, H * .77, 0);
  B.box('red', r * 1.6, H * .2, r * .9, 0, H * .88, 0);
  if (legs) { B.box('black', W * .13, H * .14, r * 1.5, 0, H * .885, r * .4); B.box('gold', W * .1, H * .11, r * 1.6, 0, H * .885, r * .42); }
}

function lantern(B, s = 1) {
  B.at(0, 0, 0, 0, () => {
    B.cyl('stone', .5, .6, .3, 0, .1, 0, 6); B.cyl('stone', .2, .27, 1.15, 0, .8, 0, 8); B.cyl('stone', .52, .3, .26, 0, 1.5, 0, 6);
    B.box('lamp', .4, .42, .4, 0, 1.84, 0);
    for (const x of [-1, 1]) for (const z of [-1, 1]) B.box('stone', .11, .44, .11, x * .22, 1.84, z * .22);
    B.cyl('stone', .1, .82, .38, 0, 2.22, 0, 6); B.sph('stone', .15, 0, 2.5, 0, 1.4);
  }, s);
}

function bridge(B, x0, x1, z) {
  const n = 44, half = 2, arc = t => 1.1 + 3 * (1 - (2 * t - 1) ** 2), P = (t, dz, dy = 0) => V(lerp(x0, x1, t), arc(t) + dy, z + dz);
  for (let i = 0; i < n; i++) {
    const a = P(i / n, 0), b = P((i + 1) / n, 0), c = a.clone().add(b).multiplyScalar(.5);
    B.box('plank', a.distanceTo(b) * .93, .14, half * 2 + .3, c.x, c.y, c.z, 0, 0, Math.atan2(b.y - a.y, b.x - a.x));
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 22; i++) {
      B.beam('red', P(i / 22, s * half, -.28), P((i + 1) / 22, s * half, -.28), .3, .42);
      for (const [h, w] of [[.55, .1], [1.05, .15]]) B.beam('red', P(i / 22, s * half, h), P((i + 1) / 22, s * half, h), w, w);
    }
    for (let i = 0; i <= 10; i++) {
      const p = P(i / 10, s * half), big = i % 5 === 0;
      B.box('red', big ? .26 : .17, 1.35, big ? .26 : .17, p.x, p.y + .6, p.z);
      if (i % 2 === 0) { B.cyl('black', .15, .15, .12, p.x, p.y + 1.33, p.z); B.sph('gold', .15, p.x, p.y + 1.52, p.z, 1.45); }
    }
    for (const t of [.25, .5, .75]) { const p = P(t, s * (half - .3)); B.beam('redDark', V(p.x, -2.8, p.z), V(p.x, p.y - .3, p.z), .34, .34); }
  }
  for (const t of [.25, .5, .75]) { const p = P(t, 0); B.box('redDark', .28, .28, half * 2, p.x, p.y - .55, z); }
}

function bellTower(B) {
  B.box('stone', 7, .5, 7, 0, .2, 0); B.box('stone', 6.2, .4, 6.2, 0, .6, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    B.beam('wood', V(x * 2.3, .7, z * 2.3), V(x * 1.85, 4.9, z * 1.85), .36, .36); B.cyl('stone', .38, .45, .25, x * 2.3, .88, z * 2.3, 8);
  }
  for (const h of [1.6, 4.1]) for (const s of [-1, 1]) {
    const k = h < 2 ? 2.2 : 1.93;
    if (h > 2) { B.box('wood', k * 2.3, .26, .16, 0, h, s * k); } B.box('wood', .16, .26, k * 2.3, s * k, h, 0);
  }
  brackets(B, 1.9, 1.9, 4.9, 1.27);
  hipRoof(B, { ew: 4.3, ed: 4.3, tw: 1.5, td: .12, y: 5.4, rise: 2.7, lift: .8, wallW: 1.9, wallD: 1.9 });
  B.box('ridge', 3.6, .42, .42, 0, 8.2, 0); B.box('ridge', 3.9, .15, .56, 0, 8.46, 0);
  B.box('wood', .3, .3, 4, 0, 4.75, 0);
}

export function buildArchitecture(scene, mats) {
  const g = new THREE.Group(), B = new Builder(mats);
  const at = (p, dy, ry, fn, s) => B.at(p.x, p.h + dy, p.z, ry, fn, s);
  at(PADS.pagoda, -.1, -.32, () => pagoda(B, 5));
  at(PADS.hall, -.1, -.5, () => hall(B));
  at(PADS.far, -.1, .45, () => pagoda(B, 3), 1.05);
  at(PADS.bell, -.1, .5, () => bellTower(B));

  B.at(riverX(16) + 1, 0, 16, .12, () => torii(B, 10, 10.5, true));
  bridge(B, riverX(-28) - 14.5, riverX(-28) + 15, -28);

  const s = STAIR, dx = s.bx - s.ax, dz = s.bz - s.az, L = Math.hypot(dx, dz), ry = Math.atan2(dx, dz);
  const steps = 46;
  for (let i = 0; i < steps; i++) {
    const t = (i + .5) / steps;
    B.box('stone', 4.3, .5, L / steps + .16, s.ax + dx * t, lerp(s.ay, s.by, (i + 1) / steps) - .2, s.az + dz * t, ry);
  }
  for (const k of [-1, 1]) {
    const nx = Math.cos(ry) * k * 2.35, nz = -Math.sin(ry) * k * 2.35;
    B.beam('stone', V(s.ax + nx, s.ay, s.az + nz), V(s.bx + nx, s.by + .1, s.bz + nz), .45, .6);
  }
  for (let i = 0; i < 17; i++) {
    const t = .04 + i / 16 * .92;
    B.at(s.ax + dx * t, lerp(s.ay, s.by, t), s.az + dz * t, ry, () => torii(B, 3.7, 3.9 + (i === 0 ? .7 : 0), false));
  }
  for (const [x, z] of LANTERNS) B.at(x, height(x, z), z, .4, () => lantern(B, 1.05));
  buildVillage(B, PADS, { hipRoof, V });
  B.finish(g); scene.add(g);

  const bell = new THREE.Group(), BB = new Builder(mats);
  BB.lathe('bronze', [[.0, 0], [.42, -.02], [.62, -.16], [.7, -.5], [.74, -1.3], [.84, -1.75], [.88, -1.95], [.78, -1.95], [.7, -1.4], [0, -.3]].reverse(), 0, 0, 0, 28);
  for (const y of [-.45, -1.05, -1.6]) { const t = new THREE.TorusGeometry(.725 + (y < -1.5 ? .09 : 0), .035, 6, 28); t.rotateX(Math.PI / 2); t.translate(0, y, 0); BB.add('bronze', t); }
  BB.cyl('black', .06, .06, .7, 0, .3, 0);
  BB.finish(bell);
  bell.position.set(PADS.bell.x, PADS.bell.h + 4, PADS.bell.z); bell.rotation.y = .5;
  bell.traverse(o => { o.userData.bell = true; });
  scene.add(bell);

  const log = new THREE.Group(), LB = new Builder(mats);
  const lg = new THREE.CylinderGeometry(.17, .17, 2.3, 12); lg.rotateZ(Math.PI / 2); lg.translate(2.2, -1.55, 0); LB.add('plank', lg);
  for (const x of [1.45, 2.9]) LB.beam('white', V(x, -1.45, 0), V(x > 2 ? 1.95 : 1.5, .55, 0), .04, .04);
  LB.finish(log); log.position.copy(bell.position); log.rotation.y = .5;
  log.traverse(o => { o.userData.bell = true; });
  scene.add(log);
  return { bell, log };
}
