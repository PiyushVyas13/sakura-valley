import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { U, LITE, VIEWS, height, lerp, clamp, bankDist } from './core.js';
import { makeMaterials, buildArchitecture } from './temple.js';
import { plantTrees, buildTerrain, buildGrass, buildRocks, buildWater, buildSky, buildPetals, buildFloatingLanterns, buildCranes } from './nature.js';
import { createSound } from './sound.js';
import { createKoi, ripple } from './koi.js';
import { LightPass } from './lightpass.js';
import { loadBaked } from './sculpt.js';
import { createTraveler, createShadowLayer } from './traveler.js';
import { furnish, blockedAt, groundAt } from './ground.js';

const $ = s => document.querySelector(s);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
let ratio = Math.min(devicePixelRatio, LITE ? 1.35 : 1.5);
renderer.setPixelRatio(ratio);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.NeutralToneMapping;
$('#stage').append(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, .3, 4000);
camera.layers.enable(1);

const sun = new THREE.DirectionalLight(0xffffff, 1);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .25; sun.shadow.intensity = .9; sun.shadow.radius = 2.6;
Object.assign(sun.shadow.camera, { left: -92, right: 92, top: 92, bottom: -92, near: 20, far: 420 });
sun.target.position.set(22, 4, -14);
const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
scene.add(sun, sun.target, hemi);
const lamps = [[44, 15.6, -53], [66, 16.5, -40.5], [16, 3.4, -27], [-22, 5, 1]].map(p => {
  const l = new THREE.PointLight(0xff9a48, 0, 30, 1.6); l.position.set(...p); scene.add(l); return l;
});

const T0 = performance.now(), marks = {}, mark = k => { marks[k] = Math.round(performance.now() - T0); };
const mats = makeMaterials();
const { bell, log } = buildArchitecture(scene, mats);
mark('temples'); const { near, trunks, followFlowers } = plantTrees(scene); furnish(trunks); mark('trees');
buildTerrain(scene, near); mark('terrain'); buildGrass(scene); mark('grass'); buildRocks(scene);
const koi = createKoi(); buildWater(scene, koi);
const { sky, S } = buildSky(scene);
const petals = buildPetals(scene), drift = buildFloatingLanterns(scene, mats), cranes = buildCranes(scene);
const sound = createSound(); mark('built');

const C = h => new THREE.Color(h);
const TIMES = {
  dawn: { sun: [-.74, .3, -.46], sunCol: '#ffc08a', sunI: 3.4, hs: '#c9c4ea', hg: '#8a6a62', hI: 1.75, amb: .62, fog: '#e6c3c4', fogSun: '#ffd9ab', d: .0026, mist: .62, top: '#7fa6d6', mid: '#f3bcc0', hor: '#ffdcb8', cloud: '#ffd9cf', shade: '#b98fb0', disc: '#ffd8a0', vol: .6, glow: .35, night: 0, lan: 0, exp: 1.14 },
  day: { sun: [-.5, .74, .45], sunCol: '#fff1da', sunI: 2.75, hs: '#bcd8f4', hg: '#7c8058', hI: 1.45, amb: .75, fog: '#c5dcea', fogSun: '#e8eee6', d: .0019, mist: .26, top: '#2f74c4', mid: '#7cb6e4', hor: '#cfe6f0', cloud: '#ffffff', shade: '#a9bfd6', disc: '#fff3d8', vol: .3, glow: .02, night: 0, lan: 0, exp: 1.06 },
  dusk: { sun: [-.42, .15, -.9], sunCol: '#ff8848', sunI: 3.6, hs: '#a48fd0', hg: '#74485a', hI: 1.6, amb: .5, fog: '#b97f98', fogSun: '#ff9f62', d: .0027, mist: .55, top: '#2c3a78', mid: '#a8659a', hor: '#ff9d68', cloud: '#ffa488', shade: '#6d4a80', disc: '#ffb060', vol: .42, glow: .8, night: .12, lan: 1, exp: 1.0 },
  night: { sun: [.2, .33, -.92], sunCol: '#8fb0f0', sunI: 1.5, hs: '#46609c', hg: '#1c2438', hI: 1.1, amb: .17, fog: '#22315a', fogSun: '#40588c', d: .0026, mist: .5, top: '#050a1e', mid: '#101d44', hor: '#26386a', cloud: '#43588c', shade: '#141f42', disc: '#e6ecff', vol: .55, glow: 1, night: 1, lan: 1, exp: 1.05 },
};
for (const k in TIMES) { const t = TIMES[k]; t.sun = V(...t.sun).normalize(); for (const c of ['sunCol', 'hs', 'hg', 'fog', 'fogSun', 'top', 'mid', 'hor', 'cloud', 'shade', 'disc']) t[c] = C(t[c]); }
const clone = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.clone ? v.clone() : v]));
let cur, from, to, mixT = 1, timeName;

