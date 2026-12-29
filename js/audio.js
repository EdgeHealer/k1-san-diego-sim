/* Motor whine, tyre scrub, wind and barrier hits, synthesised live. */
(function (root) {
  "use strict";
  class Sound {
    constructor() { this.vol = .6; }
    start() {
      if (this.c) { this.c.resume(); return; } const C = root.AudioContext || root.webkitAudioContext; if (!C) return; const c = this.c = new C({ latencyHint: "interactive" });
      this.out = c.createGain(); this.out.gain.value = 0; const lim = c.createDynamicsCompressor(); this.out.connect(lim); lim.connect(c.destination);
      const osc = (type, g) => { const o = c.createOscillator(), a = c.createGain(); o.type = type; a.gain.value = 0; o.connect(a); a.connect(g || this.out); o.start(); return { o, a }; };
      const lp = this.mlp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1800; lp.connect(this.out);
      this.m1 = osc("sawtooth", lp); this.m2 = osc("sine"); this.m3 = osc("triangle"); this.hum = osc("sine");
      const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.nb = b;
      const noise = (type, f, q) => { const s = c.createBufferSource(), F = c.createBiquadFilter(), a = c.createGain(); s.buffer = b; s.loop = true; F.type = type; F.frequency.value = f; F.Q.value = q; a.gain.value = 0; s.connect(F); F.connect(a); a.connect(this.out); s.start(); return { F, a }; };
      this.squeal = noise("bandpass", 950, 7); this.scrub = noise("bandpass", 420, 1.1); this.wind = noise("lowpass", 500, .4); this.roll = noise("lowpass", 160, .7); this.lastHit = 0;
    }
    update(k, on) {
      const c = this.c; if (!c) return; const t = c.currentTime, S = (p, v, q) => p.setTargetAtTime(v, t, q || .03); S(this.out.gain, on ? this.vol : 0, .06); if (!on) return;
      const w = Math.abs(k.wl + k.wr) / 2, v = k.speed, f = 20 + w * 8.4, /* same pitch as the real karts: about 62 Hz per m/s, measured from the onboard video */ load = .25 + .75 * k.thr;
      S(this.m1.o.frequency, f); S(this.m2.o.frequency, f * 3.0); S(this.m3.o.frequency, f * 2.0); S(this.hum.o.frequency, 58);
      const mv = Math.min(1, w / 12); S(this.m1.a.gain, .085 * mv * load); S(this.m2.a.gain, .030 * mv * (.35 + k.thr * .65)); S(this.m3.a.gain, .06 * mv * load); S(this.hum.a.gain, .012); S(this.mlp.frequency, 500 + 2200 * k.thr + w * 10);
      const fr = Math.max(0, Math.max(k.use[0], k.use[1]) - .85), re = Math.max(0, Math.max(k.use[2] * (k.fz[2] > 80), k.use[3] * (k.fz[3] > 80)) - .9), sp = Math.min(1, v / 5);
      S(this.squeal.a.gain, Math.min(.30, (fr * .22 + re * .28)) * sp); S(this.squeal.F.frequency, 820 + 260 * Math.min(1, re) + v * 14, .08); S(this.scrub.a.gain, Math.min(.34, (fr + re) * .30) * sp);
      S(this.wind.a.gain, v * v * .00042); S(this.roll.a.gain, Math.min(.5, v * .032));
      if (k.scrape > .12) S(this.scrub.a.gain, .3 * k.scrape, .01);
      const h = k.hits + (k.taps || 0); if (h !== this.lastHit) { if (h > this.lastHit) this.thud(k.impact); this.lastHit = h; }
    }
    thud(p) { const c = this.c, s = c.createBufferSource(), F = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = this.nb; F.type = "lowpass"; F.frequency.setValueAtTime(700 + 900 * p, t); F.frequency.exponentialRampToValueAtTime(70, t + .25); g.gain.setValueAtTime(Math.min(1.1, .25 + p), t); g.gain.exponentialRampToValueAtTime(.001, t + .32); s.connect(F); F.connect(g); g.connect(this.out); s.start(t, Math.random()); s.stop(t + .35); }
  }
  root.Sound = Sound;
})(window);
