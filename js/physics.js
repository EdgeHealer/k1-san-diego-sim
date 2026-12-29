/* Electric rental kart dynamics (four-wheel model).
 *
 * Frame: X right, Y down the track map, yaw clockwise-positive on the map, so
 * +steer / +yaw rate = RIGHT. Body frame: x forward, y to the driver's right.
 *
 * Modelled: per-wheel loads with longitudinal + lateral transfer and caster
 * jacking, load-sensitive tyres with combined slip and relaxation length,
 * rear-wheel spin/lock with a limited-slip coupling, rear-only brakes, the
 * throttle cut when both pedals are pressed, tyre warm-up, wall contact, and
 * steering-column torque for force feedback.
 *
 * Values marked (est) are engineering estimates: K1 does not publish them.
 * (OTL) is from the OTL Superleggero data sheet. (onboard) is fitted to the motor
 * whine in a 2023 San Diego onboard video, see tools/onboard-trace.json.
 */
(function (root) {
  "use strict";
  const G = 9.81, DEG = Math.PI / 180;

  const DEFAULTS = {
    kartMass: 215,        // kg: 175 without batteries (OTL) + about 40 of lithium (est)
    driverMass: 77,       // kg, user adjustable
    izz: 56,              // kg m^2 (est)
    wb: 1.10,             // m wheelbase (est)
    frontFrac: 0.43,      // static front weight share (est)
    hcg: 0.27,            // m CG height with driver (est)
    tf: 1.08, tr: 1.12,   // m track widths (est)
    rw: 0.139,            // m tyre radius (est, 11 in kart tyre)
    iw: 0.16,             // kg m^2 per rear wheel incl. half the direct-drive motor (est)
    mu: 1.45,             // peak tyre friction, warm (onboard)
    loadSens: 0.05,       // friction lost per +100% of reference load
    alphaPk: 6 * DEG,   // slip angle at peak grip
    kappaPk: 0.10,        // slip ratio at peak grip
    shapeC: 1.42,         // >1 so grip fades past the peak
    relax: 0.16,          // m relaxation length
    fDrive: 680,          // N peak thrust at the ground (onboard launch)
    power: 3500,          // W at the ground; the motor is rated 4 kW (OTL) (onboard)
    vGov: 10.8,           // m/s where the kart stops pulling on this speed setting (onboard)
    regen: 420,           // N motor braking with the throttle closed (onboard)
    stall: 0.8,           // s without power after pressing both pedals (est; the cut-out itself is OTL)
    tBrake: 265,          // Nm total rear brake torque at full pedal
    brakeMap: 1.4,        // pedal progression
    lsd: 6,               // Nm per rad/s rear speed difference: a limited-slip differential (OTL), not a solid axle
    lsdMax: 25,           // Nm
    cda: 0.42,            // 0.5*rho*CdA
    crr: 0.017,           // rolling resistance
    lock: 27 * DEG,       // mean road-wheel angle at full lock (est)
    wheelLock: 95 * DEG,  // steering-wheel angle at full lock, each way (est)
    jack: 0.08,           // caster jacking: load share moved per rad of steer
    trail: 0.021,         // m caster + pneumatic trail
    rough: 1, kick: 0.0022, chatter: 0.22, // steering feel only: bumps in turns, bumps on the straight, front tyres skipping (est)
    tMotorUp: 0.09, tMotorDn: 0.04, tBrakeLag: 0.03
  };

  /* K1 staff set each kart's speed over the air (OTL lists 6 settings), so offer two */
  const KARTS = {
    standard: {},                                      // fitted to the 2023 onboard lap
    fast: { vGov: 13.6, power: 5200, fDrive: 900 }     // (est) sized so a near-perfect lap is close to K1's posted 22.294 s record
  };

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  /* Floor roughness as a share of wheel load, about -1..1. It depends only on position, so every lap has the same
     bumps in the same places. Slab joints sit on the 6.1 m grid that is drawn on the floor. (est) */
  const h2 = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 2147483648 - 1; };
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const a = h2(i, j), b = h2(i + 1, j), c = h2(i, j + 1), d = h2(i + 1, j + 1); return a + (b - a) * f + (c - a + (a - b - c + d) * f) * g; };
  const CB = Math.cos(22 * DEG), SB = Math.sin(22 * DEG), joint = q => { q = (q / 6.1 - Math.round(q / 6.1)) * 6.1 / 0.06; q *= q; return q > 9 ? 0 : (1 - 2 * q) * Math.exp(-q); };
  const rough = (x, y) => { const u = x * CB - y * SB, v = x * SB + y * CB; return 0.6 * noise(u / 0.3, v / 0.3) + 0.5 * noise(u / 0.15 + 40, v / 0.15) + 0.2 * noise(u / 0.07, v / 0.07 + 90) + 0.8 * (joint(u) + joint(v)); };

  class Kart {
    constructor(params) { this.feel = true; /* false skips the steering-feel maths, for karts nobody is holding */ this.p = Object.assign({}, DEFAULTS, params || {}); this.reset(0, 0, 0); }

    reset(x, y, yaw) {
      Object.assign(this, {
        x, y, yaw, vx: 0, vy: 0, r: 0, wl: 0, wr: 0,
        steerWheel: 0, thr: 0, brk: 0, stallT: 0, axf: 0, ayf: 0,
        sa: [0, 0, 0, 0], sk: [0, 0, 0, 0], fz: [0, 0, 0, 0], use: [0, 0, 0, 0],
        temp: 0.55, colTorque: 0, bump: 0, heave: 0, chat: 0, chatA: 1, impact: 0, scrape: 0, hits: 0, taps: 0, speed: 0, ax: 0, ay: 0
      });
    }

    /* inp: steer = steering-wheel angle in radians (+right), throttle, brake 0..1 */
    step(dt, inp, walls) {
      const p = this.p, m = p.kartMass + p.driverMass, wb = p.wb;
      const a = wb * (1 - p.frontFrac), b = wb * p.frontFrac;

      this.steerWheel = clamp(inp.steer, -p.wheelLock, p.wheelLock);
      const d = this.steerWheel / p.wheelLock * p.lock;
      this.stallT = inp.brake > 0.06 && inp.throttle > 0.1 ? p.stall : Math.max(0, this.stallT - dt);
      const cut = inp.brake > 0.04 || this.stallT > 0 ? 0 : inp.throttle;
      this.thr += (cut - this.thr) * Math.min(1, dt / (cut > this.thr ? p.tMotorUp : p.tMotorDn));
      this.brk += (inp.brake - this.brk) * Math.min(1, dt / p.tBrakeLag);

      // --- wheel loads (FL, FR, RL, RR) ---
      const W = m * G, longT = m * this.axf * p.hcg / wb;
      const Ff = clamp(W * p.frontFrac - longT, 0, W), Fr = W - Ff;
      const latM = m * this.ayf * p.hcg;           // + = accelerating right, loads left side
      const lf = latM * 0.46 / p.tf, lr = latM * 0.54 / p.tr;
      // caster: steering right pushes the inside (right) front down and unloads the inside rear
      const j = p.jack * d * W * 0.5;
      let z0 = Ff / 2 + lf - j, z1 = Ff / 2 - lf + j, z2 = Fr / 2 + lr + j, z3 = Fr / 2 - lr - j;
      if (z0 < 0) { z1 += z0; z0 = 0; } if (z1 < 0) { z0 += z1; z1 = 0; }
      if (z2 < 0) { z3 += z2; z2 = 0; } if (z3 < 0) { z2 += z3; z3 = 0; }
      const Z = this.fz; Z[0] = z0; Z[1] = Math.max(0, z1); Z[2] = z2; Z[3] = Math.max(0, z3);

      // --- Ackermann (partial, kart style) ---
      let dl = d, dr = d;
      if (Math.abs(d) > 1e-4) {
        const R = wb / Math.tan(d);
        dl = d + 0.7 * (Math.atan(wb / (R + p.tf / 2)) - d);
        dr = d + 0.7 * (Math.atan(wb / (R - p.tf / 2)) - d);
      }

      // --- tyres ---
      const zRef = W / 4, muW = p.mu * (0.93 + 0.07 * this.temp) * (inp.grip || 1);
      const px = [a, a, -b, -b], py = [-p.tf / 2, p.tf / 2, -p.tr / 2, p.tr / 2], dd = [dl, dr, 0, 0];
      let X = 0, Y = 0, N = 0, slipPow = 0, tCol = 0, slide = 0; const fx = [0, 0, 0, 0], al = [0, 0];
      for (let i = 0; i < 4; i++) {
        const cx = this.vx - this.r * py[i], cy = this.vy + this.r * px[i];
        const c = Math.cos(dd[i]), s = Math.sin(dd[i]);
        const u = cx * c + cy * s, v = -cx * s + cy * c;
        const w = i < 2 ? u : (i === 2 ? this.wl : this.wr) * p.rw;
        // relaxation: slip states follow the contact patch, stable down to standstill
        const den = Math.max(Math.abs(u), 0.6), rate = Math.min(1, dt * (Math.abs(u) + Math.abs(v) + Math.abs(w - u) + 0.8) / p.relax);
        this.sa[i] += (-v / den - this.sa[i]) * rate;
        this.sk[i] += ((w - u) / den - this.sk[i]) * rate;
        const na = Math.tan(clamp(Math.atan(this.sa[i]), -1.45, 1.45)) / Math.tan(p.alphaPk), nk = this.sk[i] / p.kappaPk;
        const rho = Math.hypot(na, nk); let Fx = 0, Fy = 0;
        if (rho > 1e-6 && Z[i] > 0) {
          const mu = muW * (1 - p.loadSens * (Z[i] / zRef - 1));
          const B = Math.tan(Math.PI / 2 / p.shapeC);
          const mag = Math.max(Math.sin(p.shapeC * Math.atan(B * rho)), 0.80 * Math.min(1, rho)) * mu * Z[i];
          Fx = mag * nk / rho; Fy = mag * na / rho;
        }
        this.use[i] = rho;
        if (i < 2) { const T = p.trail * (rho > 1 ? Math.max(0.45, 1.35 - 0.35 * rho) : 1); tCol += Fy * T; al[i] = Fy * T; slide = Math.max(slide, Math.abs(v)); Fx -= p.crr * Z[i] * Math.tanh(u * 4); }
        fx[i] = Fx;
        slipPow += Math.abs(Fy * v) + Math.abs(Fx * (w - u));
        const bx = Fx * c - Fy * s, by = Fx * s + Fy * c;
        X += bx; Y += by; N += px[i] * by - py[i] * bx;
      }

      // --- driveline ---
      const vw = 0.5 * (this.wl + this.wr) * p.rw;
      let thrust = this.thr * Math.min(p.fDrive, p.power / Math.max(Math.abs(vw), 1));
      thrust *= clamp((p.vGov - vw) / 0.9, 0, 1);
      thrust -= (1 - this.thr) * p.regen * Math.tanh(vw);
      const tDrive = thrust * p.rw / 2;
      const tl = clamp(p.lsd * (this.wl - this.wr), -p.lsdMax, p.lsdMax);
      const tb = p.tBrake * Math.pow(this.brk, p.brakeMap) / 2;
      const spin = (w, F, z, t) => {
        w += (t - F * p.rw - p.crr * z * p.rw * Math.tanh(w)) / p.iw * dt;
        const db = tb / p.iw * dt; return Math.abs(w) <= db ? 0 : w - Math.sign(w) * db;
      };
      this.wl = spin(this.wl, fx[2], Z[2], tDrive - tl);
      this.wr = spin(this.wr, fx[3], Z[3], tDrive + tl);

      // --- body ---
      const V = Math.hypot(this.vx, this.vy);
      X -= p.cda * V * this.vx; Y -= p.cda * V * this.vy;
      const ax = X / m, ay = Y / m; this.ax = ax; this.ay = ay;
      const izz = p.izz * (0.7 + 0.3 * p.driverMass / 77);
      this.vx += (ax + this.r * this.vy) * dt; this.vy += (ay - this.r * this.vx) * dt; this.r += N / izz * dt;
      const k = Math.min(1, dt / 0.045); this.axf += (ax - this.axf) * k; this.ayf += (ay - this.ayf) * k;
      const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
      this.x += (this.vx * c - this.vy * s) * dt; this.y += (this.vx * s + this.vy * c) * dt; this.yaw += this.r * dt;
      this.speed = Math.hypot(this.vx, this.vy);

      // tyre temperature index 0..1: warms with sliding work, cools slowly
      this.temp = clamp(this.temp + (slipPow / 52000 - (this.temp - 0.2) * 0.012) * dt, 0, 1);

      // steering column: self-aligning + caster weight, + = pushes the wheel right
      const ratio = p.lock / p.wheelLock;
      this.colTorque = (-tCol - Math.sin(d) * (Z[0] + Z[1]) * 0.011) * ratio * 2.4;

      // What the driver feels on top of that: bump. No suspension, so every bump changes the load on the front tyres, and
      // the tyre's pull on the wheel changes with it. In a straight line left and right mostly cancel; in a turn the
      // loaded outside tyre does not. Past its grip the front also skips across the floor (chatter). Feel only: it never
      // alters the kart's path, so lap times and reference laps stay valid.
      if (this.feel) {
      const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), ramp = Math.min(1, this.speed / 4), g = [0, 0];
      for (let i = 0; i < 2; i++) g[i] = ramp * rough(this.x + cy * a - sy * py[i], this.y + sy * a + cy * py[i]);
      const s0 = clamp((Math.max(this.use[0], this.use[1]) - 0.7) / 0.6, 0, 1) * ramp;
      this.chat += dt * clamp(slide / 0.055, 9, 24); if (this.chat >= 1) { this.chat -= 1; this.chatA = 0.6 + 0.8 * Math.random(); }
      const ph = this.chat * 2 * Math.PI, skip = p.chatter * s0 * this.chatA * (Math.sin(ph) + 0.4 * Math.sin(2 * ph));
      this.bump = -(p.rough * (al[0] * g[0] + al[1] * g[1]) + p.kick * (Z[0] * g[0] - Z[1] * g[1]) + skip * tCol) * ratio * 2.4;
      this.heave = 0.5 * (g[0] + g[1]);
      }

      this.impact *= Math.exp(-dt * 7); this.scrape *= Math.exp(-dt * 14);
      if (walls) this._collide(walls, m, izz, dt);
    }

    _collide(walls, m, izz) {
      // bumper outline: circles along the body, 2.0 m x 1.4 m overall
      for (let q = -1; q <= 1; q++) {
        const o = q * 0.32, R = 0.68, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
        const h = walls.hit(this.x + c * o, this.y + s * o, R); if (!h) continue;
        this.x += h.nx * h.pen; this.y += h.ny * h.pen;
        const rx = c * o - h.nx * R, ry = s * o - h.ny * R;
        let wx = this.vx * c - this.vy * s, wy = this.vx * s + this.vy * c;
        const cvx = wx - this.r * ry, cvy = wy + this.r * rx, vn = cvx * h.nx + cvy * h.ny;
        if (vn >= 0) continue;
        const rn = rx * h.ny - ry * h.nx, tx = -h.ny, ty = h.nx, rt = rx * ty - ry * tx, vt = cvx * tx + cvy * ty;
        const e = vn < -0.8 ? 0.22 : 0, jn = -(1 + e) * vn / (1 / m + rn * rn / izz);
        const jt = clamp(-vt / (1 / m + rt * rt / izz), -0.28 * jn, 0.28 * jn);
        const jx = jn * h.nx + jt * tx, jy = jn * h.ny + jt * ty;
        wx += jx / m; wy += jy / m; this.r += (rx * jy - ry * jx) / izz;
        this.vx = wx * c + wy * s; this.vy = -wx * s + wy * c;
        if (vn < -0.7) { if (this.impact < 0.05) this.hits++; this.impact = Math.min(1, this.impact + -vn * 0.16); this.hitSide = Math.sign(h.nx * -s + h.ny * c); }
        this.scrape = Math.min(1, Math.abs(vt) / 8);
      }
    }
  }

  /* Wall segments in a uniform grid */
  class Walls {
    constructor(loops) {
      this.cell = 1.5; this.g = new Map(); this.segs = [];
      for (const P of loops) P.forEach((a, i) => {
        const b = P[(i + 1) % P.length], id = this.segs.push([a[0], a[1], b[0] - a[0], b[1] - a[1]]) - 1, M = 1.0, C = this.cell;
        for (let x = Math.floor((Math.min(a[0], b[0]) - M) / C); x <= Math.floor((Math.max(a[0], b[0]) + M) / C); x++)
          for (let y = Math.floor((Math.min(a[1], b[1]) - M) / C); y <= Math.floor((Math.max(a[1], b[1]) + M) / C); y++) {
            const k = x * 4096 + y; let L = this.g.get(k); if (!L) this.g.set(k, L = []); L.push(id);
          }
      });
    }
    hit(x, y, R) {
      const L = this.g.get(Math.floor(x / this.cell) * 4096 + Math.floor(y / this.cell)); if (!L) return null;
      let bd = R * R, nx = 0, ny = 0;
      for (const id of L) {
        const s = this.segs[id], q = s[2] * s[2] + s[3] * s[3] || 1e-9;
        const t = clamp(((x - s[0]) * s[2] + (y - s[1]) * s[3]) / q, 0, 1), dx = x - s[0] - t * s[2], dy = y - s[1] - t * s[3], d = dx * dx + dy * dy;
        if (d < bd) { bd = d; nx = dx; ny = dy; }
      }
      const d = Math.sqrt(bd); return d < R && d > 1e-6 ? { nx: nx / d, ny: ny / d, pen: R - d } : null;
    }
  }

  /* Distance around the lap, measured on the centreline from the start line */
  class Progress {
    constructor(center) {
      this.c = center; this.cum = [0]; const n = center.length;
      for (let i = 0; i < n; i++) { const a = center[i], b = center[(i + 1) % n]; this.cum.push(this.cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
      this.total = this.cum[n];
    }
    find(x, y, hint) {
      const n = this.c.length, wide = hint == null, lo = wide ? 0 : hint - 12, hi = wide ? n - 1 : hint + 12; let bd = 1e9, out = null;
      for (let k = lo; k <= hi; k++) {
        const i = (k % n + n) % n, a = this.c[i], b = this.c[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], q = dx * dx + dy * dy || 1e-9;
        const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / q, 0, 1), ex = x - a[0] - t * dx, ey = y - a[1] - t * dy, d = ex * ex + ey * ey;
        if (d < bd) { bd = d; out = { idx: i, s: this.cum[i] + t * Math.sqrt(q), dist: Math.sqrt(d), heading: Math.atan2(dy, dx) }; }
      }
      return out;
    }
  }

  root.KartPhysics = { Kart, Walls, Progress, DEFAULTS, KARTS };
})(typeof window !== "undefined" ? window : globalThis);
