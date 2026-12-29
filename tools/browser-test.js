// Paste into the page console: runs a pretend wheel through set-up and drives laps with it.
(async () => {
  __sim.link.send = (f, b) => { (window.forces = window.forces || []).push(Math.abs(f)); (window.sent = window.sent || []).push([__sim.kart.ayf, f, b || []]); }; // never drive a real wheel from the test
  const saved = { ...localStorage }; localStorage.clear(); window.restore = () => { localStorage.clear(); Object.assign(localStorage, saved); }; // call restore() when finished
  let cb = [], now = performance.now(); window.requestAnimationFrame = f => { cb.push(f); return 1; }; await new Promise(r => setTimeout(r, 2500));
  window.pump = n => { for (let i = 0; i < n; i++) { now += 16.6667; const q = cb; cb = []; for (const f of q) f(now); } };
  const btn = () => ({ value: 0, pressed: false }), $ = s => document.querySelector(s), out = [];
  window.setup = async (combined) => {
    const id = combined ? "Fake combined-axis wheel" : "B677 (Vendor: 044f Product: b677)"; const f = window.fake = { id, index: 0, connected: true, mapping: "", axes: combined ? [0, 0, 0, 0, 0, 0] : [0, 1, 0, 0, 0, 1, 1, 0, 0, 3.2857], buttons: Array.from({ length: 12 }, btn) }; navigator.getGamepads = () => [f];
    window.pedals = (t, b) => { if (combined) f.axes[1] = b - t; else { f.axes[1] = 1 - 2 * t; f.axes[5] = 1 - 2 * b; } };
    const tick = async () => { await new Promise(r => setTimeout(r, 60)); pump(2); }, go = () => $("#wizard button").click(); if ($("#wheel").hidden) $("nav button[data-tab=wheel]").click(); await tick(); go(); await tick();
    const raw = (i, v) => { f.axes[i] = v; }, steps = [() => {}, () => raw(0, 90 / 540), () => { raw(0, .001); combined ? raw(1, -1) : raw(1, -1); }, () => { combined ? raw(1, 0) : raw(1, 1); }, () => { combined ? raw(1, 1) : raw(5, -1); }];
    for (const s of steps) { s(); await tick(); go(); await tick(); const e = $("#wizard .err"); if (e) out.push("ERR " + e.textContent); } pedals(0, 0); await tick(); f.buttons[3] = { value: 1, pressed: true }; await tick(); f.buttons[3] = btn(); await tick(); go(); await tick();
    const chk = []; for (const [t, b] of [[0, 0], [1, 0], [0, 1], [.5, 0]]) { pedals(t, b); pump(1); chk.push([__sim.input.throttle.toFixed(2), __sim.input.brake.toFixed(2)].join("/")); } f.axes[0] = -45 / 540; pump(1); chk.push((__sim.input.steer * 57.3).toFixed(1) + "deg"); f.axes[0] = 0; pedals(0, 0); return id + " thr/brk for off, throttle, brake, half: " + chk.join("  ");
  };
  /* drive with the wheel's own axes, 60 inputs a second, like a real player */
  window.drive = (seconds, pace) => { const ap = window.ap = window.ap || new Autopilot(REFERENCES[__sim.set.kart].line, pace, REFERENCES[__sim.set.kart].gains); ap.pace = pace; let mf = 0; for (let i = 0; i < seconds * 60; i++) { const c = ap.drive(__sim.kart, 1 / 60); fake.axes[0] = c.steer * 57.2958 / 540; pedals(c.throttle, c.brake); pump(1); } return __sim.sess.laps.map(l => l.time.toFixed(3) + (l.hits ? " (" + l.hits + " hits)" : "")); };
  return "ready";
})();
