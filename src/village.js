import { rngFrom } from './core.js';
import { addDeck, addSolid } from './ground.js';

const RULES = {
  Lot: (s, r) => [{ ...s, t: 'Plinth', h: .5 }, { ...s, t: 'Mass', y: .5, floors: r() < .4 ? 2 : 1 }, ...(r() < .65 ? [{ ...s, t: 'Wing', side: r() < .5 ? -1 : 1 }] : [])],
  Wing: s => [{ ...s, t: 'Plinth', x: s.side * (s.w + 1.5), w: 1.9, d: s.d * .7, h: .4 }, { ...s, t: 'Mass', x: s.side * (s.w + 1.3), w: 1.7, d: s.d * .66, y: .4, floors: 1, low: true }],
  Mass: s => [{ ...s, t: 'Storey', h: s.low ? 2 : 2.5, front: true }, s.floors > 1
    ? { ...s, t: 'Skirt', y: s.y + 2.5 } : { ...s, t: 'Roof', y: s.y + (s.low ? 2 : 2.5) }],
  Skirt: s => [{ ...s, t: 'HipRoof', top: .82, rise: .8 }, { ...s, t: 'Mass', y: s.y + .75, w: s.w * .8, d: s.d * .8, floors: 1, low: true }],
  Roof: (s, r) => [{ ...s, t: s.thatch ? 'Thatch' : 'HipRoof', top: .35, rise: s.low ? 1.3 : 1.9 }],
  Storey: (s, r) => {
    const out = [{ ...s, t: 'Core' }];
    for (let side = 0; side < 4; side++) {
      const L = side % 2 ? s.d : s.w, n = Math.max(2, Math.round(L * 2 / 1.5));
      for (let i = 0; i < n; i++) out.push({ ...s, t: 'Bay', side, u: -L + (i + .5) * 2 * L / n, bw: 2 * L / n, kind: side === 0 && r() < .7 ? 'shoji' : r() < .3 ? 'lattice' : 'plaster' });
    }
    return out;
  },
};

export const LOTS = { h0: [-34, -51, 1.2, 3], h1: [-47, -38, .9, 5], h2: [-37, -71, 1.0, 11], h3: [54, 14, -1.2, 7], h4: [60, -4, -1.4, 2] };

export function buildVillage(B, PADS, tools) {
  const { hipRoof, V } = tools; let shapes = 0, lot = null;
  const DRAW = {
    Plinth: s => { addDeck(lot.p, lot.ry, s.x, 0, s.w + .7, s.d + .7, lot.p.h - .15 + s.h); B.box('stone', (s.w + .7) * 2, s.h, (s.d + .7) * 2, s.x, s.h / 2 - .1, 0); },
    Core: s => { if (s.y < 1) addSolid(lot.p, lot.ry, s.x, 0, s.w + .12, s.d + .12, lot.p.h, lot.p.h + s.y + s.h + 2); B.box('white', s.w * 2 - .1, s.h, s.d * 2 - .1, s.x, s.y + s.h / 2, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) B.box('wood', .22, s.h, .22, s.x + a * s.w, s.y + s.h / 2, b * s.d); for (const h of [.08, s.h - .12]) { B.box('wood', s.w * 2 + .2, .16, s.d * 2 + .2, s.x, s.y + h, 0); } B.box('plank', s.w * 2 + 1.1, .12, s.d * 2 + 1.1, s.x, s.y, 0); },
    Bay: s => {
      const o = .02, put = (m, w, h, d, du, y, k) => { const u = s.u + du, a = s.side; if (a % 2) B.box(m, d, h, w, s.x + (a === 1 ? 1 : -1) * (s.w + o + k), y, u); else B.box(m, w, h, d, s.x + u, y, (a === 0 ? 1 : -1) * (s.d + o + k)); };
      put('wood', .13, s.h, .13, s.bw / 2, s.y + s.h / 2, 0);
      if (s.kind === 'shoji') put('shoji', s.bw - .16, s.h * .76, .07, 0, s.y + s.h * .42, 0);
      if (s.kind === 'lattice') { put('shoji', s.bw * .62, s.h * .36, .06, 0, s.y + s.h * .56, 0); for (let k = -2; k <= 2; k++) put('wood', .05, s.h * .4, .06, k * s.bw * .13, s.y + s.h * .56, .05); }
    },
    HipRoof: s => { hipRoof(B, { ew: s.w + 1, ed: s.d + 1, tw: s.w * s.top + .3, td: s.top > .5 ? s.d * s.top : .1, y: s.y + .15, rise: s.rise, lift: .28, wallW: s.w, wallD: s.d, raft: 'wood', ox: s.x }); if (s.top < .5) B.box('ridge', (s.w * s.top + .3) * 2 + .5, .3, .34, s.x, s.y + s.rise + .2, 0); },
    Thatch: s => {
      hipRoof(B, { ew: s.w + 1.1, ed: s.d + 1.1, tw: s.w * .55, td: .12, y: s.y + .1, rise: s.rise * 1.75, lift: .05, wallW: s.w, wallD: s.d, skin: 'thatch', raft: 'wood', ox: s.x, thick: .5 });
      B.box('thatch', s.w * 1.25, .42, .6, s.x, s.y + s.rise * 1.75 + .1, 0); for (let k = -2; k <= 2; k++) for (const e of [-1, 1]) B.beam('wood', V(s.x + k * s.w * .24, s.y + s.rise * 1.75 + .75, e * -.2), V(s.x + k * s.w * .24, s.y + s.rise * 1.75 - .35, e * .55), .12, .12);
    },
  };
  for (const k in LOTS) {
    const [, , ry, seed] = LOTS[k], p = PADS[k], r = rngFrom(seed * 97 + 5); lot = { p, ry };
    B.at(p.x, p.h - .05, p.z, ry, () => {
      const q = [{ t: 'Lot', x: 0, y: 0, w: 2.6 + r() * .9, d: 2 + r() * .5, thatch: r() < .5 }];
      while (q.length) { const s = q.shift(); if (RULES[s.t]) q.push(...RULES[s.t](s, r)); else { DRAW[s.t](s); shapes++; } }
    });
  }
  return shapes;
}
