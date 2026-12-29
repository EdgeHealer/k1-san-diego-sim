/* Racing with friends. Browsers connect straight to each other (WebRTC); the free PeerJS server is only used to find the
 * other player by room code. The host's browser runs the bots and passes everyone's position on. Everything that arrives
 * from another player is checked before use. */
(function (root) {
  "use strict";
  const PAGE = "https://edgehealer.github.io/k1-san-diego-sim/", BROKER = "wss://0.peerjs.com/peerjs?key=peerjs", ICE = [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun.cloudflare.com:3478" }];
  const VER = 1, MAX = 8, ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", rnd = n => Array.from(crypto.getRandomValues(new Uint32Array(n)), v => ABC[v % ABC.length]).join(""), num = v => typeof v === "number" && Number.isFinite(v);
  const cleanName = s => String(s == null ? "" : s).replace(/[^\p{L}\p{N} ._'-]/gu, "").trim().slice(0, 14) || "Driver", cleanCode = s => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);

  /* one connection to another player: a reliable channel and a fast one that may drop old positions */
  class Link {
    constructor(sig, id, cb) { this.sig = sig; this.id = id; this.cb = cb; const pc = this.pc = new RTCPeerConnection({ iceServers: ICE }); pc.ondatachannel = e => this.ch(e.channel); pc.onconnectionstatechange = () => { if (/failed|closed/.test(pc.connectionState)) this.close(); }; this.timer = setTimeout(() => { if (!this.open) this.close("Could not connect directly. One of the networks may be blocking it, such as a school or work network."); }, 20000); }
    ch(c) { const fast = c.label === "fast"; this[fast ? "f" : "s"] = c; c.onopen = () => { if (this.s && this.f && this.s.readyState === "open" && this.f.readyState === "open" && !this.open) { this.open = true; clearTimeout(this.timer); this.cb.open(this); } }; c.onmessage = e => { if (typeof e.data !== "string" || e.data.length > 6000) return; let m; try { m = JSON.parse(e.data); } catch (x) { return; } if (m && typeof m === "object") this.cb.msg(this, m, fast); }; c.onclose = () => this.close(); }
    async ready() { const pc = this.pc; if (pc.iceGatheringState !== "complete") await new Promise(r => { const t = setTimeout(r, 2500); pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { clearTimeout(t); r(); } }); }); return { type: pc.localDescription.type, sdp: pc.localDescription.sdp }; }
    async call() { this.ch(this.pc.createDataChannel("sure")); this.ch(this.pc.createDataChannel("fast", { ordered: false, maxRetransmits: 0 })); await this.pc.setLocalDescription(await this.pc.createOffer()); this.sig("OFFER", this.id, await this.ready()); }
    async answer(o) { await this.pc.setRemoteDescription(o); await this.pc.setLocalDescription(await this.pc.createAnswer()); this.sig("ANSWER", this.id, await this.ready()); }
    send(m) { if (this.s && this.s.readyState === "open") this.s.send(JSON.stringify(m)); }
    fast(m) { if (this.f && this.f.readyState === "open" && this.f.bufferedAmount < 20000) this.f.send(JSON.stringify(m)); }
    close(why) { if (this.dead) return; this.dead = true; clearTimeout(this.timer); try { this.pc.close(); } catch (e) { /* already closed */ } this.cb.close(this, why); }
  }

  /* ui: {change(), error(text), start(msg), lap(id, msg), state(id, array), left(id), ended(text)} */
  class Room {
    constructor(name, ui) { this.ui = ui; this.name = cleanName(name); this.links = []; this.players = []; this.opts = {}; this.id = 0; this.offset = 0; this.rtt = null; this.status = "Connecting"; this.racing = false; }
    static async create(name, ui) { const r = new Room(name, ui); r.host = true; r.code = rnd(6); r.players = [{ id: 0, name: r.name }]; r.next = 1; r.signal("k1sd-" + r.code); return r; }
    static async join(code, name, ui) { const r = new Room(name, ui); r.host = false; r.code = cleanCode(code); r.signal("k1sd-g-" + rnd(12)); return r; }
    get link() { return PAGE + "#join=" + this.code; }
    now() { return performance.now() + this.offset; } // the host's clock
    signal(id) {
      if (this.closed) return; const w = this.ws = new WebSocket(BROKER + "&id=" + id + "&token=" + rnd(10) + "&version=1.5.4"), sig = (type, dst, sdp) => { if (w.readyState === 1) w.send(JSON.stringify({ type, dst, payload: { sdp, type: "data", connectionId: "dc_" + dst, label: "dc_" + dst, reliable: true, serialization: "json" } })); }; // the layout the PeerJS server expects
      const beat = setInterval(() => { if (w.readyState === 1) w.send('{"type":"HEARTBEAT"}'); }, 5000); let opened = false; w.onmessage = async e => {
        let m; try { m = JSON.parse(e.data); } catch (x) { return; }
        if (m.type === "OPEN") { opened = true; if (this.host) { this.status = "Open"; this.ui.change(); } else if (!this.up) { this.up = this.add(sig, "k1sd-" + this.code); this.up.call().catch(() => this.fail("Could not start the connection.")); } }
        else if (m.type === "ID-TAKEN" && this.host && !this.links.length) { clearInterval(beat); this.code = rnd(6); this.signal("k1sd-" + this.code); }
        else if (m.type === "OFFER" && this.host && typeof m.src === "string" && m.payload && m.payload.sdp && m.payload.sdp.type === "offer") { if (this.links.length < 12) this.add(sig, m.src).answer(m.payload.sdp).catch(() => {}); }
        else if (m.type === "ANSWER" && this.up && m.src === this.up.id && m.payload && m.payload.sdp && m.payload.sdp.type === "answer") this.up.pc.setRemoteDescription(m.payload.sdp).catch(() => {});
        else if (m.type === "EXPIRE" && this.up && !this.up.open) this.fail("No room with the code " + this.code + ". Check it with the host.");
      };
      w.onclose = () => { clearInterval(beat); if (this.closed || w !== this.ws) return; if (this.host) { this.status = this.links.length || this.status === "Open" ? "Reconnecting" : "Connecting"; this.ui.change(); setTimeout(() => this.signal(id), 3000); } else if (!this.up || !this.up.open) { if (!opened) this.fail("Could not reach the server that finds rooms. Check your internet connection."); } };
    }
    add(sig, id) { const l = new Link(sig, id, { open: l => this.opened(l), msg: (l, m, f) => { try { this.got(l, m, f); } catch (e) { console.warn("Ignored a bad message", e); } }, close: (l, why) => this.lost(l, why) }); this.links.push(l); return l; }
    fail(t) { if (this.closed) return; this.leave(); this.ui.error(t); }
    opened(l) { if (!this.host) { this.status = "Joined"; l.send({ k: "hello", v: VER, name: this.name }); this.ui.change(); } }
    lost(l, why) {
      this.links = this.links.filter(q => q !== l); if (this.closed) return; if (!this.host) { const was = l.open; this.leave(); return was ? this.ui.ended("The host left, so the room closed.") : this.ui.error(why || "Could not connect to that room."); }
      if (l.pid != null) { this.players = this.players.filter(p => p.id !== l.pid); this.all({ k: "left", id: l.pid }); this.ui.left(l.pid); this.share(); }
    }
    all(m, but) { for (const l of this.links) if (l !== but && l.pid != null) l.send(m); }
    share() { this.all({ k: "room", players: this.players, opts: this.opts, racing: this.racing }); this.ui.change(); }
    got(l, m, fast) {
      if (fast) {
        if (num(m.p)) return l.fast({ q: m.p, h: performance.now() });
        if (num(m.q) && num(m.h) && !this.host) { const now = performance.now(), rtt = now - m.q; if (rtt >= 0 && rtt < 2000 && (this.rtt == null || rtt <= this.rtt + 2)) { this.rtt = rtt; this.offset = m.h + rtt / 2 - now; } else if (this.rtt != null) this.rtt += .3; return; }
        if (this.host) { if (l.pid != null && okState(m.s)) this.ui.state(l.pid, m.s); } else if (Array.isArray(m.a)) for (const s of m.a.slice(0, 12)) if (Array.isArray(s) && okState(s.slice(1))) this.ui.state(s[0], s.slice(1)); return;
      }
      if (this.host) {
        if (m.k === "hello" && l.pid == null) {
          if (m.v !== VER) { l.send({ k: "no", why: "The host has a different version. Both of you should reload the page." }); return; } if (this.players.length >= MAX) { l.send({ k: "no", why: "That room is full." }); return; }
          l.pid = this.next++; let n = cleanName(m.name), i = 2; const b = n; while (this.players.some(p => p.name === n)) n = b.slice(0, 11) + " " + i++; this.players.push({ id: l.pid, name: n }); l.send({ k: "hi", id: l.pid, name: n }); this.share();
        } else if (m.k === "lap" && l.pid != null && this.racing && okLap(m)) { const q = { k: "lap", id: l.pid, laps: m.laps, last: m.last, best: m.best, fin: m.fin }; this.all(q, l); this.ui.lap(l.pid, q); }
        return;
      }
      if (m.k === "no") this.fail(String(m.why).slice(0, 120));
      else if (m.k === "hi" && num(m.id)) { this.id = m.id; this.name = cleanName(m.name); this.ui.change(); }
      else if (m.k === "room" && Array.isArray(m.players)) { this.players = m.players.slice(0, MAX).map(p => ({ id: +p.id, name: cleanName(p.name) })); const o = m.opts || {}; this.opts = { laps: clampInt(o.laps, 1, 50), bots: clampInt(o.bots, 0, 9), skill: /^(easy|medium|hard)$/.test(o.skill) ? o.skill : "medium", kart: o.kart === "fast" ? "fast" : "standard" }; this.racing = !!m.racing; this.ui.change(); }
      else if (m.k === "start" && num(m.at) && Array.isArray(m.grid)) this.ui.start({ at: m.at, laps: clampInt(m.laps, 1, 50), kart: m.kart === "fast" ? "fast" : "standard", grip: num(m.grip) ? Math.max(.8, Math.min(1.15, m.grip)) : 1, grid: m.grid.slice(0, 10).map(g => ({ id: num(g.id) ? g.id : String(g.id).slice(0, 4), name: cleanName(g.name), bot: !!g.bot })) });
      else if (m.k === "lap" && okLap(m)) this.ui.lap(m.id, m); else if (m.k === "left") this.ui.left(m.id);
    }
    setOpts(o) { this.opts = o; if (this.host) this.share(); }
    start(m) { this.racing = true; this.all(Object.assign({ k: "start" }, m)); this.share(); this.ui.start(m); }
    finished() { if (this.host && this.racing) { this.racing = false; this.share(); } }
    lap(id, c) { const m = { k: "lap", id, laps: c.laps, last: c.last, best: c.best, fin: c.fin }; if (this.host) this.all(m); else if (this.up) this.up.send(m); }
    /* cars: [[id, ...state]] for every kart this computer runs, or knows about when hosting. */
    pump(now, mine, others) {
      if (!this.host && this.up && this.up.open && now - (this.pt || 0) > (this.rtt == null ? 100 : 700)) { this.pt = now; this.up.fast({ p: performance.now() }); }
      if (!mine || now - (this.st || 0) < 30) return; this.st = now; if (this.host) { for (const l of this.links) if (l.pid != null) l.fast({ a: [[0, ...mine], ...others.filter(o => o[0] !== l.pid)] }); } else if (this.up) this.up.fast({ s: mine });
    }
    leave() { this.closed = true; for (const l of this.links.slice()) l.close(); this.links = []; try { this.ws.close(); } catch (e) { /* not open */ } }
  }
  const clampInt = (v, a, b) => Math.max(a, Math.min(b, Math.round(+v) || a)), okState = s => Array.isArray(s) && s.length === 9 && s.every(num) && Math.abs(s[1]) < 500 && Math.abs(s[2]) < 500 && Math.abs(s[4]) < 60 && Math.abs(s[5]) < 60 && Math.abs(s[6]) < 60;
  const okLap = m => num(m.laps) && [m.last, m.best, m.fin].every(v => v == null || num(v) && v > -5 && v < 1e5);
  root.Online = { Room, Link, cleanName, cleanCode, PAGE, okState, MAX };
})(typeof window !== "undefined" ? window : globalThis);