function apply() {
  const c = cur;
  U.uSunDir.value.copy(c.sun); U.uSunCol.value.copy(c.sunCol).multiplyScalar(c.sunI / 3.2);
  U.uAmb.value.copy(c.hs).lerp(C('#ffffff'), .25).multiplyScalar(c.amb);
  U.uFogCol.value.copy(c.fog); U.uFogSun.value.copy(c.fogSun); U.uFogD.value = c.d; U.uMist.value = c.mist; U.uGlow.value = c.glow; U.uNight.value = c.night;
  sun.color.copy(c.sunCol); sun.intensity = c.sunI; sun.position.copy(sun.target.position).addScaledVector(c.sun, 220);
  hemi.color.copy(c.hs); hemi.groundColor.copy(c.hg); hemi.intensity = c.hI;
  S.uTop.value.copy(c.top); S.uMid.value.copy(c.mid); S.uHor.value.copy(c.hor); S.uCloud.value.copy(c.cloud); S.uShade.value.copy(c.shade); S.uDisc.value.copy(c.disc);
  lamps.forEach((l, i) => { l.intensity = c.glow * c.glow * [130, 150, 24, 30][i]; });
  for (const k in mats) if (mats[k].userData.glow) mats[k].emissiveIntensity = mats[k].userData.glow * c.glow;
  renderer.toneMappingExposure = c.exp; renderer.shadowMap.needsUpdate = true;
}
function setTime(name, instant) {
  timeName = name; document.body.dataset.time = name;
  document.querySelectorAll('[data-time-btn]').forEach(b => b.setAttribute('aria-pressed', b.dataset.timeBtn === name));
  const label = name[0].toUpperCase() + name.slice(1); $('#cycle').textContent = label; $('#cycle').setAttribute('aria-label', `Time of day: ${label}. Tap to change`);
  to = TIMES[name];
  if (instant || !cur) { cur = clone(to); mixT = 1; apply(); } else { from = clone(cur); mixT = 0; }
}
function stepTime(dt) {
  if (mixT >= 1) return;
  mixT = Math.min(1, mixT + dt / 3.2); const e = mixT * mixT * (3 - 2 * mixT);
  for (const k in to) {
    if (typeof to[k] === 'number') cur[k] = lerp(from[k], to[k], e); else cur[k].copy(from[k]).lerp(to[k], e);
  }
  cur.sun.normalize(); if (cur.sun.y < .1) { cur.sun.y = .1; cur.sun.normalize(); }
  apply();
}

