import * as THREE from 'three';
import { atmos, U, lerp, clamp } from './core.js';
import { groundAt, pushOut, canStand } from './ground.js';
import { ripple } from './koi.js';
import { buildFigure, TH, SH, ANKLE } from './figure.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function createTraveler(scene, { sound, koi, puff }) {
  const M = o => atmos(new THREE.MeshStandardMaterial({ roughness: .85, side: THREE.DoubleSide, ...o }));
  const F = buildFigure(), { root, hips, spine, chest, neck, head, arms, legs, meshes, solid: put } = F, m = { red: F.mats.plain, wood: F.mats.wood, dark: F.mats.dark, glow: M({ color: 0xffe0ac, emissive: 0xff8a30, emissiveIntensity: 0 }) };
  const stage = new THREE.Group(); root.visible = false; stage.add(root);
  const node = (p, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; }, lathe = (pts, seg = 22) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), seg);

  const pole = node(arms[1].h, -.02, -.08, .004), stick = new THREE.CylinderGeometry(.011, .015, .72, 7); stick.translate(0, .24, 0); put(pole, stick, m.wood);
  const lamp = new THREE.Group(); stage.add(lamp); lamp.visible = false;
  const cord = new THREE.CylinderGeometry(.004, .004, .16, 4); cord.translate(0, -.08, 0); put(lamp, cord, m.dark);
  const shell = lathe([[.045, -.32], [.085, -.3], [.108, -.24], [.085, -.18], [.045, -.16]], 18); put(lamp, shell, m.glow); for (const y of [-.325, -.155]) put(lamp, new THREE.CylinderGeometry(.05, .05, .016, 14), m.dark, 0, y, 0);
  const light = new THREE.PointLight(0xff9a48, 0, 16, 1.5); scene.add(light); const swing = { x: 0, z: 0, vx: 0, vz: 0, px: 0, pz: 0 };

  const tails = [-1, 1].map(s => {
    const n = 13, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 6), idx = []; for (let i = 0; i < n - 1; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); g.setIndex(idx);
    const o = put(stage, g, m.red); o.frustumCulled = false; o.visible = false; return { s, n, o, pts: Array.from({ length: n }, () => V(0, 0, 0)), old: Array.from({ length: n }, () => V(0, 0, 0)), L: s < 0 ? .05 : .037 };
  });

  const S = { pos: V(-20.5, 0, -28.2), yaw: Math.PI / 2, v: 0, vy: 0, air: false, phase: 0, run: 0, idle: 0, land: 0, turn: 0, kind: 'grass', active: false };
  const K = 1.06, sway = V(0, 0, 0), swayV = V(0, 0, 0); let hipY = .9, blink = 2, vOld = 0, lean = 0, gest = 0, nextGest = 5; S.air0 = 0;
  S.pos.y = groundAt(S.pos.x, S.pos.z, 5).y; root.scale.setScalar(K);
  const tmp = V(0, 0, 0), a1 = V(0, 0, 0), a2 = V(0, 0, 0), inv = new THREE.Matrix4(); let lastStep = 0;

  const footfall = (hard = 1) => {
    if (S.kind === 'water') { ripple(S.pos.x, S.pos.z, .55 * hard); koi.scare(S.pos.x, S.pos.z); }
    sound.step(S.kind, hard);
  };

  function move(dt, input, camYaw) {
    const mag = Math.min(1, Math.hypot(input.x, input.z)), wade = clamp(-S.pos.y / .6), top = (input.run ? 6 : 2.3) * (1 - wade * .5);
    S.v = lerp(S.v, mag * top, 1 - Math.exp(-dt * (mag ? 7 : 10))); if (S.v < .02) S.v = 0;
    let dy = 0;
    if (mag > .05) { const want = camYaw + Math.atan2(input.x, input.z); dy = Math.atan2(Math.sin(want - S.yaw), Math.cos(want - S.yaw)); const k = dy * (1 - Math.exp(-dt * 10)); S.yaw += k; S.turn = lerp(S.turn, clamp(dy, -1, 1), 1 - Math.exp(-dt * 8)); } else S.turn *= Math.exp(-dt * 8);
    const p = S.pos, from = p.clone(), sx = Math.sin(S.yaw) * S.v * dt, sz = Math.cos(S.yaw) * S.v * dt;
    for (const [x, z] of [[sx, sz], [sx, 0], [0, sz]]) {
      tmp.set(p.x + x, p.y, p.z + z); pushOut(tmp, .32);
      if (Math.abs(tmp.x - 8) < 215 && tmp.z < 128 && tmp.z > -240 && canStand(tmp.x, tmp.z, p.y, S.air ? null : from)) { p.x = tmp.x; p.z = tmp.z; break; }
    }
    const real = Math.hypot(p.x - from.x, p.z - from.z) / Math.max(dt, 1e-4); if (real < S.v * .5) S.v = lerp(S.v, real, .3);
    const g = groundAt(p.x, p.z, p.y); S.kind = g.kind;
    if (input.jump && !S.air) { S.vy = 5; S.air = true; sound.step('jump', .6); }
    if (S.air || p.y - g.y > .4) { S.air = true; S.vy -= 13 * dt; p.y += S.vy * dt; if (p.y <= g.y && S.vy <= 0) { p.y = g.y; S.air = false; S.land = Math.min(1, -S.vy / 6); S.vy = 0; footfall(1.4); puff(.35); } }
    else { p.y = lerp(p.y, g.y, 1 - Math.exp(-dt * 16)); S.vy = 0; }
  }

  const turnTo = (o, x, y, z, k) => { o.x = lerp(o.x, x, k); o.y = lerp(o.y, y, k); o.z = lerp(o.z, z, k); };
  function pose(dt, t) {
    const sp = S.v, ease = r => 1 - Math.exp(-dt * r), run = S.run = lerp(S.run, clamp((sp - 2.5) / 2.6), ease(8)), go = clamp(sp / 1.2), night = clamp((U.uGlow.value - .5) * 3), cyc = lerp(1.5, 2.9, run) * lerp(.62, 1, clamp(sp / 2.2)), st = lerp(.62, .4, run);
    S.phase += sp * dt / cyc; S.land *= Math.exp(-dt * 6); S.idle = lerp(S.idle, sp < .1 && !S.air ? 1 : 0, ease(3)); S.air0 = lerp(S.air0, S.air ? 1 : 0, ease(14));
    const L = cyc * st / K, sy = Math.sin(S.yaw), cy = Math.cos(S.yaw), aim = []; let top = .905;
    legs.forEach((l, i) => {
      const u = (S.phase + i * .5) % 1; let z, lift = 0, pitch;
      if (u < st) { const k = u / st; z = L * (.5 - k); pitch = k < .18 ? -.34 * (1 - k / .18) : k > .6 ? ((k - .6) / .4) ** 1.5 * .8 : 0; }
      else { const k = (u - st) / (1 - st), e = k * k * (3 - 2 * k); z = L * (e - .5); lift = Math.sin(Math.PI * k) ** 1.2 * lerp(.075, .27, run) * (1 + (1 - k) * .5); pitch = lerp(.8, -.34, e); }
      z = z * go + (i ? .035 : -.025) * S.idle; lift *= go; pitch *= go; const x = l.s * lerp(.083, .058, go) + (i ? .02 : -.012) * S.idle;
      const wx = S.pos.x + (x * cy + z * sy) * K, wz = S.pos.z + (-x * sy + z * cy) * K, gy = S.air ? 0 : clamp((groundAt(wx, wz, S.pos.y + .25).y - S.pos.y) / K, -.32, .36); l.g = lerp(l.g, gy, ease(20));
      let y = ANKLE + l.g + lift + Math.max(0, Math.sin(pitch)) * .1; z += Math.max(0, pitch) * .03;
      y = lerp(y, i ? .34 : .13, S.air0); z = lerp(z, i ? .2 : -.2, S.air0); pitch = lerp(pitch, i ? .1 : .7, S.air0);
      if (lift < .03) top = Math.min(top, y + .02 + Math.sqrt(Math.max(.2, .806 ** 2 - z * z))); aim.push([x, y, z, pitch]);
    });
    const bob = run * go * .035 * Math.cos(S.phase * 12.566 + 1), breathe = Math.sin(t * 1.65); hipY = lerp(hipY, top + bob - S.land * .17, ease(26));
    const s2 = Math.cos(S.phase * 6.2832) * go, shift = Math.sin(t * .42) * .012 * S.idle;
    hips.position.set(shift + Math.sin(S.phase * 6.2832) * .014 * go, hipY, 0); hips.rotation.set(0, s2 * lerp(.1, .2, run), Math.sin(S.phase * 6.2832) * .035 * go - shift * 1.5);
    legs.forEach((l, i) => {
      const [x, y, z, pitch] = aim[i], dy = y - (hipY - .02), dz = z, D = clamp(Math.hypot(dy, dz), .25, TH + SH - .003), kn = Math.PI - Math.acos(clamp((TH * TH + SH * SH - D * D) / (2 * TH * SH), -1, 1)), al = Math.acos(clamp((TH * TH + D * D - SH * SH) / (2 * TH * D), -1, 1)), th = Math.atan2(dz, -dy) + al;
      l.t.rotation.set(-th, -hips.rotation.y * .8, Math.atan2(x - l.s * .083 - hips.position.x, -dy)); l.k.rotation.x = kn; l.f.rotation.x = pitch + th - kn;
    });
    const step = Math.floor(S.phase * 2); if (step !== lastStep) { if (!S.air && sp > .4) footfall(.7 + run * .5); lastStep = step; }
    lean = lerp(lean, clamp((sp - vOld) / Math.max(dt, .001) * .02, -.16, .16), ease(6)); vOld = sp;
    spine.rotation.set(.015 + go * .035 + run * .15 + lean + S.land * .35, -s2 * lerp(.1, .2, run), -S.turn * .1 * (go + run) - hips.rotation.z * .8); chest.rotation.set(run * .07 - .02 + breathe * .009 * (1 - run), -s2 * lerp(.09, .17, run), 0); chest.scale.set(1, 1, 1 + breathe * .01);

    if (S.force) { gest = 1; nextGest = t + 3.4; S.force = false; }
    if (S.idle > .9 && t > nextGest) { gest = gest ? 0 : 1; nextGest = t + (gest ? 3.4 : 9 + Math.random() * 7); } if (S.idle < .6) { gest = 0; nextGest = Math.max(nextGest, t + 5); } S.gest = lerp(S.gest || 0, gest, ease(4.5));
    const G = S.gest * S.gest * (3 - 2 * S.gest), look = S.idle * (Math.sin(t * .31) * .42 + Math.sin(t * .83) * .14) * (1 - G * .7);
    neck.rotation.set(-run * .12 + breathe * .008, s2 * .1 + S.turn * .3 + look * .5, 0); head.rotation.set(-run * .1 - G * .12 + Math.sin(t * .47) * .035 * S.idle - S.air0 * .1, s2 * .07 + S.turn * .15 + look * .5, Math.sin(t * .38) * .035 * S.idle);
    arms.forEach((r, i) => {
      const s = r.s, w = Math.cos((S.phase + i * .5) * 6.2832) * go * lerp(.42, .72, run), hold = i ? night : 0, g = i ? 0 : G, A = r.a.rotation, E = r.f.rotation, H = r.h.rotation;
      A.set(w * (w > 0 ? 1 : .8) + run * .12 - .02, s * -.1 * go, s * (.17 + breathe * .008 + run * .06)); E.set(-lerp(.2, 1.45, run) - Math.max(0, -w) * .5 - .05 * S.idle, 0, s * -.1 - s * run * .22); H.set(-.08, 0, s * -.06);
      if (S.air0 > .01) { turnTo(A, i ? -.5 : .35, 0, s * .95, S.air0); turnTo(E, -.55, 0, 0, S.air0); }
      if (hold) { turnTo(A, -.5 + w * .12, 0, s * .42, hold); turnTo(E, -.95 + breathe * .01, 0, 0, hold); turnTo(H, .1, 0, 0, hold); }
      if (g > .001) { turnTo(A, -1.72, s * .1, s * .72, g); turnTo(E, -1.62, 0, s * -.35, g); turnTo(H, .1, 0, s * .1 + Math.sin(t * 9) * .34, g); E.z += Math.sin(t * 9) * .2 * g; }
    });
    if (t > blink) { S.shut = t + .11; blink = t + 1.8 + Math.random() * 3.4; } F.expression(S.shut > t ? 1 : (G > .7 || S.air) ? 2 : 0);
    pole.visible = lamp.visible = night > .02; pole.rotation.set(1.55, 0, -.36); pole.scale.setScalar(Math.max(.01, night));

    const lx = -S.turn * sp * .012, lz = -sp * .012 - lean * .25; swayV.x += ((lx + Math.sin(t * 1.3) * .004 + U.uGust.value * .02 - sway.x) * 60 - swayV.x * 7) * dt; swayV.z += ((lz - sway.z) * 60 - swayV.z * 7) * dt; sway.addScaledVector(swayV, dt); F.drape(t, sway, run);
    root.position.copy(S.pos); root.rotation.y = S.yaw; root.updateMatrixWorld(true);

    if (lamp.visible) {
      pole.localToWorld(tmp.set(0, .59, 0)); const ax = (tmp.x - swing.px) / dt, az = (tmp.z - swing.pz) / dt; swing.px = tmp.x; swing.pz = tmp.z;
      swing.vx += (-swing.x * 34 - swing.vx * 2.4 - clamp(ax - (swing.lx || 0), -3, 3) * 5) * dt; swing.vz += (-swing.z * 34 - swing.vz * 2.4 - clamp(az - (swing.lz || 0), -3, 3) * 5) * dt; swing.lx = ax; swing.lz = az;
      swing.x = clamp(swing.x + swing.vx * dt, -.7, .7); swing.z = clamp(swing.z + swing.vz * dt, -.7, .7);
      lamp.position.copy(tmp); lamp.rotation.set(-swing.z, 0, swing.x); lamp.scale.setScalar(1.15 * night); light.position.set(tmp.x + Math.sin(S.yaw + .5) * .55, tmp.y - .3, tmp.z + Math.cos(S.yaw + .5) * .55);
    }
    const fl = .94 + .06 * Math.sin(t * 9) * Math.sin(t * 5.3); light.intensity = night * 6.5 * fl; m.glow.emissiveIntensity = night * 2.3 * fl;

    const wx = .9 + U.uGust.value * 9, h = Math.min(dt, .033); neck.localToWorld(a2.set(.03, .008, -.105)); const back = a1.set(-Math.sin(S.yaw), 0, -Math.cos(S.yaw)), side = V(Math.cos(S.yaw), 0, -Math.sin(S.yaw)); chest.localToWorld(tmp.set(0, 0, 0));
    for (const c of tails) {
      const start = V(a2.x + side.x * .016 * c.s, a2.y, a2.z + side.z * .016 * c.s);
      if (c.pts[0].distanceTo(start) > 2) c.pts.forEach((q, i) => { q.copy(start).addScaledVector(back, i * .03); q.y -= i * .04; c.old[i].copy(q); });
      for (let i = 1; i < c.n; i++) {
        const q = c.pts[i], o = c.old[i], vx = (q.x - o.x) * .955, vy = (q.y - o.y) * .955, vz = (q.z - o.z) * .955; o.copy(q); const f = Math.sin(t * 5.1 + i * .9 + c.s) * (.9 + sp * .5);
        q.x += vx + (wx * .9 + side.x * f + back.x * (1.4 + sp * 1.2)) * h * h; q.y += vy + (-5.2 + Math.sin(t * 3.7 + i * 1.3 + c.s * 2) * (1.2 + sp * .5) + sp * .2) * h * h; q.z += vz + (.5 + side.z * f + back.z * (1.4 + sp * 1.2)) * h * h;
      }
      c.pts[0].copy(start);
      for (let k = 0; k < 9; k++) for (let i = 1; i < c.n; i++) {
        const a = c.pts[i - 1], b = c.pts[i], d = b.clone().sub(a), e = d.length() || 1e-4, x = (e - c.L) / e; if (i > 1) { a.addScaledVector(d, x * .5); b.addScaledVector(d, -x * .5); } else b.addScaledVector(d, -x);
        const rx = b.x - tmp.x, rz = b.z - tmp.z, bk = rx * back.x + rz * back.z; if (bk < .27 && b.y < tmp.y + .28 && i > 1) { const n = (.27 - bk) * .5; b.x += back.x * n; b.z += back.z * n; } if (b.y < S.pos.y + .06) b.y = S.pos.y + .06;
      }
      const P = c.o.geometry.attributes.position; for (let i = 0; i < c.n; i++) { const w = .03 + i * .0024, q = c.pts[i], tw = Math.sin(t * 2.1 + i * .32 + c.s) * .3; P.setXYZ(i * 2, q.x - side.x * w, q.y - tw * w, q.z - side.z * w); P.setXYZ(i * 2 + 1, q.x + side.x * w, q.y + tw * w, q.z + side.z * w); } P.needsUpdate = true; c.o.geometry.computeVertexNormals();
    }
  }
  return {
    S, F, stage, root, meshes, light,
    show(on) { S.active = root.visible = on; tails.forEach(c => { c.o.visible = on; }); if (!on) { lamp.visible = false; light.intensity = 0; } },
    cast(on) { meshes.forEach(o => { o.castShadow = on; }); },
    update(dt, t, input, camYaw) { move(dt, input, camYaw); pose(dt, t); },
  };
}

