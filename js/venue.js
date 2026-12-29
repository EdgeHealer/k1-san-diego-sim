/* The K1 Speed San Diego building: walls, doors, posters, signs, pillars and floor paint.
 * Positions were measured from onboard video (March 2023) and are in building axes, metres:
 * u runs west to east, v runs north to south. The building sits 22 degrees off the track map.
 * Posters and signs are redrawn look-alikes, painted here on a canvas. */
(function (root) {
  "use strict";
  const A = 22 * Math.PI / 180, CA = Math.cos(A), SA = Math.sin(A), H = 5.6;
  const N = -15, E = 42.2, WW = -42.4, S1 = 16, S2 = 21.3, S3 = 24;   // wall lines
  const B = { u0: -43, u1: 43, v0: -16, v1: 29 };                     // painted floor area
  const X = (u, y, v) => [u * CA + v * SA, y, -u * SA + v * CA];
  const toUV = p => [p[0] * CA - p[1] * SA, p[0] * SA + p[1] * CA];
  const WHITE = [.93, .93, .92], RED = [.86, .11, .09], BLACK = [.13, .13, .14];
  // long red / white barrier runs, as [fraction of the way round, colour]; k = worn grey
  const RUNS = {
    outer: [[0, "w"], [.0112, "r"], [.0466, "k"], [.0536, "r"], [.0606, "k"], [.0769, "w"], [.0932, "k"], [.1131, "r"], [.1445, "w"], [.2028, "r"], [.2424, "w"], [.2844, "r"], [.324, "w"], [.3543, "r"], [.4406, "w"], [.4802, "r"], [.5175, "w"], [.5501, "r"], [.5921, "w"], [.6154, "r"], [.7366, "k"], [.7751, "r"], [.8217, "w"], [.885, "r"], [.8928, "w"], [.9, "r"], [.95, "w"], [.977, "w"]],
    inner: [[0, "w"], [.0452, "r"], [.0769, "w"], [.1221, "r"], [.1583, "w"], [.1719, "r"], [.285, "w"], [.3166, "r"], [.3302, "w"], [.3619, "r"], [.38, "w"], [.4025, "r"], [.4296, "w"], [.4749, "r"], [.5971, "w"], [.6378, "r"], [.6784, "w"], [.8142, "r"], [.8459, "w"], [.8684, "r"], [.882, "w"], [.9454, "r"], [.9682, "w"]]
  };
  const runCol = (R, f) => { let c = R[0][1]; for (const r of R) if (f >= r[0]) c = r[1]; return c === "r" ? RED : c === "w" ? WHITE : [.62, .62, .61]; };
  // columns [u, v, width]; the off-road check in build() drops any that would stand on the track
  const COLS = [[-18.2, 1.2, .3], [-4, -1.6, .3], [7, -2.9, .34], [26.6, -2.2, .34], [-38, 2.3, .3], [-23.2, 16.2, .36], [-16.7, 14.9, .36], [-9.4, 13.4, .42], [-32.6, 18.3, .34], [1.3, 10.6, .62], [18.6, 9.6, .24], [15.6, 8.3, .24]];

  // ---------- painted signs ----------
  const F = (px, it) => `900 ${it ? "italic " : ""}${px}px "Arial Black", Impact, Arial, sans-serif`, f = (px, w) => `${w || 700} ${px}px Arial, sans-serif`;
  const rect = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  function logo(g, x, y, s, outline) { // the red italic K1
    g.save(); g.font = F(s, 1); g.textAlign = "left"; g.textBaseline = "alphabetic"; g.lineJoin = "round";
    if (outline) { g.lineWidth = s * .17; g.strokeStyle = "#e9e9ea"; g.strokeText("K1", x, y); g.lineWidth = s * .06; g.strokeStyle = "#333"; g.strokeText("K1", x, y); }
    g.fillStyle = "#e0231c"; g.fillText("K1", x, y); g.restore();
  }
  function racer(g, x, y, s, body, suit, helmet) { // kart and driver, seen from the front three-quarter
    g.save(); g.translate(x, y); g.scale(s, s);
    g.fillStyle = "rgba(0,0,0,.55)"; g.beginPath(); g.ellipse(0, 26, 88, 15, 0, 0, 7); g.fill();
    for (const [a, b, r] of [[-66, 12, 17], [60, 14, 18], [-46, -8, 12], [56, -8, 13]]) { g.fillStyle = "#101012"; g.beginPath(); g.ellipse(a, b, r * .8, r, 0, 0, 7); g.fill(); g.fillStyle = "#77797c"; g.beginPath(); g.ellipse(a, b, r * .3, r * .4, 0, 0, 7); g.fill(); }
    g.fillStyle = body; g.beginPath(); g.moveTo(-84, 22); g.lineTo(-58, -2); g.lineTo(44, -4); g.lineTo(82, 18); g.lineTo(76, 30); g.lineTo(-76, 32); g.closePath(); g.fill();
    g.fillStyle = "rgba(255,255,255,.85)"; g.beginPath(); g.moveTo(-50, 8); g.lineTo(30, 4); g.lineTo(40, 12); g.lineTo(-46, 17); g.closePath(); g.fill();
    g.fillStyle = "#17171a"; g.fillRect(-70, 24, 140, 7);
    g.fillStyle = suit; g.beginPath(); g.moveTo(-25, 4); g.lineTo(-31, -26); g.quadraticCurveTo(-28, -37, -12, -38); g.lineTo(13, -38); g.quadraticCurveTo(29, -37, 32, -26); g.lineTo(27, 3); g.closePath(); g.fill();
    g.strokeStyle = suit; g.lineWidth = 11; g.lineCap = "round"; g.beginPath(); g.moveTo(-26, -26); g.lineTo(-37, -8); g.lineTo(-14, -8); g.moveTo(27, -26); g.lineTo(37, -9); g.lineTo(12, -8); g.stroke();
    g.fillStyle = "#1a1a1c"; g.beginPath(); g.ellipse(0, -4, 19, 8, 0, 0, 7); g.fill();
    g.fillStyle = helmet; g.beginPath(); g.ellipse(0, -51, 19, 19, 0, 0, 7); g.fill(); g.fillStyle = "#0d0f13"; g.beginPath(); g.ellipse(-2, -51, 14, 7, .05, 0, 7); g.fill(); g.fillStyle = "rgba(255,255,255,.5)"; g.fillRect(-10, -55, 9, 2);
    g.restore();
  }
  const lines = (g, x, y, w, n, gap, th, c) => { let k = 7; for (let i = 0; i < n; i++) { k = k * 31 % 97; rect(g, c, x, y + i * gap, w * (.62 + k / 260), th); } };
  const badge = (g, x, y, r) => { g.fillStyle = "#d2281d"; g.beginPath(); g.ellipse(x, y, r * 1.35, r, 0, 0, 7); g.fill(); g.strokeStyle = "#f3b61f"; g.lineWidth = r * .14; g.stroke(); g.fillStyle = "#f8c927"; g.font = F(r * .58, 1); g.textAlign = "center"; g.fillText("SPEED", x, y + r * .42); g.fillStyle = "#fff"; g.font = F(r * .6, 1); g.fillText("K1", x, y - r * .12); g.textAlign = "left"; };
  const sky = (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, "#0f55c8"); q.addColorStop(1, "#5fb2f2"); g.fillStyle = q; g.fillRect(0, 0, w, h); };

  const ART = {
    kart: [600, 660, (g, w, h) => {
      rect(g, "#131315", 0, 0, w, h); let k = 11; for (let i = 0; i < 90; i++) { k = k * 48271 % 2147483647; const x = k % w, y = (k >> 9) % 210; g.fillStyle = ["#3b3c40", "#55575b", "#2a2b2f", "#6d6a66"][i & 3]; g.beginPath(); g.ellipse(x, y + 20, 22 + k % 26, 14, 0, 0, 7); g.fill(); }
      const q = g.createRadialGradient(130, 90, 5, 130, 90, 150); q.addColorStop(0, "rgba(255,240,220,.95)"); q.addColorStop(1, "rgba(255,240,220,0)"); g.fillStyle = q; g.fillRect(0, 0, 320, 260);
      rect(g, "#4b4c50", 0, 300, w, 210); racer(g, 440, 205, 1.75, "#d7241b", "#1b1c20", "#e9e9e9"); racer(g, 190, 330, 2.75, "#e2281e", "#141518", "#c9c9cb");
      rect(g, "#101012", 0, 470, w, h - 470); g.fillStyle = "#e8e8e8"; g.font = f(25, 800); g.fillText("ARRIVE AND DRIVE KART RACING", 28, 548); lines(g, 28, 572, 260, 3, 19, 8, "#a9a9ab"); lines(g, 380, 572, 190, 3, 19, 8, "#8d8d90"); logo(g, 470, 540, 54, 1);
    }],
    challenge: [600, 700, (g, w, h) => {
      rect(g, "#0c0d12", 0, 0, w, h); sky(g, w, 130); g.fillStyle = "#c9ccd2"; for (let i = 0; i < 9; i++) g.fillRect(i * 74, 92 + (i * 37 % 30), 62, 60); rect(g, "#55575b", 0, 150, w, 125);
      racer(g, 150, 205, 1.15, "#d9d9db", "#d8d8d8", "#f1f1f1"); racer(g, 310, 215, 1.25, "#d3271d", "#ececec", "#e33"); racer(g, 480, 200, 1.1, "#e6e6e6", "#c33", "#f3f3f3"); badge(g, 95, 58, 38);
      g.font = F(57, 1); g.fillStyle = "#eceef2"; g.fillText("CHALLENGE", 40, 372); g.fillStyle = "#1f78ea"; g.font = F(82, 1); g.fillText("GP", 418, 384);
      g.fillStyle = "#fff"; g.font = F(35, 1); g.fillText("FAST, FUN,", 40, 490); g.fillText("AFFORDABLE", 40, 530); lines(g, 40, 556, 190, 5, 19, 7, "#9b9da3");
      g.save(); g.translate(440, 560); g.rotate(-.09); rect(g, "#b3191a", -110, -66, 220, 122); g.fillStyle = "#fff"; g.textAlign = "center"; g.font = F(37, 1); g.fillText("OPEN TO", 0, -16); g.fillText("ALL", 0, 32); g.restore();
    }],
    warning: [600, 720, (g, w, h) => {
      rect(g, "#111113", 0, 0, w, h); g.strokeStyle = "#5d6064"; g.lineWidth = 60; g.beginPath(); g.arc(330, 200, 190, -1.5, .1); g.stroke(); g.strokeStyle = "#e8e8e8"; g.lineWidth = 12; g.setLineDash([13, 11]); g.beginPath(); g.arc(330, 200, 205, -1.4, .05); g.stroke(); g.setLineDash([]); g.strokeStyle = "#c8221b"; g.lineWidth = 20; g.beginPath(); g.arc(330, 200, 222, -.6, .1); g.stroke();
      logo(g, 40, 205, 215, 1); g.font = F(118, 1); g.lineWidth = 16; g.strokeStyle = "#111"; g.strokeText("SPEED", 58, 316); g.fillStyle = "#f6dc16"; g.fillText("SPEED", 58, 316);
      g.fillStyle = "#fff"; g.font = F(58, 0); g.fillText("WARNING", 130, 374); g.font = f(25, 800); g.fillText("CAN BECOME ADDICTIVE", 140, 408);
      for (const x of [58, 532]) { g.fillStyle = "#f08a1c"; g.beginPath(); g.moveTo(x, 366); g.lineTo(x + 34, 424); g.lineTo(x - 34, 424); g.closePath(); g.fill(); g.fillStyle = "#111"; g.fillRect(x - 3, 386, 6, 20); g.fillRect(x - 3, 411, 6, 6); }
      rect(g, "#29292c", 0, 440, w, 180); for (const [x, y, c] of [[110, 540, "#b7231b"], [300, 552, "#e8e8e8"], [490, 535, "#d0d0d2"]]) racer(g, x, y, 1.25, "#27282b", c, x === 300 ? "#d8271f" : "#eee"); rect(g, "#111113", 0, 618, w, 102); lines(g, 340, 640, 230, 3, 20, 9, "#dededf");
    }],
    junior: [600, 720, (g, w, h) => {
      rect(g, "#101116", 0, 0, w, h); sky(g, w, 190); rect(g, "#66686d", 0, 190, w, 130); racer(g, 130, 235, 1.3, "#d9401f", "#d8521f", "#efefef"); racer(g, 320, 250, 1.5, "#d2241c", "#e6e6e6", "#d9d9d9"); racer(g, 500, 228, 1.2, "#e6e6e6", "#b5301f", "#f2c32b"); badge(g, 110, 62, 42);
      g.fillStyle = "#eceef2"; g.font = F(66, 1); g.fillText("JUNIOR", 60, 392); g.fillStyle = "#2a55c9"; g.fillRect(230, 412, 330, 46); g.fillStyle = "#fff"; g.font = F(38, 1); g.fillText("LEAGUE", 300, 449); lines(g, 355, 490, 215, 6, 30, 13, "#e3e3e5"); rect(g, "#e3e3e5", 50, 650, 230, 17);
    }],
    screen: [512, 256, (g, w, h) => { rect(g, "#17181b", 0, 0, w, h); rect(g, "#7f8fa6", 12, 12, w - 24, h - 24); rect(g, "#a9cfee", 120, 40, 180, 180); rect(g, "#3d78c0", 120, 40, 180, 26); for (let i = 0; i < 8; i++) { rect(g, i & 1 ? "#cfe4f6" : "#eaf4fc", 128, 74 + i * 18, 164, 14); rect(g, "#305f98", 134, 78 + i * 18, 60 + (i * 29 % 40), 6); } rect(g, "#5b7ea8", 320, 40, 140, 180); }],
    roundel: [160, 160, (g, w, h) => { rect(g, "#ececeb", 0, 0, w, h); g.fillStyle = "#1a1a1c"; g.beginPath(); g.arc(80, 80, 74, 0, 7); g.fill(); logo(g, 26, 106, 68, 1); }],
    race: [800, 280, (g, w, h) => { rect(g, "#222428", 0, 0, w, h); logo(g, 26, 158, 110, 1); g.font = F(63, 1); g.lineJoin = "round"; g.lineWidth = 9; g.strokeStyle = "#777b80"; g.strokeText("RaceGear.com", 196, 154); g.fillStyle = "#f4f4f4"; g.fillText("RaceGear.com", 196, 154); g.font = f(27, 600); g.fillStyle = "#c9cacd"; g.fillText("Your Source for Racing Apparel", 238, 208);
      g.fillStyle = "#f3f3f2"; g.beginPath(); g.moveTo(800, 0); g.lineTo(735, 0); g.quadraticCurveTo(690, 90, 706, 280); g.lineTo(800, 280); g.fill(); g.fillStyle = "#cf211b"; for (const y of [40, 128, 214]) g.fillRect(727 - y * .03, y, 58, 40); }],
    drink: [560, 150, (g, w, h) => { rect(g, "#1f4c9c", 0, 0, w, h); rect(g, "#f0f0f0", 8, 8, 118, h - 16); logo(g, 18, 108, 74, 0); g.fillStyle = "#fff"; g.font = F(47, 0); g.fillText("DON'T DRINK", 146, 66); g.fillText("AND DRIVE", 146, 124); }],
    mural: [1024, 600, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, "#1c1f1e"); q.addColorStop(.5, "#30332f"); q.addColorStop(1, "#17181a"); g.fillStyle = q; g.fillRect(0, 0, w, h); let k = 5; for (let i = 0; i < 46; i++) { k = k * 48271 % 2147483647; g.fillStyle = ["#46483f", "#25272a", "#5a5449", "#3b4140"][i & 3]; g.globalAlpha = .6; g.fillRect(k % w, 40 + (k >> 8) % 260, 40 + k % 90, 14 + k % 40); } g.globalAlpha = 1; for (const [x, y] of [[520, 170], [740, 150], [860, 250]]) { g.fillStyle = "#b8862c"; g.fillRect(x, y, 70, 16); }
      racer(g, 200, 440, 1.7, "#c9ccd0", "#75787d", "#b9bcc0"); racer(g, 610, 420, 1.6, "#e4e5e7", "#8b2a22", "#d5281f"); racer(g, 850, 440, 1.7, "#b9bcc1", "#5f646b", "#e8e8e8"); racer(g, 400, 520, 1.9, "#d0d3d7", "#4e5157", "#dcdcdc"); }],
    karts2: [640, 300, (g, w, h) => { rect(g, "#1b1c1f", 0, 0, w, h); rect(g, "#4b4742", 14, 14, w - 28, 170); rect(g, "#6b6762", 14, 180, w - 28, 106); racer(g, 330, 180, 2.0, "#d5281f", "#3a1a18", "#e34a3c"); racer(g, 120, 130, 1.1, "#d9d9db", "#222", "#ddd"); }],
    strip: [640, 130, (g, w, h) => { rect(g, "#232529", 0, 0, w, h); logo(g, 24, 92, 74, 1); logo(g, 440, 92, 74, 1); lines(g, 190, 42, 210, 3, 20, 9, "#c9cacc"); }],
    checker: [420, 300, (g, w, h) => { for (let y = 0; y < 10; y++) for (let x = 0; x < 14; x++) rect(g, x + y & 1 ? "#15151a" : "#d9dbe4", x * 30, y * 30, 30, 30); g.fillStyle = "#15151a"; g.fillRect(90, 120, 240, 90); logo(g, 140, 196, 82, 1); }],
    dockOpen: [300, 330, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, "#ffffff"); q.addColorStop(1, "#fff6ea"); g.fillStyle = q; g.fillRect(0, 0, w, h); rect(g, "#b9b7b2", 0, 0, w, 34); for (let i = 0; i < 4; i++) rect(g, "#8b8985", 0, 7 + i * 8, w, 2); }],
    dockShut: [300, 330, (g, w, h) => { rect(g, "#f0dcd2", 0, 0, w, h); for (let i = 0; i < 17; i++) rect(g, "rgba(150,110,95,.28)", 0, i * 20, w, 2); rect(g, "#b9b3ad", 0, 0, w, 24); }],
    dockGrey: [300, 330, (g, w, h) => { rect(g, "#4a4c4e", 0, 0, w, h); rect(g, "#c4c4c0", 0, 0, w, 40); rect(g, "#8f9290", 16, 44, w - 32, h - 50); for (let i = 0; i < 24; i++) rect(g, "#6b6f6e", 16, 46 + i * 12, w - 32, 4); rect(g, "#56595a", w / 2 - 5, 44, 10, h - 50); }],
    door: [150, 320, (g, w, h) => { rect(g, "#6d7072", 0, 0, w, h); rect(g, "#a4a7a7", 10, 10, w - 20, h - 10); rect(g, "#555", 116, 168, 18, 8); rect(g, "#c9cbca", 45, 40, 60, 40); }],
    panelDoor: [256, 256, (g, w, h) => { rect(g, "#e4e4e3", 0, 0, w, h); g.strokeStyle = "#b9bab9"; g.lineWidth = 5; g.strokeRect(3, 3, w - 6, h - 3); rect(g, "#bcbdbc", w / 2 - 2, 0, 4, h); rect(g, "#77797a", 108, 130, 7, 20); rect(g, "#77797a", 141, 130, 7, 20); }],
    shelf: [320, 300, (g, w, h) => { rect(g, "#26282a", 0, 0, w, h); let k = 3; for (let r = 0; r < 4; r++) { for (let i = 0; i < 9; i++) { k = k * 48271 % 2147483647; g.fillStyle = ["#58452e", "#444a50", "#7b7b78", "#33363a", "#6a2a22"][k % 5]; g.fillRect(12 + i * 33, r * 74 + 20 + k % 18, 28, 50 - k % 18); } rect(g, "#8a8c8b", 0, r * 74 + 70, w, 6); } }],
    boards: [420, 170, (g, w, h) => { rect(g, "#d8d8d4", 0, 0, w, h); for (let i = 0; i < 3; i++) { rect(g, "#3a3c3c", 10 + i * 138, 12, 124, h - 24); lines(g, 22 + i * 138, 40, 90, 4, 26, 9, "#8d9090"); } }],
    glass: [420, 330, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, "#e8edf3"); q.addColorStop(.55, "#cfd6de"); q.addColorStop(1, "#8d949b"); g.fillStyle = q; g.fillRect(0, 0, w, h); g.filter = "blur(7px)"; for (const [x, y, a, b, c] of [[20, 60, 70, 120, "#f8fafc"], [120, 90, 60, 90, "#a9b3bf"], [230, 50, 90, 130, "#f4f7fa"], [330, 100, 70, 100, "#b4bdc8"], [40, 210, 90, 90, "#c9b184"], [150, 230, 60, 80, "#7d848b"], [250, 220, 100, 90, "#d8dade"]]) rect(g, c, x, y, a, b); for (const x of [128, 200, 236, 330]) rect(g, "#d6b23c", x, 205, 13, 110); g.filter = "none"; for (const x of [0, 134, 273, 408]) rect(g, "#f1f1f0", x, 0, 12, h); rect(g, "#f1f1f0", 0, 0, w, 12); rect(g, "#f1f1f0", 0, 150, w, 8); }],
    arcade: [420, 330, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, "#07080c"); q.addColorStop(1, "#14161c"); g.fillStyle = q; g.fillRect(0, 0, w, h); rect(g, "#a9d3f6", 60, 78, 104, 74); rect(g, "#eaf5ff", 72, 88, 60, 24); rect(g, "#7fb8ec", 262, 92, 92, 62); for (let i = 0; i < 9; i++) { rect(g, "#1f2229", 10 + i * 46, 200 + i * 17 % 30, 34, 130); rect(g, ["#c22b52", "#3570c9", "#c98f2b"][i % 3], 18 + i * 46, 216 + i * 17 % 30, 18, 12); } }],
    lobbyDoor: [330, 330, (g, w, h) => { rect(g, "#f4fbff", 0, 0, w, h); for (const x of [0, 104, 214, 318]) rect(g, "#30363c", x, 0, 12, h); rect(g, "#30363c", 0, 88, w, 9); rect(g, "#a7c6d6", 20, 240, 78, 90); rect(g, "#59656d", 236, 200, 26, 130); }],
    frameRed: [200, 260, (g, w, h) => { rect(g, "#ececea", 0, 0, w, h); rect(g, "#c1241e", 14, 14, w - 28, 160); racer(g, 100, 120, .8, "#eee", "#222", "#fff"); lines(g, 22, 192, 150, 3, 18, 7, "#55585a"); }],
    frameCream: [200, 260, (g, w, h) => { rect(g, "#3a2d28", 0, 0, w, h); rect(g, "#d8cfbd", 10, 10, w - 20, h - 20); lines(g, 28, 36, 140, 9, 22, 7, "#7b7468"); }],
    fence: [256, 128, (g, w, h) => { rect(g, "#767d84", 0, 0, w, h); for (let i = 0; i < 16; i++) rect(g, i & 1 ? "#8f979d" : "#5b6268", i * 16, 0, 6, h); rect(g, "#c3c8cb", 0, 0, w, 9); rect(g, "#c3c8cb", 0, 0, 9, h); }],
    sponsor: [360, 260, (g, w, h) => { rect(g, "#eceeec", 0, 0, w, h); g.strokeStyle = "#1c2422"; g.lineWidth = 12; g.beginPath(); g.arc(80, 90, 42, 0, 7); g.stroke(); g.fillStyle = "#1c2422"; g.font = F(54, 1); g.fillText("RACING", 132, 110); rect(g, "#39423f", 20, 156, 320, 84); lines(g, 40, 176, 260, 3, 20, 8, "#aab3af"); }],
    dash: [512, 200, (g, w, h) => {
      rect(g, "#121214", 0, 0, w, h); for (const x of [106, 406]) { g.save(); g.beginPath(); g.ellipse(x, 98, 82, 66, 0, 0, 7); g.clip(); rect(g, "#e4e4e3", x - 90, 20, 180, 160); g.strokeStyle = "#1b1b1d"; g.lineWidth = 15; for (let i = -6; i < 8; i++) { g.beginPath(); g.moveTo(x - 100 + i * 32, 10); g.lineTo(x + 10 + i * 32, 190); g.stroke(); } g.restore(); }
      g.strokeStyle = "#d2b13a"; g.lineWidth = 9; g.beginPath(); g.ellipse(256, 98, 76, 70, 0, 0, 7); g.stroke(); logo(g, 200, 124, 72, 0); }],
    pad: [320, 220, (g, w, h) => { rect(g, "#23272e", 0, 0, w, h); g.strokeStyle = "#3f3234"; g.lineWidth = 2; for (let y = 0; y < 12; y++) for (let x = 0; x < 17; x++) { g.beginPath(); g.arc(x * 20 + (y & 1) * 10, y * 20, 8, 0, 7); g.stroke(); } }],
    number: [200, 140, (g, w, h) => { rect(g, "#121214", 0, 0, w, h); g.fillStyle = "#f3f3f3"; g.font = F(104, 0); g.textAlign = "center"; g.fillText("24", 100, 108); g.textAlign = "left"; }],
    pod: [360, 120, (g, w, h) => { rect(g, "#c51f1a", 0, 0, w, h); g.fillStyle = "#f2f2f1"; g.beginPath(); g.moveTo(0, 120); g.lineTo(150, 30); g.lineTo(360, 52); g.lineTo(360, 84); g.lineTo(170, 72); g.lineTo(70, 120); g.fill(); g.fillStyle = "#121214"; g.font = F(56, 1); g.fillText("K1", 240, 50); }]
  };
  function atlas() {
    const W = 4096, c = document.createElement("canvas"); c.width = W; const at = {}; let x = 6, y = 6, row = 0;
    const L = Object.entries(ART).sort((a, b) => b[1][1] - a[1][1]); for (const [n, [w, h]] of L) { if (x + w + 6 > W) { x = 6; y += row + 12; row = 0; } at[n] = [x, y, w, h]; x += w + 12; row = Math.max(row, h); }
    c.height = Math.min(4096, Math.ceil((y + row + 6) / 256) * 256); const g = c.getContext("2d"); g.fillStyle = "#333"; g.fillRect(0, 0, W, c.height); const uv = {};
    for (const [n, [w, h, draw]] of L) { const p = at[n]; for (const e of [6, 0]) { g.save(); if (e) { g.translate(p[0] - 5, p[1] - 5); g.scale((w + 10) / w, (h + 10) / h); } else g.translate(p[0], p[1]); g.beginPath(); g.rect(0, 0, w, h); g.clip(); draw(g, w, h); g.restore(); } uv[n] = [p[0] / W, p[1] / c.height, (p[0] + w) / W, (p[1] + h) / c.height]; }
    return { canvas: c, uv };
  }

  /* textured mesh: pos3 normal3 uv2 emissive1 */
  class Tex {
    constructor(uv) { this.v = []; this.uv = uv; }
    quad(tl, tr, br, bl, name, e) {
      const R = this.uv[name], a = [tr[0] - tl[0], tr[1] - tl[1], tr[2] - tl[2]], b = [bl[0] - tl[0], bl[1] - tl[1], bl[2] - tl[2]]; let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const l = Math.hypot(...n) || 1; n = n.map(q => q / l);
      const P = [[tl, R[0], R[1]], [tr, R[2], R[1]], [br, R[2], R[3]], [bl, R[0], R[3]]]; for (const i of [0, 1, 2, 0, 2, 3]) this.v.push(...P[i][0], ...n, P[i][1], P[i][2], e || 0);
    }
  }

  function build(Mesh, uv, track, KP) {
    const m = new Mesh(), t = new Tex(uv);
    const bx = (u, y, v, su, sy, sv, col, e) => { const P = []; for (let i = 0; i < 8; i++) P.push(X(u + (i & 1 ? .5 : -.5) * su, y + (i & 2 ? .5 : -.5) * sy, v + (i & 4 ? .5 : -.5) * sv)); for (const q of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]) m.quad(P[q[0]], P[q[1]], P[q[2]], P[q[3]], col, e || 0); };
    const wall = (u0, v0, u1, v1, y0, y1, col, e) => m.quad(X(u0, y0, v0), X(u1, y0, v1), X(u1, y1, v1), X(u0, y1, v0), col, e || 0);
    // picture on a wall, from its left end to its right end as the driver sees it
    const pic = (n, u0, v0, u1, v1, y0, y1, e) => t.quad(X(u0, y1, v0), X(u1, y1, v1), X(u1, y0, v1), X(u0, y0, v0), n, e);
    const onN = (n, a, b, y0, y1, e) => pic(n, a, N + .06, b, N + .06, y0, y1, e), onE = (n, a, b, y0, y1, e) => pic(n, E - .06, a, E - .06, b, y0, y1, e), onW = (n, a, b, y0, y1, e) => pic(n, WW + .06, b, WW + .06, a, y0, y1, e), onS = (n, a, b, v, y0, y1, e) => pic(n, b, v - .06, a, v - .06, y0, y1, e);
    const W = [.90, .90, .89], LINE = [.66, .67, .67], DK = [.17, .17, .19], MAR = [.68, .08, .10];

    // ---- north wall, west to east ----
    wall(WW, N, E, N, 0, H, W);
    for (const u of [-23.3, -18.7, -6.3, 5.6, 11.7, 14.6, 22, 26.2, 34]) bx(u, H / 2, N + .06, .1, H, .1, LINE);     // panel joints
    for (const u of [-23.05, -6.05]) bx(u, H / 2, N + .12, .09, H, .09, [.74, .75, .75]);
    bx(-.1, H / 2, N + .1, .07, H, .07, [.42, .43, .44]); bx(-.1, 1.35, N + .2, .18, .55, .18, [.8, .08, .07]); bx(-6.05, 1.5, N + .14, .5, .7, .12, [.80, .81, .81]);
    onN("roundel", -41.8, -40.4, 1.0, 2.4); onN("screen", -37.2, -31.4, .95, 4.05, .5);
    onN("kart", -29, -25.2, .58, 4.0); onN("panelDoor", -22.4, -19.2, 0, 3.1); onN("challenge", -12.9, -8.9, 1.15, 4.66); onN("panelDoor", -4.9, -1.2, 0, 3.4); onN("warning", 1.5, 5, .69, 4.24); onN("junior", 16.2, 19.4, .78, 3.6); onN("junior", 27.3, 30, .78, 3.6);

    // ---- east wall: dock doors ----
    wall(E, N, E, S1, 0, H, W);
    const dock = (n, a, b, top, e) => { onE(n, a, b, 0, top, e); for (const v of [a - .08, b + .08]) bx(E - .1, top / 2, v, .16, top + .1, .16, [.70, .70, .69]); bx(E - .16, top + .12, (a + b) / 2, .3, .3, b - a + .3, [.80, .79, .77]); };
    onE("door", -13.9, -12.8, 0, 2.35); bx(E - .08, 2.75, -13.35, .1, .16, .4, [.1, .6, .25], .5);
    dock("dockOpen", -11.3, -7.7, 3.52, 1); dock("dockShut", -6.7, -3.1, 3.52, .35); dock("dockOpen", -1.3, 2.1, 3.52, 1); dock("dockGrey", 3.1, 5.9, 3.45); dock("dockGrey", 7.4, 10.1, 3.45); dock("dockGrey", 11.1, 13.7, 3.45);
    for (const v of [-11.9, -7.1, -2.8, -1.9, 2.7, 6.6]) bx(E - .9, .55, v, .17, 1.1, .17, [.90, .66, .08]);
    onE("sponsor", 14.1, 15.8, 1.7, 3.1);

    // ---- south side beyond Turn 6, then the mural round the outside of Turn 9 ----
    wall(31, S1, E, S1, 0, H, W); onS("boards", 40.4, 42.1, S1, .7, 1.7); onS("shelf", 37.4, 40.2, S1, .5, 3.4); onS("drink", 31.3, 34.2, S1, 1.25, 2.15);
    const mu = [30.7, S1, 27.6, 20.4]; wall(...mu, 0, H, W); pic("mural", mu[0] - .12, mu[1] + .1, mu[2] - .05, mu[3] - .02, .1, 3.9);
    wall(27.6, 20.4, 25.2, S2 + .4, 0, H, W); wall(25.2, S2 + .4, -14, S2 + .4, 3.2, H, [.80, .80, .79]); wall(25.2, S2 + .4, 5, S2 + .4, 0, 3.2, W);
    onS("glass", 20.6, 24.8, S2 + .4, .2, 3.1, .3); onS("karts2", 5.6, 8.9, S2 + .4, 1.55, 3.1); onS("strip", 5.6, 8.9, S2 + .4, .7, 1.35);
    // arcade side: dark openings between white pillars
    wall(5, S3, -14, S3, 0, 3.4, [.05, .05, .07]);
    for (let u = 4.4, i = 0; u > -34; u -= 4.7, i++) { bx(u, 1.7, S2 + .4, 1.0, 3.4, .5, [.84, .84, .83]); pic("arcade", u - .5, S2 + .5, u - 4.2, S2 + .5, 0, 3.2, .4); }
    wall(-14, S2 + .4, WW, S2 + .4, 3.2, H, [.30, .30, .32]);

    // ---- west wall: red lobby ----
    wall(WW, N, WW, 4.8, 0, H, MAR); wall(WW, 4.8, WW, 29, 0, H, [.42, .05, .07]); bx(WW + .1, .55, -5.5, .1, 1.1, 19, [.22, .22, .24]);
    onW("checker", 12.9, 17.1, 1.12, 4.2); onW("lobbyDoor", 5.1, 8.3, 0, 2.5, 1); onW("lobbyDoor", 17.6, 20.6, 0, 2.5, 1);
    onW("frameRed", -3.9, -2.7, 1.5, 3.1); onW("frameCream", -1.5, -.4, 1.6, 3); onW("frameRed", -6.9, -5.9, 1.5, 2.9); onW("frameCream", -8.5, -7.2, 1.5, 2.9); onW("frameCream", -11.5, -10.1, 1.5, 2.9); onW("frameRed", .8, 2, 1.6, 3.1);
    for (let i = 0; i < 9; i++) { const v = 4.6 + i * 1.75; if (v > 8.6 || v < 5) { bx(WW + 2.2, .8, v, .5, 1.6, .7, DK); bx(WW + 2.47, 1.25, v, .03, .4, .5, i % 3 ? [.35, .55, .8] : [.85, .2, .3], .7); } }
    for (let i = 0; i < 15; i++) bx(WW + 1.6 + i % 3, 4.75 + (i * 7 % 5) * .08, -11 + i * 2.1, .13, .13, .13, [[1, .97, .9], [1, .97, .9], [1, .25, .3], [.5, .6, 1]][i % 4], 1);
    for (let v = -13.6; v < 14; v += 2.3) pic("fence", -38.6, v + 2.3, -38.6, v, .05, 1.2);

    // ---- pits: wall, parked karts, rack ----
    const pu = [-34, 18.6], pv = [-6, 13.1], pl = Math.hypot(pv[0] - pu[0], pv[1] - pu[1]), pa = [(pv[0] - pu[0]) / pl, (pv[1] - pu[1]) / pl];
    for (const s of [0, .22]) wall(pu[0] - pa[1] * -s, pu[1] + pa[0] * s, pv[0] - pa[1] * -s, pv[1] + pa[0] * s, 0, .5, [.12, .12, .13]);
    m.quad(X(pu[0], .5, pu[1]), X(pv[0], .5, pv[1]), X(pv[0], .5, pv[1] + .23), X(pu[0], .5, pu[1] + .23), [.2, .2, .21]);
    for (let i = 0; i < 13; i++) { const u = pu[0] + pa[0] * (2 + i * 2.05) - pa[1] * 1.9, v = pu[1] + pa[1] * (2 + i * 2.05) + pa[0] * 1.9; bx(u, .2, v, 1.25, .26, 1.9, BLACK); bx(u, .36, v, .9, .05, 1.1, [.6, .08, .07]); bx(u, .55, v + .45, .5, .55, .14, BLACK); m.tube([X(u - .24, .3, v + .8), X(u - .18, 1.12, v + .8), X(u + .18, 1.12, v + .8), X(u + .24, .3, v + .8)], .035, BLACK, 5); }
    bx(-31, .9, 12.9, 1.1, 1.8, .5, DK); for (let i = 0; i < 4; i++) bx(-31, .35 + i * .42, 12.63, .9, .2, .06, [.36, .37, .39]);

    // ---- RaceGear wall standing in the Turn 9-10 infield ----
    const g0 = 15.6, g1 = 20.7, gv = 11.9; bx((g0 + g1) / 2, 1.75, gv + .15, g1 - g0, 3.5, .34, [.93, .93, .92]); bx(g1 + .1, 2.2, gv + .15, .75, 4.4, .75, [.95, .95, .94]); wall(g0, gv + .15, g1, gv + .15, 3.5, H, [.88, .88, .87]);
    for (let i = 0; i < 3; i++) { const a = g0 + .03 + i * 1.57; pic("race", a + 1.57, gv - .04, a, gv - .04, 1.15, 1.95); pic("race", a, gv + .34, a + 1.57, gv + .34, 1.15, 1.95); } // north and south faces

    // ---- columns, bracing, mirror ----
    const inP = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
    const Wq = new KP.Walls([track.outer, track.inner]), clear = (u, v, r) => { const p = X(u, 0, v); return !(inP(p[0], p[2], track.outer) && !inP(p[0], p[2], track.inner)) && !Wq.hit(p[0], p[2], r); };
    const dropped = []; for (const [u, v, w] of COLS) clear(u, v, w / 2 + .12) ? bx(u, H / 2, v, w, H, w, [.93, .93, .92]) : dropped.push([u, v]);
    bx(26.6, 1.5, -2.38, .16, .5, .14, [.8, .08, .07]); bx(1.3, 3.3, 10.6, .66, .5, .66, [.78, .12, .1]); bx(1.3, 3.75, 10.6, .66, .3, .66, [.2, .35, .7]);
    m.tube([X(18.6, .4, 9.6), X(15.6, 5.2, 8.3)], .07, W, 6); m.tube([X(15.6, .4, 8.3), X(18.6, 5.2, 9.6)], .07, W, 6);

    // ---- roof ----
    m.quad(X(WW, H, N), X(E, H, N), X(E, H, 29), X(WW, H, 29), [.84, .85, .86]);
    for (let u = -41; u < E; u += 2.44) bx(u, H - .13, 7, .07, .26, 44, [.42, .43, .45]);
    for (const v of [-9.5, -1.2, 7.5, 15.6]) bx(-.1, H - .42, v, E - WW, .5, .16, [.90, .90, .90]);
    for (let u = -36; u < E; u += 12.2) bx(u, H - .5, 7, .2, .55, 44, [.90, .90, .90]);
    lights((u, v, a, b, y) => bx(u, y, v, a * 2, .07, b * 2, [1, 1, .97], 1));

    // ---- barriers ----
    for (const [P, R, outer] of [[track.outer, RUNS.outer, 1], [track.inner, RUNS.inner, 0]]) {
      const n = P.length, cum = [0]; for (let i = 0; i < n; i++) cum.push(cum[i] + Math.hypot(P[(i + 1) % n][0] - P[i][0], P[(i + 1) % n][1] - P[i][1]));
      let ar = 0; P.forEach((p, i) => { const q = P[(i + 1) % n]; ar += p[0] * q[1] - q[0] * p[1]; }); const out = (ar > 0 ? 1 : -1) * (outer ? 1 : -1);
      const nor = P.map((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l * out, -(b[0] - a[0]) / l * out]; });
      const off = (i, d, y) => { i = (i + n) % n; return [P[i][0] + nor[i][0] * d, y, P[i][1] + nor[i][1] * d]; };
      for (let i = 0; i < n; i++) { for (const d of [.02, .17]) m.quad(off(i, d, 0), off(i + 1, d, 0), off(i + 1, d, .36), off(i, d, .36), BLACK); for (const y of [.09, .18, .27]) m.quad(off(i, .014, y), off(i + 1, .014, y), off(i + 1, .014, y + .012), off(i, .014, y + .012), [.06, .06, .065]); }
      m.tube(P.map((_, i) => off(i, .095, .40)), .108, i => runCol(R, cum[i] / cum[n]), 9, true);
      // spring struts bracing the barrier from behind
      let nx = 1.5; for (let i = 0; i < n; i++) if (cum[i] > nx) { nx += 3.3; const e = off(i, .75, .26), q = toUV([e[0], e[2]]); if (clear(q[0], q[1], .17)) { m.tube([off(i, .16, .3), off(i, .6, .27)], .035, [.36, .37, .38], 5); m.tube([off(i, .58, .26), off(i, .84, .26)], .135, [.12, .12, .125], 9); m.quad(off(i, .84, .14), off(i, .84, .38), off(i + 1, .84, .38), off(i + 1, .84, .14), [.1, .1, .1]); m.tube([off(i, .7, 0), off(i, .7, .2)], .03, BLACK, 5); } }
      if (!outer) for (let i = 0; i < n; i++) { const q = toUV(P[i]); if (q[0] > 20.8 && q[1] > 7.5 && q[1] < 11.2 && i % 2 === 0) m.quad(off(i, .008, .10), off(i + 1, .008, .10), off(i + 2, .008, .27), off(i + 1, .008, .27), [.85, .52, .1]); }
    }
    return { mesh: m, tex: t, dropped };
  }
  // lamp and skylight positions; the shaders mirror the same pattern in the floor
  function lights(put) {
    for (let u = Math.ceil((WW + 1) / 6.1) * 6.1; u < E - 1; u += 6.1) for (let v = Math.ceil((N + 1) / 4.9) * 4.9; v < 23; v += 4.9) put(u, v, .6, .3, H - .62);
    for (let u = -36.6; u < E - 1; u += 12.2) for (let v = -9.8; v < 22; v += 9.8) put(u + 3.05, v + 2.45, 1.2, .6, H - .04);
  }

  /* everything painted on the floor, drawn in building axes (u right, v down) */
  function paintFloor(g, T, line, PR) {
    let sd = 5; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647, U = P => P.map(toUV), O = U(T.outer), I = U(T.inner), C = U(T.center), L = line.map(p => toUV([p.x, p.y]));
    const path = P => { g.beginPath(); P.forEach((p, i) => g[i ? "lineTo" : "moveTo"](p[0], p[1])); g.closePath(); };
    g.fillStyle = "#736a5e"; g.fillRect(B.u0, B.v0, B.u1 - B.u0, B.v1 - B.v0); path(O); g.fillStyle = "#857a6b"; g.fill();
    g.fillStyle = "#3d3e42"; g.fillRect(B.u0, 11.5, 47, 18);                                                             // dark pit lane and arcade floor
    path(O); g.fillStyle = "#857a6b"; g.fill();
    for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(${R() < .5 ? "40,36,32" : "165,158,146"},${.03 + R() * .06})`; g.beginPath(); g.ellipse(B.u0 + R() * 86, B.v0 + R() * 45, .3 + R() * 2, .2 + R() * 1.1, R() * 3, 0, 7); g.fill(); }
    // blue pit boxes with white stripes, left of the start straight
    g.save(); path(O); g.rect(B.u0, B.v0, 86, 45); g.clip("evenodd"); g.translate(-16, 13.4); g.rotate(-.13); g.fillStyle = "#3567a5"; g.fillRect(-4, -1.6, 21, 3.1); g.strokeStyle = "#dfe6ee"; g.lineWidth = .1; for (let i = -4; i < 17; i += 1.7) { g.beginPath(); g.moveTo(i, 1.5); g.lineTo(i + 1.1, -1.6); g.stroke(); } g.restore();
    // rubber laid along the driven line
    g.save(); path(O); g.clip(); g.lineJoin = "round";
    for (const [lw, al] of [[2.8, .08], [1.9, .10], [1.1, .10]]) { path(L); g.lineWidth = lw; g.strokeStyle = `rgba(34,31,29,${al})`; g.stroke(); }
    for (let k = 0; k < 420; k++) { const i = R() * L.length | 0, n = 5 + R() * 16 | 0, o = (R() - .5) * 3; for (const q of [-.5, .5]) { g.beginPath(); for (let j = 0; j < n; j++) { const a = L[(i + j) % L.length], b = L[(i + j + 1) % L.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = o + q + j * j * .003 * (o > 0 ? 1 : -1); g[j ? "lineTo" : "moveTo"](a[0] - (b[1] - a[1]) / l * w, a[1] + (b[0] - a[0]) / l * w); } g.lineWidth = .11; g.strokeStyle = `rgba(22,21,21,${.05 + R() * .2})`; g.stroke(); } }
    g.restore();
    // infields: blue in Turns 1-3 and 9-10, bare concrete elsewhere
    path(I); g.fillStyle = "#7a756e"; g.fill(); g.save(); path(I); g.clip(); g.fillStyle = "#2f6bb4"; g.fillRect(-30, -12, 16.2, 20); g.fillRect(12.4, 5.6, 14, 12); g.restore();
    // red / white kerb blocks at the inside of the corners
    const cum = [0]; for (let i = 0; i < I.length; i++) cum.push(cum[i] + Math.hypot(I[(i + 1) % I.length][0] - I[i][0], I[(i + 1) % I.length][1] - I[i][1]));
    const near = (P, s) => { const c = C[Math.max(0, PR.cum.findIndex(v => v >= s))]; let b = 0, d = 1e9; P.forEach((p, i) => { const q = Math.hypot(p[0] - c[0], p[1] - c[1]); if (q < d) { d = q; b = i; } }); return b; };
    const kerb = (P, s0, s1) => { let a = near(P, s0), b = near(P, s1); const n = P.length; if ((b - a + n) % n > n / 2) [a, b] = [b, a]; const cnt = (b - a + n) % n; let run = 0; g.save(); path(O); g.clip(); path(I); g.save(); g.beginPath(); g.rect(B.u0, B.v0, 86, 45); I.forEach((p, i) => g[i ? "lineTo" : "moveTo"](p[0], p[1])); g.closePath(); g.clip("evenodd"); g.lineWidth = 1.0;
      for (let j = 0; j < cnt; j++) { const p = P[(a + j) % n], q = P[(a + j + 1) % n]; g.strokeStyle = (run / .42 | 0) & 1 ? "#d8d4cd" : "#8e2422"; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0] + (q[0] - p[0]) * .1, q[1] + (q[1] - p[1]) * .1); g.stroke(); run += Math.hypot(q[0] - p[0], q[1] - p[1]); } g.restore(); g.restore(); };
    kerb(I, 21, 26); kerb(O, 47, 51); kerb(I, 58, 72); kerb(I, 108, 116); kerb(O, 142, 151); kerb(I, 171, 180); kerb(I, 185, 193); kerb(O, 203, 210);
    // start: a small checkered patch on the right-hand side, and the white grid line before it
    const at = s => { const i = Math.max(0, PR.cum.findIndex(v => v >= (s + PR.total) % PR.total)), n = C.length, a = C[i % n], b = C[(i + 2) % n]; return [a[0], a[1], Math.atan2(b[1] - a[1], b[0] - a[0])]; };
    const put = (s, fn) => { const p = at(s); g.save(); path(O); g.clip(); g.translate(p[0], p[1]); g.rotate(p[2]); fn(); g.restore(); };
    put(0, () => { for (let a = 0; a < 3; a++) for (let b = 0; b < 8; b++) { g.fillStyle = a + b & 1 ? "#dedbd4" : "#1d1d1e"; g.fillRect(a * .3 - .45, .2 + b * .3, .302, .302); } });
    for (const [s, al] of [[-11, .8], [-18, .45], [-25, .35]]) put(s, () => { g.fillStyle = `rgba(226,224,218,${al})`; g.fillRect(0, -2.4, .11, 4.8); for (const z of [-1.1, 1.1]) g.fillRect(-.7, z, .7, .09); g.fillStyle = `rgba(200,150,40,${al * .8})`; g.fillRect(.1, -.7, .1, .5); g.fillRect(.1, .4, .1, .5); });
    path(I); g.save(); g.clip(); g.restore();
  }
  root.Venue = { CA, SA, H, B, X, toUV, RUNS, runCol, COLS, atlas, Tex, build, paintFloor, walls: { N, E, W: WW, S1, S2 } };
})(window);
