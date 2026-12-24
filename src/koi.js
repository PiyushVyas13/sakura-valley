import * as THREE from 'three';
import { U, rngFrom, riverX, riverW, bankDist, clamp } from './core.js';

const HOMES = [[11, 50], [12.5, 53], [8, 72], [15, 27], [-1, -21]];
export const ripples = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -99, 0));
let slot = 0;
export const ripple = (x, z, a = 1) => { ripples[slot++ % 6].set(x, z, U.uTime.value, a); };

export function createKoi() {
  const N = 40, r = rngFrom(404), P = new Float32Array(N * 4), Q = new Float32Array(N * 4);
  const fish = Array.from({ length: N }, (_, i) => {
    const h = HOMES[i % HOMES.length]; Q.set([.62 + r() * .4, r(), 0, 0], i * 4);
    return { h, x: h[0] + (r() - .5) * 8, z: h[1] + (r() - .5) * 8, a: r() * 6.28, v: .4, ph: r() * 6, w: r() * 9, fear: 0 };
  });
  const g = new THREE.InstancedBufferGeometry(), pl = new THREE.PlaneGeometry(2, 1, 14, 1);
  g.index = pl.index; g.setAttribute('position', pl.attributes.position); g.instanceCount = N;
  const aP = new THREE.InstancedBufferAttribute(P, 4), aQ = new THREE.InstancedBufferAttribute(Q, 4); g.setAttribute('aP', aP); g.setAttribute('aQ', aQ);
  const area = { value: new THREE.Vector3(0, 0, 26) };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { ...U, uArea: area },
    vertexShader: `attribute vec4 aP, aQ; uniform vec3 uArea; varying vec2 q; varying float vS;
      void main(){ q=vec2(position.x,position.y*2.); vS=aQ.y; vec2 p=vec2(position.x,position.y*1.05);
        float tail=clamp((.45-p.x)*.7,0.,1.); p.y+=sin(aP.w+p.x*2.6)*.24*tail*tail+aQ.z*tail*.3;
        p*=aQ.x; float c=cos(aP.z),s=sin(aP.z); vec2 w=aP.xy+vec2(p.x*c-p.y*s,p.x*s+p.y*c);
        gl_Position=vec4((w-uArea.xy)/uArea.z,0.,1.); }`,
    fragmentShader: `varying vec2 q; varying float vS; uniform sampler2D uNoise;
      float n(vec2 p){ return texture2D(uNoise,p/256.).r; }
      void main(){ float u=q.x, v=q.y, a=abs(v), body=0., fin=0.;
        float k=(u-.22)/.72; float w=.40*pow(max(0.,1.-k*k),.62)*(u<.2?mix(.55,1.,smoothstep(-.5,.2,u)):1.); body=smoothstep(w,w-.07,a)*step(-.5,u)*step(u,.94);
        float tw=(-.36-u)*.82; fin=smoothstep(tw,tw-.09,a)*step(u,-.36)*smoothstep(-1.02,-.94,u+(.42-a)*.55);
        vec2 f=vec2(u-.4,a-.42); f=mat2(.75,.66,-.66,.75)*f; fin=max(fin,smoothstep(1.,.75,length(f/vec2(.24,.13)))*.9);
        float s=floor(vS*5.); vec3 base=s<1.?vec3(1.,.42,.06):s<2.?vec3(1.,.72,.2):vec3(1.,.95,.88), spot=s<1.?vec3(1.,.9,.8):s<2.?vec3(.98,.5,.08):vec3(.92,.15,.04);
        float m=smoothstep(.5,.56,n(vec2(u*3.2,v*1.7)+vS*180.)); vec3 c=mix(base,spot,m);
        if(s>2.5) c=mix(c,vec3(.05),smoothstep(.68,.73,n(vec2(u*5.,v*2.5)+vS*97.+40.)));
        c*=mix(1.12,.62,smoothstep(.0,.42,a))*(.92+.08*sin(u*60.)*step(a,.3)); c=mix(c,vec3(.03),smoothstep(.05,.03,length(vec2(u-.74,a-.17))));
        float al=max(body,fin*.62); if(al<.01) discard; c=mix(base*.95,c,body); gl_FragColor=vec4(c*al,al); }`,
  }));
  mesh.frustumCulled = false;
  const scene = new THREE.Scene(); scene.add(mesh);
  const rt = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false }), cam = new THREE.Camera(), fwd = new THREE.Vector3(), old = new THREE.Color();
  let kiss = 3;
  const turn = (f, a, k) => { let d = (a - f.a + Math.PI) % 6.2832; if (d < 0) d += 6.2832; d -= Math.PI; f.a += d * k; return d * k; };
  return {
    rt, area, maxFear: () => Math.max(...fish.map(f => f.fear)),
    scare(x, z) { for (const f of fish) { const d = Math.hypot(f.x - x, f.z - z); if (d < 8) { f.fear = Math.max(f.fear, 1.2 - d / 9); f.flee = Math.atan2(f.z - z, f.x - x) + (Math.random() - .5) * .7; } } },
    update(renderer, camera, t, dt) {
      fish.forEach((f, i) => {
        let bend = 0; f.fear = Math.max(0, f.fear - dt * .38);
        f.a += (Math.sin(t * .37 + f.w) + Math.sin(t * .83 + f.w * 2.1)) * .4 * dt;
        if (f.fear > .15) bend = turn(f, f.flee, Math.min(1, dt * 7));
        else if (Math.hypot(f.x - f.h[0], f.z - f.h[1]) > 6) bend = turn(f, Math.atan2(f.h[1] - f.z, f.h[0] - f.x), dt * .8);
        const b = bankDist(f.x, f.z); if (b > -3.4) bend += turn(f, Math.atan2(0, riverX(f.z) - f.x), Math.min(1, dt * (2.5 + f.fear * 5)));
        const v = .3 + .16 * Math.sin(t * .6 + f.w) + f.fear * f.fear * 5.5; f.x += Math.cos(f.a) * v * dt; f.z += Math.sin(f.a) * v * dt;
        const lim = riverW(f.z) - 2; f.x = clamp(f.x, riverX(f.z) - lim, riverX(f.z) + lim);
        f.ph += dt * (3 + v * 7); P.set([f.x, f.z, f.a, f.ph], i * 4); Q[i * 4 + 2] += (clamp(bend / Math.max(dt, .001) * -.35, -1, 1) - Q[i * 4 + 2]) * Math.min(1, dt * 6);
      });
      aP.needsUpdate = aQ.needsUpdate = true;
      if (t > kiss) { const f = fish[Math.random() * N | 0]; ripple(f.x + Math.cos(f.a) * .5, f.z + Math.sin(f.a) * .5, .35); kiss = t + 1.6 + Math.random() * 3; }
      area.value.z = clamp(camera.position.y * 2.5, 13, 26); camera.getWorldDirection(fwd); const L = Math.min(20, fwd.y < -.1 ? camera.position.y / -fwd.y : 20), h = Math.hypot(fwd.x, fwd.z) || 1, px = area.value.z / 512;
      area.value.x = Math.round((camera.position.x + fwd.x / h * L) / px) * px; area.value.y = Math.round((camera.position.z + fwd.z / h * L) / px) * px;
      const keep = renderer.getRenderTarget(), al = renderer.getClearAlpha(); renderer.getClearColor(old);
      renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(keep); renderer.setClearColor(old, al);
    },
  };
}