export function createShadowLayer(renderer, scene, sun) {
  const gl = renderer.getContext(), N = sun.shadow.mapSize.x, dep = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  const keep = new THREE.WebGLRenderTarget(N, N, { depthTexture: new THREE.DepthTexture(N, N, THREE.UnsignedIntType) }); let ready = false;
  const copy = (a, b) => {
    const fb = t => renderer.properties.get(t).__webglFramebuffer; renderer.setRenderTarget(b);
    renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, fb(a)); renderer.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb(b)); gl.disable(gl.SCISSOR_TEST); gl.blitFramebuffer(0, 0, N, N, 0, 0, N, N, gl.DEPTH_BUFFER_BIT, gl.NEAREST); renderer.setRenderTarget(null);
  };
  return {
    save() { renderer.initRenderTarget(keep); copy(sun.shadow.map, keep); ready = true; },
    restore() { if (ready) copy(keep, sun.shadow.map); },
    draw() {
      if (!ready) return; this.restore(); const cam = sun.shadow.camera, ac = renderer.autoClear, mask = cam.layers.mask; cam.layers.set(2); renderer.autoClear = false; scene.overrideMaterial = dep;
      renderer.setRenderTarget(sun.shadow.map); renderer.render(scene, cam); renderer.setRenderTarget(null); scene.overrideMaterial = null; renderer.autoClear = ac; cam.layers.mask = mask;
    },
  };
}
