import { height, lerp, clamp, riverX, bankDist, segDist, PADS, STAIR } from './core.js';

export const LANTERNS = [[13.5, -24.4], [13.5, -31.6], [37, -46.2], [32, -53.4], [40, -49.5], [50, -50.5], [54.5, -43], [60, -39.5], [66, -35.5], [-17, -24.6], [-17.4, -32], [-21, -11], [-26, -12], [-17.5, 4], [-20, 9.5]];
export const BRIDGE = { x0: riverX(-28) - 14.5, x1: riverX(-28) + 15, z: -28 };
const decks = [], solids = [], ramps = [], cells = new Map();

const local = (o, x, z) => { const dx = x - o.x, dz = z - o.z, c = Math.cos(o.ry), s = Math.sin(o.ry); return [dx * c - dz * s, dx * s + dz * c]; };
const place = (p, ry, lx, lz) => ({ x: p.x + lx * Math.cos(ry) + lz * Math.sin(ry), z: p.z - lx * Math.sin(ry) + lz * Math.cos(ry), ry });
export const addDeck = (p, ry, lx, lz, w, d, y) => decks.push({ ...place(p, ry, lx, lz), w, d, y });
export const addSolid = (p, ry, lx, lz, w, d, y0, y1) => solids.push({ ...place(p, ry, lx, lz), w, d, y0, y1 });
export const addPost = (x, z, r, y1 = 1e3) => { const k = (x >> 2) + ',' + (z >> 2); cells.has(k) ? cells.get(k).push([x, z, r, y1]) : cells.set(k, [[x, z, r, y1]]); };

export function furnish(trunks) {
  for (const [x, z, r] of trunks) addPost(x, z, r);
  for (const [x, z] of LANTERNS) addPost(x, z, .58, height(x, z) + 2.6);
  for (const [k, ry, s] of [['pagoda', -.32, 1], ['far', .45, 1.05]]) {
    const p = PADS[k], y = p.h - .1;
    addDeck(p, ry, 0, 0, 6.3 * s, 6.3 * s, y + .7 * s); addDeck(p, ry, 0, 0, 5.7 * s, 5.7 * s, y + 1.25 * s); addDeck(p, ry, 0, 0, 4.65 * s, 4.65 * s, y + 1.35 * s);
    addSolid(p, ry, 0, 0, 3.95 * s, 3.95 * s, y, y + 26); ramps.push({ ...place(p, ry, 0, 0), w: 1.6 * s, a: 5.6 * s, b: 7.7 * s, ya: y + 1.26 * s, yb: y - .1 });
  }
  const h = PADS.hall, hy = h.h - .1, r = -.5;
  addDeck(h, r, 0, 0, 11.5, 8.5, hy + 1); addDeck(h, r, 0, 0, 10.7, 7.7, hy + 1.45); addDeck(h, r, 0, 0, 10.1, 7.2, hy + 1.83);
  addSolid(h, r, 0, 0, 8.65, 5.85, hy, hy + 12); ramps.push({ ...place(h, r, 0, 0), w: 3, a: 7.7, b: 10.6, ya: hy + 1.45, yb: hy - .05 });
  for (const [x, z, w, d] of [[-6.3, 7.1, 3.7, .08], [6.3, 7.1, 3.7, .08], [0, -7.1, 10, .08], [-10, 0, .08, 7.1], [10, 0, .08, 7.1]]) addSolid(h, r, x, z, w, d, hy + 1.2, hy + 2.7);
  const b = PADS.bell, by = b.h - .1; addDeck(b, .5, 0, 0, 3.5, 3.5, by + .45); addDeck(b, .5, 0, 0, 3.1, 3.1, by + .8);
  for (const x of [-2.15, 2.15]) for (const z of [-2.15, 2.15]) { const q = place(b, .5, x, z); addPost(q.x, q.z, .4); } addPost(b.x, b.z, .95);
  const s = STAIR, L = Math.hypot(s.bx - s.ax, s.bz - s.az), ux = (s.bx - s.ax) / L, uz = (s.bz - s.az) / L;
  for (let i = 0; i < 17; i++) { const t = .04 + i / 16 * .92, w = 1.85; for (const k of [-w, w]) addPost(lerp(s.ax, s.bx, t) + uz * k, lerp(s.az, s.bz, t) - ux * k, .26); }
  const T = { x: riverX(16) + 1, z: 16 }; for (const x of [-5.3, 5.3]) for (const z of [-2, 0, 2]) { const q = place(T, .12, x, z); addPost(q.x, q.z, z ? .45 : .8); }
}