const controls = new OrbitControls(camera, renderer.domElement);
Object.assign(controls, { enableDamping: true, dampingFactor: .05, rotateSpeed: .45, zoomSpeed: .7, panSpeed: .7, minDistance: 3, maxDistance: 190, maxPolarAngle: 1.78 });
let fly = null, idleAt = 0;
const landWalk = () => { controls.minDistance = 2; controls.maxDistance = 13; };
controls.addEventListener('end', () => { dragAt = clock; });
function goTo(name, dur = 4.2) {
  leaveWalk();
  const [p, t] = VIEWS[name].map(a => V(...a));
  if (innerWidth < innerHeight && name === 'valley') t.x += 6;
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === name));
  if (calm || !dur) { camera.position.copy(p); controls.target.copy(t); fly = null; controls.update(); return; }
  fly = { p0: camera.position.clone(), t0: controls.target.clone(), p, t, k: 0, dur, arc: Math.min(14, camera.position.distanceTo(p) * .12) };
}
controls.addEventListener('start', () => { dragAt = 1e9; if (walking) { if (fly) { camera.position.copy(fly.p); controls.target.copy(fly.t); landWalk(); } fly = null; return; } fly = null; idleAt = clock + 14; document.body.classList.add('touched'); document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', false)); });

let ring = 0, gust = 0;
await loadBaked($('#figure').textContent);
const hero = createTraveler(scene, { sound, koi, puff: a => { gust = Math.min(1, gust + a); } }), shade = createShadowLayer(renderer, scene, sun);
const keys = new Set(), walkBtn = $('#walk'), eye = V(0, 0, 0), before = V(0, 0, 0); let walking = false, dragAt = -9, jump = false, zoomK = 1;
const chest = o => o.set(hero.S.pos.x, hero.S.pos.y + 1.45, hero.S.pos.z);
function enterWalk(instant) {
  if (walking) return; walking = true; scene.add(hero.stage); hero.show(true); document.body.classList.add('walking'); document.body.classList.remove('touched'); walkBtn.setAttribute('aria-pressed', true); document.activeElement?.blur();
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', false));
  controls.enablePan = false; controls.maxPolarAngle = 1.72;
  const t = chest(V(0, 0, 0)), y = hero.S.yaw, p = V(t.x - Math.sin(y) * 5.4, t.y + 1.1, t.z - Math.cos(y) * 5.4);
  if (calm || instant) { camera.position.copy(p); controls.target.copy(t); fly = null; controls.minDistance = 2; controls.maxDistance = 13; }
  else fly = { p0: camera.position.clone(), t0: controls.target.clone(), p, t, k: 0, dur: 2.6, arc: Math.min(12, camera.position.distanceTo(p) * .1), walk: true };
  setTimeout(() => document.body.classList.add('touched'), 9000);
}
function leaveWalk() {
  if (!walking) return; walking = false; keys.clear(); hero.show(false); shade.restore(); U.uHero.value.w = 0; light.u.uLamps.value[4].w = 0; document.body.classList.remove('walking'); walkBtn.setAttribute('aria-pressed', false);
  controls.enablePan = true; controls.maxPolarAngle = 1.78; controls.minDistance = 3; controls.maxDistance = 190;
}
const MOVE = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [1, 0], ArrowLeft: [1, 0], KeyD: [-1, 0], ArrowRight: [-1, 0] };
function stepWalk(dt) {
  const input = { x: 0, z: 0, run: keys.has('ShiftLeft') || keys.has('ShiftRight'), jump }; jump = false;
  for (const k of keys) if (MOVE[k]) { input.x += MOVE[k][0]; input.z += MOVE[k][1]; }
  if (stick.id !== null) { input.x = -stick.x; input.z = stick.y; input.run = Math.hypot(stick.x, stick.y) > .93; }
  if (fly?.walk) input.x = input.z = 0;
  const T = controls.target, yaw = Math.atan2(T.x - camera.position.x, T.z - camera.position.z);
  hero.update(dt, clock, input, yaw);
  chest(eye);
  if (!fly) {
    before.copy(T); T.x = eye.x; T.z = eye.z; T.y = lerp(T.y, eye.y, 1 - Math.exp(-dt * 9)); camera.position.add(T).sub(before);
    if (hero.S.v > .5 && clock - dragAt > 1.1) {
      const d = Math.atan2(Math.sin(hero.S.yaw - yaw), Math.cos(hero.S.yaw - yaw)); if (Math.abs(d) < 2.4) camera.position.sub(T).applyAxisAngle(V(0, 1, 0), d * (1 - Math.exp(-dt * 1.1))).add(T);
    }
  }
  U.uHero.value.set(eye.x, eye.y - .2, eye.z, fly ? fly.k : 1); light.u.uLamps.value[4].set(hero.light.position.x, hero.light.position.y, hero.light.position.z, hero.light.intensity / 26);
}
function clearView(T) {
  before.copy(camera.position); if (!walking || fly) return false; let k = 1;
  for (let i = 3; i <= 20; i++) { const t = i / 20, x = lerp(T.x, before.x, t), y = lerp(T.y, before.y, t), z = lerp(T.z, before.z, t); if (blockedAt(x, y, z)) { k = Math.max(.16, t - .07); break; } }
  zoomK = k < zoomK ? lerp(zoomK, k, .5) : lerp(zoomK, k, .06); camera.position.lerpVectors(T, before, zoomK); return true;
}
const stick = { id: null, x: 0, y: 0 }, pad = $('#stick'), nub = $('#nub');
const push = e => { const r = pad.getBoundingClientRect(), R = r.width * .36, x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, k = Math.min(1, Math.hypot(x, y) / R), a = Math.atan2(y, x); stick.x = Math.cos(a) * k; stick.y = -Math.sin(a) * k; nub.style.transform = `translate(${stick.x * R}px, ${-stick.y * R}px)`; };
const release = e => { if (e.pointerId !== stick.id) return; stick.id = null; stick.x = stick.y = 0; nub.style.transform = ''; };
pad.addEventListener('pointerdown', e => { if (stick.id !== null) return; e.preventDefault(); stick.id = e.pointerId; pad.setPointerCapture(e.pointerId); push(e); });
pad.addEventListener('pointermove', e => { if (e.pointerId === stick.id) push(e); });
for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(k, release);
$('#jump').addEventListener('click', () => { jump = true; }); $('#wave').addEventListener('click', () => { hero.S.force = true; });
walkBtn.addEventListener('click', () => (walking ? goTo('valley') : enterWalk()));
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
function strike() {
  if (ring > .15 && ring < .5) return;
  ring = .0001; setTimeout(() => { sound.bell(); gust = 1; }, 260);
}

const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(); let down = null;
const hit = e => { ptr.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(ptr, camera); return ray.intersectObjects([bell, log], true).length > 0; };
renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  if (hit(e)) return strike();
  const w = ray.ray.intersectPlane(new THREE.Plane(V(0, 1, 0), 0), V(0, 0, 0));
  if (w && w.distanceTo(camera.position) < 110 && bankDist(w.x, w.z) < 0) { ripple(w.x, w.z, 1); koi.scare(w.x, w.z); sound.plop(); }
  else gust = Math.min(1, gust + .7);
});
renderer.domElement.addEventListener('pointermove', e => { if (!e.buttons) renderer.domElement.style.cursor = hit(e) ? 'pointer' : 'grab'; });

