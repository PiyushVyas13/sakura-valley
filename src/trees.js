import * as THREE from 'three';
import { rngFrom, lerp } from './core.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function colonize(seed, weeping) {
  const r = rngFrom(seed), D = .3, KILL = .62, REACH = 3.4;
  const lobes = Array.from({ length: 6 }, (_, i) => {
    const a = i / 6 * 6.28 + r() * .8, R = i ? 1.9 + r() * 1.1 : 0;
    return { c: V(Math.cos(a) * R, 4.3 + r() * 1.1 + (i ? 0 : .7), Math.sin(a) * R), s: 1.55 + r() * .6 };
  });
  const pts = [];
  while (pts.length < 640) {
    const l = lobes[r() * 6 | 0], a = r() * 6.28, y = r() * 2 - 1, k = Math.sqrt(1 - y * y), q = Math.cbrt(.25 + .75 * r()) * l.s;
    const p = V(l.c.x + Math.cos(a) * k * q, l.c.y + y * q * .72, l.c.z + Math.sin(a) * k * q);
    if (p.y > 2.5) pts.push({ p, n: -1, d: 1e9, live: true });
  }
  const nodes = [], lean = V((r() - .5) * .5, 1, (r() - .5) * .5).normalize();
  const claim = i => { for (const t of pts) if (t.live) { const d = t.p.distanceTo(nodes[i].p); if (d < t.d) { t.d = d; t.n = i; } if (d < KILL) t.live = false; } };
  const push = (p, parent) => { nodes.push({ p, parent, kids: [] }); if (parent >= 0) nodes[parent].kids.push(nodes.length - 1); claim(nodes.length - 1); };
  push(V(0, -.4, 0), -1);
  while (nodes.at(-1).p.y < 1.75) {
    lean.x += (r() - .5) * .22; lean.z += (r() - .5) * .22; lean.normalize();
    push(nodes.at(-1).p.clone().addScaledVector(lean, D), nodes.length - 1);
  }
  for (let it = 0; it < 90; it++) {
    const pull = new Map();
    for (const t of pts) if (t.live && (t.d < REACH || it < 4)) {
      const d = t.p.clone().sub(nodes[t.n].p).normalize(); pull.has(t.n) ? pull.get(t.n).add(d) : pull.set(t.n, d);
    }
    if (!pull.size) break;
    let grew = false;
    for (const [i, d] of pull) {
      if (nodes[i].kids.length > 3) continue;
      d.normalize(); d.x += (r() - .5) * .5; d.y += (r() - .5) * .3 + .06; d.z += (r() - .5) * .5;
      const p = nodes[i].p.clone().addScaledVector(d.normalize(), D);
      if (nodes[i].kids.some(k => nodes[k].p.distanceTo(p) < D * .5)) continue;
      push(p, i); grew = true;
    }
    if (!grew) break;
  }
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i]; n.r = n.kids.length ? Math.sqrt(n.kids.reduce((s, k) => s + nodes[k].r ** 2, 0)) : .02;
  }
  nodes.forEach(n => { if (n.p.y < .8) n.r *= 1 + (.8 - n.p.y) * .5; });

  const pos = [], nor = [], uv = [], idx = [];
  const starts = [[0, -1]];
  while (starts.length) {
    let [i, from] = starts.pop(); const chain = from >= 0 ? [from] : [];
    for (;;) {
      chain.push(i); const kids = nodes[i].kids; if (!kids.length) break;
      const main = kids.reduce((a, b) => nodes[a].r >= nodes[b].r ? a : b);
      for (const k of kids) if (k !== main) starts.push([k, i]);
      i = main;
    }
    const r0 = nodes[chain[Math.min(1, chain.length - 1)]].r;
    const sides = r0 > .13 ? 9 : r0 > .05 ? 5 : 3, C = r0 > .05 ? chain : chain.filter((_, k) => k % 3 === 0 || k === chain.length - 1);
    if (C.length < 2 || r0 < .036) continue;
    let ref = V(1, 0, .3), len = 0; const base = pos.length / 3;
    C.forEach((c, k) => {
      const p = nodes[c].p, a = nodes[C[Math.max(0, k - 1)]].p, b = nodes[C[Math.min(C.length - 1, k + 1)]].p, d = b.clone().sub(a).normalize();
      const u = ref.clone().addScaledVector(d, -ref.dot(d)).normalize(), w = d.clone().cross(u); ref = u;
      const rad = (from >= 0 && k === 0 ? r0 : nodes[c].r) * (k === C.length - 1 && !nodes[c].kids.length ? .4 : 1); if (k) len += p.distanceTo(nodes[C[k - 1]].p);
      for (let s = 0; s <= sides; s++) {
        const t = s / sides * 6.2832, nx = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(w, Math.sin(t));
        const g = sides > 5 ? 1 + .1 * Math.sin(t * 4 + len * 1.4) : 1;
        pos.push(p.x + nx.x * rad * g, p.y + nx.y * rad * g, p.z + nx.z * rad * g); nor.push(nx.x, nx.y, nx.z); uv.push(s / sides * Math.max(1, Math.round(r0 * 7)), len * .8);
        if (k && s) { const q = base + k * (sides + 1) + s; idx.push(q - sides - 2, q - sides - 1, q - 1, q - sides - 1, q, q - 1); }
      }
    });
  }
  const wood = new THREE.BufferGeometry();
  wood.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wood.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); wood.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); wood.setIndex(idx);

  const twigs = nodes.filter(n => n.r < .045 && n.p.y > 2.3), c = twigs.reduce((s, t) => s.add(t.p), V(0, 0, 0)).multiplyScalar(1 / twigs.length); c.y -= .9;
  const cards = [], blooms = [], step = Math.max(1, twigs.length / 330);
  for (let k = 0; k < twigs.length; k += step) {
    const p = twigs[k | 0].p;
    cards.push({ p: p.clone().add(V((r() - .5) * .8, (r() - .3) * .6, (r() - .5) * .8)), s: .95 + r() * .6, rx: r() * 6.28, ry: r() * 6.28, rz: r() * 6.28 });
    if (weeping && r() < .3) {
      const L = 1.4 + r() * Math.max(0, p.y - 2.2);
      for (let y = .3; y < L; y += .34) cards.push({ p: p.clone().add(V((r() - .5) * .25, -y, (r() - .5) * .25)), s: .5 - y * .035, sy: 1.9, rx: 0, ry: r() * 6.28, rz: (r() - .5) * .22 });
    }
  }
  for (let k = 0; k < 1500; k++) {
    const t = cards[r() * cards.length | 0], n = V(r() - .5, r() - .5, r() - .5).normalize();
    blooms.push({ p: t.p.clone().addScaledVector(n, t.s * (.18 + .3 * r())), n: n.lerp(t.p.clone().sub(c).normalize(), .55).normalize() });
  }
  return { wood, cards, centre: c, flowers: flowerCloud(blooms, r), nodes: nodes.length };
}

