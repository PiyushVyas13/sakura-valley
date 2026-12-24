import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { colonize } from './trees.js';
import { pbr } from './pbr.js';
import { ripples } from './koi.js';
import { LITE, atmos, ATMOS, U, rngFrom, lerp, clamp, smooth, noise, fbm, height, bankDist, riverX, riverW, pathDist, PADS, STAIR, VIEWS, segDist } from './core.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function clusterTexture(kind) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), r = rngFrom(kind === 'leaf' ? 21 : 12);
  const pal = kind === 'leaf' ? ['#9dbb62', '#86a950', '#b6cc78', '#749a48'] : ['#fff7f8', '#ffeaf0', '#fddce6', '#fbcbd9', '#fff0f4'];
  const n = kind === 'leaf' ? 420 : 250;
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 226 * (.72 + .28 * r()), x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d;
    g.save(); g.translate(x, y); g.rotate(r() * 6.28); g.scale(1, .65 + r() * .35);
    g.fillStyle = pal[r() * pal.length | 0];
    if (kind === 'leaf') { g.beginPath(); g.ellipse(0, 0, 14, 6.5, 0, 0, 7); g.fill(); }
    else {
      const R = 11 + r() * 6;
      for (let k = 0; k < 5; k++) { g.rotate(1.2566); g.beginPath(); g.ellipse(0, R * .75, R * .52, R * .72, 0, 0, 7); g.fill(); }
      g.fillStyle = '#ee9db4'; g.beginPath(); g.arc(0, 0, R * .2, 0, 7); g.fill();
    }
    g.restore();
  }
  const d = g.getImageData(0, 0, S, S).data, out = new Uint8Array(d), base = kind === 'leaf' ? [140, 172, 84] : [250, 208, 220];
  for (let i = 0; i < out.length; i += 4) if (out[i + 3] < 128) { out[i] = base[0]; out[i + 1] = base[1]; out[i + 2] = base[2]; }
  const t = new THREE.DataTexture(out, S, S);
  t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

const SWAY = `
#ifdef USE_INSTANCING
  vec3 iw = (instanceMatrix * vec4(transformed,1.)).xyz;
#else
  vec3 iw = transformed;
#endif
  float sw = max(position.y-1.5,0.)*.012*(1.+uGust*3.);
  transformed.x += sin(uTime*1.3 + iw.x*.25 + iw.z*.2)*sw + sin(uTime*3.7+iw.y*2.+iw.x)*sw*.35;
  transformed.z += cos(uTime*1.1 + iw.z*.27)*sw*.7;`;

function foliageMaterial(tex, back) {
  return atmos(new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, alphaTest: .42, side: THREE.DoubleSide, alphaToCoverage: true }), {
    vert: SWAY,
    map: `vec4 tx = texture2D(map, vMapUv);
      vec2 tdx = dFdx(vMapUv)*512., tdy = dFdy(vMapUv)*512.;
      tx.a *= 1. + max(0., .5*log2(max(dot(tdx,tdx),dot(tdy,tdy))))*.32;
      diffuseColor *= tx; if (peek(vWP) < .5) discard;`,
    normal: `float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;`,
    light: `vec3 vd = normalize(vWP-cameraPosition);
      float trans = pow(max(dot(vd,uSunDir),0.),2.)*.5 + .3;
      outgoingLight += diffuseColor.rgb*uSunCol*trans*${back.toFixed(2)};`,
  });
}

function limb(a, b, r0, r1, sides) {
  const g = new THREE.CylinderGeometry(r1, r0, a.distanceTo(b) + r0 * .9, sides, 1, true);
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
  g.applyQuaternion(q); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}

function cardCloud(cards, centre) {
  const pos = [], nor = [], uv = [], col = [], idx = [], e = new THREE.Euler(), q = new THREE.Quaternion();
  let lo = 1e9, hi = -1e9;
  for (const c of cards) { lo = Math.min(lo, c.p.y); hi = Math.max(hi, c.p.y); }
  cards.forEach((c, i) => {
    q.setFromEuler(e.set(c.rx, c.ry, c.rz));
    const out = c.p.clone().sub(centre), n = out.clone(); n.y += .8; n.normalize();
    const ao = lerp(.74, 1.1, clamp((c.p.y - lo) / (hi - lo)) * .65 + .35 * clamp(out.length() / 4.5));
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, y]) => {
      const v = V(x * c.s / 2, y * c.s / 2 * (c.sy || 1), 0).applyQuaternion(q);
      const m = n.clone().addScaledVector(v, .35 / c.s).normalize();
      v.add(c.p); pos.push(v.x, v.y, v.z); nor.push(m.x, m.y, m.z); uv.push((x + 1) / 2, (y + 1) / 2);
      col.push(ao, ao * lerp(.9, 1, ao), ao * lerp(.96, 1, ao));
    });
    const k = i * 4; idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); return g;
}

function farTree(seed) {
  const r = rngFrom(seed), cards = [], c = V(0, 4, 0);
  for (let i = 0; i < 46; i++) {
    const a = r() * 6.28, y = r() * 1.7 - .7, k = Math.sqrt(Math.max(0, 1 - y * y * .9)), R = .65 + r() * .4;
    cards.push({ p: V(Math.cos(a) * k * 3.3 * R, 4.4 + y * 2.3, Math.sin(a) * k * 3.3 * R), s: 2.3 + r() * 1.3, rx: r() * 6.28, ry: r() * 6.28, rz: r() * 6.28 });
  }
  return { wood: limb(V(0, -.5, 0), V(.2, 4, 0), .3, .16, 5), leaf: cardCloud(cards, c) };
}

