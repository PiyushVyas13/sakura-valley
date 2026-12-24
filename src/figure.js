import * as THREE from 'three';
import { atmos } from './core.js';
import { sculpt, cone, ell, box, smin, smax, strand, curve, mix, step, sat, len } from './sculpt.js';

export const TH = .42, SH = .4, ANKLE = .062, ARM = .25, FORE = .225, SPREAD = .75;
const HEAD = [0, 1.548, .012], C = h => new THREE.Color(h);
const INK = { indigo: 0x2c4a8c, deep: 0x1d2f63, white: 0xf6efe2, gold: 0xd9a441, goldD: 0xa9742a, red: 0xcf3a30, skin: 0xf6cda8, blush: 0xee9f86, pants: 0x565062, wrap: 0xe9dfca, tabi: 0xf3ece0, straw: 0xc9a262, hair: 0x2a1d1e, lining: 0xe58a86 };

function faceTexture() {
  const W = 768, H = 720, c = document.createElement('canvas'); c.width = W; c.height = H * 3; const g = c.getContext('2d');
  const X = x => W / 2 + x * 4518, Y = y => (.06 - y) * 4500;
  const taper = (pts, w, col) => { g.fillStyle = col; const L = curve(pts.map(([x, y]) => [x, y, 0]), 40); g.beginPath(); for (const s of [1, -1]) for (let i = 0; i <= 40; i++) { const k = s > 0 ? i : 40 - i, a = L[Math.max(0, k - 1)], b = L[Math.min(40, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = w(k / 40) * s; g.lineTo(L[k][0] - (b[1] - a[1]) / l * t, L[k][1] + (b[0] - a[0]) / l * t); } g.fill(); };
  for (let m = 0; m < 3; m++) {
    g.save(); g.translate(0, m * H); g.beginPath(); g.rect(0, 0, W, H); g.clip();
    for (const s of [-1, 1]) {
      const bx = X(s * .05), by = Y(-.043), b = g.createRadialGradient(bx, by, 2, bx, by, 92); b.addColorStop(0, 'rgba(240,110,95,.42)'); b.addColorStop(1, 'rgba(240,110,95,0)'); g.fillStyle = b; g.fillRect(bx - 95, by - 95, 190, 190);
      g.strokeStyle = 'rgba(205,85,75,.4)'; g.lineWidth = 4; g.lineCap = 'round'; for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(bx + i * 17 + 5, by - 8); g.lineTo(bx + i * 17 - 5, by + 8); g.stroke(); }
      const ex = X(s * .0385), ey = Y(-.008); g.save(); g.translate(ex, ey); g.scale(s * 1.16, 1.16);
      taper([[-50, -104], [0, -120], [66, -96]], t => 1.5 + 7.5 * Math.sin(Math.PI * Math.min(1, t * .8 + .12)), 'rgba(48,30,30,.92)');
      if (m === 0) {
        g.beginPath(); g.moveTo(-76, 6); g.bezierCurveTo(-60, -62, 34, -86, 78, -20); g.bezierCurveTo(76, 40, 40, 70, 0, 70); g.bezierCurveTo(-40, 70, -66, 44, -76, 6); g.closePath(); g.save(); g.clip();
        g.fillStyle = '#fffaf4'; g.fillRect(-90, -90, 190, 180); const sh = g.createLinearGradient(0, -76, 0, 0); sh.addColorStop(0, 'rgba(110,80,110,.65)'); sh.addColorStop(1, 'rgba(110,80,110,0)');
        const ir = g.createLinearGradient(0, -66, 0, 66); ir.addColorStop(0, '#2a120e'); ir.addColorStop(.45, '#6e3218'); ir.addColorStop(1, '#e09a48'); g.fillStyle = '#25100c'; g.beginPath(); g.ellipse(-2, 0, 51, 67, 0, 0, 7); g.fill(); g.fillStyle = ir; g.beginPath(); g.ellipse(-2, 1, 45, 61, 0, 0, 7); g.fill();
        g.fillStyle = '#190a08'; g.beginPath(); g.ellipse(-2, -4, 20, 30, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,205,130,.5)'; g.beginPath(); g.ellipse(-2, 38, 27, 14, 0, 0, 7); g.fill(); g.fillStyle = sh; g.fillRect(-90, -90, 190, 100);
        g.fillStyle = '#fff'; g.beginPath(); g.ellipse(-20 * s, -26, 15, 19, .3, 0, 7); g.fill(); g.beginPath(); g.arc(20 * s, 26, 7, 0, 7); g.fill(); g.restore();
        taper([[-80, 10], [-52, -46], [6, -72], [60, -46], [94, -12]], t => 2 + 11 * Math.sin(Math.PI * Math.min(1, .12 + t * .72)), '#231314'); taper([[62, -38], [84, -32], [104, -36]], t => 7 * (1 - t), '#231314');
        taper([[-38, 66], [8, 76], [52, 54]], t => 3.2 * Math.sin(Math.PI * t), 'rgba(90,45,40,.75)'); taper([[-46, -72], [6, -94], [62, -70]], t => 2.4 * Math.sin(Math.PI * t), 'rgba(140,75,60,.6)');
      } else { const u = m === 1 ? 26 : -26, y = m === 1 ? 14 : 24; taper([[-74, y - u * .4], [0, y + u], [82, y - u * .5]], t => 2 + 9 * Math.sin(Math.PI * Math.min(1, .15 + t * .75)), '#231314'); taper([[72, y - u * .4], [92, y - u * .4 + 4], [104, y - u * .4 - 2]], t => 6 * (1 - t), '#231314'); }
      g.restore();
    }
    const mx = X(0), my = Y(-.0655); taper(m === 2 ? [[mx - 34, my - 8], [mx, my + 13], [mx + 34, my - 8]] : [[mx - 25, my - 3], [mx, my + 5], [mx + 25, my - 3]], t => 1.2 + 3.6 * Math.sin(Math.PI * t), '#a8483f');
    g.fillStyle = 'rgba(225,115,100,.32)'; g.beginPath(); g.ellipse(mx, my + 19, 17, 6, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(200,105,80,.3)'; g.beginPath(); g.ellipse(mx, Y(-.041), 13, 5, 0, 0, 7); g.fill(); g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.repeat.set(1, 1 / 3); t.offset.set(0, 2 / 3); return t;
}

function coatTexture() {
  const c = document.createElement('canvas'); c.width = 1280; c.height = 512; const g = c.getContext('2d'), bg = g.createLinearGradient(0, 0, 0, 512); bg.addColorStop(0, '#2c4a8c'); bg.addColorStop(.55, '#35539a'); bg.addColorStop(1, '#6a5fa8'); g.fillStyle = bg; g.fillRect(0, 0, 1280, 512);
  g.lineWidth = 2.5; for (let r = 0; r < 6; r++) for (let i = -1; i < 34; i++) { const x = i * 64 + (r % 2) * 32, y = 512 - r * 17; for (const q of [30, 21, 12]) { g.strokeStyle = `rgba(214,222,255,${.5 - r * .075})`; g.beginPath(); g.arc(x, y, q, Math.PI, 0); g.stroke(); } }
  const petal = (x, y, R, a, col, mid) => { g.save(); g.translate(x, y); g.rotate(a); for (let k = 0; k < 5; k++) { g.rotate(1.2566); g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(R * .62, -R * .3, R * .5, -R, R * .13, -R); g.lineTo(0, -R * .84); g.lineTo(-R * .13, -R); g.bezierCurveTo(-R * .5, -R, -R * .62, -R * .3, 0, 0); g.fill(); } g.strokeStyle = mid; g.lineWidth = 1.6; for (let k = 0; k < 5; k++) { g.rotate(1.2566); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -R * .42); g.stroke(); } g.fillStyle = '#f0c25a'; g.beginPath(); g.arc(0, 0, R * .11, 0, 7); g.fill(); g.restore(); };
  let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 40; i++) { const y = 480 - r() ** 1.5 * 400, R = mix(16, 40, (y / 512) ** 2) * (.7 + r() * .6); petal((i * 197 + r() * 60) % 1280, y, R, r() * 6, ['#ffe9ef', '#f9c6d4', '#ffffff', '#f3a9be'][i % 4], '#d9688a'); }
  g.fillStyle = '#d9a441'; g.fillRect(0, 498, 1280, 5); g.fillStyle = '#f6efe2'; g.fillRect(0, 503, 1280, 9); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

export function buildFigure() {
  const list = [], bone = (p, x, y, z) => { const b = new THREE.Bone(); b.position.set(x, y, z); p?.add(b); list.push(b); return b; };
  const hips = bone(null, 0, .9, 0), spine = bone(hips, 0, .08, 0), chest = bone(spine, 0, .14, 0), neck = bone(chest, 0, .225, -.005), head = bone(neck, 0, .075, .01);
  const sd = Math.sin(SPREAD), cd = Math.cos(SPREAD);
  const arms = [-1, 1].map(s => { const a = bone(chest, s * .142, .172, 0), f = bone(a, 0, -ARM, 0), h = bone(f, 0, -FORE, 0); a.rotation.z = s * SPREAD; const S = [s * .142, 1.292, 0], E = [S[0] + s * sd * ARM, S[1] - cd * ARM, 0], W = [E[0] + s * sd * FORE, E[1] - cd * FORE, 0]; return { a, f, h, s, S, E, W }; });
  const legs = [-1, 1].map(s => { const t = bone(hips, s * .083, -.02, 0), k = bone(t, 0, -TH, 0), f = bone(k, 0, -SH, 0); return { t, k, f, s, g: 0 }; });
  const ix = b => list.indexOf(b), root = new THREE.Group(); root.add(hips); root.updateMatrixWorld(true); const skeleton = new THREE.Skeleton(list), meshes = [];

  const RIM = `vec3 vr = normalize(vWP-cameraPosition); float rim = pow(1.-abs(dot(normalize(vViewPosition),normal)),3.); outgoingLight += diffuseColor.rgb*(uAmb*.22 + (uSunCol*.55+uAmb*.35)*rim);`;
  const M = (o, x = {}) => atmos(new THREE.MeshStandardMaterial({ roughness: .85, vertexColors: true, ...o }), { ...x, light: (x.light || '') + RIM });
  const bindpos = { vpars: 'varying vec3 vB;', vert: 'vB = position;', fpars: 'varying vec3 vB;' };
  const mats = {
    skin: M({ roughness: .55 }, { light: 'outgoingLight += diffuseColor.rgb*vec3(.5,.2,.12)*(uAmb*.35+uSunCol*.1);' }),
    cloth: M({ side: THREE.DoubleSide }, { ...bindpos, diffuse: `float bl = smoothstep(1.7,2.6,diffuseColor.b/max(diffuseColor.r,.001)); vec2 q = vB.xy*58.; q.x += step(1.,mod(q.y,2.))*.5; float dt = smoothstep(.2,.12,length(fract(q)-.5)); float wv = .94+.06*sin(vB.x*2600.)*sin(vB.y*2600.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.30,.38,.72), dt*bl*.55)*wv;` }),
    hair: M({ roughness: .42 }, { ...bindpos, light: `float hb = exp(-pow((vB.y-1.606+.012*sin(atan(vB.x,vB.z)*17.))*62.,2.))*max(0.,dot(normal,normalize(vViewPosition))); outgoingLight += vec3(.2,.12,.11)*hb*(uAmb+uSunCol*.6);` }),
    plain: M({ vertexColors: false, side: THREE.DoubleSide, color: INK.red }),
    straw: M({ vertexColors: false, side: THREE.DoubleSide, color: 0xe2c07e, roughness: .9 }, { ...bindpos, diffuse: `float an = atan(vB.x,vB.z)/6.2832, rd = length(vB.xz); vec2 w = vec2(an*132., rd*92.); float ck = step(1., mod(floor(w.x)+floor(w.y),2.)); vec2 f = abs(fract(w)-.5); diffuseColor.rgb *= mix(.68,1.08, ck>.5 ? 1.-f.x*1.1 : 1.-f.y*1.1);` }),
    coat: M({ vertexColors: false, side: THREE.DoubleSide, map: coatTexture() }, { diffuse: `if(!gl_FrontFacing) diffuseColor.rgb = vec3(.62,.2,.2);` }),
    dark: M({ vertexColors: false, color: 0x1a1214, roughness: .4 }), wood: M({ vertexColors: false, color: 0x7a5136 }),
  };
  const skinned = (geo, mat) => { const o = new THREE.SkinnedMesh(geo, mat); o.bind(skeleton, new THREE.Matrix4()); o.frustumCulled = false; o.receiveShadow = true; o.layers.enable(2); root.add(o); meshes.push(o); return o; };
  const solid = (p, geo, mat, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.receiveShadow = true; o.layers.enable(2); p.add(o); meshes.push(o); return o; };

  const h = p => [p[0] - HEAD[0], p[1] - HEAD[1], p[2] - HEAD[2]], ab = p => [Math.abs(p[0]), p[1], p[2]];
  const headSdf = P => {
    const p = h(P), a = ab(p); let d = ell(p, [0, .02, -.012], [.093, .11, .105]);
    d = smin(d, ell(p, [0, -.046, .02], [.063, .066, .067]), .055); d = smin(d, cone(p, [-.01, -.097, .055], [.01, -.097, .055], .014, .014), .045); d = smin(d, ell(a, [.043, -.04, .05], [.032, .03, .032]), .035);
    d = smax(d, -ell(a, [.04, -.006, .116], [.027, .021, .017]), .022); d = smin(d, cone(p, [0, -.014, .091], [0, -.035, .1005], .003, .0055), .02); d = smin(d, ell(p, [0, -.068, .08], [.014, .007, .006]), .018);
    d = smin(d, smax(ell(a, [.095, -.018, -.004], [.013, .029, .019]), -ell(a, [.107, -.016, .003], [.008, .018, .011]), .006), .012);
    return smin(d, cone(P, [0, 1.46, -.004], [0, 1.29, -.012], .036, .044), .03);
  };
  const skinCol = P => { const p = h(P), a = ab(p), c = C(INK.skin), b = C(INK.blush); return c.lerp(b, .3 * step(.03, 0, Math.abs(a[0] - .1)) * step(.05, .0, Math.abs(p[1] + .018)) + .22 * step(.02, .0, len(a[0], p[1] + .036, p[2] - .108)) + .16 * step(-.1, -.14, p[1])); };
  skinned(sculpt({ min: [-.13, 1.27, -.13], max: [.13, 1.7, .15], res: .0062, sdf: headSdf, color: skinCol, bones: [[ix(head), [0, 1.44, 0], [0, 1.7, 0], 1.7], [ix(neck), [0, 1.36, 0], [0, 1.41, 0]], [ix(chest), [0, 1.2, 0], [0, 1.31, 0]]] }), mats.skin);

  const tex = faceTexture(), nu = 44, nv = 42, fp = [], fuv = [], fi = [], fn = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const x = mix(-.085, .085, i / nu), y = mix(-.1, .06, j / nv); let z = .16; for (let k = 0; k < 40; k++) { const d = headSdf([x, y + HEAD[1], z + HEAD[2]]); if (d < .0002) break; z -= d * .75; if (z < -.03) break; }
    const q = [x, y + HEAD[1], z + HEAD[2]], e = .004, g = [0, 1, 2].map(a => { const u = [...q], v = [...q]; u[a] += e; v[a] -= e; return headSdf(u) - headSdf(v); }), l = len(...g) || 1; fn.push(g[0] / l, g[1] / l, g[2] / l); fp.push(q[0] + g[0] / l * .0009, q[1] + g[1] / l * .0009, q[2] + g[2] / l * .0009); fuv.push(i / nu, j / nv);
    if (i < nu && j < nv) { const k = j * (nu + 1) + i; fi.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1); }
  }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setAttribute('normal', new THREE.Float32BufferAttribute(fn, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(fuv, 2)); fg.setIndex(fi);
  const n0 = fp.length / 3; fg.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from({ length: n0 * 4 }, (_, i) => (i % 4 ? 0 : ix(head))), 4)); fg.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n0 * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4));
  const face = skinned(fg, M({ vertexColors: false, map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: .45 })); face.layers.disable(2); face.renderOrder = 2;

  const locks = []; const lock = (pts, r0, r1) => locks.push([curve(pts, 6), r0, r1]);
  for (const [x, y, sw] of [[-.078, .012, -.01], [-.056, .03, -.004], [-.034, .036, .004], [-.012, .031, .006], [.012, .038, .004], [.036, .032, -.004], [.058, .024, -.008], [.079, .01, .006]]) lock([[x * .3, .128, .02], [x * .75, .1, .078], [x * .98, .062, .102 - x * x * 5], [x + sw, y, .108 - x * x * 7]], .021, .0035);
  for (const s of [-1, 1]) { lock([[s * .055, .1, .035], [s * .092, .04, .052], [s * .1, -.04, .05], [s * .088, -.112, .056]], .019, .003); lock([[s * .06, .1, .01], [s * .103, .03, .022], [s * .109, -.05, .018], [s * .098, -.128, .026]], .023, .004); }
  for (let i = 0; i < 13; i++) { const a = Math.PI * (.5 + (i + .5) / 13), x = Math.cos(a - Math.PI / 2 + Math.PI / 2), A = -1.75 + 3.5 * (i + .5) / 13, sx = Math.sin(A), cz = -Math.cos(A), dr = i % 2 ? .012 : 0; lock([[sx * .05, .11, cz * .05 - .015], [sx * .104, .035, cz * .11 - .012], [sx * .112, -.045, cz * .115 - .01], [sx * (.1 + dr), -.118 - dr, cz * (.1 + dr) - .006]], .026, .005); }
  const hairSdf = P => { const p = h(P); let d = ell(p, [0, .032, -.016], [.102, .108, .112]); d = smax(d, -ell(p, [0, -.035, .12], [.088, .098, .1]), .012); d = smin(d, ell(p, [0, -.045, -.05], [.078, .075, .056]), .03); for (const [c, a, b] of locks) d = smin(d, strand(p, c, a, b), .009); return d; };
  skinned(sculpt({ min: [-.145, 1.39, -.155], max: [.145, 1.71, .145], res: .0066, sdf: hairSdf, color: P => C(INK.hair).lerp(C(0x5a3a34), step(-.02, -.13, P[1] - HEAD[1]) * .7), bones: [[ix(head), [0, 1.44, 0], [0, 1.7, 0]]] }), mats.hair);

  const torso = p => { let d = smin(ell(p, [0, 1.18, -.002], [.136, .15, .094]), ell(p, [0, 1.02, 0], [.118, .13, .09]), .07); d = smin(d, ell(p, [0, .915, 0], [.138, .09, .106]), .06); d = smin(d, cone(p, [-.108, 1.29, -.006], [.108, 1.29, -.006], .047, .047), .07); return smin(d, cone(p, [0, 1.3, -.012], [0, 1.345, -.014], .066, .054), .03); };
  const edge = (y, s) => s * .057 - s * (1.35 - y) * .36, sleeve = (p, m) => {
    const x = p[0] - m.S[0], y = p[1] - m.S[1], s = m.s, along = x * s * sd - y * cd, side = x * cd + y * s * sd, L = ARM + FORE, t = along / L, open = step(.42, .96, t);
    const rz = mix(.052, .104, open) + .006 * Math.sin(along * 95) * step(.2, .5, t) * (1 - open), rx = mix(.05, .06, open), cz = -.03 * open, q = len(side / rx, (p[2] - cz) / rz, 0), body = (q - 1) * Math.min(rx, rz) * .92, cut = along - L * .93 - (p[2] - cz) * -.32, inner = (len(side / (rx - .0175), (p[2] - cz) / (rz - .0175), 0) - 1) * (rx - .0175) * .9;
    let d = smax(smax(body, cut, .008), -along - .03, .03); return smax(d, -Math.max(inner, -(along - L * .76)), .005);
  };
  const slash = p => p[0] * .74 + (p[1] - 1.17) * .67;
  const obi = p => smax(torso(p) - .0135 - .0025 * step(.011, .006, Math.abs(p[1] - 1.032)), Math.abs(p[1] - 1.032) - .05, .012);
  const bow = p => { const a = ab(p); let d = box([a[0] * .94 + p[1] * 0, p[1] - a[0] * .22, p[2]], [.058, 1.032, -.128], [.052, .034, .017], .014); d = smax(d, -box([a[0], p[1] - a[0] * .22, p[2]], [.066, 1.032, -.128], [.034, .06, .005], .004), .004); d = smin(d, box(p, [0, 1.036, -.13], [.021, .029, .026], .012), .008); return Math.min(d, box([a[0] - (1.03 - p[1]) * .28, p[1], p[2] + (1.03 - p[1]) * .12], [.02, .96, -.122], [.02, .062, .006], .005)); };
  const clothSdf = p => {
    let d = torso(p); if (p[2] > 0) { const L = Math.abs(p[0] - edge(p[1], 1)), R = p[0] < edge(p[1], 1) ? Math.abs(p[0] - edge(p[1], -1)) : 1; if (p[1] > 1.07) d -= .003 * step(.02, .01, Math.min(L, R)); }
    d += .0022 * Math.sin(p[0] * 60 + p[1] * 38) * step(1.24, 1.12, p[1]) * step(1.0, 1.1, p[1]); for (const m of arms) if (p[0] * m.s > .06) d = smin(d, sleeve(p, m), .035); return Math.min(d, obi(p), bow(p));
  };
  const clothCol = (p, g) => {
    if (obi(p) < .002) { return INK.gold; }
    if (bow(p) < .002) return INK.gold;
    for (const m of arms) if (p[0] * m.s > .17) { const x = p[0] - m.S[0], y = p[1] - m.S[1], al = (x * m.s * sd - y * cd) / (ARM + FORE), si = x * cd + y * m.s * sd, op = step(.42, .96, al); if (al > .5 && si * (g[0] * cd + g[1] * m.s * sd) / .0027 + (p[2] + .03 * op) * g[2] / .0108 < 0) return INK.lining; const cu = al * (ARM + FORE) - (ARM + FORE) * .93 + (p[2] + .03 * op) * .32; return cu > -.013 ? INK.white : cu > -.021 ? INK.gold : C(INK.indigo).lerp(C(0x6a5fa8), step(.55, .95, al) * .8); }
    if (p[2] > 0 && p[1] > 1.07) { const l = p[0] - edge(p[1], 1), r = p[0] - edge(p[1], -1); if (l < 0 && r > 0) return INK.skin; }
    return INK.indigo;
  };
  skinned(sculpt({ min: [-.56, .87, -.18], max: [.56, 1.375, .16], res: .0082, sdf: clothSdf, color: clothCol, bones: [[ix(hips), [0, .86, 0], [0, .95, 0]], [ix(spine), [0, 1.0, 0], [0, 1.08, 0]], [ix(chest), [0, 1.14, 0], [0, 1.3, 0], 1.35], ...arms.flatMap(m => [[ix(m.a), [m.S[0] + m.s * .02, m.S[1] - .02, 0], m.E], [ix(m.f), m.E, m.W]])] }), mats.cloth);

  for (const m of arms) {
    const loc = p => { const x = p[0] - m.W[0], y = p[1] - m.W[1]; return [(x * cd + y * m.s * sd) * -m.s, x * m.s * sd - y * cd, p[2]]; };
    const F = [-.0225, -.0075, .0075, .022].map((z, i) => curve([[.0, .066, z], [.004, .094 + (i === 1 || i === 2 ? .006 : 0), z * 1.04], [.017, .118 + (i === 1 || i === 2 ? .008 : 0), z * .98], [.034, .124, z * .92]], 4)), T = curve([[.004, .022, .022], [.012, .048, .042], [.026, .076, .042]], 4);
    const sdf = p => { const q = loc(p); let d = smin(cone(q, [0, -.09, 0], [0, .005, 0], .027, .02), ell(q, [.001, .042, 0], [.0145, .044, .0325]), .022); F.forEach(f => { d = smin(d, strand(q, f, .0094, .0066), .005); }); return smin(d, strand(q, T, .0125, .0078), .012); };
    const lo = [0, 1, 2].map(i => Math.min(m.W[i] - .08, m.W[i] + (i === 0 ? m.s * .13 : i === 1 ? -.13 : -.06))), hi = [0, 1, 2].map(i => Math.max(m.W[i] + .08, m.W[i] + (i === 0 ? m.s * .13 : i === 1 ? .08 : .07)));
    skinned(sculpt({ min: lo, max: hi, res: .0042, sdf, color: p => C(INK.skin).lerp(C(INK.blush), .35 * step(.1, .125, loc(p)[1])), bones: [[ix(m.h), m.W, [m.W[0] + m.s * sd * .1, m.W[1] - cd * .1, 0], 1.4], [ix(m.f), m.E, m.W]] }), mats.skin);
  }

  const legSdf = P => {
    const p = [Math.abs(P[0]) - .083, P[1], P[2]]; let d = smin(cone(p, [0, .88, 0], [0, .47, .004], .066, .069), cone(p, [0, .47, .004], [0, .33, -.004], .07, .061), .03); d += .003 * Math.sin(p[1] * 105 + p[0] * 45) * step(.42, .34, p[1]);
    d = smax(d, .315 - p[1], .02); const w = cone(p, [0, .4, -.006], [0, .1, -.004], .05, .031) - .0011 * Math.abs(Math.sin((p[1] + p[0] * .35) * 125)); d = smin(d, w, .008);
    let f = smin(cone(p, [0, .072, -.004], [0, .05, .03], .033, .031), cone(p, [0, .04, .04], [.002, .035, .105], .031, .022), .03); f = smin(f, ell(p, [0, .042, -.022], [.03, .034, .032]), .02); f = smax(f, .016 - p[1], .006); f = smax(f, -box(p, [-.012, .05, .125], [.0022, .05, .024], .001), .003);
    const strap = Math.min(Math.abs(f + 0) < .02 ? Math.max(f - .0035, Math.abs(p[2] - .052 - Math.abs(p[0]) * .75) - .0065) : 1, Math.max(f - .0035, Math.abs(p[1] - .075) - .006));
    const so = box(p, [.001, .009, .036], [.044 - .012 * step(.05, .13, p[2]) - .006 * step(-.02, -.06, p[2]), .0095, .1], .008); d = smin(d, f, .012); d = Math.min(d, so, strap); return smin(d, ell(P, [0, .9, 0], [.12, .07, .09]), .03);
  };
  const legCol = P => { const p = [Math.abs(P[0]) - .083, P[1], P[2]]; if (p[1] < .0195) return INK.straw; if (p[1] < .1) { if (Math.abs(p[1] - .075) < .0068 || (p[1] > .028 && Math.abs(p[2] - .052 - Math.abs(p[0]) * .75) < .0068)) return INK.red; return INK.tabi; } if (p[1] < .322) return Math.abs(p[1] - .3) < .007 ? INK.red : INK.wrap; return C(INK.pants).multiplyScalar(.85 + .15 * step(.32, .5, p[1])); };
  skinned(sculpt({ min: [-.2, -.012, -.13], max: [.2, .99, .165], res: .0084, sdf: legSdf, color: legCol, bones: [[ix(hips), [0, .92, 0], [0, 1, 0]], ...legs.flatMap(l => [[ix(l.t), [l.s * .083, .86, 0], [l.s * .083, .47, 0]], [ix(l.k), [l.s * .083, .45, 0], [l.s * .083, .09, 0]], [ix(l.f), [l.s * .083, .035, -.02], [l.s * .083, .03, .1]]])] }), mats.cloth);

  const wrapSdf = p => { const f = (yy, R, r, tx, tz, ph) => { const y = p[1] - yy - p[0] * tx - p[2] * tz, q = len(p[0], (p[2] + .004) * .96, 0), a = Math.atan2(p[0], p[2]); return len((q - R) * .95, y, 0) - r - .0035 * Math.sin(a * 5 + ph + y * 160); }; let d = smin(f(1.372, .066, .023, .1, -.2, 0), f(1.348, .076, .024, -.14, -.12, 2), .009); return smin(d, ell(p, [.03, 1.352, -.092], [.026, .024, .02]), .01); };
  skinned(sculpt({ min: [-.125, 1.29, -.135], max: [.125, 1.43, .125], res: .0066, sdf: wrapSdf, color: p => C(INK.red).multiplyScalar(.82 + .25 * sat((p[1] - 1.32) * 14)), bones: [[ix(neck), [0, 1.35, 0], [0, 1.41, 0]], [ix(chest), [0, 1.2, 0], [0, 1.33, 0]]] }), mats.cloth);

  const strip = (path, half, lift, mat, sdf = torso, across = 6) => {
    const P = [], Uv = [], Ix = [], Si = [], Sw = [], n = path.length, e = .003, grad = q => { const g = [0, 1, 2].map(a => { const u = [...q], v = [...q]; u[a] += e; v[a] -= e; return sdf(u) - sdf(v); }), l = len(...g) || 1; return g.map(t => t / l); };
    const seat = q => { for (let k = 0; k < 14; k++) { const g = grad(q), d = sdf(q); q = q.map((t, a) => t - g[a] * d * .9); } return q; }, base = path.map(p => seat([...p])); let run = 0;
    base.forEach((q, i) => {
      const a = base[Math.max(0, i - 1)], b = base[Math.min(n - 1, i + 1)], T = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), N = new THREE.Vector3(...grad(q)), S = T.clone().cross(N).normalize(); if (i) run += len(q[0] - base[i - 1][0], q[1] - base[i - 1][1], q[2] - base[i - 1][2]);
      for (let j = 0; j <= across; j++) { const w = j / across * 2 - 1, r = seat([q[0] + S.x * w * half, q[1] + S.y * w * half, q[2] + S.z * w * half]), g = grad(r), o = lift * (1 - .75 * w ** 6) ; P.push(r[0] + g[0] * o, r[1] + g[1] * o, r[2] + g[2] * o); Uv.push(run, w); const c = sat((r[1] - 1.04) / .1); Si.push(ix(chest), ix(spine), 0, 0); Sw.push(c, 1 - c, 0, 0); if (i && j) { const k = i * (across + 1) + j; Ix.push(k - across - 2, k - across - 1, k - 1, k - across - 1, k, k - 1); } }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(Uv, 2)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Sw, 4)); g.setIndex(Ix); g.computeVertexNormals(); return skinned(g, mat);
  };
  const fabric = (hex, diffuse) => M({ vertexColors: false, color: hex, side: THREE.DoubleSide }, { vpars: 'varying vec2 vS;', vert: 'vS = uv;', fpars: 'varying vec2 vS;', diffuse });
  const collar = (s, o, y1) => [[s * .045, 1.352, -.06], [s * .062, 1.352, -.02], ...Array.from({ length: 16 }, (_, i) => { const y = mix(1.345, y1, i / 15); return [edge(y, s) + s * o, y, .1]; })];
  const white = fabric(INK.white, ''), deep = fabric(INK.deep, 'diffuseColor.rgb *= .9+.1*sin(vS.x*900.);');
  strip(collar(-1, -.012, 1.12), .0095, .0065, white); strip(collar(-1, .006, 1.12), .0135, .0085, deep); strip(collar(1, -.012, 1.085), .0095, .0105, white); strip(collar(1, .006, 1.085), .0135, .0125, deep);
  const ring = (y, half, lift, mat) => strip(Array.from({ length: 49 }, (_, i) => { const a = i / 48 * 6.2832; return [Math.sin(a) * .13, y, Math.cos(a) * .1]; }), half, lift, mat, torso, 4);
  ring(1.032, .0075, .0205, fabric(INK.red, 'float tw = .5+.5*sin(vS.x*700.+vS.y*2.2); diffuseColor.rgb *= .7+.4*tw;')); ring(1.0725, .0035, .0165, fabric(0xf3dca0, '')); ring(.9915, .0035, .0165, fabric(0xf3dca0, ''));
  const hop = Array.from({ length: 65 }, (_, i) => { const a = i / 64 * 6.2832, x = Math.sin(a) * .15; return [x, 1.17 - x * .74 / .67 * .98, Math.cos(a) * .12]; });
  const GREEN = 'vec2 q = vec2(vS.x*46., vS.y*1.15); q.x += .5*step(1.,mod(q.y+2.,2.)); vec2 f = fract(q)-.5; float a = atan(f.x,f.y), r = length(f); float pt = smoothstep(.03,-.03, r-.3*(.72+.28*cos(a*5.))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86,.93,.86), pt*.9); diffuseColor.rgb *= 1.-.25*smoothstep(.8,1.,abs(vS.y));';
  strip(hop, .023, .0175, fabric(0x3f8f7c, GREEN), p => Math.min(torso(p), obi(p) + .004));
  const bundle = p => { const q = [p[0] * .8 + (p[1] - 1.2) * .6, -p[0] * .6 + (p[1] - 1.2) * .8, p[2] + .158]; let d = ell(q, [0, 0, 0], [.088, .132, .078]) - .0035 * Math.sin(q[1] * 85 + q[0] * 25) * step(.05, .12, Math.abs(q[1])); d = smin(d, ell(q, [0, .125, .012], [.022, .036, .022]), .025); return smin(d, ell(q, [0, -.125, .012], [.022, .036, .022]), .025); };
  skinned(sculpt({ min: [-.21, 1.02, -.26], max: [.21, 1.39, -.04], res: .0074, sdf: bundle, color: () => 0x3f8f7c, bones: [[ix(chest), [0, 1.14, 0], [0, 1.3, 0], 1.6], [ix(spine), [0, 1, 0], [0, 1.06, 0]]] }), M({}, { ...bindpos, diffuse: 'vec2 q = vec2(vB.x*.8+vB.y*.6, vB.y*.8-vB.x*.6)*27.; q.x += .5*step(1.,mod(q.y,2.)); vec2 f = fract(q)-.5; float a = atan(f.x,f.y), r = length(f); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86,.93,.86), smoothstep(.03,-.03,r-.32*(.72+.28*cos(a*5.)))*.9);' }));

  const hat = new THREE.Group(); hat.position.set(0, HEAD[1] - 1.42 + .083, -.014); hat.rotation.x = -.13; head.add(hat);
  const R = .278, prof = r => .158 * (1 - (r / R) ** 1.12) - .026 * (r / R) ** 3, pts = Array.from({ length: 15 }, (_, i) => new THREE.Vector2(Math.max(.0001, R * i / 14), prof(R * i / 14))); solid(hat, new THREE.LatheGeometry(pts, 48), mats.straw); solid(hat, new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p.x * .985, p.y - .007)), 48), mats.straw);
  for (const [r, w] of [[R, .006], [.185, .0028], [.095, .0028]]) { const t = new THREE.TorusGeometry(r, w, 6, 56); t.rotateX(Math.PI / 2); solid(hat, t, mats.wood, 0, prof(r) + .001, 0); }
  const knob = new THREE.SphereGeometry(.013, 12, 8); knob.scale(1, .7, 1); solid(hat, knob, mats.wood, 0, .16, 0);
  const cord = new THREE.CatmullRomCurve3([[-.094, .06, .0], [-.104, -.02, .036], [-.075, -.088, .055], [0, -.128, .058], [.075, -.088, .055], [.104, -.02, .036], [.094, .06, .0]].map(p => new THREE.Vector3(p[0], p[1] + HEAD[1] - 1.42, p[2] + .007))); solid(head, new THREE.TubeGeometry(cord, 48, .0034, 6), mats.plain);

  const cu = 84, cv = 11, cp = new Float32Array((cu + 1) * (cv + 1) * 3), cuv = [], ci = [];
  for (let j = 0; j <= cv; j++) for (let i = 0; i <= cu; i++) { cuv.push(i / cu * 1.12, 1 - j / cv); if (i < cu && j < cv) { const k = j * (cu + 1) + i; ci.push(k, k + cu + 1, k + 1, k + 1, k + cu + 1, k + cu + 2); } }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(cp, 3)); cg.setAttribute('uv', new THREE.Float32BufferAttribute(cuv, 2)); cg.setIndex(ci); const coat = solid(hips, cg, mats.coat); coat.frustumCulled = false;
  const rad = new Float32Array(cu + 1), tmpR = new Float32Array(cu + 1);
  const drape = (t, sway, run) => {
    for (let j = 0; j <= cv; j++) {
      const v = j / cv, y = mix(.09, -.41, v), rx = mix(.141, .224, v ** .85), rz = mix(.112, .202, v ** .85);
      const L = legs.map(l => { const f = -l.t.rotation.x, k = sat((-.02 - y) / Math.max(.1, TH * Math.cos(f))); return [l.s * .083, Math.sin(f) * TH * k, mix(.058, .095, sat(v * 2))]; });
      for (let i = 0; i <= cu; i++) { const a = i / cu * 6.2832 * 1.12 - .32, s = Math.sin(a), c = Math.cos(a); let r = 1 / Math.sqrt((s / rx) ** 2 + (c / rz) ** 2); for (const [lx, lz, lr] of L) { const al = lx * s + lz * c, cr = lx * c - lz * s; if (Math.abs(cr) < lr && al > 0) r = Math.max(r, al + Math.sqrt(lr * lr - cr * cr)); } rad[i] = r; }
      for (let q = 0; q < 3; q++) { tmpR.set(rad); for (let i = 1; i < cu; i++) rad[i] = Math.max(tmpR[i] * .96, (tmpR[i - 1] + tmpR[i] * 2 + tmpR[i + 1]) / 4); }
      for (let i = 0; i <= cu; i++) {
        const a = i / cu * 6.2832 * 1.12 - .32, w = v * v, r = rad[i] + (i / cu > .86 ? .009 : 0) + w * (.0085 * Math.sin(a * 11 + .6) + .005 * Math.sin(a * 5 + t * 1.7) + .006 * run * Math.sin(a * 3 - t * 9)), k = (j * (cu + 1) + i) * 3;
        cp[k] = Math.sin(a) * r + sway.x * w; cp[k + 1] = y + w * (.012 * Math.sin(a * 11 + .6) + Math.min(.12, Math.hypot(sway.x, sway.z)) * .35); cp[k + 2] = Math.cos(a) * r + sway.z * w;
      }
    }
    cg.attributes.position.needsUpdate = true; cg.computeVertexNormals();
  };
  return { root, hips, spine, chest, neck, head, arms, legs, hat, meshes, mats, solid, drape, skeleton, expression: i => { tex.offset.y = (2 - i) / 3; } };
}