document.querySelectorAll('[data-time-btn]').forEach(b => b.addEventListener('click', () => setTime(b.dataset.timeBtn)));
document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => goTo(b.dataset.view)));
$('#bell').addEventListener('click', strike);
const soundBtn = $('#sound');
soundBtn.addEventListener('click', () => { const on = sound.toggle(); soundBtn.setAttribute('aria-pressed', on); $('#mute').setAttribute('aria-pressed', on); });
$('#mute').addEventListener('click', () => soundBtn.click());
$('#cycle').addEventListener('click', () => { const k = Object.keys(TIMES); setTime(k[(k.indexOf(timeName) + 1) % k.length]); });
$('#go').addEventListener('click', () => enterWalk()); $('#leave').addEventListener('click', () => goTo('valley'));
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (MOVE[e.code]) { e.preventDefault(); if (!walking) enterWalk(); keys.add(e.code); return; }
  if (walking && e.code.startsWith('Shift')) keys.add(e.code);
  if (walking && e.code === 'Space') { e.preventDefault(); if (!e.repeat) jump = true; return; }
  if (walking && e.code === 'KeyF') { hero.S.force = true; return; }
  if (walking && e.key === 'Escape') { goTo('valley'); return; }
  const t = Object.keys(TIMES)[+e.key - 1];
  if (t) setTime(t); else if (e.key === 'b') strike(); else if (e.key === 'h') document.body.classList.toggle('bare'); else if (e.key === 'm') soundBtn.click();
});