function cedar(seed) {
  const r = rngFrom(seed), parts = [];
  for (let i = 0; i < 7; i++) {
    const t = i / 6, R = lerp(2.4, .5, t), g = new THREE.ConeGeometry(R, 3.1 - t, 11, 1, true), p = g.attributes.position, col = [];
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k), y = p.getY(k), z = p.getZ(k), rr = Math.hypot(x, z) / R, j = 1 + (noise(k * 3.7 + i * 11, seed) - .5) * .55 * rr;
      p.setXYZ(k, x * j, y - rr * rr * .5 * (k % 2), z * j);
      const v = lerp(.45, 1.1, rr) * lerp(.75, 1.1, t); col.push(v, v, v);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.rotateY(r() * 6); g.translate(0, 2.4 + i * 1.55, 0); g.computeVertexNormals(); parts.push(g);
  }
  const trunk = limb(V(0, -.6, 0), V(0, 3, 0), .3, .22, 5), n = trunk.attributes.position.count;
  trunk.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n * 3).fill(.35), 3)); parts.push(trunk);
  return mergeGeometries(parts);
}

const SIGHT = Object.entries(VIEWS).filter(([k]) => k !== 'sky').map(([k, [p, t]]) => {
  const L = Math.hypot(t[0] - p[0], t[2] - p[2]), f = Math.min(1, (k === 'valley' ? 45 : 24) / L);
  return [[p[0], p[2]], [p[0] + (t[0] - p[0]) * f, p[2] + (t[2] - p[2]) * f]];
});

function blocked(x, z, pad = 0) {
  if (SIGHT.some(([a, b]) => segDist(x, z, a, b)[0] < 6 + pad)) return true;
  for (const k in PADS) { const p = PADS[k]; if (Math.hypot(x - p.x, z - p.z) < p.r + pad) return true; }
  if (segDist(x, z, [STAIR.ax, STAIR.az], [STAIR.bx, STAIR.bz])[0] < 5.2 + pad * .4) return true;
  if (pathDist(x, z) < 3 + pad * .3) return true;
  return Math.abs(z + 28) < 5.5 && bankDist(x, z) < 9;
}

