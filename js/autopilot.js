/* Follows the reference line. Used for the demo lap and the automated tests. */
(function (root) {
  "use strict";
  class Autopilot {
    constructor(line, pace, gains, useBrake) { this.ub = !!useBrake;  this.l = line; this.pace = pace || 1; this.g = gains || [1.1, 0.42, 1.3, 0.20]; this.i = null; this.st = 0; }
    /* decides 250 times a second whatever the physics step, so a learned lap repeats exactly */
    drive(k, dt) { this.w = (this.w || 0) - dt; if (!this.u || this.w < dt / 2) { this.w = Math.max(0, this.u ? this.w : 0) + .004; this.u = this._drive(k, Math.max(dt, .004)); } return this.u; }
    _drive(k, dt) {
      const L = this.l, n = L.length; let bd = 1e9, bi = 0;
      const lo = this.i == null ? 0 : this.i - 6, hi = this.i == null ? n - 1 : this.i + 12;
      for (let q = lo; q <= hi; q++) { const j = (q % n + n) % n, d = (L[j].x - k.x) ** 2 + (L[j].y - k.y) ** 2; if (d < bd) { bd = d; bi = j; } }
      this.i = bi; const p = k.p;
      const step = L.length > 1 ? Math.hypot(L[1].x - L[0].x, L[1].y - L[0].y) : 0.5;
      const at = m => L[(bi + Math.max(1, Math.round(m / step))) % n];
      const far = Math.max(1, Math.round((this.g[2] + this.g[3] * k.speed) / step)), t = this.aim ? this.aim((bi + far) % n) : L[(bi + far) % n], c = Math.cos(k.yaw), s = Math.sin(k.yaw);
      const dx = t.x - k.x, dy = t.y - k.y, fx = dx * c + dy * s, fy = -dx * s + dy * c, d2 = fx * fx + fy * fy;
      const kappa = 2 * fy / Math.max(d2, 0.5);
      let st = Math.atan(kappa * p.wb) + 0.035 * kappa * k.speed * k.speed / 9.81 * 1.0;
      const slide = Math.atan2(k.vy, Math.max(k.vx, 1.5));       // catch the rear if it steps out
      st += 0.55 * (k.vx * kappa - k.r) * 0.06 + (Math.abs(slide) > 0.12 ? 0.6 * slide : 0);
      const target = Math.max(-1, Math.min(1, st / p.lock)) * p.wheelLock, mv = 11 * dt;
      this.st += Math.max(-mv, Math.min(mv, target - this.st));
      const v = Math.min(at(0.10 * k.speed + 0.3).v, at(0.22 * k.speed + 0.3).v + 0.8) * this.pace, e = Math.min(v, this.cap == null ? 1e9 : this.cap) - k.speed;
      const room = Math.max(0.25, 1 - Math.max(0, Math.max(k.use[2], k.use[3]) - 0.85) * 1.6);
      return { steer: this.st, throttle: Math.max(0, Math.min(1, 0.5 + e * this.g[0])) * room, brake: this.ub && e < -0.4 ? Math.min(0.95, -e * this.g[1]) * room : 0 };
    }
  }
  root.Autopilot = Autopilot;
})(typeof window !== "undefined" ? window : globalThis);
