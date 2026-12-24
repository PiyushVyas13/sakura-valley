import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { U, LITE } from './core.js';

const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const mat = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false });

export class LightPass extends Pass {
  constructor(scene, camera, sun, lamps) {
    super(); this.needsSwap = false; Object.assign(this, { scene, camera, sun });
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: LITE ? 2 : 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    const half = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }); this.a = half(); this.b = half();
    this.u = {
      ...U, tDepth: { value: this.main.depthTexture }, uShadow: { value: null }, uShadowM: { value: sun.shadow.matrix }, uPI: { value: camera.projectionMatrixInverse }, uCW: { value: camera.matrixWorld }, uCam: { value: camera.position },
      uPx: { value: new THREE.Vector2() }, uF: { value: 1 }, uLamps: { value: [...lamps.map(l => new THREE.Vector4(...l.position.toArray(), 1)), new THREE.Vector4()] },
    };
    this.gather = new FullScreenQuad(mat(this.u, `
      varying vec2 vUv; uniform highp sampler2D tDepth; uniform highp sampler2DShadow uShadow; uniform mat4 uShadowM,uPI,uCW; uniform vec3 uCam,uSunDir; uniform vec2 uPx; uniform float uF,uTime; uniform vec4 uLamps[5];
      vec3 vp(vec2 u){ vec4 p=uPI*vec4(vec3(u,texture2D(tDepth,u).r)*2.-1.,1.); return p.xyz/p.w; }
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
      void main(){
        float raw=texture2D(tDepth,vUv).r, n=ign(gl_FragCoord.xy); vec3 P=vp(vUv); float z=-P.z, ao=1.;
        if(raw<1. && z<150.){
          vec3 r=vp(vUv+vec2(uPx.x,0.))-P, l=P-vp(vUv-vec2(uPx.x,0.)), t=vp(vUv+vec2(0.,uPx.y))-P, b=P-vp(vUv-vec2(0.,uPx.y));
          vec3 N=normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(t.z)<abs(b.z)?t:b)); float R=1.1, sr=min(R*uF/z,.16), s=0.;
          for(int i=0;i<9;i++){ float k=(float(i)+n)/9., a=(float(i)*2.4)+n*6.283; vec2 o=vec2(cos(a),sin(a)*uPx.y/uPx.x)*sr*k; vec3 v=vp(vUv+o)-P; float vv=dot(v,v); s+=max(0.,dot(v,N)-.03-z*.0012)/(vv+.06)*max(0.,1.-vv/(R*R)); }
          ao=mix(max(0.,1.-s*.27), 1., smoothstep(60.,150.,z)); ao=mix(ao,1.,smoothstep(3.,1.2,z)); }
        vec3 rd=normalize((uCW*vec4(vp(vUv),0.)).xyz); float L=min(length(P),120.), st=L/15., lit=0.;
        for(int i=0;i<15;i++){ vec3 w=uCam+rd*st*(float(i)+n); vec3 s=(uShadowM*vec4(w,1.)).xyz; float in1=step(max(abs(s.x-.5),abs(s.y-.5)),.5);
          lit+=mix(.4,texture(uShadow,vec3(s.xy,s.z-.0012)),in1)*exp(-max(w.y,0.)*.05)*st; }
        float mu=max(dot(rd,uSunDir),0.); lit*=(.07+.75*pow(mu,2.5)+1.3*pow(mu,12.))*.014;
        float g=0.; for(int i=0;i<5;i++){ if(uLamps[i].w<.01) continue; vec3 d=uLamps[i].xyz-uCam; float bb=dot(d,rd), h=sqrt(max(dot(d,d)-bb*bb,.0))+.9; g+=(atan((min(length(P),400.)-bb)/h)+atan(bb/h))/h*uLamps[i].w; }
        gl_FragColor=vec4(ao,lit,z,g*.05); }`));
    this.bu = { t: { value: null }, d: { value: new THREE.Vector2() } };
    this.blur = new FullScreenQuad(mat(this.bu, `varying vec2 vUv; uniform sampler2D t; uniform vec2 d;
      void main(){ vec4 c=texture2D(t,vUv); vec3 s=vec3(c.rga); float w=1.; for(int i=-3;i<=3;i++){ if(i==0) continue; vec4 q=texture2D(t,vUv+d*float(i)); float k=exp(-abs(q.b-c.b)/(.25+c.b*.03))*(1.-abs(float(i))*.2); s+=q.rga*k; w+=k; } s/=w; gl_FragColor=vec4(s.r,s.g,c.b,s.b); }`));
    this.cu = { ...U, tC: { value: null }, tL: { value: null }, uVol: { value: .5 }, uAO: { value: 1 }, uDbg: { value: 0 }, tDepth: this.u.tDepth, uPx: this.u.uPx, uPI: this.u.uPI };
    this.mix = new FullScreenQuad(mat(this.cu, `varying vec2 vUv; uniform sampler2D tC,tL; uniform highp sampler2D tDepth; uniform vec2 uPx; uniform mat4 uPI; uniform float uVol,uAO,uGlow,uDbg; uniform vec3 uSunCol,uFogSun,uFogCol;
      void main(){ vec3 c=texture2D(tC,vUv).rgb; vec4 q=uPI*vec4(vec3(vUv,texture2D(tDepth,vUv).r)*2.-1.,1.); float z=-q.z/q.w; vec2 g=vUv/uPx-.5, f=fract(g), o=(floor(g)+.5)*uPx; vec4 l=vec4(0.); float ws=0.;
        for(int i=0;i<4;i++){ vec2 c2=vec2(i&1,i>>1); vec4 k=texture2D(tL,o+c2*uPx); vec2 b=mix(1.-f,f,c2); float w=(b.x*b.y+.01)/(.02+abs(k.b-z)/z); l+=k*w; ws+=w; } l/=ws; float ao=mix(1.,l.r,uAO); c*=mix(vec3(ao),vec3(1.),.12*(1.-ao)*vec3(1.6,.6,.9));
        c+=mix(uSunCol,uFogSun,.5)*l.g*uVol; c+=vec3(1.,.46,.16)*l.a*uGlow*uGlow; if(uDbg>.5) c=uDbg>1.5?vec3(l.g):vec3(l.r); gl_FragColor=vec4(c,1.); }`));
  }
  setSize(w, h) {
    this.main.setSize(w, h); const a = Math.ceil(w / 2), b = Math.ceil(h / 2); this.a.setSize(a, b); this.b.setSize(a, b); this.u.uPx.value.set(1 / a, 1 / b);
  }
  render(renderer, write, read) {
    renderer.setRenderTarget(this.main); renderer.clear(); renderer.render(this.scene, this.camera);
    this.u.uShadow.value = this.sun.shadow.map.depthTexture; this.u.uF.value = this.camera.projectionMatrix.elements[0] * .5;
    const go = (q, t) => { renderer.setRenderTarget(t); q.render(renderer); }, p = this.u.uPx.value;
    go(this.gather, this.a);
    this.bu.t.value = this.a.texture; this.bu.d.value.set(p.x, 0); go(this.blur, this.b);
    this.bu.t.value = this.b.texture; this.bu.d.value.set(0, p.y); go(this.blur, this.a);
    this.cu.tC.value = this.main.texture; this.cu.tL.value = this.a.texture; go(this.mix, read);
  }
}
