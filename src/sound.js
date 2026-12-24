export function createSound() {
  let ctx, master, amb, next = 0, on = false;
  const init = () => {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = .9; master.connect(ctx.destination);
    amb = ctx.createGain(); amb.gain.value = 0; amb.connect(master);
    const len = ctx.sampleRate * 4, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let b = 0; for (let i = 0; i < len; i++) { b = b * .97 + (Math.random() * 2 - 1) * .1; d[i] = b; }
    for (let i = 0; i < 4000; i++) { const k = i / 4000; d[i] = d[i] * k + d[len - 4000 + i] * (1 - k); }
    for (const [f, q, g, lfo] of [[520, .6, .5, .11], [1500, .8, .22, .07], [230, .5, .5, .05]]) {
      const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopEnd = (len - 4000) / ctx.sampleRate; s.playbackRate.value = .8 + Math.random() * .4;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      const gn = ctx.createGain(); gn.gain.value = g; const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.value = lfo; og.gain.value = g * .4; o.connect(og).connect(gn.gain); o.start();
      s.connect(bp).connect(gn).connect(amb); s.start();
    }
  };
  const bell = () => {
    init(); ctx.resume(); const t = ctx.currentTime + .02, f0 = 92;
    [[1, 1, 11], [1.012, .5, 10], [2.01, .5, 7], [2.42, .35, 5.5], [3.03, .22, 4], [4.2, .16, 2.6], [5.43, .1, 1.8], [6.8, .06, 1]].forEach(([r, a, dur]) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f0 * r;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a * .26, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      o.connect(g).connect(master); o.start(t); o.stop(t + dur + .1);
    });
  };
  const pluck = (f, t, v) => {
    const sr = ctx.sampleRate, n = Math.round(sr / f), L = sr * 2.6 | 0, buf = ctx.createBuffer(1, L, sr), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    for (let i = n; i < L; i++) d[i] = .4975 * (d[i - n] + d[i - n + 1 < 0 ? 0 : i - n + 1]);
    const s = ctx.createBufferSource(), g = ctx.createGain(), lp = ctx.createBiquadFilter(); s.buffer = buf; lp.type = 'lowpass'; lp.frequency.value = 2600;
    g.gain.setValueAtTime(v, t); g.gain.linearRampToValueAtTime(0, t + 2.55); s.connect(lp).connect(g).connect(master); s.start(t);
  };
  const scale = [0, 1, 5, 7, 8, 12, 13, 17]; let deg = 4, crunch;
  const plop = () => {
    if (!on) return; const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(820, t + .09);
    g.gain.setValueAtTime(.16, t); g.gain.exponentialRampToValueAtTime(.0001, t + .16); o.connect(g).connect(master); o.start(t); o.stop(t + .2);
  };
  return {
    bell, plop,
    step(kind, v) {
      if (!on) return; const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), [hz, q, len, a] = { wood: [210, 3, .11, 1.5], stone: [1300, 1, .06, .35], water: [900, .8, .22, .6], grass: [2600, .6, .09, .25], jump: [1800, .5, .12, .2] }[kind];
      crunch ||= (() => { const b = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
      s.buffer = crunch; f.type = 'bandpass'; f.frequency.value = hz * (.85 + Math.random() * .3); f.Q.value = q; g.gain.setValueAtTime(a * v * .4, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); s.connect(f).connect(g).connect(master); s.start(t, Math.random() * .2, len + .02);
    },
    get on() { return on; },
    toggle() { init(); ctx.resume(); on = !on; amb.gain.setTargetAtTime(on ? .5 : 0, ctx.currentTime, .5); next = ctx.currentTime + .6; return on; },
    tick() {
      if (!on || ctx.currentTime < next - .1) return;
      const n = Math.random() < .3 ? 3 : 1;
      for (let i = 0; i < n; i++) { deg = Math.max(0, Math.min(7, deg + Math.round((Math.random() - .5) * 4))); pluck(220 * 2 ** (scale[deg] / 12), next + i * .32, .16); }
      next = Math.max(next, ctx.currentTime) + n * .32 + .9 + Math.random() * 2.2;
    },
  };
}
