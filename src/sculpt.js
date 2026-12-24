import * as THREE from 'three';

export const len = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
export const mix = (a, b, t) => a + (b - a) * t;
export const sat = x => (x < 0 ? 0 : x > 1 ? 1 : x);
export const step = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const cone = (p, a, b, ra, rb) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2], t = sat((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
  return len(px - bx * t, py - by * t, pz - bz * t) - mix(ra, rb, t);
};
export const ell = (p, c, r) => {
  const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2], k0 = len(x / r[0], y / r[1], z / r[2]), k1 = len(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2);
  return k1 < 1e-9 ? -Math.min(...r) : k0 * (k0 - 1) / k1;
};
export const box = (p, c, h, r) => {
  const x = Math.abs(p[0] - c[0]) - h[0] + r, y = Math.abs(p[1] - c[1]) - h[1] + r, z = Math.abs(p[2] - c[2]) - h[2] + r;
  return len(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0) - r;
};
export const strand = (p, pts, r0, r1) => {
  let d = 1e9; const n = pts.length - 1;
  for (let i = 0; i < n; i++) { const a = r0 + (r1 - r0) * (i / n) ** 1.4, b = r0 + (r1 - r0) * ((i + 1) / n) ** 1.4; d = Math.min(d, cone(p, pts[i], pts[i + 1], a, b)); }
  return d;
};
export const curve = (pts, n) => new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))).getPoints(n).map(v => [v.x, v.y, v.z]);

const baked = [];
export async function loadBaked(text) {
  const raw = Uint8Array.from(atob(text), c => c.charCodeAt(0)), buf = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer(), D = new DataView(buf); let o = 4;
  for (let m = D.getUint32(0, true); m > 0; m--) {
    const n = D.getUint32(o, true), t = D.getUint32(o + 4, true), lo = [8, 12, 16].map(k => D.getFloat32(o + k, true)), sz = [20, 24, 28].map(k => D.getFloat32(o + k, true)); o += 32;
    const take = (T, k) => { const a = new T(buf.slice(o, o + k * T.BYTES_PER_ELEMENT)); o += k * T.BYTES_PER_ELEMENT; return a; };
    const q = take(Uint16Array, n * 3), nr = take(Int8Array, n * 3), c = take(Uint8Array, n * 3), si = take(Uint8Array, n * 4), sw = take(Uint8Array, n * 4), ix = take(Uint32Array, t), G = new THREE.BufferGeometry();
    G.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(q, (v, i) => lo[i % 3] + v / 65535 * sz[i % 3]), 3)); G.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(nr, v => v / 127), 3)); G.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(c, v => (v / 255) ** 2), 3));
    G.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(si), 4)); G.setAttribute('skinWeight', new THREE.BufferAttribute(Float32Array.from(sw, v => v / 255), 4)); G.setIndex(new THREE.BufferAttribute(ix, 1)); baked.push(G);
  }
}
export function pack(list) {
  const parts = [new Uint8Array(new Uint32Array([list.length]).buffer)], put = a => parts.push(new Uint8Array(a.buffer));
  for (const g of list) {
    g.computeBoundingBox(); const b = g.boundingBox, lo = b.min.toArray(), sz = b.max.clone().sub(b.min).toArray(), A = k => g.attributes[k].array;
    put(new Uint32Array([g.attributes.position.count, g.index.count])); put(new Float32Array([...lo, ...sz])); put(Uint16Array.from(A('position'), (v, i) => (v - lo[i % 3]) / sz[i % 3] * 65535)); put(Int8Array.from(A('normal'), v => Math.round(v * 127))); put(Uint8Array.from(A('color'), v => Math.round(Math.sqrt(v) * 255))); put(Uint8Array.from(A('skinIndex'))); put(Uint8Array.from(A('skinWeight'), v => Math.round(v * 255))); put(Uint32Array.from(g.index.array));
  }
  return parts;
}

export function sculpt(o) { return baked.length ? baked.shift() : carve(o); }
function carve({ min, max, res, sdf, color, bones }) {
  const n = [0, 1, 2].map(i => Math.ceil((max[i] - min[i]) / res) + 1), [nx, ny, nz] = n, V = new Float32Array(nx * ny * nz).fill(1), at = (i, j, k) => (k * ny + j) * nx + i, B = 6, p = [0, 0, 0];
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    p[0] = min[0] + (i + B / 2) * res; p[1] = min[1] + (j + B / 2) * res; p[2] = min[2] + (k + B / 2) * res;
    const c = sdf(p), far = Math.abs(c) > res * B * 1.35;
    for (let c2 = k; c2 < Math.min(k + B, nz); c2++) for (let b = j; b < Math.min(j + B, ny); b++) for (let a = i; a < Math.min(i + B, nx); a++) {
      if (far) V[at(a, b, c2)] = c; else { p[0] = min[0] + a * res; p[1] = min[1] + b * res; p[2] = min[2] + c2 * res; V[at(a, b, c2)] = sdf(p); }
    }
  }
  const id = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], v = new Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let c = 0; c < 8; c++) { v[c] = V[at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]; if (v[c] < 0) m++; }
    if (!m || m === 8) continue; let x = 0, y = 0, z = 0, q = 0;
    for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); x += mix(a & 1, b & 1, t); y += mix(a >> 1 & 1, b >> 1 & 1, t); z += mix(a >> 2, b >> 2, t); q++; }
    id[at(i, j, k)] = P.length / 3; P.push(min[0] + (i + x / q) * res, min[1] + (j + y / q) * res, min[2] + (k + z / q) * res);
  }
  const S = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) for (let a = 0; a < 3; a++) {
    const o = at(i, j, k), s0 = V[o] < 0; if (s0 === V[o + S[a]] < 0) continue; const u = S[(a + 1) % 3], w = S[(a + 2) % 3], q = [id[o], id[o - u], id[o - u - w], id[o - w]]; if (q.some(t => t < 0)) continue;
    s0 ? I.push(q[0], q[1], q[2], q[0], q[2], q[3]) : I.push(q[0], q[2], q[1], q[0], q[3], q[2]);
  }
  const N = [], C = [], SI = [], SW = [], e = res * .45, col = new THREE.Color();
  for (let i = 0; i < P.length; i += 3) {
    let g; for (let r = 0; r < 2; r++) {
      const q = [P[i], P[i + 1], P[i + 2]], f = (a, h) => { q[a] += h; const d = sdf(q); q[a] -= h; return d; }; g = [f(0, e) - f(0, -e), f(1, e) - f(1, -e), f(2, e) - f(2, -e)]; const l = len(...g) || 1; g = g.map(t => t / l);
      if (!r) { const d = Math.max(-res, Math.min(res, sdf(q))); P[i] -= g[0] * d; P[i + 1] -= g[1] * d; P[i + 2] -= g[2] * d; }
    }
    const q = [P[i], P[i + 1], P[i + 2]]; N.push(...g); const c = color(q, g); typeof c === 'number' ? col.setHex(c) : col.copy(c); C.push(col.r, col.g, col.b);
    const W = bones.map(([b, s, t, soft = 1]) => [b, 1 / (.004 + Math.max(0, cone(q, s, t, 0, 0)) / soft) ** 5]).sort((x, y) => y[1] - x[1]).slice(0, 4); while (W.length < 4) W.push([0, 0]);
    const sum = W.reduce((s, w) => s + w[1], 0); for (const [b, w] of W) { SI.push(b); SW.push(w / sum); }
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  G.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); G.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4)); G.setIndex(I); return G;
}
