(function () {
  "use strict";
  const $ = id => document.getElementById(id), T = window.TRACK, R = window.RACELINE, REFS = window.REFERENCES, { Kart, Walls, Progress, DEFAULTS: KD, KARTS } = window.KartPhysics, { Input, Calibration, ForceLink, store } = window.K1Input, Coach = window.Coach, { Race, Field, NAMES } = window.Racing, { Room, cleanName, cleanCode } = window.Online;
  const DT = .001, clamp = (v, a, b) => v < a ? a : v > b ? b : v, fmt = t => t == null ? "–" : t >= 60 ? Math.floor(t / 60) + ":" + (t % 60).toFixed(3).padStart(6, "0") : t.toFixed(3);
  let gfx; try { gfx = new Renderer($("view"), T, R); } catch (e) { $("fatal").hidden = false; $("fatal").textContent = e.message; throw e; }

  const DEF = { mode: "practice", drill: 0, line: true, ghost: "beat", kart: "standard", weight: 170, grip: 100, fov: 58, eye: 86, head: 60, scale: 100, vol: 60, ffb: 50, ffbDamp: 25, ffbBump: 60, ffbInv: false, ffbOk: false, cam: 0, name: "", raceLaps: 8, bots: 6, skill: "medium" };
  const set = Object.assign({}, DEF, store.get("k1sd.settings") || {}), saveSet = () => store.set("k1sd.settings", set);
  const walls = new Walls([T.outer, T.inner]), prog = new Progress(T.center), L = prog.total, input = new Input(), link = new ForceLink(), snd = new Sound(), kart = new Kart();
  let REF = REFS[set.kart] || REFS.standard;
  const CH = () => window.CHALLENGE && window.CHALLENGE.kart === set.kart && set.grip <= window.CHALLENGE.grip ? window.CHALLENGE : null; // the time to beat, when the kart settings are comparable
  const bestKey = () => "k1sd.best2." + set.kart + "." + set.weight + "." + set.grip;
  let race = null, me = null, room = null, cool = null, resT = 0, fields = {}, best = store.get(bestKey()), driving = false, started = false, demo = null, sess, calib = null, force = 0, jolt = 0, ffbProbe = null, bumps = [], bAcc = 0, bN = 0, shake = 0, spin = [0, 0], look = 0, lean = 0, chase = 0, acc = 0, tPrev = 0, toastT = 0, wrongT = 0, lastSmp = 0;

  function applyKart() { if (!KARTS[set.kart]) set.kart = "standard"; Object.assign(kart.p, KD, KARTS[set.kart]); if (REF !== REFS[set.kart] || !applyKart.on) { REF = REFS[set.kart]; gfx.setLine(R.lines[set.kart]); applyKart.on = true; } kart.p.driverMass = set.weight * .4536; }
  function newSession(net) { race = me = cool = null; $("tags").textContent = ""; sess = { laps: [], u: 0, sPrev: null, hint: null, t: 0, lapStart: null, tr: [], hits: 0, clean: true, done: false, review: null }; best = store.get(bestKey()); applyKart(); demo = set.mode === "demo" ? new Autopilot(REF.line, 1, REF.gains) : null; place(); if (set.mode === "bots") botRace(); else if (net) netRace(net); $("resTab").hidden = !race; if (!race) $("results").hidden = true; }
  function makeRace(laps, grip, seed) { const f = fields[set.kart] = fields[set.kart] || new Field(REF.line, walls); race = new Race({ laps, track: T, prog, walls, field: f, ref: REF, grip, seed, onLap: lapDone }); }
  function botRace() {
    const n = Math.max(1, set.bots), mine = set.skill === "match" && best ? Math.max(1, best.time / REF.lap) : 0, P = Race.paces(set.skill === "match" ? "medium" : set.skill, n, mine), nm = NAMES.slice().sort(() => Math.random() - .5);
    makeRace(set.raceLaps, set.grip / 100, Math.floor(Math.random() * 1e6)); P.forEach((p, i) => race.addBot(i, "b" + i, nm[i], p, KARTS[set.kart])); me = race.add({ id: "me", name: cleanName(set.name || "You"), slot: n, kart }); afterGrid();
  }
  function netRace(m) { // same grid on every computer; the host's runs the bots
    makeRace(m.laps, m.grip, 1); const nb = m.grid.filter(g => g.bot).length, P = Race.paces(set.skill === "match" ? "medium" : room.opts.skill, nb); let b = 0;
    m.grid.forEach((g, i) => { if (g.bot && room.host) race.addBot(i, g.id, g.name, P[b++], KARTS[m.kart]); else if (g.id === room.id) me = race.add({ id: g.id, name: g.name, slot: i, kart }); else race.add({ id: g.id, name: g.name, slot: i, remote: true }); });
    race.at = m.at; race.net = true; race.t = (room.now() - m.at) / 1000; afterGrid();
  }
  function afterGrid() { const q = prog.find(kart.x, kart.y, null); sess.hint = q.idx; sess.sPrev = q.s; sess.u = q.s > L / 2 ? q.s - L : q.s; sess.lapIdx = Math.floor(sess.u / L); chase = kart.yaw; }
  /* a kart crossed the line: ours, or a bot run here */
  function lapDone(c) {
    if (race.net && !c.remote) room.lap(c.id, c); if (c !== me) return;
    if (c.fin != null) { cool = new Autopilot(REF.line, .55, REF.gains); const p = race.place(me); toast(p === 1 ? "You won!" : "Finished " + nth(p), "Best lap " + fmt(me.best), 5); resT = 3.5; }
    else if (c.laps > 0) toast(fmt(c.last), race.laps - c.laps === 1 ? "Last lap" : race.laps - c.laps + " laps to go", 2.5);
  }
  const nth = n => n + (n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"), css = c => "rgb(" + c.map(v => Math.round(v * 255)).join() + ")", raceOn = () => race && !race.over && (race.net || me.fin != null);
  /* Put the kart on the grid, or on the run-up to the drilled corner at reference speed */
  function place() {
    const d = +set.drill; sess.lapStart = null; sess.tr = []; sess.clean = true; sess.drillFrom = null;
    if (d && set.mode === "practice") {
      const c = R.corners[d - 1], s = (c.s - 17 + L) % L, p = REF.trace[Coach.indexAt(REF.trace, s)]; kart.reset(p[0], p[1], p[2]); kart.vx = kart.speed = p[3]; kart.wl = kart.wr = p[3] / kart.p.rw; kart.temp = .9; sess.drillFrom = s; sess.drillT = null;
    } else { const i = prog.cum.findIndex(v => v >= L - 6), a = T.center[i], b = T.center[i + 2]; kart.reset(a[0], a[1], Math.atan2(b[1] - a[1], b[0] - a[0])); if (demo) { kart.temp = 1; demo.i = null; demo.st = 0; } }
    const q = prog.find(kart.x, kart.y, null); sess.hint = q.idx; sess.sPrev = q.s; sess.u = q.s > L / 2 && !d ? q.s - L : 0; sess.hits = kart.hits; acc = 0;
  }
  /* Back on track where you stopped, pointing the right way. The current lap no longer counts. */
  function recover() { if (set.drill && set.mode === "practice") return place(); const q = prog.find(kart.x, kart.y, sess.hint), a = T.center[q.idx], t = kart.temp, h = kart.hits; kart.reset(a[0], a[1], q.heading); kart.temp = t; kart.hits = h; sess.clean = false; }

  function toast(title, text, s) { const e = $("toast"); e.textContent = ""; const b = document.createElement("b"); b.textContent = title; e.append(b, text || ""); e.classList.add("on"); toastT = s || 4; }

  function finishLap(time) {
    const lap = { time: +time.toFixed(3), tr: sess.tr }, hits = kart.hits - sess.hits; sess.hits = kart.hits;
    if (demo) return; if (race) { sess.laps.push({ time: lap.time, valid: sess.clean, hits }); return; } const valid = sess.clean; sess.laps.push({ time: lap.time, valid, hits });
    if (valid) {
      const C = Coach.compare(lap, { tr: REF.trace }, R.corners, L); sess.review = { C, lap, against: "the reference lap, " + fmt(REF.lap), hits };
      const w = C.slice().sort((a, b) => b.d - a.d)[0], dt = best ? lap.time - best.time : 0;
      const ch = CH(), won = ch && lap.time < ch.time && !(best && best.time < ch.time);
      if (!best || lap.time < best.time) { if (won) toast(fmt(lap.time) + "  You beat the time to beat!", (ch.time - lap.time).toFixed(3) + " s quicker than " + fmt(ch.time) + ".", 7); else toast(fmt(lap.time) + (best ? "  New best by " + (best.time - lap.time).toFixed(3) : "  First timed lap"), "Most time left: turn " + w.turn + ". " + w.tip, 5); best = { time: lap.time, tr: lap.tr }; store.set(bestKey(), best); }
      else toast(fmt(lap.time) + "  +" + dt.toFixed(3), "Biggest loss: turn " + w.turn + ", " + w.d.toFixed(2) + " s. " + w.tip, 5);
    } else toast(fmt(lap.time) + "  Not counted", "You were put back on track during this lap.", 4);
    if (set.mode === "race" && sess.laps.length >= 12) { sess.done = true; pause(); open("review"); }
  }

  function tick() {
    let st = input.steer, th = input.throttle, br = input.brake; if (demo) { const d = demo.drive(kart, DT); st = d.steer; th = d.throttle; br = d.brake; }
    if (race) {
      if (!driving) th = br = 0; if (cool) { const d = cool.drive(kart, DT); st = d.steer; th = d.throttle; br = 0; }
      if (race.t >= 0) kart.step(DT, { steer: st, throttle: th, brake: br, grip: race.grip }, walls); else { kart.steerWheel = clamp(st, -kart.p.wheelLock, kart.p.wheelLock); kart.thr = th; kart.brk = br; } race.step(DT);
    } else kart.step(DT, { steer: st, throttle: th, brake: br, grip: set.grip / 100 }, walls); sess.t += DT;
    if (!Number.isFinite(kart.x + kart.vx + kart.r)) { if (race) { const c = T.center[sess.hint]; kart.reset(c[0], c[1], 0); recover(); } else place(); return; }
    spin[0] += kart.vx / .127 * DT; spin[1] += (kart.wl + kart.wr) / 2 * DT;
    if (++lastSmp < 10) return; lastSmp = 0; if (race && race.t >= 0) race.track1(me, .01); // lap logic at 100 Hz
    const q = prog.find(kart.x, kart.y, sess.hint); let ds = q.s - sess.sPrev; if (ds > L / 2) ds -= L; if (ds < -L / 2) ds += L; const u0 = sess.u; sess.u += ds; sess.sPrev = q.s; sess.hint = q.idx; sess.off = q;
    wrongT = Math.cos(kart.yaw - q.heading) < -.3 && kart.speed > 1 ? wrongT + .01 : 0;
    if (sess.drillFrom != null) { // drill: time the section, then go again
      if (sess.drillT == null) sess.drillT = sess.t; const c = R.corners[set.drill - 1];
      if (sess.u > 17 + 13) { const end = (sess.drillFrom + 30) % L, tr = { tr: REF.trace }, ref = (Coach.timeAt(tr, end) - Coach.timeAt(tr, sess.drillFrom) + REF.lap) % REF.lap, t = sess.t - sess.drillT, d = t - ref; toast("Turn " + c.turn + "  " + t.toFixed(3), (d > 0 ? "+" : "−") + Math.abs(d).toFixed(3) + " s against the reference", 2.5); place(); }
      return;
    }
    const cross = Math.floor(sess.u / L + 1e-9); if (sess.lapIdx == null || sess.lapStart == null) sess.lapIdx = Math.floor(u0 / L);
    if (cross > sess.lapIdx) { // interpolate the exact crossing
      const over = sess.u - cross * L, tc = sess.t - (ds > 1e-6 ? over / ds * .01 : 0); if (sess.lapStart != null) { sess.tr.push(sample(tc - sess.lapStart, L)); finishLap(tc - sess.lapStart); } sess.lapIdx = cross; sess.lapStart = tc; sess.tr = []; sess.clean = true; sess.hits = kart.hits; sess.n = 0; if (sess.done) return;
    }
    if (sess.lapStart != null) { const s = sess.u - sess.lapIdx * L, p = sess.tr[sess.tr.length - 1]; if (s >= 0 && sess.n++ % 4 === 0 && (!p || s > p[5])) sess.tr.push(sample(sess.t - sess.lapStart, s)); }
  }
  const sample = (t, s) => [kart.x, kart.y, kart.yaw, kart.speed, t, s, kart.steerWheel, kart.thr, kart.brk].map(v => +v.toFixed(3));

  function ffb(dt) {
    const hn = kart.hits + kart.taps; if (hn < ffb.h) ffb.h = hn; if (hn !== ffb.h) { ffb.h = hn; jolt = -(kart.hitSide || 1) * Math.min(1, kart.impact * 1.4); shake = Math.max(shake, kart.impact); input.rumble(kart.impact, .4, 180); } jolt *= Math.exp(-dt * 16); shake *= Math.exp(-dt * 9);
    let f = 0, out = null; const B = bumps; bumps = [];
    if (ffbProbe) f = ffbProbe.f; // already in device units
    else if (driving && set.ffbOk && input.source === "wheel") { // stays slack until the direction is known
      const lim = kart.p.wheelLock, over = Math.abs(input.steer) - lim;
      f = kart.colTorque / 42;
      f = f * set.ffb / 100 * 1.4 + jolt * set.ffb / 100; if (over > 0) f -= Math.sign(input.steer) * Math.min(.8, over * 5); // end stops of the kart's rack
      if (set.ffbBump > 0) { const a = Math.abs(f), k = .5; if (a > k) f = Math.sign(f) * (k + .25 * Math.tanh((a - k) / .25)); } // keep some of the motor free, or hard corners would hide the bumps
      f -= clamp(input.omega * .05, -.5, .5) * set.ffbDamp / 100; f *= set.ffbInv ? -1 : 1;
      const q = (set.ffbInv ? -1 : 1) / 42 * set.ffb / 100 * 1.4 * set.ffbBump / 60; out = B.map(b => clamp(b * q, -.6, .6)); // one value per 4 ms
    }
    force = clamp(f, -1, 1); link.send(force, out);
  }

  const mapC = $("map"), mg = mapC.getContext("2d"), mb = (() => { const xs = T.outer.map(p => p[0]), ys = T.outer.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), s = Math.min(330 / (x1 - x0), 190 / (y1 - y0)); return p => [180 + (p[0] - (x0 + x1) / 2) * s, 110 + (p[1] - (y0 + y1) / 2) * s]; })();
  const mapBase = document.createElement("canvas"); mapBase.width = 360; mapBase.height = 220; (() => { const g = mapBase.getContext("2d"), P = (Q, c) => { g.beginPath(); Q.forEach((p, i) => g[i ? "lineTo" : "moveTo"](...mb(p))); g.closePath(); g.fillStyle = c; g.fill(); }; P(T.outer, "#707276"); P(T.inner, "#1b1b1e"); g.font = "600 15px Bahnschrift,Segoe UI,sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#f3f2ee"; for (const c of R.corners) { const i = prog.cum.findIndex(v => v >= c.s); g.fillText(c.turn, ...mb(T.center[i])); } const a = mb(T.center[0]); g.fillStyle = "#fff"; g.fillRect(a[0] - 1.5, a[1] - 12, 3, 24); })();
  let lastHud = 0;
  const gapText = (c, ref) => c.gone && c.fin == null ? "left" : ref.fin != null && c.fin != null ? c.laps < ref.laps ? "+" + (ref.laps - c.laps) + (ref.laps - c.laps > 1 ? " laps" : " lap") : "+" + (c.fin - ref.fin).toFixed(1) : ref.u - c.u > L ? "+" + Math.floor((ref.u - c.u) / L) + " lap" : "+" + (Math.max(0, ref.u - c.u) / Math.max(4, ref.kart.speed)).toFixed(1);
  function raceHud() { // running order on the left, start lights in the middle
    const O = race.order(), ol = $("order"), n = Math.ceil(-race.t), C = $("count"); while (ol.children.length < O.length) { const li = document.createElement("li"); li.append(document.createElement("span"), document.createElement("i"), document.createElement("span"), document.createElement("em")); li.children[1].className = "chip"; ol.append(li); } while (ol.children.length > O.length) ol.lastChild.remove();
    O.forEach((c, i) => { const li = ol.children[i], q = li.children; li.className = c === me ? "me" : ""; q[0].textContent = i + 1; q[1].style.background = css(c.col); q[2].textContent = c.name; q[3].textContent = i ? race.t > 0 ? gapText(c, O[0]) : "" : race.t > 0 ? "Leader" : ""; });
    const show = race.t < 1.2 && race.t > -4.4; C.hidden = !show; if (show) { if (C.children.length !== 3) C.replaceChildren(...[0, 1, 2].map(() => document.createElement("i"))); C.className = race.t >= 0 ? "go" : ""; [...C.children].forEach((e, i) => e.className = n <= 3 - i ? "on" : ""); }
    return me.fin != null ? "Finished" : race.t < 0 ? "Get ready" : "Lap " + clamp(me.laps + 1, 1, race.laps) + " of " + race.laps;
  }
  function tags() { // names above nearby karts
    const box = $("tags"); let i = 0; if (race && driving && set.cam < 3) for (const c of race.cars) { if (c === me || c.gone) continue; const d = Math.hypot(c.kart.x - kart.x, c.kart.y - kart.y), p = d < 22 && gfx.project(c.kart.x, 1.38, c.kart.y); if (!p || p[0] < 0 || p[0] > 1 || p[1] < 0 || p[1] > 1) continue; const e = box.children[i] || box.appendChild(document.createElement("span")); i++; e.textContent = c.name; e.style.left = p[0] * 100 + "%"; e.style.top = p[1] * 100 + "%"; e.style.borderColor = css(c.col); e.style.opacity = clamp((22 - d) / 6, 0, 1); }
    while (box.children.length > i) box.lastChild.remove();
  }
  function results() {
    if (!race) return; const O = race.order(), t = $("resTable"), tr = (cells, tag, cls) => { const r = document.createElement("tr"); if (cls) r.className = cls; for (const x of cells) { const e = document.createElement(tag); if (x instanceof Node) e.append(x); else e.textContent = x; r.append(e); } t.append(r); }; t.textContent = "";
    $("resHead").textContent = me.fin == null ? "Race so far" : race.place(me) === 1 ? "You won" : "You finished " + nth(race.place(me)); tr(["", "Driver", "Laps", "Gap", "Best lap"], "th");
    O.forEach((c, i) => { const s = document.createElement("span"), k = document.createElement("i"); k.className = "chip"; k.style.background = css(c.col); s.append(k, c.name); tr([i + 1, s, c.laps, i ? gapText(c, O[0]) : c.fin != null ? fmt(c.fin) : "Leader", fmt(c.best)], "td", c === me ? "me" : ""); });
    $("resNote").textContent = race.over ? "Laps in a race don't change your practice best lap." : "Some karts are still racing.";
  }
  document.body.classList.toggle("bare", !!set.bare);
  function hud(now, ghost) {
    if (now - lastHud < 33) return; lastHud = now; const lt = sess.lapStart != null ? sess.t - sess.lapStart : null; $("now").textContent = lt == null ? "0.000" : lt.toFixed(1) + "";
    $("lapno").textContent = race ? raceHud() : demo ? "Reference lap" : sess.drillFrom != null ? "Turn " + set.drill + " drill" : set.mode === "race" ? "Lap " + Math.min(12, sess.laps.length + 1) + " of 12" : sess.lapStart == null ? "Out lap" : "Lap " + (sess.laps.length + 1) + (sess.clean ? "" : " (not counted)");
    const tgt = set.ghost === "beat" && CH() || (set.ghost === "ref" || !best ? { tr: REF.trace } : best), e = $("delta"); $("order").hidden = !race; document.querySelector("#board dl").hidden = !!race; if (race) { e.textContent = race.t > 0 || me.fin != null ? nth(race.place(me)) + " of " + race.cars.filter(c => !c.gone).length : ""; e.className = ""; } else if (lt != null && lt > .5 && !demo) { const s = sess.u - sess.lapIdx * L, d = lt - Coach.timeAt(tgt, s); e.textContent = (d >= 0 ? "+" : "−") + Math.abs(d).toFixed(2); e.className = d >= 0 ? "up" : "down"; } else e.textContent = "";
    const l = sess.laps[sess.laps.length - 1]; $("last").textContent = l ? fmt(l.time) : "–"; $("best").textContent = fmt(best && best.time); $("ref").textContent = fmt(REF.lap); $("beat").hidden = $("beatT").hidden = !CH(); if (CH()) $("beat").textContent = fmt(CH().time);
    $("mph").textContent = Math.round(kart.speed * 2.237); $("bThr").style.height = kart.thr * 100 + "%"; $("bBrk").style.height = kart.brk * 100 + "%"; $("bSt").style.left = 50 + kart.steerWheel / kart.p.wheelLock * 48 + "%"; $("wrong").style.display = wrongT > .7 ? "block" : "none";
    mg.clearRect(0, 0, 360, 220); mg.drawImage(mapBase, 0, 0); const dot = (x, y, c, r) => { mg.beginPath(); mg.arc(...mb([x, y]), r, 0, 7); mg.fillStyle = c; mg.fill(); mg.lineWidth = 2; mg.strokeStyle = "#141416"; mg.stroke(); }; if (ghost) dot(ghost.x, ghost.y, "#7fbcf2", 6); if (race) for (const c of race.cars) if (c !== me && !c.gone) dot(c.kart.x, c.kart.y, css(c.col), 6); dot(kart.x, kart.y, "#ff4a3d", 8);
  }

  function frame(now) {
    requestAnimationFrame(frame); const dt = Math.max(0, Math.min(.05, (now - tPrev) / 1000 || 0)); tPrev = now; input.poll(dt, kart.speed, kart.p.wheelLock);
    for (const a of input.takeActions()) act(a);
    if (race && race.net && room) { const e = (room.now() - race.at) / 1000 - acc - race.t; race.t += Math.abs(e) > .08 ? e : e * .03; }
    if (driving || raceOn()) { acc += dt; let n = 0; while (acc >= DT && (driving || raceOn()) && n++ < 60) { tick(); acc -= DT; bAcc += kart.bump; if (++bN === 4) { bumps.push(bAcc / 4); bAcc = bN = 0; } } }
    if (!race || !driving) bumps.length = Math.min(bumps.length, 14);
    if (race) { kart.impact = Math.max(0, kart.impact); if (resT > 0 && (resT -= dt) <= 0) { sess.done = true; if (driving) pause(); if ($("results").hidden) open("results"); } if (!driving && !$("results").hidden && now - (results.at || 0) > 400) { results.at = now; results(); } if (race.over && room && race.net && !race.told) { race.told = true; room.finished(); netUi(); } }
    if (room) { const st = (id, c, w) => [race.t, c.x, c.y, c.yaw, c.vx, c.vy, c.r, w, id.u].map(v => +v.toFixed(3)); room.pump(now, race && race.net ? st(me, kart, kart.steerRoad || 0) : null, race && race.net && room.host ? race.cars.filter(c => c !== me && !c.gone && (c.bot || c.heard != null)).map(c => [c.id, ...(c.bot ? st(c, c.kart, c.kart.steerWheel / kart.p.wheelLock * kart.p.lock) : [c.snap.t, c.snap.x, c.snap.y, c.snap.yaw, c.snap.vx, c.snap.vy, c.snap.r, c.kart.steerRoad, c.u])]) : []); }
    ffb(dt); snd.update(kart, driving); if (toastT > 0 && (toastT -= dt) <= 0) $("toast").classList.remove("on");
    const lt = sess.lapStart != null ? sess.t - sess.lapStart : null, G = set.ghost === "off" || demo || lt == null || !started ? null : set.ghost === "beat" && CH() || (set.ghost === "ref" ? { tr: REF.trace } : best); let gh = G ? Coach.poseAt(G, lt) : null;
    if (gh) { gh.st = (gh.st || 0) / kart.p.wheelLock * kart.p.lock; if (Math.hypot(gh.x - kart.x, gh.y - kart.y) < 1.6 && set.cam === 0) gh = null; }
    const h = set.head / 100, k = Math.min(1, dt * 7); look += (clamp(kart.steerWheel * .16 + kart.r * .09, -.4, .4) * h - look) * k; lean += (clamp(-kart.ayf * .006, -.07, .07) * h - lean) * k; let dy = kart.yaw - chase; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); chase += dy * Math.min(1, dt * 6);
    const rough = Math.min(1, kart.speed / 11) * h, sh = [(Math.random() - .5) * (.0012 * rough + shake * .02) - kart.axf * .0022 * h, (Math.random() - .5) * (.0008 * rough + shake * .03) + kart.heave * .0045 * h];
    kart.steerRoad = kart.steerWheel / kart.p.wheelLock * kart.p.lock; const menu = !driving && !started;
    gfx.scale = set.scale / 100; const others = race && !menu ? race.cars.filter(c => c !== me && !c.gone).map(c => ({ x: c.kart.x, y: c.kart.y, yaw: c.kart.yaw, col: c.col, spin: c.spin || 0, steer: c.bot ? c.kart.steerWheel / kart.p.wheelLock * kart.p.lock : c.kart.steerRoad })) : null;
    gfx.draw({ kart, others, col: race && me.col, ghost: race ? null : gh, line: set.line, spin, cam: { mode: menu ? 3 : set.cam, inset: menu && innerWidth > 900 ? 364 : 0, fov: set.fov, height: set.eye / 100, look, lean, shake: sh, roll: 0, chase: kart.yaw - chase } });
    tags(); if (driving) hud(now, race ? null : gh); else menuLive();
  }
  function act(a) {
    if (calib && !driving && (a === "Enter" || a === "Space")) return; if (a === "Escape" || a === "KeyP") return driving ? pause() : started && !sess.done && resume(); if (!driving) return;
    if (a === "KeyR") recover(); else if (a === "KeyH") { set.bare = !set.bare; document.body.classList.toggle("bare", set.bare); saveSet(); } else if (a === "KeyC") { set.cam = (set.cam + 1) % 4; saveSet(); } else if (a === "KeyL") { set.line = !set.line; $("line").checked = set.line; saveSet(); } else if (a === "KeyG") { set.ghost = { best: "beat", beat: "ref", ref: "off", off: "best" }[set.ghost]; $("ghost").value = set.ghost; saveSet(); toast("Ghost", { best: "My best lap", beat: "Time to beat", ref: "Reference lap", off: "Off" }[set.ghost], 1.5); }
  }

  // ---------- menu ----------
  function resume() { calib = null; snd.start(); driving = started = true; document.body.classList.remove("menu"); document.activeElement && document.activeElement.blur(); acc = 0; }
  function pause() { driving = false; document.body.classList.add("menu"); $("go").textContent = sess.done ? race ? "Race again" : "Drive again" : "Resume"; $("restart").hidden = sess.done || !!(race && race.net); $("intro").textContent = race ? sess.done ? "Race finished. You came " + nth(race.place(me)) + "." : race.net ? "The race carries on while this menu is open." : "Paused." : sess.done ? "Session finished. Best lap " + fmt(Math.min(...sess.laps.map(l => l.time))) + "." : "Paused."; review(); netUi(); $("go").focus(); }
  $("go").onclick = () => { if (set.mode === "online") { if (race && race.net && !sess.done) return resume(); if (room && room.host) startNet(); return; } if (!started || sess.done || sess.mode !== set.mode) { newSession(); sess.mode = set.mode; } resume(); };
  $("restart").onclick = () => { newSession(); sess.mode = set.mode; resume(); };
  addEventListener("blur", () => { if (driving && !document.hasFocus() && !(race && race.net)) pause(); }); document.addEventListener("visibilitychange", () => { if (document.hidden && driving) pause(); });
  const tabs = document.querySelectorAll("nav button"); function open(id) { tabs.forEach(b => { const on = b.dataset.tab === id && $(id).hidden; b.setAttribute("aria-pressed", on); $(b.dataset.tab).hidden = !on; }); if (id === "wheel") wizard(); if (id === "review") review(); if (id === "results") results(); } tabs.forEach(b => b.onclick = () => open(b.dataset.tab));

  for (const c of R.corners) { const o = document.createElement("option"); o.value = c.turn; o.textContent = "Turn " + c.turn + (c.dir === "R" ? ", right" : ", left"); $("drill").append(o); }
  for (const id of ["mode", "kart", "drill", "line", "ghost", "weight", "grip", "fov", "eye", "head", "scale", "vol", "ffb", "ffbDamp", "ffbBump", "ffbInv", "name", "raceLaps", "bots", "skill"]) {
    const e = $(id), bool = e.type === "checkbox", rng = e.type === "range", show = () => { if (rng) e.nextElementSibling.textContent = e.value + (e.dataset.u || "%"); }; if (bool) e.checked = set[id]; else e.value = set[id]; show();
    e.addEventListener("input", () => { set[id] = bool ? e.checked : rng || id === "drill" || id === "raceLaps" || id === "bots" ? +e.value : e.value; show(); saveSet(); snd.vol = set.vol / 100; if (id === "weight" || id === "grip" || id === "kart") { applyKart(); best = store.get(bestKey()); if (sess) sess.clean = false; } if (id === "ffbInv") set.ffbOk = true; saveSet(); if (id === "drill" && started && !sess.done) place(); if (id === "mode" && started) $("go").textContent = sess.mode === set.mode && !sess.done ? "Resume" : "Drive"; if (id === "mode" && room && set.mode !== "online" && !(race && race.net && driving)) leaveRoom(); if (/^(mode|raceLaps|bots|skill|kart)$/.test(id)) { if (room && room.host) room.setOpts(netOpts()); netUi(); } });
  }
  $("clear").onclick = () => { try { localStorage.removeItem(bestKey()); } catch (e) { /* ignore */ } best = null; $("clear").textContent = "Best lap cleared"; setTimeout(() => { $("clear").textContent = "Clear my best lap"; }, 1500); };

  // ---------- racing with friends ----------
  const netOpts = () => ({ laps: set.raceLaps, bots: set.bots, skill: set.skill === "match" ? "medium" : set.skill, kart: set.kart });
  function netUi(err) {
    const on = set.mode === "online", inRace = race && race.net && !sess.done, G = $("go"); $("raceOpts").hidden = !on && set.mode !== "bots"; $("netBox").hidden = !on; $("hostOpts").hidden = on && !(room && room.host); $("skill").querySelector("[value=match]").disabled = on; $("bots").options[0].disabled = !on;
    const ch = CH(), P = $("challenge"); P.hidden = !ch || on || set.mode === "bots"; if (ch) { P.textContent = "Time to beat"; const b = document.createElement("b"); b.textContent = fmt(ch.time); P.append(b, best && best.time < ch.time ? "Beaten. Your best is " + fmt(best.time) + "." : "A real lap, driven with a steering wheel. Its ghost is on the track for you to chase."); }
    if (!on) { if (set.mode === "bots" && set.bots < 1) { set.bots = 1; $("bots").value = 1; } G.hidden = false; G.disabled = false; if (!driving && (!started || sess.mode !== set.mode)) G.textContent = set.mode === "bots" ? "Race" : "Drive"; return; }
    $("netOut").hidden = !!room; $("netIn").hidden = !room; $("name").disabled = !!room; if (err !== undefined) { $("netMsg").textContent = err || ""; $("netMsg").hidden = !err; }
    G.hidden = !room || !room.host && !inRace; $("restart").hidden = true; if (!room) return; const others = room.players.filter(p => p.id !== room.id).length, S = $("netState"); S.textContent = "";
    if (room.host) { const b = document.createElement("b"); b.textContent = room.code; S.append("Room code", b, room.status === "Open" ? "Send the code or the link to your friends. Keep this page open and in front." : room.status + "…"); G.textContent = inRace ? "Resume" : "Start race"; G.disabled = !inRace && (room.status === "Connecting" || !others && set.bots < 1 || room.racing && race && !race.over); }
    else { const o = room.opts; S.textContent = !room.players.length ? room.status + "…" : room.racing && !inRace ? "A race is on. You're in the next one." : "You're in room " + room.code + ". Waiting for the host to start: " + o.laps + " laps, " + o.bots + (o.bots === 1 ? " bot." : " bots."); G.textContent = "Resume"; G.disabled = false; }
    $("copyLink").hidden = false; const ul = $("players"); ul.textContent = ""; for (const p of room.players) { const li = document.createElement("li"); li.textContent = p.name + (p.id === 0 ? " (host)" : "") + (p.id === room.id ? " (you)" : ""); ul.append(li); }
  }
  const car = id => race && race.net && race.cars.find(c => c.id === id && c.remote), netCb = {
    change: () => netUi(), error: t => { room = null; netUi(t); },
    start(m) { if (!m.grid.some(g => g.id === room.id)) return; set.mode = "online"; if (set.kart !== m.kart) { set.kart = m.kart; $("kart").value = m.kart; } set.drill = 0; $("drill").value = 0; tabs.forEach(b => { b.setAttribute("aria-pressed", false); $(b.dataset.tab).hidden = true; }); newSession(m); sess.mode = "online"; resume(); },
    state(id, s) { const c = car(id); if (c && !c.gone) race.remote(c, s); },
    lap(id, m) { const c = car(id); if (!c || c.fin != null) return; c.laps = clamp(Math.round(m.laps), 0, race.laps); c.last = m.last; c.best = m.best; if (m.fin != null) c.fin = m.fin; },
    left(id) { const c = car(id); if (c) c.gone = true; },
    ended(t) { room = null; if (race && race.net) { if (me.fin == null && driving) { sess.done = true; pause(); } for (const c of race.cars) if (c.remote) c.gone = true; race.net = false; sess.done = true; } netUi(t); }
  };
  function startNet() { if (!room || room.racing && race && !race.over) return; const nb = Math.min(set.bots, 10 - room.players.length), nm = NAMES.slice().sort(() => Math.random() - .5), P = room.players.slice().sort(() => Math.random() - .5); room.opts = netOpts(); room.start({ at: performance.now() + 5500, laps: set.raceLaps, kart: set.kart, grip: set.grip / 100, grid: [...Array.from({ length: nb }, (_, i) => ({ id: "b" + i, name: nm[i], bot: true })), ...P.map(p => ({ id: p.id, name: p.name, bot: false }))] }); }
  function leaveRoom() { if (!room) return; const r = room; room = null; r.leave(); if (race && race.net) { race.net = false; sess.done = true; for (const c of race.cars) if (c.remote) c.gone = true; } netUi(""); }
  $("mkRoom").onclick = async () => { netUi(""); room = await Room.create(set.name, netCb); room.opts = netOpts(); netUi(); };
  $("joinRoom").onclick = async () => { const c = cleanCode($("code").value); if (c.length !== 6) return netUi("Enter the 6-character room code."); netUi(""); room = await Room.join(c, set.name, netCb); netUi(); };
  $("code").addEventListener("keydown", e => { if (e.key === "Enter") $("joinRoom").click(); }); $("leaveRoom").onclick = leaveRoom;
  $("copyLink").onclick = async () => { const b = $("copyLink"); try { await navigator.clipboard.writeText(room.link); b.textContent = "Link copied"; } catch (e) { b.textContent = "Copy failed"; } setTimeout(() => { b.textContent = "Copy invite link"; }, 1500); };
  addEventListener("pagehide", () => { if (room) room.leave(); });
  function invite() { const m = /^#join=([A-Za-z0-9]{6})$/.exec(location.hash); if (m && !room) { set.mode = $("mode").value = "online"; $("code").value = m[1].toUpperCase(); if (driving) pause(); netUi(""); (set.name ? $("joinRoom") : $("name")).focus(); } } addEventListener("hashchange", invite);

  function wizard() {
    const w = $("wizard"), pads = input.pads(); w.textContent = ""; const el = (t, x, c) => { const e = document.createElement(t); if (x) e.textContent = x; if (c) e.className = c; return e; };
    if (calib) {
      const s = Calibration.steps[calib.step], b = el("div", null, "step"); b.append(el("p", "Step " + (calib.step + 1) + " of " + Calibration.steps.length), el("strong", s.title), el("p", s.text)); if (calib.error) b.append(el("p", calib.error, "err"));
      const go = el("button", s.button ? "Skip" : "Continue"); go.onclick = () => { if (calib.next(s.button)) done(); wizard(); }; const x = el("button", "Cancel"); x.onclick = () => { calib = null; wizard(); }; const r = el("div", null, "row"); r.append(go, x); b.append(r); w.append(b); go.focus(); return;
    }
    if (!pads.length) { w.append(el("p", "No wheel found. Plug it in, then press any button on it so the browser can see it."), el("p", "Thrustmaster T150: set the switch on the base to PS3, plug in its power, then connect USB. Wait for it to finish spinning.", "note")); return; }
    for (const p of pads) { const c = input.calib(p), b = el("div", null, "step"); b.append(el("strong", nameOf(p.id)), el("p", ASLEEP.test(p.id) ? "The wheel has not finished starting. Set the base switch to PS3, then unplug and reconnect USB." : c ? "Set up and ready." : p.mapping === "standard" ? "Works as a gamepad. If this is a wheel, set it up." : "Not set up yet.")); const go = el("button", c ? "Set up again" : "Set up this wheel"); go.onclick = () => { calib = new Calibration(input, p); wizard(); }; b.append(go); if (c) { const f = el("button", "Forget"); f.onclick = () => { try { localStorage.removeItem("k1sd.wheel." + p.id); } catch (e) { /* ignore */ } wizard(); }; f.style.marginLeft = "8px"; b.append(f); } w.append(b); }
  }
  /* Known wheels: starting force settings, applied once and only if the sliders are untouched */
  const nameOf = id => T150.test(id) ? "Thrustmaster T150" : id.replace(/\s*\(.*$/, "") || "Controller";
  const T150 = /T150|044f.*b677/i, ASLEEP = /044f.*b65d|Thrustmaster FFB Wheel/i;
  function tune(id) { if (!T150.test(id) || set.ffb !== DEF.ffb || set.ffbDamp !== DEF.ffbDamp) return; set.ffb = 70; set.ffbDamp = 12; for (const k of ["ffb", "ffbDamp"]) { $(k).value = set[k]; $(k).nextElementSibling.textContent = set[k] + "%"; } saveSet(); $("ffbMsg").textContent = "Force settings adjusted for the T150. Next, detect the force direction."; }
  const done = () => { tune(calib.id); calib = null; };
  let padSig = null, lastLive = 0;
  function menuLive() {
    const now = performance.now(); if (now - lastLive < 50) return; lastLive = now; const sig = input.pads().map(p => p.id + !!input.calib(p)).join("|"); if (sig !== padSig) { padSig = sig; if (!calib) wizard(); }
    if (calib) { const r = calib.pollButton(); if (r) { if (r === "done") done(); wizard(); } }
    const a = input.active(); $("device").textContent = a.cal ? (link.state.ready && !set.ffbOk ? "Wheel ready, forces off. Detect the force direction under Wheel and pedals." : "Wheel ready: " + nameOf(a.pad.id)) : a.pad ? "Gamepad ready. Set up your wheel below if you have one." : input.pads().length ? "Wheel found. Set it up before you drive." : "No wheel found. Arrow keys work, or plug in a wheel and press a button on it.";
    $("live").hidden = !a.pad; const d = input.steer * 57.3, f = clamp(d / 95, -1, 1) * 50; $("lSt").style.left = 50 + Math.min(0, f) + "%"; $("lSt").style.width = Math.abs(f) + "%"; $("lStN").textContent = Math.round(d) + "°"; $("lTh").style.width = input.throttle * 100 + "%"; $("lThN").textContent = Math.round(input.throttle * 100) + "%"; $("lBr").style.width = input.brake * 100 + "%"; $("lBrN").textContent = Math.round(input.brake * 100) + "%";
    $("ffbState").textContent = !link.available ? "Off. Start the sim with “Play K1 Sim.cmd” to feel forces through the wheel." : !link.up ? "Helper not running. Start “Play K1 Sim.cmd” again." : link.state.ready ? (set.ffbOk ? "On: " : "Forces are off until you detect the direction. Connected: ") + link.state.name : link.state.error || "Waiting for a force feedback wheel."; $("ffbTest").disabled = !(link.state.ready && a.cal) || !!ffbProbe;
  }
  /* Nudge the wheel one way and see which way it goes */
  $("ffbTest").onclick = async () => {
    const m = $("ffbMsg"), wait = t => new Promise(r => setTimeout(r, t)); m.textContent = "Hands off the wheel."; ffbProbe = { f: 0 }; await wait(1500); const a = input.rawAngle; let mv = 0; for (const f of [.12, .2, .3, .4]) { ffbProbe.f = f; await wait(260); mv = input.rawAngle - a; if (Math.abs(mv) > .05) break; } ffbProbe.f = 0; await wait(80); ffbProbe = null;
    if (Math.abs(mv) < .03) { m.textContent = "The wheel did not move. Check its power supply, then try again."; return; } set.ffbOk = true; set.ffbInv = mv < 0; $("ffbInv").checked = set.ffbInv; saveSet(); m.textContent = "Done. Forces now push the right way.";
  };

  function review() {
    const v = sess && sess.review, t = $("revTable"), ol = $("lapList"); t.textContent = ""; ol.textContent = "";
    if (!v) $("revHead").textContent = "Finish a clean lap to see where you gain and lose time in each corner.";
    else {
      $("revHead").textContent = "Your " + fmt(v.lap.time) + " compared with " + v.against + "." + (v.hits ? " You touched the barrier " + v.hits + (v.hits === 1 ? " time." : " times.") : ""); const tr = (cells, tag) => { const r = document.createElement("tr"); cells.forEach(([x, c]) => { const e = document.createElement(tag); e.textContent = x; if (c) e.className = c; r.append(e); }); t.append(r); };
      tr([["Turn"], ["Time"], ["Slowest"], ["Target"], ["What to change", "tip"]], "th"); for (const c of v.C) tr([[c.turn + (c.dir === "R" ? " right" : " left")], [Math.abs(c.d) < .005 ? "0.00" : (c.d > 0 ? "+" : "−") + Math.abs(c.d).toFixed(2), c.d > .04 ? "slow" : c.d < -.03 ? "fast" : ""], [(c.min * 2.237).toFixed(1) + " mph"], [(c.refMin * 2.237).toFixed(1) + " mph"], [c.tip, "tip"]], "td");
    }
    const L2 = sess ? sess.laps : [], b = Math.min(...L2.filter(l => l.valid).map(l => l.time)); for (const l of L2) { const li = document.createElement("li"); li.textContent = fmt(l.time) + (l.valid ? "" : " (not counted)"); if (l.time === b && l.valid) li.className = "top"; ol.append(li); }
  }

  snd.vol = set.vol / 100; newSession(); sess.mode = set.mode; chase = kart.yaw; netUi(); invite(); requestAnimationFrame(frame);
  window.__sim = { kart, get sess() { return sess; }, set, input, link, gfx, get driving() { return driving; }, get best() { return best; }, get race() { return race; }, get me() { return me; }, get room() { return room; } };
})();