function flowerCloud(blooms, r) {
  const pos = [], nor = [], col = [], cen = [], idx = [], q = new THREE.Quaternion(), up = V(0, 0, 1);
  for (const b of blooms) {
    q.setFromUnitVectors(up, b.n); const s = .085 + r() * .045, a0 = r() * 6.28, cup = .25 + r() * .5, base = pos.length / 3;
    const put = (x, y, z, c) => { const v = V(x, y, z).multiplyScalar(s).applyQuaternion(q).add(b.p); pos.push(v.x, v.y, v.z); nor.push(b.n.x, b.n.y + .4, b.n.z); col.push(...c); cen.push(b.p.x, b.p.y, b.p.z); };
    const tone = lerp(.8, 1, r());
    put(0, 0, 0, [.95, .3, .42]);
    for (let k = 0; k < 5; k++) {
      const a = a0 + k * 1.2566, i = pos.length / 3;
      for (const [da, R, z] of [[-.52, .72, .5], [-.17, 1.04, .9], [0, .93, .8], [.17, 1.04, .9], [.52, .72, .5]]) put(Math.cos(a + da) * R, Math.sin(a + da) * R, z * cup * R, [1, tone * lerp(.7, .93, R), tone * lerp(.78, .95, R)]);
      idx.push(base, i, i + 1, base, i + 1, i + 2, base, i + 2, i + 3, base, i + 3, i + 4);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(cen, 3)); g.setIndex(idx);
  return g;
}