const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
const light = new LightPass(scene, camera, sun, lamps);
const composer = new EffectComposer(renderer, rt);
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .26, .6, 1.15);
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uAsp: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uT; varying vec2 vUv;
    float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
    void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb; vec2 q=vUv-.5; c*=1.-dot(q,q)*.26;
      c=mix(c,c*c*(3.-2.*c),.22); c+=(h(vUv*713.+fract(uT))-.5)*.014; gl_FragColor=vec4(c,1.); }`,
});
composer.addPass(light); composer.addPass(bloom); composer.addPass(new OutputPass()); composer.addPass(grade);

function resize() {
  camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 1 ? 58 : 42; camera.updateProjectionMatrix();
  renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight); composer.setPixelRatio(ratio); composer.setSize(innerWidth, innerHeight);
  bloom.setSize(innerWidth * ratio / 2, innerHeight * ratio / 2);
}
addEventListener('resize', resize); resize();

let last = performance.now(), clock = 0, frames = 0, span = 0, count = 0, trial = null, locked = false;
function frame(now) {
  const raw = (now - last) / 1000, dt = Math.min(.05, raw); last = now; clock += dt; frames++;
  U.uTime.value = clock; grade.uniforms.uT.value = clock;
  stepTime(dt);
  gust = Math.max(0, gust - dt * .35); U.uGust.value += (gust - U.uGust.value) * Math.min(1, dt * 4);
  const g = U.uGust.value, o = petals.uOff.value; o.x += dt * (1.1 + g * 11); o.y -= dt * (.85 - g * 1.6); o.z += dt * (.45 + g * 3);

  if (ring > 0) {
    ring += dt; const pull = ring < .26 ? -Math.sin(ring / .26 * Math.PI) * .22 : 0, sw = ring > .26 ? Math.exp(-(ring - .26) * .7) * Math.sin((ring - .26) * 3.4) : 0;
    log.rotation.z = pull * -.6 + sw * .06; bell.rotation.z = -sw * .035; if (ring > 7) { ring = 0; log.rotation.z = bell.rotation.z = 0; }
  }
  if (fly) {
    fly.k = Math.min(1, fly.k + dt / fly.dur); const k = fly.k, e = k < .5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
    camera.position.lerpVectors(fly.p0, fly.p, e); camera.position.y += Math.sin(e * Math.PI) * fly.arc; controls.target.lerpVectors(fly.t0, fly.t, e);
    if (k === 1) { if (fly.walk) landWalk(); fly = null; idleAt = clock + 1; }
  }
  if (walking) stepWalk(dt);
  controls.autoRotate = !walking && !calm && !fly && clock > idleAt; controls.autoRotateSpeed = .22 * Math.cos((clock - idleAt) * .1);
  const T = controls.target; if (!walking) { T.x = clamp(T.x, -120, 130); T.z = clamp(T.z, -170, 90); T.y = clamp(T.y, 0, 60); }
  controls.update(dt);
  const floor = Math.max(height(camera.position.x, camera.position.z), 0) + 1.3;
  if (!walking && camera.position.y < floor) { camera.position.y = floor; camera.lookAt(T); }
  const nudged = clearView(T); if (nudged) camera.updateMatrixWorld();

  light.cu.uVol.value = cur.vol; followFlowers(camera.position); koi.update(renderer, camera, clock, dt);
  drift(clock, dt, cur.lan); cranes(clock); sound.tick();
  const moving = mixT < 1, fresh = renderer.shadowMap.needsUpdate; hero.cast(moving && walking);
  composer.render(dt);
  if (fresh && !moving) shade.save();
  if (walking && !moving) shade.draw();
  if (nudged) camera.position.copy(before);

  if (clock > 3 && raw < .3 && !locked) {
    span += raw;
    if (++count === 60) {
      const avg = span / 60; span = count = 0;
      if (trial && avg > trial.avg * .9) { ratio = trial.ratio; trial = null; locked = true; resize(); }
      else if (avg > .024 && ratio > .8) { trial = { avg, ratio }; ratio = Math.max(.8, ratio - .25); resize(); }
      else trial = null;
    }
  }
  if (frames <= 3) mark('frame' + frames);
  if (frames === 3) document.body.classList.add('ready');
  requestAnimationFrame(frame);
}

const q = new URLSearchParams(location.hash.slice(1));
setTime(TIMES[q.get('time')] ? q.get('time') : 'dawn', true);
if (VIEWS[q.get('view')]) goTo(q.get('view'), 0);
else if (calm) goTo('valley', 0);
else { camera.position.set(-34, 46, 118); controls.target.set(10, 20, -60); goTo('valley', 7); }
renderer.shadowMap.needsUpdate = true;
window.sakura = { hero, keys, enterWalk, groundAt, marks, light, koi, ripple, renderer, scene, camera, controls, get ratio() { return ratio; }, get frames() { return frames; }, strike, setTime, goTo };
renderer.compileAsync(scene, camera).then(() => { mark('compiled'); last = performance.now(); mark('hero'); requestAnimationFrame(frame); setTimeout(() => renderer.compileAsync(hero.stage, camera, scene).then(() => scene.add(hero.stage)), 300); });
