/* Racing other karts: computer drivers, kart-to-kart contact, the grid, laps and the finishing order.
 * No drawing or page code in here, so tools/race-test.js can run whole races without a browser. */
(function (root) {
  "use strict";
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const HL = 1.0, HW = 0.70, OFF = 0.32, RAD = 0.68;   // half length and width of a kart; same bumper circles as the walls use
  const NAMES = ["Marco", "Jess", "Dante", "Priya", "Cole", "Nina", "Theo", "Rosa", "Eli"], NUM = [24, 7, 22, 3, 11, 16, 5, 19, 8, 31];
  const COLOURS = [[.92, .92, .92], [.90, .16, .12], [.16, .42, .90], [.98, .78, .10], [.16, .72, .34], [.96, .48, .10], [.62, .28, .82], [.10, .74, .80], [.95, .45, .66], [.55, .58, .62]];
  // pace of the slowest and quickest driver in the field; 1 is the reference lap
  const SKILL = { easy: [.66, .78], medium: [.79, .90], hard: [.91, .995] };

  /* Racing line plus how far a kart can move left or right of it before touching a barrier */
  class Field {
    constructor(line, walls) {
      const n = line.length; this.l = line; this.n = n; this.step = 0; this.nx = []; this.ny = []; this.left = []; this.right = [];
      for (let i = 0; i < n; i++) {
        const a = line[(i + n - 1) % n], b = line[(i + 1) % n], h = Math.hypot(b.x - a.x, b.y - a.y) || 1; this.step += h / 2 / n; this.nx.push(-(b.y - a.y) / h); this.ny.push((b.x - a.x) / h); // points right
        const reach = s => { let d = 0; while (d < 5 && !walls.hit(line[i].x + this.nx[i] * s * d, line[i].y + this.ny[i] * s * d, .84)) d += .1; return Math.max(0, d - .1); }; this.left.push(Math.max(0, reach(-1) - .25)); this.right.push(Math.max(0, reach(1) - .25));
      }
    }
    /* nearest point on the line, searching round the last one when there is one */
    find(x, y, hint) {
      const n = this.n; let bd = 1e9, bi = 0; const scan = (a, b) => { for (let q = a; q <= b; q++) { const j = (q % n + n) % n, d = (this.l[j].x - x) ** 2 + (this.l[j].y - y) ** 2; if (d < bd) { bd = d; bi = j; } } };
      if (hint != null) scan(hint - 8, hint + 12); if (bd > 16) scan(0, n - 1); return { i: bi, lat: (x - this.l[bi].x) * this.nx[bi] + (y - this.l[bi].y) * this.ny[bi] };
    }
    room(i, ahead, side) { let m = 9; const R = side < 0 ? this.left : this.right; for (let k = 0; k <= ahead; k += 2) m = Math.min(m, R[(i + k) % this.n]); return m; }
  }

  class Bot {
    constructor(field, ref, pace, seed) { this.f = field; this.base = pace; this.lane = 0; this.want = 0; this.hold = 0; this.boxed = 0; this.t = 0; this.sd = seed * 7919 + 13; this.lapse = 8 + this.rnd() * 25; this.ph = this.rnd() * 6; const a = this.ap = new root.Autopilot(ref.line, pace, ref.gains); a.aim = i => { const L = field.l[i], o = clamp(this.lane, -field.left[i], field.right[i]); return { x: L.x + field.nx[i] * o, y: L.y + field.ny[i] * o }; }; }
    rnd() { return (this.sd = this.sd * 48271 % 2147483647) / 2147483647; }
    /* 50 times a second: where to be across the track, and whether to hold back */
    think(me, all, dt) {
      const cars = all.filter(c => !c.gone);
      const f = this.f, i = me.li, k = me.kart; this.t += dt; this.hold -= dt; let want = this.hold > 0 ? this.want : 0, cap = null, busy = false, block = null;
      const near = []; for (const o of cars) if (o !== me && o.li != null) { const g = ((o.li - i) % f.n + f.n * 1.5) % f.n - f.n / 2; near.push({ o, gap: g * f.step, d: o.lat - me.lat, v: o.kart.speed }); }
      for (const q of near) {
        if (q.gap < -2.3 || q.gap > 9) continue; const side = Math.sign(-q.d) || (me.slot & 1 ? 1 : -1);
        if (Math.abs(q.gap) <= 2.3) { // alongside: leave a kart's width
          if (Math.abs(q.d) < 1.75) { want = q.o.lat + side * 1.7; busy = true; if (side > 0 ? want > f.room(i, 6, 1) : want < -f.room(i, 6, -1)) { if (q.gap > -.4) cap = Math.min(cap == null ? 99 : cap, q.v - .5); } }
        } else if (Math.abs(q.d) < 1.5 && (!block || q.gap < block.gap)) block = q;
      }
      if (block) {
        const closing = k.speed - block.v, near2 = block.gap < 6.5; this.boxed = near2 ? this.boxed + dt : 0;
        if (near2 && this.hold <= 0 && !busy && (closing > .25 || this.boxed > 1.2)) { // look for a way past
          let best = null; for (const s of [-1, 1]) { const w = block.o.lat + s * 1.75, r = f.room(i, 26, s); if (s > 0 ? w > r : w < -r) continue; if (near.some(q => q.o !== block.o && q.gap > -2.6 && q.gap < block.gap + 3 && Math.abs(q.o.lat - w) < 1.5)) continue; const c = Math.abs(w - me.lat); if (!best || c < best.c) best = { w, c }; }
          if (best) { this.want = want = best.w; this.hold = 1.8; this.boxed = 0; }
        }
        const free = Math.abs(block.d) > 1.4; if (!free) cap = Math.min(cap == null ? 99 : cap, Math.max(.8, block.v + (block.gap - 2.6) * 1.1));
      } else this.boxed = 0;
      const rate = 1.9 * dt; this.lane += clamp(want - this.lane, -rate, rate); this.lane = clamp(this.lane, -f.left[i], f.right[i]);
      // no two laps the same: a slow drift in pace and a small lapse now and then
      this.lapse -= dt; if (this.lapse < -.7) this.lapse = 12 + this.rnd() * 30; const a = this.ap;
      a.pace = this.base * (1 + .010 * Math.sin(this.t * .31 + this.ph)) * (this.lapse < 0 ? .93 : 1) * (1 - .03 * Math.abs(this.lane) - .06 * clamp(Math.abs(me.lat - this.lane) - .35, 0, 1.6)); a.cap = cap; a.ub = cap != null && k.speed - cap > 1.2;
    }
  }

  /* Two karts touching. Only karts simulated here are moved; a friend's kart is moved on their own computer. */
  function touch(A, B) {
    const a = A.kart, b = B.kart, dx = b.x - a.x, dy = b.y - a.y; if (dx * dx + dy * dy > 4.2) return 0;
    const ca = Math.cos(a.yaw), sa = Math.sin(a.yaw), cb = Math.cos(b.yaw), sb = Math.sin(b.yaw); let pen = 0, nx, ny, ox, oy, px, py;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const ax = a.x + ca * OFF * i, ay = a.y + sa * OFF * i, bx = b.x + cb * OFF * j, by = b.y + sb * OFF * j, ex = bx - ax, ey = by - ay, d = Math.hypot(ex, ey), p = 2 * RAD - d; if (p > pen && d > 1e-6) { pen = p; nx = ex / d; ny = ey / d; ox = ax + nx * RAD; oy = ay + ny * RAD; } }
    if (!pen) return 0; const mine = !A.remote, his = !B.remote, sh = mine && his ? .5 : 1; if (mine) { a.x -= nx * pen * sh; a.y -= ny * pen * sh; } if (his) { b.x += nx * pen * sh; b.y += ny * pen * sh; }
    const vel = (k, c, s) => [k.vx * c - k.vy * s - k.r * (oy - k.y), k.vx * s + k.vy * c + k.r * (ox - k.x)], va = vel(a, ca, sa), vb = vel(b, cb, sb), rx = vb[0] - va[0], ry = vb[1] - va[1], vn = rx * nx + ry * ny; if (vn >= 0) return 0;
    const M = k => k.p ? k.p.kartMass + k.p.driverMass : 292, I = k => k.p ? k.p.izz * (.7 + .3 * k.p.driverMass / 77) : 56, ma = M(a), mb = M(b), ia = I(a), ib = I(b), tx = -ny, ty = nx, arm = (k, ux, uy) => (ox - k.x) * uy - (oy - k.y) * ux;
    const na = arm(a, nx, ny), nb = arm(b, nx, ny), ta = arm(a, tx, ty), tb = arm(b, tx, ty), jn = -(1 + (vn < -.6 ? .25 : 0)) * vn / (1 / ma + 1 / mb + na * na / ia + nb * nb / ib), jt = clamp(-(rx * tx + ry * ty) / (1 / ma + 1 / mb + ta * ta / ia + tb * tb / ib), -.18 * jn, .18 * jn);
    const push = (k, c, s, g, m, inr, u, v) => { const X = (jn * nx + jt * tx) * g, Y = (jn * ny + jt * ty) * g; const wx = k.vx * c - k.vy * s + X / m, wy = k.vx * s + k.vy * c + Y / m; k.vx = wx * c + wy * s; k.vy = -wx * s + wy * c; k.r += (jn * u + jt * v) * g / inr; if (k.p && vn < -.5) { if (k.impact < .05) k.taps++; k.impact = Math.min(1, k.impact - vn * .13); k.hitSide = Math.sign(g * (nx * -s + ny * c)) || 1; } };
    push(a, ca, sa, -1, ma, ia, na, ta); push(b, cb, sb, 1, mb, ib, nb, tb); A.hitNow = B.hitNow = true; return -vn;
  }

  /* A race. cars: {id, name, slot, kart, bot?, remote?, u, laps, best, last, fin}. Time runs from the green light; negative is the countdown. */
  class Race {
    /* a friend's kart: state is [t, x, y, yaw, vx, vy, r, steer, u] on the shared race clock */
    remote(c, s) { const n = { t: s[0], x: s[1], y: s[2], yaw: s[3], vx: s[4], vy: s[5], r: s[6] }; if (c.snap && n.t <= c.snap.t || n.t < c.hitT || n.t > this.t + 1) return; const k = c.kart, first = !c.heard; c.heard = this.t; c.snap = n; c.u = s[8]; k.steerRoad = s[7]; const p = Race.ahead(n, this.t), dx = k.x - p.x, dy = k.y - p.y, da = wrap(k.yaw - p.yaw); c.off = first || dx * dx + dy * dy > 6 ? [0, 0, 0] : [dx, dy, da]; }
    static ahead(s, t) { const g = clamp(t - s.t, 0, .35), m = s.yaw + s.r * g / 2, c = Math.cos(m), i = Math.sin(m); return { x: s.x + (s.vx * c - s.vy * i) * g, y: s.y + (s.vx * i + s.vy * c) * g, yaw: s.yaw + s.r * g }; }
    glide(c, dt) { const k = c.kart, s = c.snap, p = Race.ahead(s, this.t), f = Math.exp(-dt * 9); for (let i = 0; i < 3; i++) c.off[i] *= f; k.x = p.x + c.off[0]; k.y = p.y + c.off[1]; k.yaw = p.yaw + c.off[2]; k.vx = s.vx; k.vy = s.vy; k.r = s.r; k.speed = Math.hypot(s.vx, s.vy); c.spin = (c.spin || 0) + k.vx / .13 * dt; }
    /* after a bump, carry on from the predicted result until news from after the bump arrives */
    rebase(c) { if (this.t - c.hitT < .15) return; const k = c.kart; c.snap = { t: this.t, x: k.x, y: k.y, yaw: k.yaw, vx: k.vx, vy: k.vy, r: k.r }; c.off = [0, 0, 0]; c.hitT = this.t; }
    static paceFor(ratio) { const T = [[1, 1], [1.038, .9], [1.128, .78], [1.3, .66]]; for (let i = 1; i < 4; i++) if (ratio < T[i][0]) return T[i - 1][1] + (T[i][1] - T[i - 1][1]) * Math.max(0, ratio - T[i - 1][0]) / (T[i][0] - T[i - 1][0]); return .66; } // lap time over the reference lap, to a driver's pace
    constructor(o) { Object.assign(this, { laps: 10, t: -4.5, cars: [], done: false, contact: 0 }, o); this.L = this.prog.total; this.sub = 0; this.n = 0; }
    static slotPose(prog, T, slot) { // two-by-two behind the line
      const s = prog.total - 3.2 - slot * 2.5, i = Math.max(0, prog.cum.findIndex(v => v >= s)), n = T.center.length, a = T.center[i % n], b = T.center[(i + 2) % n], h = Math.atan2(b[1] - a[1], b[0] - a[0]), o = slot & 1 ? -1.25 : 1.25; return { x: a[0] - Math.sin(h) * o, y: a[1] + Math.cos(h) * o, yaw: h };
    }
    add(c) { const p = Race.slotPose(this.prog, this.track, c.slot); if (!c.remote) { c.kart.reset(p.x, p.y, p.yaw); c.kart.temp = .7; } Object.assign(c, { u: 0, laps: 0, best: null, last: null, fin: null, li: null, lat: 0, num: NUM[c.slot % NUM.length], col: COLOURS[c.slot % COLOURS.length], still: 0 }); const q = this.prog.find(p.x, p.y, null); c.hint = q.idx; c.sPrev = q.s; c.u = q.s > this.L / 2 ? q.s - this.L : q.s; c.lapAt = null; if (c.remote) { c.kart = { x: p.x, y: p.y, yaw: p.yaw, vx: 0, vy: 0, r: 0, speed: 0, steerRoad: 0 }; c.snap = { t: -99, ...c.kart }; c.off = [0, 0, 0]; c.hitT = -99; c.heard = null; } this.cars.push(c); if (c.bot) { const g = this.field.find(p.x, p.y, null); c.bot.lane = g.lat; c.li = c.bot.ap.i = g.i; c.lat = g.lat; } return c; }
    addBot(slot, id, name, pace, par) { const k = new root.KartPhysics.Kart(par); k.feel = false; k.p.driverMass = 66 + (slot * 37 % 26); return this.add({ id, name, slot, kart: k, bot: new Bot(this.field, this.ref, pace, slot + 1 + (this.seed || 0)) }); }
    static paces(skill, n, mine) { const [a, b] = mine ? [Race.paceFor(mine + .03), Race.paceFor(mine - .015)] : SKILL[skill] || SKILL.medium; return Array.from({ length: n }, (_, i) => n < 2 ? (a + b) / 2 : b - (b - a) * i / (n - 1)); } // quickest at the front
    /* one physics step for everything run on this computer. `me` is stepped by the page before this. */
    step(dt) {
      const go = this.t >= 0; let hit = 0; this.t += dt; this.sub += dt; const slow = this.sub >= .0195; if (slow) { for (const c of this.cars) if (!c.gone) { const g = this.field.find(c.kart.x, c.kart.y, c.li); c.li = g.i; c.lat = g.lat; } }
      for (const c of this.cars) if (c.remote) this.glide(c, dt);
      for (const c of this.cars) if (c.bot) { if (slow) c.bot.think(c, this.cars, this.sub); let d = c.bot.ap.drive(c.kart, dt); if (!go) d = { steer: 0, throttle: 0, brake: 0 }; else if (c.fin != null && this.t - c.fin > 1.5) d = { steer: d.steer, throttle: d.throttle * .35, brake: 0 }; if (go && this.t < (c.slot * .37 % 1) * .22 + .1) d = { steer: 0, throttle: 0, brake: 0 }; d.grip = this.grip || 1; if (go) c.kart.step(dt, d, this.walls); c.spin = (c.spin || 0) + c.kart.vx / .13 * dt; }
      if (slow) this.sub = 0;
      for (let i = 0; i < this.cars.length; i++) for (let j = i + 1; j < this.cars.length; j++) { const A = this.cars[i], B = this.cars[j]; if (A.remote && B.remote || this.away(A) || this.away(B)) continue; const v = touch(A, B); if (v > hit) hit = v; if (v > 0) { if (A.remote) this.rebase(A); if (B.remote) this.rebase(B); } } this.contact = Math.max(this.contact, hit);
      if (++this.n % 10 === 0) for (const c of this.cars) if (c.bot) this.track1(c, .01);
    }
    away(c) { return c.gone || c.remote && this.t > 1 && (c.heard == null || this.t - c.heard > 1.5); } // no contact with a kart we have lost touch with
    /* laps for one kart, 100 times a second */
    track1(c, dt) {
      const k = c.kart, q = this.prog.find(k.x, k.y, c.hint); let ds = q.s - c.sPrev; if (ds > this.L / 2) ds -= this.L; if (ds < -this.L / 2) ds += this.L; c.sPrev = q.s; c.hint = q.idx; const u0 = c.u; c.u += ds;
      if (Math.floor(c.u / this.L) > Math.floor(u0 / this.L) && c.u >= 0 && Math.floor(c.u / this.L) > (c.top == null ? -1 : c.top)) { c.top = Math.floor(c.u / this.L); this.cross(c, this.t - (ds > 1e-6 ? (c.u - c.top * this.L) / ds * dt : 0), c.top); }
      if (this.t > 1 && k.speed < .5) c.still += dt; else c.still = Math.max(0, c.still - dt * 4); if (c.bot && c.still > 2.2) { c.still = 1.9; this.unstick(c, q); }
      if (c.bot && !Number.isFinite(k.x + k.vx + k.r)) { const a = this.track.center[c.hint]; k.reset(a[0], a[1], 0); this.unstick(c, this.prog.find(a[0], a[1], c.hint)); }
    }
    cross(c, t, laps) { if (c.fin != null) return; if (c.lapAt != null) { c.last = t - c.lapAt; if (c.best == null || c.last < c.best) c.best = c.last; } c.lapAt = t; c.laps = laps; if (laps >= this.laps || this.cars.some(o => o.fin != null && o.fin < t)) { c.fin = t; } if (this.onLap) this.onLap(c); }
    unstick(c, q) { const a = this.track.center[q.idx]; if (this.cars.some(o => o !== c && Math.hypot(o.kart.x - a[0], o.kart.y - a[1]) < 2.4)) return; const k = c.kart, T = k.temp, h = k.hits, w = k.taps; k.reset(a[0], a[1], q.heading); k.temp = T; k.hits = h; k.taps = w; c.still = 0; c.freed = (c.freed || 0) + 1; if (c.bot) { c.bot.ap.i = null; c.bot.ap.st = 0; c.bot.lane = this.field.find(a[0], a[1], null).lat; c.li = null; } }
    /* finishers in order of laps then time, everyone else by distance */
    order() { return this.cars.slice().sort((a, b) => (a.gone && a.fin == null) - (b.gone && b.fin == null) || (a.fin != null && b.fin != null ? b.laps - a.laps || a.fin - b.fin : a.fin != null ? -1 : b.fin != null ? 1 : b.u - a.u)); }
    place(c) { return this.order().indexOf(c) + 1; }
    get winner() { return this.cars.reduce((m, c) => c.fin != null && (m == null || c.fin < m) ? c.fin : m, null); }
    get over() { return this.cars.every(c => c.fin != null || c.gone) || this.winner != null && this.t > this.winner + 45; }
  }
  root.Racing = { Race, Field, Bot, touch, SKILL, NAMES, NUM, COLOURS, wrap };
})(typeof window !== "undefined" ? window : globalThis);
