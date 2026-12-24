import * as THREE from 'three';
import { rngFrom, lerp, clamp } from './core.js';

function field(period, seed) {
  const r = rngFrom(seed), g = Float32Array.from({ length: period * period }, () => r()), at = (i, j) => g[((j % period + period) % period) * period + ((i % period + period) % period)];
  return (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v); };
}
const n8 = field(8, 1), n32 = field(32, 2), n64 = field(64, 3), n4 = field(4, 5);

const SURF = {
  wood: (u, v) => { const g = n64(u * 64, v * 4) * .6 + n32(u * 32 + n4(u * 4, v * 4) * 2, v * 4) * .4; return [g, .62 + .35 * (1 - g), .74 + .3 * g]; },
  stone: (u, v) => { const g = n8(u * 8, v * 8) * .35 + n32(u * 32, v * 32) * .35 + n64(u * 64, v * 64) * .3, m = clamp((n4(u * 4, v * 4) - .55) * 3); return [g, .82 + .18 * g, [.72 + .34 * g - m * .16, .72 + .34 * g - m * .06, .7 + .34 * g - m * .24]]; },
  plaster: (u, v) => { const g = n32(u * 32, v * 32) * .5 + n64(u * 64, v * 64) * .5; return [g * .5, .92, .92 + .08 * n8(u * 8, v * 8)]; },
  tile: (u, v) => { const c = Math.abs(u - .5) * 2, h = c > .62 ? Math.sqrt(1 - ((1 - c) / .38 - 0) ** 2 * .95) : .12 + .2 * c * c, lap = v < .1 ? v / .1 * .3 : .3; return [h + lap * .5 + n32(u * 32, v * 32) * .05, .42 + .3 * n8(u * 8, v * 8), (.62 + .4 * h) * (v < .07 ? .6 : 1)]; },
  bark: (u, v) => { const w = n8(u * 8, v * 8), g = Math.pow(Math.abs(n32(u * 16 + w * 1.4, v * 8) * 2 - 1), .6), l = n64(u * 8, v * 64) > .8 ? .8 : 0; return [g * .8 + l * .3, .95, .55 + .5 * g + l * .2]; },
  thatch: (u, v) => { const g = n64(u * 64, v * 8) * .7 + n64(u * 64 + 31, v * 16) * .3; return [g, .98, .55 + .6 * g]; },
};

export function pbr(kind, N = 128, depth = 2.2) {
  const f = SURF[kind], H = new Float32Array(N * N), col = new Uint8Array(N * N * 4), nrm = new Uint8Array(N * N * 4), rgh = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const [h, ro, c] = f((x + .5) / N, (y + .5) / N), i = y * N + x, k = i * 4, q = Array.isArray(c) ? c : [c, c, c]; H[i] = h;
    for (let j = 0; j < 3; j++) col[k + j] = clamp(q[j]) * 255; rgh[k + 1] = clamp(ro) * 255; col[k + 3] = rgh[k + 3] = 255;
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const a = (i, j) => H[((j + N) % N) * N + (i + N) % N], dx = (a(x - 1, y) - a(x + 1, y)) * depth, dy = (a(x, y - 1) - a(x, y + 1)) * depth, l = 1 / Math.hypot(dx, dy, 1), k = (y * N + x) * 4;
    nrm[k] = (dx * l * .5 + .5) * 255; nrm[k + 1] = (dy * l * .5 + .5) * 255; nrm[k + 2] = (l * .5 + .5) * 255; nrm[k + 3] = 255;
  }
  const T = (d, srgb) => { const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { map: T(col, true), normalMap: T(nrm), roughnessMap: T(rgh), roughness: 1 };
}
