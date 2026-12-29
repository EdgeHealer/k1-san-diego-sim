/* Steering wheel, pedals, gamepad and keyboard input, plus the force feedback link. */
(function (root) {
  "use strict";
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, KEY = "k1sd.wheel.";
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } } };

  class Input {
    constructor() {
      this.keys = {}; this.kSteer = 0; this.steer = 0; this.throttle = 0; this.brake = 0; this.prev = {}; this.actions = []; this.first = {}; this.touched = {}; this.source = "keyboard"; this.rawAngle = 0; this.omega = 0;
      addEventListener("keydown", e => { if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== "range" && e.target.type !== "checkbox") return; if (/^Arrow|^Space$/.test(e.code) && !/^(INPUT|SELECT|BUTTON)$/.test(e.target.tagName)) e.preventDefault(); if (!e.repeat) this.actions.push(e.code); this.keys[e.code] = true; });
      addEventListener("keyup", e => { this.keys[e.code] = false; }); addEventListener("blur", () => { this.keys = {}; });
    }
    pads() { return Array.from(navigator.getGamepads ? navigator.getGamepads() : []).filter(p => p && p.connected); }
    calib(p) { return store.get(KEY + p.id); }
    save(p, c) { store.set(KEY + p.id, c); }
    /* a calibrated wheel wins, then a normal gamepad, then the keyboard */
    active() { const P = this.pads(), w = P.find(p => this.calib(p)); return w ? { pad: w, cal: this.calib(w) } : { pad: P.find(p => p.mapping === "standard") || null, cal: null }; }

    /* Browsers report 0 for a pedal nobody has moved yet, which can read as half pressed */
    axis(p, i) { const k = p.index + ":" + i, v = p.axes[i]; if (!(k in this.first)) this.first[k] = v; if (Math.abs(v - this.first[k]) > .02) this.touched[k] = true; return { v, live: !!this.touched[k] }; }
    pedal(p, c) {
      if (!c) return 0; if (c.button != null) return clamp((p.buttons[c.button] ? p.buttons[c.button].value : 0), 0, 1);
      const a = this.axis(p, c.axis); if (!a.live) return 0; return clamp(((a.v - c.rest) / (c.full - c.rest) - .03) / .94, 0, 1);
    }

    poll(dt, speed, lockRad) {
      const { pad, cal } = this.active(); let st = 0, th = 0, br = 0; const K = this.keys, before = this.rawAngle;
      const press = (n, on) => { if (on && !this.prev[n]) this.actions.push(n); this.prev[n] = on; };
      if (pad && cal) {
        this.source = "wheel"; const v = this.axis(pad, cal.steer.axis).v;
        this.rawAngle = (v - cal.steer.centre) / cal.steer.per90 * Math.PI / 2; st = this.rawAngle * (cal.ratio || 1);
        th = this.pedal(pad, cal.throttle); br = this.pedal(pad, cal.brake);
        for (const [n, b] of Object.entries(cal.buttons || {})) if (b != null) press(n, !!(pad.buttons[b] && pad.buttons[b].pressed));
      } else if (pad) {
        this.source = "gamepad"; const x = pad.axes[0], d = Math.abs(x) < .08 ? 0 : (Math.abs(x) - .08) / .92 * Math.sign(x), tgt = Math.sign(d) * Math.pow(Math.abs(d), 1.5) * lockRad / (1 + speed * .035);
        this.kSteer += clamp(tgt - this.kSteer, -7 * dt, 7 * dt); st = this.rawAngle = this.kSteer; th = pad.buttons[7] ? pad.buttons[7].value : 0; br = pad.buttons[6] ? pad.buttons[6].value : 0;
        press("KeyR", pad.buttons[3] && pad.buttons[3].pressed); press("KeyC", pad.buttons[2] && pad.buttons[2].pressed); press("Escape", pad.buttons[9] && pad.buttons[9].pressed);
      }
      const l = K.ArrowLeft || K.KeyA, r = K.ArrowRight || K.KeyD, u = K.ArrowUp || K.KeyW, dn = K.ArrowDown || K.KeyS || K.Space;
      if (!pad || (!cal && (l || r))) {
        if (!pad) this.source = "keyboard"; const tgt = ((r ? 1 : 0) - (l ? 1 : 0)) * lockRad / (1 + speed * .075), rate = (tgt === 0 || tgt * this.kSteer < 0 ? 6 : 3.2) * dt;
        this.kSteer += clamp(tgt - this.kSteer, -rate, rate); st = this.rawAngle = this.kSteer;
      }
      if (u) th = Math.min(1, Math.max(th, (this.kT = Math.min(1, (this.kT || 0) + dt * 4)))); else this.kT = 0;
      if (dn) br = Math.max(br, (this.kB = Math.min(.8, (this.kB || 0) + dt * 3.5))); else this.kB = 0;
      if (dt > 0) this.omega += ((this.rawAngle - before) / dt - this.omega) * Math.min(1, dt * 40);
      this.steer = st; this.throttle = th; this.brake = br; return this;
    }
    takeActions() { const a = this.actions; this.actions = []; return a; }
    rumble(strong, weak, ms) { const p = this.active(); if (p.pad && !p.cal && p.pad.vibrationActuator && p.pad.vibrationActuator.playEffect) p.pad.vibrationActuator.playEffect("dual-rumble", { duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch(() => {}); }
  }

  /* Guided set-up: watches which axis moves, so it works with any wheel */
  class Calibration {
    constructor(input, pad) { this.input = input; this.id = pad.id; this.index = pad.index; this.c = { steer: null, throttle: null, brake: null, buttons: {}, sign: 1, ratio: 1 }; this.step = 0; this.base = null; this.error = ""; this.snap(); }
    static get steps() {
      return [
        { key: "centre", title: "Hold the wheel straight", text: "Both feet off the pedals. Hold the wheel dead centre, then continue." },
        { key: "right", title: "Turn it a quarter turn right", text: "Turn 90° clockwise so the top of the wheel points right. Hold it there, then continue." },
        { key: "throttle", title: "Press the throttle fully", text: "Let the wheel go back to centre. Hold the throttle to the floor, then continue." },
        { key: "release", title: "Let go of both pedals", text: "Take both feet off the pedals, then continue." },
        { key: "brake", title: "Press the brake fully", text: "Hold the brake as hard as you would on track, then continue." },
        { key: "KeyR", title: "Pick a reset button", text: "Press a button on the wheel to put the kart back on track, or skip.", button: true },
        { key: "KeyC", title: "Pick a camera button", text: "Press a button on the wheel to change the view, or skip.", button: true }
      ];
    }
    pad() { return this.input.pads().find(p => p.index === this.index && p.id === this.id); }
    snap() { const p = this.pad(); return p ? { a: p.axes.slice(), b: p.buttons.map(b => b.value) } : null; }
    biggest(from, to, skip) { let bi = -1, bd = 0; to.a.forEach((v, i) => { const d = Math.abs(v - from.a[i]); if (Math.abs(from.a[i]) > 1.05 || Math.abs(v) > 1.05) return; /* D-pad, not a pedal */ if (i !== skip && d > bd) { bd = d; bi = i; } }); return { i: bi, d: bd }; }
    /* returns true once every step is done */
    next(skip) {
      const s = Calibration.steps[this.step], n = this.snap(); this.error = ""; if (!n) { this.error = "The wheel disconnected. Plug it back in and start again."; return false; }
      if (s.key === "centre") this.base = n;
      else if (s.key === "right") { const m = this.biggest(this.base, n, -1); if (m.d < .04) { this.error = "The wheel did not seem to move. Turn it a full quarter turn and hold it."; return false; } this.c.steer = { axis: m.i, centre: this.base.a[m.i], per90: n.a[m.i] - this.base.a[m.i] }; }
      else if (s.key === "release") { // the throttle has moved now, so its true resting value is known
        const t = this.c.throttle; if (t.axis != null) { if (Math.abs(n.a[t.axis] - t.full) < .25) { this.error = "The throttle still looks pressed. Take your foot off it, then continue."; return false; } t.rest = n.a[t.axis]; } this.base = n;
      } else if (!s.button) {
        const m = this.biggest(this.base, n, this.c.steer.axis); let bb = -1, bv = .5; n.b.forEach((v, i) => { if (v - this.base.b[i] > bv) { bv = v - this.base.b[i]; bb = i; } });
        if (m.d < .25 && bb < 0) { this.error = "No pedal movement found. Press it all the way down and keep holding while you continue."; return false; }
        if (m.d >= .25) { const other = s.key === "brake" && this.c.throttle; if (other && other.axis === m.i && Math.sign(n.a[m.i] - this.base.a[m.i]) === Math.sign(other.full - other.rest)) { this.error = "That was the throttle again. Release it, then press only the brake."; return false; }
          // a pedal at rest sits at the end of its travel; an untouched one is misreported as 0
          const full = n.a[m.i]; let rest = this.base.a[m.i]; if (Math.abs(rest) < .02 && Math.abs(full) > .6) rest = other && other.axis === m.i ? other.rest : -Math.sign(full); this.c[s.key] = { axis: m.i, rest, full }; }
        else this.c[s.key] = { button: bb };
      } else if (!skip) return false;
      return this.advance();
    }
    pollButton() { const s = Calibration.steps[this.step]; if (!s || !s.button) return false; const n = this.snap(); if (!n) return false; const i = n.b.findIndex((v, q) => v > .5 && (this.held || [])[q] < .5); this.held = n.b; if (i < 0) return false; this.c.buttons[s.key] = i; return this.advance() ? "done" : "next"; }
    advance() { this.step++; const s = this.snap(); this.held = s ? s.b : []; if (this.step >= Calibration.steps.length) { this.input.save(this.pad(), this.c); return true; } return false; }
  }

  /* Talks to the local helper started by "Play K1 Sim.cmd" */
  class ForceLink {
    constructor() { this.state = { ready: false, name: "", error: "" }; this.up = false; this.available = location.protocol === "http:" && location.hostname === "localhost" && location.port === "8377"; if (this.available) this.open(); }
    open() {
      const w = this.ws = new WebSocket("ws://localhost:8377/ffb"); w.onopen = () => { this.up = true; }; w.onmessage = e => { try { this.state = JSON.parse(e.data); } catch (x) { /* ignore */ } };
      w.onclose = () => { this.up = false; this.state = { ready: false, name: "", error: "" }; setTimeout(() => this.open(), 2000); };
    }
    /* an idle page says zero once and then only asks for status, so it can't fight the page being driven */
    /* bumps: extra force for the next few 4 ms steps, played back by the helper so they are not limited to the frame rate */
    send(f, bumps) {
      if (!this.up || this.ws.readyState !== 1 || this.ws.bufferedAmount > 200) return; const now = performance.now();
      if (f !== 0 || this.last !== 0 || bumps && bumps.length) { this.ws.send([clamp(f, -1, 1).toFixed(4), ...(bumps || []).slice(-14).map(b => b.toFixed(3))].join()); this.last = f; this.at = now; } else if (now - (this.at || 0) > 500) { this.ws.send("status"); this.at = now; }
    }
  }
  root.K1Input = { Input, Calibration, ForceLink, store };
})(window);
