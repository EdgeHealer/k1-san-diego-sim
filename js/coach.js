/* Compares laps corner by corner. A lap is {time, tr:[[x,y,yaw,v,t,s,steer,throttle,brake],...]} at 20 Hz or better. */
(function (root) {
  "use strict";
  const X = 0, Y = 1, V = 3, T = 4, S = 5, TH = 7, BR = 8;
  function indexAt(tr, s) { let a = 0, b = tr.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (tr[m][S] <= s) a = m; else b = m; } return a; }
  function timeAt(lap, s) { const tr = lap.tr, i = indexAt(tr, s), p = tr[i], q = tr[Math.min(i + 1, tr.length - 1)], d = q[S] - p[S]; return d > 1e-6 ? p[T] + (q[T] - p[T]) * Math.max(0, Math.min(1, (s - p[S]) / d)) : p[T]; }
  function poseAt(lap, t) {
    const tr = lap.tr; let a = 0, b = tr.length - 1; if (t >= tr[b][T]) return null; while (b - a > 1) { const m = (a + b) >> 1; if (tr[m][T] <= t) a = m; else b = m; }
    const p = tr[a], q = tr[b], f = Math.max(0, Math.min(1, (t - p[T]) / ((q[T] - p[T]) || 1))); let dy = q[2] - p[2]; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    return { x: p[X] + (q[X] - p[X]) * f, y: p[Y] + (q[Y] - p[Y]) * f, yaw: p[2] + dy * f, v: p[V], st: p[6] };
  }
  /* corner n runs from halfway after the previous corner to halfway before the next */
  function spans(corners, total) { return corners.map((c, i) => ({ turn: c.turn, dir: c.dir, s: c.s, a: i ? (corners[i - 1].s + c.s) / 2 : 0, b: i < corners.length - 1 ? (c.s + corners[i + 1].s) / 2 : total })); }
  function measure(lap, z) {
    const tr = lap.tr, i0 = indexAt(tr, z.a), i1 = Math.max(i0 + 1, indexAt(tr, z.b)); let mv = 1e9, mi = i0; for (let i = i0; i <= i1; i++) if (tr[i][V] < mv) { mv = tr[i][V]; mi = i; }
    let brake = null, power = null, lift = null, low = 1; for (let i = Math.max(1, i0 - 12); i <= mi; i++) { if (lift == null && tr[i][TH] < .5 && tr[i - 1][TH] >= .5) lift = tr[i][S]; if (tr[i][TH] < low) low = tr[i][TH]; } for (let i = Math.max(0, i0 - 12); i < mi; i++) if (tr[i][BR] > .12) { brake = tr[i][S]; break; } for (let i = mi; i <= i1; i++) if (tr[i][TH] > .5) { power = tr[i][S]; break; }
    return { time: timeAt(lap, z.b) - timeAt(lap, z.a), min: mv, minAt: tr[mi][S], brake, power, lift, low, exit: tr[i1][V] };
  }
  function tip(d, m, r) {
    if (d < .04) return d < -.03 ? "Quicker than the target here." : "On pace.";
    const dv = (r.min - m.min) * 2.237, ex = (r.exit - m.exit) * 2.237;
    if (m.brake != null && r.brake != null && m.brake < r.brake - 1) return "Brake " + (r.brake - m.brake).toFixed(1) + " m later.";
    if (m.brake != null && r.brake == null) return "No brake needed. Just let go of the gas.";
    if (m.brake != null && r.brake != null && m.brake > r.brake + 1 && ex > .6) return "Brake " + (m.brake - r.brake).toFixed(1) + " m earlier to get a better exit.";
    if (m.lift != null && r.lift == null && r.low > .5) return "You can stay on the gas here.";
    if (m.lift != null && r.lift != null && m.lift < r.lift - 1) return "Let go " + (r.lift - m.lift).toFixed(1) + " m later.";
    if (m.lift != null && r.lift != null && m.lift > r.lift + 1 && ex > .4) return "Let go " + (m.lift - r.lift).toFixed(1) + " m earlier to get a better exit.";
    if (m.low < .1 && r.low > .25) return "Part gas is enough. Don't let go all the way.";
    if (m.power != null && r.power != null && m.power > r.power + 1) return "Get back on the gas " + (m.power - r.power).toFixed(1) + " m sooner.";
    if (dv > .6) return "Carry " + dv.toFixed(1) + " mph more through the middle.";
    if (ex > .6) return "Open the exit. You leave " + ex.toFixed(1) + " mph slow.";
    return "Shorten the path. Get closer to the inside.";
  }
  function compare(lap, target, corners, total) { return spans(corners, total).map(z => { const m = measure(lap, z), r = measure(target, z), d = m.time - r.time; return { turn: z.turn, dir: z.dir, d, min: m.min, refMin: r.min, tip: tip(d, m, r) }; }); }
  root.Coach = { timeAt, poseAt, compare, indexAt };
})(typeof window !== "undefined" ? window : globalThis);