export function groundAt(x, z, y) {
  let g = height(x, z), kind = g < .02 ? 'water' : 'grass';
  const up = (v, k) => { if (v > g) { g = v; kind = k; } };
  const s = STAIR, [sd, st] = segDist(x, z, [s.ax, s.az], [s.bx, s.bz]);
  if (sd < 2.3 && st > 0 && st < 1) up(lerp(s.ay, s.by, st) + .14, 'stone');
  const B = BRIDGE;
  if (Math.abs(z - B.z) < 2.1 && x > B.x0 - .2 && x < B.x1 + .2) { const t = clamp((x - B.x0) / (B.x1 - B.x0)), a = 1.17 + 3 * (1 - (2 * t - 1) ** 2); if (y > a - .9) up(a, 'wood'); }
  for (const d of decks) { if (Math.abs(x - d.x) + Math.abs(z - d.z) > 26) continue; const [a, b] = local(d, x, z); if (Math.abs(a) < d.w && Math.abs(b) < d.d) up(d.y, 'stone'); }
  for (const r of ramps) { if (Math.abs(x - r.x) + Math.abs(z - r.z) > 26) continue; const [a, b] = local(r, x, z); if (Math.abs(a) < r.w && b > r.a && b < r.b) up(lerp(r.ya, r.yb, (b - r.a) / (r.b - r.a)), 'stone'); }
  return { y: g, kind };
}

export function pushOut(p, R) {
  const cx = p.x >> 2, cz = p.z >> 2;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [x, z, r, y1] of cells.get((cx + i) + ',' + (cz + j)) || []) {
    const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), m = r + R; if (d < m && d > 1e-4 && p.y < y1) { p.x = x + dx / d * m; p.z = z + dz / d * m; }
  }
  for (const s of solids) {
    if (p.y + 1.5 < s.y0 || p.y > s.y1 || Math.abs(p.x - s.x) + Math.abs(p.z - s.z) > 22) continue;
    let [a, b] = local(s, p.x, p.z); const ox = s.w + R - Math.abs(a), oz = s.d + R - Math.abs(b); if (ox <= 0 || oz <= 0) continue;
    if (ox < oz) a = Math.sign(a) * (s.w + R); else b = Math.sign(b) * (s.d + R);
    const q = place(s, s.ry, a, b); p.x = q.x; p.z = q.z;
  }
  const B = BRIDGE, t = (p.x - B.x0) / (B.x1 - B.x0);
  if (t > .05 && t < .95 && Math.abs(p.z - B.z) < 2.2) { const a = 1.17 + 3 * (1 - (2 * t - 1) ** 2); if (Math.abs(p.y - a) < 1.3) p.z = clamp(p.z, B.z - 1.65, B.z + 1.65); }
}

export function canStand(x, z, y, from) {
  const g = groundAt(x, z, y); if (g.y - y > .5 || g.y < -.62) return null;
  if (g.kind === 'grass' && from && g.y - from.y > .95 * Math.hypot(x - from.x, z - from.z) + .02) return null;
  return g;
}
export const blockedAt = (x, y, z) => {
  if (y < height(x, z) + .3) return true;
  for (const s of solids) { if (y < s.y0 || y > s.y1 || s.w < .1 || s.d < .1) continue; const [a, b] = local(s, x, z); if (Math.abs(a) < s.w + .25 && Math.abs(b) < s.d + .25) return true; }
  return false;
};