function instanced(geo, mat, list, o = {}) {
  const m = new THREE.InstancedMesh(geo, mat, list.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  list.forEach((t, i) => {
    M.compose(V(t.x, t.y, t.z), q.setFromEuler(e.set(t.rx || 0, t.r, t.rz || 0)), V(t.s, t.s * (t.sy || 1), t.s)); m.setMatrixAt(i, M);
    if (t.c) m.setColorAt(i, t.c);
  });
  m.castShadow = !!o.cast; m.receiveShadow = !!o.receive; m.computeBoundingSphere();
  return m;
}

export function plantTrees(scene) {
  const r = rngFrom(77), near = [], add = (x, z, s, weep) => { near.push({ x, z, s, weep, y: height(x, z) - .1, r: r() * 6.28 }); };
  for (let z = 96; z > -190; z -= 6.4) for (const side of [-1, 1]) {
    const zz = z + (r() - .5) * 5, d = 4.5 + r() * 5.5, x = riverX(zz) + side * (riverW(zz) + d);
    if (blocked(x, zz, 3.5)) continue;
    add(x, zz, .95 + r() * .5, r() < .3);
  }
  for (let i = 0; i < 260 && near.length < 150; i++) {
    const z = 85 - r() * 200, side = r() < .5 ? -1 : 1, x = riverX(z) + side * (riverW(z) + 11 + r() * 30);
    if (blocked(x, z, 4) || near.some(t => Math.hypot(t.x - x, t.z - z) < 7)) continue;
    add(x, z, .9 + r() * .6, r() < .12);
  }
  for (const [x, z] of [[27, -56], [33, -66], [56, -66], [47, -78], [86, -34], [89, -58], [74, -70], [22, -45], [-16.5, -6], [-33, 7], [-33, -6]]) add(x, z, 1.15 + r() * .35, r() < .35);

  const bark = atmos(new THREE.MeshStandardMaterial({ ...pbr('bark', 128, 3), color: 0x86675c }), { vert: SWAY, diffuse: 'if (peek(vWP) < .5) discard;' });
  const farBark = atmos(new THREE.MeshLambertMaterial({ color: 0x6e534c }));
  const pink = foliageMaterial(clusterTexture('blossom'), 1), leaf = foliageMaterial(clusterTexture('leaf'), .8);
  const tints = ['#ffffff', '#fff0f4', '#ffe4ec', '#ffd6e2', '#fff8f9'].map(c => new THREE.Color(c));
  const kinds = [colonize(3), colonize(8), colonize(19), colonize(5, true)];
  kinds.forEach(k => { k.leaf = cardCloud(k.cards, k.centre); });
  near.forEach(t => { t.k = t.weep ? 3 : (r() * 3 | 0); t.c = tints[r() * tints.length | 0]; });
  kinds.forEach((g, k) => {
    const L = near.filter(t => t.k === k), W = L.map(t => ({ ...t, c: null }));
    scene.add(instanced(g.leaf, pink, L, { cast: true }), instanced(g.wood, bark, W, { cast: true, receive: true }));
  });

  const farPink = [], farGreen = [], cedars = [];
  for (let i = 0; i < 5200; i++) {
    const x = (r() * 2 - 1) * 250, z = 170 - r() * 460, d = bankDist(x, z);
    if (d < 34 || blocked(x, z, 7) || Math.hypot(x - PADS.bell.x, z - PADS.bell.z) < 26) continue;
    const n = noise(x * .025 + 40, z * .025), y = height(x, z);
    if (near.some(t => Math.abs(t.x - x) < 5 && Math.abs(t.z - z) < 5)) continue;
    const t = { x, y: y - .2, z, r: r() * 6.28, s: .95 + r() * .75 };
    const pk = n + (r() - .5) * .35 - y * .003;
    if (pk > .56) { t.c = tints[r() * tints.length | 0]; farPink.push(t); }
    else if (pk > .4 && r() < .55) { t.c = new THREE.Color().setHSL(.22 + r() * .08, .35, .62 + r() * .2); farGreen.push(t); }
    else if (r() < .75) { t.s = .8 + r() * .85; t.sy = .95 + r() * .4; t.c = new THREE.Color().setHSL(.36 + r() * .07, .3 + r() * .12, .17 + r() * .09); cedars.push(t); }
  }
  const f = farTree(6);
  scene.add(instanced(f.leaf, pink, farPink), instanced(f.leaf, leaf, farGreen), instanced(f.wood, farBark, [...farPink, ...farGreen].map(t => ({ ...t, c: null }))));
  scene.add(instanced(cedar(2), atmos(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { diffuse: 'if (peek(vWP) < .5) discard;' }), cedars));

  const petalMat = atmos(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), {
    vpars: 'attribute vec3 aC;',
    vert: `vec3 fw = (modelMatrix*instanceMatrix*vec4(aC,1.)).xyz; transformed = mix(aC, transformed, smoothstep(24.,9.,distance(fw,cameraPosition)));${SWAY}`,
    normal: 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
    diffuse: 'if (peek(vWP) < .5) discard;',
    light: 'vec3 vd=normalize(vWP-cameraPosition); outgoingLight += diffuseColor.rgb*uSunCol*(pow(max(dot(vd,uSunDir),0.),2.)*.5+.3);',
  });
  const blooms = kinds.map((k, i) => { const m = new THREE.InstancedMesh(k.flowers, petalMat, 3); m.count = 0; m.frustumCulled = false; m.layers.set(1); scene.add(m); return { m, L: near.filter(t => t.k === i) }; });
  const last = V(1e9, 0, 0), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0);
  const followFlowers = cam => {
    if (last.distanceTo(cam) < 1.5) return; last.copy(cam);
    for (const { m, L } of blooms) {
      const n = L.map(t => [Math.hypot(t.x - cam.x, t.y + 4 - cam.y, t.z - cam.z), t]).filter(([d]) => d < 30).sort((a, b) => a[0] - b[0]).slice(0, 3);
      m.count = n.length; m.visible = n.length > 0; n.forEach(([, t], i) => m.setMatrixAt(i, M.compose(V(t.x, t.y, t.z), q.setFromAxisAngle(up, t.r), V(t.s, t.s, t.s)))); m.instanceMatrix.needsUpdate = true;
    }
  };
  const trunks = [...near.map(t => [t.x, t.z, .34 * t.s]), ...farPink.map(t => [t.x, t.z, .34 * t.s]), ...farGreen.map(t => [t.x, t.z, .34 * t.s]), ...cedars.map(t => [t.x, t.z, .42 * t.s])];
  return { near, trunks, followFlowers, count: near.length + farPink.length + farGreen.length + cedars.length };
}

export function buildTerrain(scene, near) {
  const N = 340, pos = [], a = [], idx = [], warp = (s, R) => R * (.3 * s + .7 * s * s * s);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = 8 + warp(i / N * 2 - 1, 290), z = -25 + warp(j / N * 2 - 1, 320);
    pos.push(x, height(x, z), z);
    let p = 0;
    for (const t of near) { const dx = t.x - x, dz = t.z - z, R = 5.4 * t.s, q = dx * dx + dz * dz; if (q < R * R) p += 1 - Math.sqrt(q) / R; }
    a.push(clamp(p * 1.15), 1 - smooth(1.3, 2.7, pathDist(x, z)));
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * (N + 1) + i; idx.push(k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aG', new THREE.Float32BufferAttribute(a, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const m = atmos(new THREE.MeshLambertMaterial(), {
    vpars: 'attribute vec2 aG; varying vec2 vG; varying vec3 vN2;', vert: 'vG = aG; vN2 = normal;',
    fpars: 'varying vec2 vG; varying vec3 vN2;',
    diffuse: `
      vec2 q = vWP.xz; float n = vfbm(q*.12), n2 = vnoise(q*2.3), n3 = vnoise(q*9.);
      vec3 c = mix(vec3(.105,.17,.045), vec3(.24,.30,.085), smoothstep(.3,.7,n));
      c *= .78 + .3*n2 + .18*n3;
      c = mix(c, vec3(.17,.15,.12)*(.7+.6*n2), smoothstep(.8,.6,normalize(vN2).y + (n2-.5)*.12));
      c = mix(vec3(.13,.115,.085)*(.7+.6*n3), c, smoothstep(.1,.75,vWP.y + n2*.3));
      vec2 cell = q*1.5, id = floor(cell); vec2 o = fract(cell)-.5 + (vec2(h21(id),h21(id+7.))-.5)*.4;
      float slab = smoothstep(.62,.5, max(abs(o.x),abs(o.y))*1.2 + n3*.05);
      c = mix(c, mix(vec3(.16,.14,.11), vec3(.34,.32,.29)*(.8+.35*h21(id+3.)), slab), vG.y);
      float dist = length(vWP-cameraPosition), sp = vnoise(q*13.)*.55 + vnoise(q*5.)*.45;
      float carpet = mix(smoothstep(1.02-vG.x*.95, 1.1-vG.x*.95, sp+.25), vG.x*.75, smoothstep(20.,70.,dist));
      c = mix(c, vec3(.86,.52,.60)*(.82+.3*n3), carpet*.9);
      diffuseColor.rgb = c;`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; scene.add(mesh);
}

export function buildGrass(scene) {
  const r = rngFrom(31), pos = [], col = [], nor = [];
  for (let b = 0; b < 6; b++) {
    const a = r() * 6.28, bx = (r() - .5) * .34, bz = (r() - .5) * .34, h = .32 + r() * .4, w = .028, lx = Math.cos(a) * .2, lz = Math.sin(a) * .2, px = -Math.sin(a) * w, pz = Math.cos(a) * w;
    pos.push(bx - px, 0, bz - pz, bx + px, 0, bz + pz, bx + lx, h, bz + lz);
    col.push(.5, .5, .5, .5, .5, .5, 1.35, 1.35, 1.2); for (let k = 0; k < 3; k++) nor.push(0, 1, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const L = [];
  for (let i = 0; i < 60000 && L.length < (LITE ? 7000 : 17000); i++) {
    const z = 92 - r() * 170, side = r() < .5 ? -1 : 1, d = 1.2 + 26 * Math.pow(r(), 1.5), x = riverX(z) + side * (riverW(z) + d);
    if (pathDist(x, z) < 2.3 || noise(x * .3, z * .3) < .32 || Object.values(PADS).some(p => Math.hypot(p.x - x, p.z - z) < p.r * .7)) continue;
    L.push({ x, y: height(x, z) - .03, z, r: r() * 6.28, s: .7 + r() * .9, c: new THREE.Color().setRGB(.17 + r() * .12, .25 + r() * .1, .06 + r() * .04) });
  }
  const m = atmos(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), {
    vert: `vec3 gw = (instanceMatrix*vec4(0.,0.,0.,1.)).xyz; float gb = position.y*position.y*(.5+uGust*1.6);
      transformed.x += (sin(uTime*1.7+gw.x*.4+gw.z*.3)+.5)*gb; transformed.z += cos(uTime*1.4+gw.x*.3)*gb*.6;`,
    normal: 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
  });
  const mesh = instanced(g, m, L, { receive: true }); mesh.layers.set(1); scene.add(mesh);
}

export function buildRocks(scene) {
  const r = rngFrom(52), g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = V(p.getX(i), p.getY(i), p.getZ(i)), k = .72 + .6 * noise(v.x * 1.6 + 9, v.y * 1.6 + v.z * 2.1 + 4); p.setXYZ(i, v.x * k, v.y * k * .68, v.z * k);
  }
  g.computeVertexNormals();
  const L = [];
  for (let i = 0; i < 190; i++) {
    const z = 95 - r() * 240, side = r() < .5 ? -1 : 1, x = riverX(z) + side * (riverW(z) + (r() - .55) * 2.6);
    if (Math.abs(z + 28) < 3) continue;
    const v = .55 + r() * .3; L.push({ x, y: height(x, z) + .05, z, r: r() * 6.28, s: .25 + r() * r() * 1.15, c: new THREE.Color(v, v * .98, v * .93) });
  }
  scene.add(instanced(g, atmos(new THREE.MeshLambertMaterial({ color: 0x8b8a82 }), {
    diffuse: 'diffuseColor.rgb *= .7+.6*vnoise(vWP.xz*4.+vWP.y*3.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12,.17,.06), smoothstep(.45,.7,vnoise(vWP.xz*1.3))*.6);',
  }), L, { cast: true, receive: true }));
}

export function buildWater(scene, koi) {
  const g = new THREE.PlaneGeometry(130, 640); g.translate(0, 140, 0);
  const shader = {
    name: 'River',
    uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
    vertexShader: `uniform mat4 textureMatrix; varying vec4 vR; varying vec3 vWP;
      void main(){ vR = textureMatrix*vec4(position,1.); vWP = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D tDiffuse, tKoi; uniform vec3 uArea; uniform vec4 uRip[6]; varying vec4 vR; varying vec3 vWP; ${ATMOS}
      vec4 koiAt(vec2 p){ vec2 u=(p-uArea.xy)/uArea.z*.5+.5; vec2 k=step(vec2(.002),u)*step(u,vec2(.998)); return texture2D(tKoi,u)*k.x*k.y; }
      float bedDepth(vec2 p){ return .15+2.6*smoothstep(0.,6.,rw(p.y)-abs(p.x-rx(p.y))); }
      vec3 bed(vec2 p){ vec3 c=mix(vec3(.30,.27,.19),vec3(.17,.20,.12),vnoise(p*.5));
        for(int i=0;i<2;i++){ vec2 q=p*(i==0?2.3:5.2)+float(i)*13.; vec2 id=floor(q), o=fract(q)-.5; o-=(vec2(h21(id+1.),h21(id+4.))-.5)*.35; float a=h21(id+9.)*3.14; o=mat2(cos(a),-sin(a),sin(a),cos(a))*o; o.x*=.72; float r=.2+.2*h21(id+3.), d=length(o);
          vec3 s=mix(vec3(.24,.25,.24),vec3(.50,.45,.37),h21(id+6.))*(1.15-.6*d/r); c=mix(c*(1.-.16*smoothstep(r+.12,r,d)),mix(c,s,.6),smoothstep(r,r-.09,d)); }
        return c; }
      vec2 slope(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.-2.*f); float a=h21(i),b=h21(i+vec2(1,0)),c=h21(i+vec2(0,1)),d=h21(i+vec2(1,1));
        return 6.*f*(1.-f)*(vec2(b-a,c-a)+(a-b-c+d)*u.yx); }
      vec2 wave(vec2 p){ float t=uTime; vec2 a=vec2(.55,.9), b=vec2(1.7,2.6), c=vec2(4.6,6.);
        return slope(p*a+vec2(t*.12,-t*.42))*a*.6 + slope(p*b+vec2(-t*.2,-t*.75))*b*.28 + slope(p*c+vec2(t*.3,-t*1.2))*c*.1; }
      void main(){
        vec2 p = vec2(vWP.x-rx(vWP.z), vWP.z);
        float edge = rw(vWP.z)-abs(p.x), dist = length(vWP-cameraPosition);
        vec2 wv=wave(p);
        for(int i=0;i<6;i++){ vec4 r=uRip[i]; float age=uTime-r.z; if(age>4.5) continue; vec2 o=vWP.xz-r.xy; float d=length(o)+.001, f=d-age*1.9;
          wv += o/d*sin(f*9.)*exp(-f*f*3.)*exp(-age*.9)*r.w*3.; }
        float amp = .5/(1.+dist*.018);
        vec3 N = normalize(vec3(-wv.x*amp*.32, 1., -wv.y*amp*.32));
        vec3 Vd = normalize(cameraPosition-vWP);
        vec2 uv = vR.xy/vR.w + N.xz*vec2(.1,.16);
        vec3 refl = texture2D(tDiffuse, uv).rgb;
        float F = .045 + .955*pow(1.-max(dot(N,Vd),0.),3.7);
        vec3 light = uAmb*1.1 + uSunCol*max(uSunDir.y,.12)*.75;
        vec3 T = refract(-Vd, normalize(vec3(N.x*1.6,1.,N.z*1.6)), .752); vec2 slide = T.xz/-T.y;
        vec2 bp = vWP.xz + slide*bedDepth(vWP.xz); float bd = bedDepth(bp); bp = vWP.xz + slide*bd;
        vec3 body = vec3(.02,.10,.095)*light;
        if (dist < 90.) {
          float sh = koiAt(bp + uSunDir.xz/max(uSunDir.y,.35)*(bd-.4)*.5).a;
          vec3 fl = bed(bp)*light*(1.-.5*sh); float ca = caustic(bp*.2+N.xz*.1,uTime*.55+7.)*.6 + caustic(bp*.13-.3,uTime*.4)*.4;
          fl += bed(bp)*uSunCol*ca*(1.-.7*sh)*exp(-bd*.12)*(3.4-uNight*2.2);
          float path = bd/-T.y; vec3 ab = exp(-path*vec3(.34,.12,.16));
          body = mix(body, fl*ab + body*(1.-ab), smoothstep(90.,55.,dist));
          vec4 k = koiAt(vWP.xz + slide*.34);
          vec3 kc = k.rgb*(light*1.15+uSunCol*ca*.35)*exp(-.34/-T.y*vec3(.34,.13,.17)); body = body*(1.-k.a) + kc;
        }
        vec3 col = mix(body, refl, F);
        vec3 H = normalize(Vd+uSunDir);
        vec3 N2 = normalize(N+vec3((vnoise(p*7.+uTime*.9)-.5)*.13,0.,(vnoise(p*7.3-uTime*.8)-.5)*.13));
        col += uSunCol*pow(max(dot(N2,H),0.),420.)*1.6;
        float foam = smoothstep(.55,.0,edge+ (vnoise(p*2.4+vec2(0.,-uTime*.5))-.5)*.9);
        col = mix(col, light*vec3(.62,.66,.64), foam*.32);
        vec2 q = vec2(p.x, p.y-uTime*.32); q += (vec2(vnoise(q*.35),vnoise(q*.35+9.))-.5)*1.4;
        float pet=0.; float dens = .1+.5*smoothstep(.45,.75,vnoise(q*.16+3.)) + .35*smoothstep(5.,.5,edge);
        for(int i=0;i<2;i++){ vec2 c=q*(2.4+float(i)*1.3)+float(i)*31.; vec2 id=floor(c); vec2 o=fract(c)-.5;
          float a=h21(id+5.)*6.28; o-= (vec2(h21(id),h21(id+2.))-.5)*.5; o=mat2(cos(a),-sin(a),sin(a),cos(a))*o; o.y*=1.6;
          pet=max(pet, smoothstep(.19,.13,length(o))*step(h21(id+11.),dens)); }
        pet = mix(pet, dens*.16, smoothstep(18.,60.,dist));
        col = mix(col, vec3(.95,.62,.70)*light*1.05, pet*.92);
        gl_FragColor = vec4(applyAtmos(col, vWP), 1.);
      }`,
  };
  const w = new Reflector(g, { textureWidth: LITE ? 512 : 1024, textureHeight: LITE ? 512 : 640, clipBias: .002, multisample: 0, shader });
  Object.assign(w.material.uniforms, U, { tKoi: { value: koi.rt.texture }, uArea: koi.area, uRip: { value: ripples } });
  const refresh = w.onBeforeRender; let n = 0;
  w.onBeforeRender = (...a) => { if (n++ % 2 === 0) refresh.apply(w, a); };
  w.rotation.x = -Math.PI / 2; scene.add(w);
  return w;
}

export function buildSky(scene) {
  const S = {
    uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uCloud: { value: new THREE.Color() }, uShade: { value: new THREE.Color() }, uDisc: { value: new THREE.Color() },
  };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { ...U, ...S },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform vec3 uTop,uMid,uHor,uCloud,uShade,uDisc; ${ATMOS}
      void main(){
        vec3 d=normalize(vD); float h=max(d.y,0.);
        vec3 c=mix(uHor,uMid,smoothstep(.0,.2,h)); c=mix(c,uTop,smoothstep(.12,.72,h));
        float s=max(dot(d,uSunDir),0.);
        c+=uDisc*(pow(s,6.)*.10+pow(s,48.)*.18+pow(s,400.)*.4)*(1.-uNight*.8);
        if(uNight>.01){ vec3 a=d*150.; vec3 id=floor(a); float r=h21(id.xy+id.z*17.3); vec3 f=fract(a)-.5;
          c+=vec3(.8,.88,1.)*step(.988,r)*smoothstep(.34,.0,length(f))*(.5+.5*sin(uTime*2.+r*900.))*uNight*smoothstep(.04,.3,h)*1.5; }
        float disc=smoothstep(mix(.99965,.9994,uNight),mix(.9998,.9995,uNight),s);
        float crater=mix(1.,.72+.4*vnoise(d.xy*70.),uNight);
        c=mix(c,uDisc*mix(3.2,1.5,uNight)*crater,disc);
        vec2 q=d.xz/(h+.16); q=q*vec2(.8,1.7)+vec2(uTime*.006,0.);
        float n=vfbm(q*1.15+vfbm(q*.9)*.8), n2=vfbm(q*1.15+uSunDir.xz*.18+vfbm(q*.9)*.8);
        float cl=smoothstep(.47,.74,n)*smoothstep(.015,.16,h);
        vec3 cc=mix(uShade,uCloud,clamp(.5+(n-n2)*4.,0.,1.))+uDisc*pow(s,10.)*.35*(1.-uNight*.6);
        c=mix(c,cc,cl*.78);
        c=mix(fogTint(normalize(vec3(d.x,0.02,d.z))),c,smoothstep(-.02,.13,d.y));
        gl_FragColor=vec4(c,1.); }`,
  }));
  sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

  const ridgeMat = (haze, tint, extra = '') => new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...U, uHaze: { value: haze }, uTint: { value: new THREE.Color(tint) } },
    vertexShader: 'varying vec3 vWP,vNn; varying float vY; attribute float aY; void main(){ vY=aY; vNn=normalize(mat3(modelMatrix)*normal); vWP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vWP,1.); }',
    fragmentShader: `varying vec3 vWP,vNn; varying float vY; uniform float uHaze; uniform vec3 uTint; ${ATMOS}
      void main(){ vec3 v=normalize(vWP-cameraPosition), n=normalize(vNn), alb=uTint; float hz=uHaze; ${extra}
        float l=max(dot(n,uSunDir),0.);
        vec3 c=alb*(uAmb*1.05+uSunCol*l*.42);
        hz=clamp(hz+(1.-hz)*pow(1.-clamp(vY,0.,1.),1.9)*(.65+uMist*.6),0.,1.);
        gl_FragColor=vec4(mix(c,fogTint(v),hz),1.); }`,
  });
  const ring = (R, base, amp, seed, haze, tint, fq) => {
    const n = 420, m = 7, pos = [], ay = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const a = i / n * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), px = x * fq + seed, pz = z * fq + seed;
      const gap = Math.exp(-(((Math.atan2(x + .12, -z)) / .4) ** 2)) * .62, k = 1 - Math.abs(fbm(px, pz, 6) * 2 - 1);
      const H = (base + amp * (k * k * 1.1 - .25)) * (1 - gap);
      for (let j = 0; j <= m; j++) {
        const t = j / m, rr = R + t * H * .9 + (noise(i * .5 + seed, j * 1.3) - .5) * H * .28 * Math.sin(t * Math.PI);
        pos.push(x * rr, -14 + (H + 14) * t, z * rr); ay.push(t * (.45 + .55 * H / (base + amp * .8)));
      }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const k = i * (m + 1) + j; idx.push(k, k + 1, k + m + 1, k + 1, k + m + 2, k + m + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aY', new THREE.Float32BufferAttribute(ay, 1)); g.setIndex(idx); g.computeVertexNormals();
    const nn = g.attributes.normal; for (let i = 0; i < nn.count; i++) { const x = pos[i * 3], z = pos[i * 3 + 2]; if (nn.getX(i) * x + nn.getZ(i) * z > 0) nn.setXYZ(i, -nn.getX(i), -nn.getY(i), -nn.getZ(i)); }
    const mesh = new THREE.Mesh(g, ridgeMat(haze, tint)); mesh.position.set(0, 0, -60); scene.add(mesh);
  };
  ring(400, 80, 105, 3.1, .3, '#3d5a50', 5); ring(620, 130, 170, 8.7, .5, '#3f5c63', 4.2); ring(930, 175, 260, 14.2, .66, '#48617a', 3.6);

  const P = [], aY = [], I = [], na = 220, nr = 46, H = 520, RR = 1150;
  for (let j = 0; j <= nr; j++) for (let i = 0; i <= na; i++) {
    const t = j / nr, a = i / na * Math.PI * 2, rad = 46 + (RR - 46) * Math.pow(t, 1.15);
    let y = H * Math.pow(1 - t, 2.1) * (1 + .12 * t);
    const wa = a + (fbm(t * 9, a * 1.3 + 4, 3) - .45) * .5, fl = fbm(Math.cos(wa) * (3 + t * 9) + 19, Math.sin(wa) * (3 + t * 9) + 23, 5) + .5 * noise(Math.cos(wa) * 6 + 40, Math.sin(wa) * 6 + 40 + t * 5);
    y += (fl - .72) * 46 * smooth(0, .12, t) * (1 - t); if (j === 0) y -= 6 + 12 * noise(i * .3, 2);
    P.push(Math.cos(a) * rad, y - 20, Math.sin(a) * rad); aY.push(clamp(y / H * 1.35));
  }
  for (let j = 0; j < nr; j++) for (let i = 0; i < na; i++) { const k = j * (na + 1) + i; I.push(k, k + 1, k + na + 1, k + 1, k + na + 2, k + na + 1); }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); fg.setAttribute('aY', new THREE.Float32BufferAttribute(aY, 1)); fg.setIndex(I); fg.computeVertexNormals();
  const fuji = new THREE.Mesh(fg, ridgeMat(.4, '#4d6484', `
    float sn=vWP.y-250.+(vnoise(vWP.xz*.012)-.5)*110.+(vnoise(vWP.xz*.037+vWP.y*.01)-.5)*64.+(vnoise(vWP.xz*.11)-.5)*26.;
    float snow=smoothstep(-8.,10.,sn); alb=mix(alb,vec3(1.05,1.06,1.12)+uNight*vec3(.4,1.1,3.2),snow); hz=mix(hz,.16+uNight*.2,snow);`));
  fuji.position.set(-170, 0, -1750); scene.add(fuji);
  return { sky, S };
}

export function buildPetals(scene) {
  const N = LITE ? 1900 : 4200, g = new THREE.InstancedBufferGeometry(), r = rngFrom(99), seed = new Float32Array(N * 4);
  const pl = new THREE.PlaneGeometry(1, 1, 2, 2), p = pl.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, (p.getX(i) ** 2 + p.getY(i) ** 2) * .7);
  g.index = pl.index; g.setAttribute('position', p); g.setAttribute('uv', pl.attributes.uv);
  for (let i = 0; i < seed.length; i++) seed[i] = r();
  g.setAttribute('aS', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = N;
  const uOff = { value: new THREE.Vector3() };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...U, uOff },
    vertexShader: `attribute vec4 aS; varying vec2 vUv; varying vec3 vWP; varying float vT; uniform vec3 uOff; uniform float uTime;
      mat3 rot(vec3 a){ vec3 c=cos(a),s=sin(a); return mat3(c.y*c.z,c.y*s.z,-s.y, s.x*s.y*c.z-c.x*s.z,s.x*s.y*s.z+c.x*c.z,s.x*c.y, c.x*s.y*c.z+s.x*s.z,c.x*s.y*s.z-s.x*c.z,c.x*c.y); }
      void main(){ vec3 box=vec3(64.,26.,64.); float t=uTime, k=aS.w*6.28;
        vec3 o=aS.xyz*box+uOff*(.75+aS.w*.5); o+=vec3(sin(t*.8+k)*.9+sin(t*.31+k*3.)*1.3, sin(t*1.1+k*2.)*.25, cos(t*.7+k*1.7)*.9);
        o=mod(o-cameraPosition+box*.5,box)-box*.5; float d=length(o); o+=cameraPosition;
        float s=(.1+aS.w*.09)*smoothstep(.6,2.2,d)*smoothstep(33.,24.,d)*step(.03,o.y);
        vec3 q=rot(vec3(t*(1.+aS.x*1.6)+k, t*(.6+aS.y)+k*2., k*3.))*position*s;
        vUv=uv; vT=aS.z; vWP=o+q; gl_Position=projectionMatrix*viewMatrix*vec4(vWP,1.); }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vWP; varying float vT; ${ATMOS}
      void main(){ vec2 u=vUv*2.-1.; float w=.62*sqrt(max(0.,1.-u.y*u.y))*(1.-.25*u.y); float notch=smoothstep(.0,.16,abs(u.x)+(.9-u.y)*.9-.02);
        if(abs(u.x)>w||notch<.5) discard;
        vec3 v=normalize(vWP-cameraPosition); float b=pow(max(dot(v,uSunDir),0.),2.);
        vec3 c=mix(vec3(.98,.66,.75),vec3(1.,.87,.90),vT)*mix(1.,.86,smoothstep(.2,-1.,u.y));
        c*=uAmb*1.25+uSunCol*(.3+b*.6); gl_FragColor=vec4(applyAtmos(c,vWP),1.); }`,
  }));
  m.frustumCulled = false; m.layers.set(1); scene.add(m);
  return { uOff, mesh: m };
}

export function buildFloatingLanterns(scene, mats) {
  const N = 34, r = rngFrom(63), body = new THREE.BoxGeometry(.42, .5, .42); body.translate(0, .36, 0);
  const base = new THREE.BoxGeometry(.66, .1, .66); base.translate(0, .07, 0);
  const mat = atmos(new THREE.MeshStandardMaterial({ color: 0xffdca8, emissive: 0xff7a26, roughness: 1 }), {
    vpars: 'varying vec3 vL;', vert: 'vL = position;', fpars: 'varying vec3 vL;',
    light: `float fr = step(.185, max(min(abs(vL.x),abs(vL.z)), abs(vL.y-.36)-.045)); float hot = exp(-pow((vL.y-.24)*4.6,2.))*(1.-2.2*min(abs(vL.x),abs(vL.z)));
      outgoingLight *= mix(.35+1.5*hot, .1, fr); outgoingLight += totalEmissiveRadiance*vec3(.2,.55,.9)*hot*.6*(1.-fr);`,
  }); mat.userData.glow = 2.6; mats.float = mat;
  const A = new THREE.InstancedMesh(body, mat, N), Bm = new THREE.InstancedMesh(base, mats.wood, N);
  A.frustumCulled = Bm.frustumCulled = false; scene.add(A, Bm);
  const L = Array.from({ length: N }, () => ({ z: -110 + r() * 190, k: (r() - .5) * 1.5, p: r() * 6.28, v: .28 + r() * .12 })), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0);
  return (t, dt, show) => {
    A.visible = Bm.visible = show > .01; if (!A.visible) return;
    L.forEach((l, i) => {
      l.z += l.v * dt; if (l.z > 85) l.z = -110;
      const k = clamp(l.k + Math.sin(t * .1 + l.p) * .08, -.78, .78), x = riverX(l.z) + k * riverW(l.z), s = smooth(0, 1, show) * smooth(-110, -104, l.z) * smooth(85, 79, l.z) + .0001;
      M.compose(V(x, Math.sin(t * 1.2 + l.p) * .035, l.z), q.setFromAxisAngle(up, l.p + t * .06), V(s, s, s)); A.setMatrixAt(i, M); Bm.setMatrixAt(i, M);
    });
    A.instanceMatrix.needsUpdate = Bm.instanceMatrix.needsUpdate = true;
  };
}

export function buildCranes(scene) {
  const N = 9, g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, .9, -.13, 0, 0, .13, 0, 0, -.13, 0, 0, 0, 0, -1, .13, 0, 0, 0, .02, 1.7, -.04, 0, .8, .04, 0, .8,
    -.1, 0, .35, -.1, 0, -.3, -1.2, 0, .1, -1.2, 0, .1, -.1, 0, -.3, -2.2, 0, -.35, .1, 0, .35, 1.2, 0, .1, .1, 0, -.3, 1.2, 0, .1, 2.2, 0, -.35, .1, 0, -.3], 3));
  const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: U,
    vertexShader: `varying vec3 vWP; varying float vX; uniform float uTime; void main(){ vec3 p=position; float a=abs(p.x), ph=uTime*4.2+float(gl_InstanceID)*1.3;
      p.y+=sin(ph)*a*.42+sin(ph-.9)*max(a-1.2,0.)*.4; vX=a; vWP=(modelMatrix*instanceMatrix*vec4(p,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vWP,1.); }`,
    fragmentShader: `varying vec3 vWP; varying float vX; ${ATMOS} void main(){ vec3 c=mix(vec3(.95),vec3(.09,.09,.11),smoothstep(1.3,1.7,vX)); gl_FragColor=vec4(applyAtmos(c*(uAmb*1.2+uSunCol*.4),vWP),1.); }`,
  }), N);
  m.frustumCulled = false; scene.add(m);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  return t => {
    const u = t * .045;
    for (let i = 0; i < N; i++) {
      const row = Math.ceil(i / 2), sd = i % 2 ? 1 : -1, a = u - row * .036;
      const R = 74 + sd * row * 2.8, x = 4 + Math.cos(a) * R, z = -50 + Math.sin(a) * R * 1.15;
      M.compose(V(x, 47 + Math.sin(a * 2) * 5 + Math.sin(t * .8 + i) * .5, z), q.setFromEuler(e.set(0, -a, .15)), V(1, 1, 1)); m.setMatrixAt(i, M);
    }
    m.instanceMatrix.needsUpdate = true;
  };
}
