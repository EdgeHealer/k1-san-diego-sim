/* WebGL2 renderer: no libraries, works offline.
 * World: x right, y up, z = track-map y. Kart yaw is clockwise seen from above. */
(function (root) {
  "use strict";
  const V = root.Venue, HALL_H = V.H;

  // ---------- small matrix kit (column major) ----------
  const M = {
    id: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    mul(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
    tr: (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1],
    rx(a) { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; },
    ry(a) { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; },
    rz(a) { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; },
    persp(f, asp, n, r) { const t = 1 / Math.tan(f / 2); return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0]; },
    chain: (...m) => m.reduce(M.mul)
  };
  // kart local frame: +x forward, +y up, +z driver's right
  const kartMat = (x, y, yaw) => M.mul(M.tr(x, 0, y), M.ry(-yaw));

  // ---------- mesh builder: pos3 normal3 colour3 emissive1 ----------
  class Mesh {
    constructor() { this.v = []; }
    tri(a, b, c, col, e, na, nb, nc) {
      if (!na) { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; na = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...na) || 1; na = nb = nc = na.map(q => q / l); }
      this.v.push(...a, ...na, ...col, e || 0, ...b, ...nb, ...col, e || 0, ...c, ...nc, ...col, e || 0);
    }
    quad(a, b, c, d, col, e, n) { this.tri(a, b, c, col, e, n, n, n); this.tri(a, c, d, col, e, n, n, n); }
    box(cx, cy, cz, sx, sy, sz, col, m, e) {
      const P = []; for (let i = 0; i < 8; i++) { let p = [(i & 1 ? .5 : -.5) * sx, (i & 2 ? .5 : -.5) * sy, (i & 4 ? .5 : -.5) * sz]; if (m) p = xf(m, p); P.push([p[0] + cx, p[1] + cy, p[2] + cz]); }
      for (const f of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]) this.quad(P[f[0]], P[f[1]], P[f[2]], P[f[3]], col, e);
    }
    /* tube along a polyline, smooth normals */
    tube(pts, r, col, seg, closed) {
      seg = seg || 8; const n = pts.length, R = [];
      for (let i = 0; i < n; i++) {
        const a = pts[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
        let t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const l = Math.hypot(...t) || 1; t = t.map(q => q / l);
        const up = Math.abs(t[1]) > .9 ? [1, 0, 0] : [0, 1, 0]; let s = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]]; const sl = Math.hypot(...s); s = s.map(q => q / sl);
        const u = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]], ring = [];
        for (let k = 0; k <= seg; k++) { const h = k / seg * 6.28318, c = Math.cos(h), d = Math.sin(h), N = [s[0] * c + u[0] * d, s[1] * c + u[1] * d, s[2] * c + u[2] * d]; ring.push([[pts[i][0] + N[0] * r, pts[i][1] + N[1] * r, pts[i][2] + N[2] * r], N]); }
        R.push(ring);
      }
      for (let i = 0; i < (closed ? n : n - 1); i++) { const A = R[i], B = R[(i + 1) % n], c = typeof col === "function" ? col(i) : col; for (let k = 0; k < seg; k++) { this.tri(A[k][0], B[k][0], B[k + 1][0], c, 0, A[k][1], B[k][1], B[k + 1][1]); this.tri(A[k][0], B[k + 1][0], A[k + 1][0], c, 0, A[k][1], B[k + 1][1], A[k + 1][1]); } }
    }
    wheel(r, w, tyre, hub) { // axle along z, centred on origin
      const S = 22; for (let i = 0; i < S; i++) {
        const a = i / S * 6.28318, b = (i + 1) / S * 6.28318, p = (q, R, z) => [Math.cos(q) * R, Math.sin(q) * R, z], N = q => [Math.cos(q), Math.sin(q), 0];
        this.tri(p(a, r, -w / 2), p(b, r, -w / 2), p(b, r, w / 2), tyre, 0, N(a), N(b), N(b)); this.tri(p(a, r, -w / 2), p(b, r, w / 2), p(a, r, w / 2), tyre, 0, N(a), N(b), N(a));
        for (const s of [-1, 1]) { const z = s * w / 2, n = [0, 0, s]; this.quad(p(a, r, z), p(b, r, z), p(b, r * .55, z), p(a, r * .55, z), tyre, 0, n); this.tri(p(a, r * .55, z * .8), p(b, r * .55, z * .8), [0, 0, z * .8], i % 4 < 1 ? [.09, .09, .1] : hub, 0, n, n, n); }
      }
    }
  }
  const xf = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];

  // ---------- shaders ----------
  const LIGHTS = `
  // lamps and skylights in building axes, matching Venue's lights(), evaluated analytically so the floor can mirror them
  vec2 bld(vec2 w){ return vec2(w.x*${V.CA.toFixed(6)}-w.y*${V.SA.toFixed(6)}, w.x*${V.SA.toFixed(6)}+w.y*${V.CA.toFixed(6)}); }
  float pane(vec2 q, vec2 h, float b){ vec2 a=1.0-smoothstep(max(vec2(0.),h-b*.5),h+b,abs(q)); return a.x*a.y; }
  float strips(vec2 p, float b){
    vec2 q=bld(p), a=mod(q+vec2(3.05,2.45),vec2(6.1,4.9))-vec2(3.05,2.45), s=mod(q-vec2(3.05,2.45)+vec2(6.1,4.9),vec2(12.2,9.8))-vec2(6.1,4.9);
    return (pane(a,vec2(.6,.3),b)*.9+pane(s,vec2(1.2,.6),b))/(1.0+b*2.0);
  }
  // the lobby end and the pit side are kept dark; the dock doors spill daylight
  float lit(vec2 q){ return (1.-.62*(1.-smoothstep(-41.,-33.,q.x)))*(1.-.6*smoothstep(12.,16.,q.y)*(1.-smoothstep(2.,8.,q.x)))*(1.+.22*smoothstep(30.,42.,q.x)*(1.-smoothstep(3.,8.,q.y))); }
  vec3 tone(vec3 c){ c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14); return pow(clamp(c,0.,1.),vec3(1./2.2)); }`;
  const VS = `#version 300 es
  layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 c; layout(location=3) in float e;
  uniform mat4 VP,W; out vec3 P,N,C; out float E;
  void main(){ vec4 w=W*vec4(p,1.); P=w.xyz; N=mat3(W)*n; C=c; E=e; gl_Position=VP*w; }`;
  const FS = `#version 300 es
  precision highp float; in vec3 P,N,C; in float E; uniform vec3 eye; uniform float alpha,gloss; uniform vec3 tint; out vec4 o; ${LIGHTS}
  void main(){
    vec3 n=normalize(N), v=normalize(eye-P); if(dot(n,v)<0.) n=-n;
    float up=n.y*.5+.5; vec3 amb=mix(vec3(.23,.23,.24),vec3(.78,.80,.82),up);
    float ao=mix(.5,1.,smoothstep(0.,.55,P.y));
    float L=lit(bld(P.xz)); vec3 c=C*C*tint*amb*ao*1.25*L;
    vec3 r=reflect(-v,n); if(r.y>.05){ vec2 h=P.xz+r.xz*((${HALL_H.toFixed(1)}-P.y)/r.y); c+=strips(h,.35)*gloss*(.25+.75*pow(1.-max(dot(n,v),0.),3.)); }
    c=mix(c,C*C*2.6,E); float d=length(eye-P); c=mix(c,vec3(.46,.47,.48)*L,(1.-exp(-min(d,60.)*.0045))*(1.-E));
    o=vec4(tone(c),alpha); }`;
  const TVS = `#version 300 es
  layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec2 t; layout(location=3) in float e;
  uniform mat4 VP,W; out vec3 P,N; out vec2 T; out float E; void main(){ vec4 w=W*vec4(p,1.); P=w.xyz; N=mat3(W)*n; T=t; E=e; gl_Position=VP*w; }`;
  const TFS = `#version 300 es
  precision highp float; in vec3 P,N; in vec2 T; in float E; uniform vec3 eye; uniform sampler2D map; out vec4 o; ${LIGHTS}
  void main(){ vec3 n=normalize(N), v=normalize(eye-P); if(dot(n,v)<0.) n=-n; vec3 c=texture(map,T).rgb; c*=c; float L=lit(bld(P.xz)), d=length(eye-P);
    vec3 r=reflect(-v,n); float g=0.; if(r.y>.05) g=strips(P.xz+r.xz*((${HALL_H.toFixed(1)}-P.y)/r.y),.5)*.10*pow(1.-max(dot(n,v),0.),2.);
    vec3 a=c*mix(vec3(.23,.23,.24),vec3(.78,.80,.82),n.y*.5+.5)*1.35*L+g; c=mix(a,c*2.6,E); c=mix(c,vec3(.46,.47,.48)*L,(1.-exp(-min(d,60.)*.0045))*(1.-E)); o=vec4(tone(c),1.); }`;
  const FVS = `#version 300 es
  layout(location=0) in vec3 p; uniform mat4 VP; out vec3 P; void main(){ P=p; gl_Position=VP*vec4(p,1.); }`;
  const FFS = `#version 300 es
  precision highp float; in vec3 P; uniform vec3 eye; uniform sampler2D map; uniform vec4 box; uniform vec4 kart,kart2; uniform vec4 others[10]; uniform int nk; out vec4 o; ${LIGHTS}
  float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y); }
  float shad(vec4 k){ vec2 d=P.xz-k.xy; float c=cos(k.z),s=sin(k.z); vec2 q=abs(vec2(d.x*c+d.y*s,-d.x*s+d.y*c))-vec2(.72,.46); return k.w*(1.-smoothstep(-.12,.42,length(max(q,0.))+min(max(q.x,q.y),0.))); }
  void main(){
    vec2 w=P.xz, b=bld(w); float L=lit(b); vec3 c=texture(map,(b-box.xy)/box.zw).rgb; c*=c;
    float d=length(eye-P), near=1.-smoothstep(4.,26.,d);
    float g=ns(w*.55)*.5+ns(w*2.1)*.3+ns(w*7.)*.2; c*=(.72+.46*g)*.52; c*=1.+(h2(floor(w*140.))-.5)*.10*near;
    vec2 j=abs(fract(b/6.1+.5)-.5)*6.1; float joint=1.-smoothstep(.006,.02+d*.0012,min(j.x,j.y)); c*=1.-joint*.28;
    float sh=max(shad(kart),shad(kart2)); for(int i=0;i<nk;i++) sh=max(sh,shad(others[i])); c*=1.-.62*sh;
    c*=L; // daylight through the two open dock doors
    for(int i=0;i<2;i++){ vec2 e=b-(i==0?vec2(31.6,-1.8):vec2(36.,5.4)); e=abs(vec2(e.x*-.80+e.y*.60,e.x*.60+e.y*.80)); c+=c*vec3(7.,6.6,6.)*(1.-smoothstep(2.3,2.6,e.x))*(1.-smoothstep(1.0,1.2,e.y)); }
    vec3 v=normalize(eye-P); float fr=.035+.965*pow(1.-max(v.y,0.),5.);
    vec3 r=vec3(-v.x,max(v.y,.02),-v.z); r.xz+=(vec2(ns(w*3.),ns(w*3.+9.))-.5)*.035;
    vec2 h=w+r.xz*(${HALL_H.toFixed(1)}/r.y); float rough=.75+.7*g;
    vec3 refl=vec3(.36,.37,.38)*L+vec3(1.,.99,.96)*2.4*strips(h,min(rough+length(h-w)*.04,2.6));
    c=c*.98+refl*min(fr,.26)*(.35+.55*g);
    c=mix(c,vec3(.46,.47,.48)*L,1.-exp(-min(d,60.)*.0045)); o=vec4(tone(c),1.); }`;
  const LVS = `#version 300 es
  layout(location=0) in vec3 p; layout(location=1) in vec4 c; uniform mat4 VP; out vec4 C; out vec3 P; void main(){ C=c; P=p; gl_Position=VP*vec4(p,1.); }`;
  const LFS = `#version 300 es
  precision highp float; in vec4 C; in vec3 P; uniform vec3 eye; uniform float far; out vec4 o; void main(){ float d=length(eye-P); o=vec4(C.rgb,C.a*smoothstep(1.2,3.,d)*(1.-smoothstep(28.*far,45.*far,d))); }`;

  class Renderer {
    constructor(canvas, track, race) {
      this.cv = canvas; const gl = this.gl = canvas.getContext("webgl2", { antialias: true, powerPreference: "high-performance", desynchronized: true });
      if (!gl) throw new Error("This browser has WebGL2 turned off. Turn on hardware acceleration in the browser's settings, then reload.");
      this.track = track; this.scale = 1; this.lineL = race.line; this._init();
      // the video card can drop the page at any time (sleep, driver update, too many tabs): rebuild everything when it comes back
      canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); this.lost = true; }); canvas.addEventListener("webglcontextrestored", () => { this.lost = false; this._init(); });
    }
    _init() {
      const gl = this.gl, track = this.track; this.topV = this.liv = null;
      this.main = this._prog(VS, FS); this.floor = this._prog(FVS, FFS); this.lineP = this._prog(LVS, LFS); this.texP = this._prog(TVS, TFS);
      const all = track.outer; const xs = all.map(p => p[0]), ys = all.map(p => p[1]);
      this.hall = { x0: Math.min(...xs) - 5, x1: Math.max(...xs) + 4, z0: Math.min(...ys) - 3.5, z1: Math.max(...ys) + 7 };
      this._signs(); this._floor(); this._statics(); this._kart(); this.setLine(this.lineL);
      gl.enable(gl.DEPTH_TEST); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }
    _prog(v, f) {
      const gl = this.gl, p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error("Shader: " + gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
      gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("Shader link: " + gl.getProgramInfoLog(p));
      const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); } return { p, u };
    }
    _vao(data, layout) {
      const gl = this.gl, a = gl.createVertexArray(), b = gl.createBuffer(), st = layout.reduce((s, v) => s + v, 0); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      let o = 0; layout.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, st * 4, o * 4); o += n; }); gl.bindVertexArray(null); return { a, b, n: data.length / st };
    }
    _mesh(m) { return this._vao(m.v, [3, 3, 3, 1]); }

    _texture(c) {
      const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const ex = gl.getExtension("EXT_texture_filter_anisotropic"); if (ex) gl.texParameterf(gl.TEXTURE_2D, ex.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(16, gl.getParameter(ex.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); return t;
    }
    _signs() { const a = V.atlas(); this.signUV = a.uv; this.signTex = this._texture(a.canvas); }
    _floor() { // painted top-down in building axes
      const B = V.B, w = B.u1 - B.u0, h = B.v1 - B.v0, S = Math.min(4096, this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE)) / w, c = document.createElement("canvas"); c.width = Math.round(w * S); c.height = Math.round(h * S);
      const g = c.getContext("2d"); g.scale(S, S); g.translate(-B.u0, -B.v0); V.paintFloor(g, this.track, root.RACELINE.line, new root.KartPhysics.Progress(this.track.center)); this.tex = this._texture(c);
      const p = (u, v) => V.X(u, 0, v), a = p(B.u0, B.v0), b = p(B.u1, B.v0), d = p(B.u1, B.v1), e = p(B.u0, B.v1); this.floorV = this._vao([...a, ...b, ...d, ...a, ...d, ...e], [3]);
    }
    _statics() { const r = V.build(Mesh, this.signUV, this.track, root.KartPhysics); this.stat = this._mesh(r.mesh); this.statT = this._vao(r.tex.v, [3, 3, 2, 1]); this.dropped = r.dropped; }

    _kart() {
      const BK = [.12, .12, .13], RD = [.80, .09, .08], GY = [.42, .43, .45], TY = [.13, .13, .135], SK = [.80, .62, .52];
      const b = new Mesh(), tx = new V.Tex(this.signUV);
      // black wrap-around bumper with a thin red line
      const ring = []; for (let i = 0; i < 40; i++) { const a = i / 40 * 6.28318, c = Math.cos(a), s = Math.sin(a), q = 4, f = Math.pow(Math.abs(c) ** q + Math.abs(s) ** q, -1 / q); ring.push([c * f * .96, .15, s * f * .66]); }
      b.tube(ring, .085, BK, 8, true); b.tube(ring.map(p => [p[0] * .93, .24, p[2] * .93]), .022, BK, 6, true);
      b.box(-.02, .07, 0, 1.6, .03, .78, [.16, .16, .17]);                           // floor tray
      for (const s of [-1, 1]) { b.box(-.14, .19, s * .49, .76, .19, .25, BK); b.box(-.14, .295, s * .56, .7, .02, .05, RD); tx.quad([.2 * s - .14, .30, s * .40], [-.2 * s - .14, .30, s * .40], [-.2 * s - .14, .30, s * .60], [.2 * s - .14, .30, s * .60], "pod"); } // side pods with the red and white panel
      b.box(.76, .22, 0, .26, .12, .8, BK); b.box(.82, .285, 0, .05, .02, .7, RD);
      for (const s of [-1, 1]) { b.tube([[.86, .2, s * .5], [.70, .40, s * .40], [.60, .50, s * .25]], .017, BK, 6); b.tube([[.70, .40, s * .40], [.70, .40, 0]], .015, BK, 6); } // black front hoops
      // dash panel: striped roundels, K1 display, red stop button
      b.box(.585, .575, 0, .05, .20, .50, BK, M.rz(-.32)); tx.quad([.586, .674, -.245], [.586, .674, .245], [.526, .494, .245], [.526, .494, -.245], "dash"); b.tube([[.55, .565, -.15], [.505, .58, -.15]], .028, [.88, .08, .06], 10); for (let i = 0; i < 14; i++) { const p = q => [.503 + Math.cos(q * .4488) * .008, .58 + Math.cos(q * .4488) * .027, -.15 + Math.sin(q * .4488) * .027]; b.tri([.497, .582, -.15], p(i), p(i + 1), [.92, .10, .08]); }
      b.tube([[.6, .1, -.12], [.6, .5, -.12]], .015, BK, 5); b.tube([[.6, .1, .12], [.6, .5, .12]], .015, BK, 5);
      b.box(-.42, .22, 0, .46, .1, .44, BK); b.box(-.66, .46, 0, .09, .5, .42, BK, M.rz(.22)); for (const s of [-1, 1]) b.box(-.46, .32, s * .22, .4, .2, .05, BK, M.rz(.18)); // seat
      b.box(-.82, .24, 0, .2, .22, .7, BK); b.box(-.93, .34, 0, .03, .035, .5, RD); b.box(-.90, .46, 0, .03, .05, .16, [1, .12, .08], null, .9); // rear housing and red light
      tx.quad([-.958, .33, -.13], [-.958, .33, .13], [-.958, .16, .13], [-.958, .16, -.13], "number");
      b.tube([[-.8, .2, -.24], [-.84, 1.12, -.17], [-.84, 1.2, 0], [-.84, 1.12, .17], [-.8, .2, .24]], .024, BK, 7); b.tube([[-.8, .2, -.09], [-.84, 1.16, -.07]], .018, BK, 6); b.tube([[-.8, .2, .09], [-.84, 1.16, .07]], .018, BK, 6);
      b.tube([[.54, .1, 0], [.285, .47, 0]], .018, GY, 6); this.bodyT = this._vao(tx.v, [3, 3, 2, 1]);
      this.body = this._mesh(b);
      const d = new Mesh(), SU = [.12, .12, .13], JE = [.17, .25, .38];                  // driver, for outside views and the ghost
      d.box(-.44, .56, 0, .24, .52, .38, SU, M.rz(.16)); d.box(-.44, .99, 0, .26, .26, .24, [.10, .10, .11]); d.box(-.33, 1.0, 0, .06, .1, .2, [.05, .05, .06]); this.driver = this._mesh(d);
      const l = new Mesh(); for (const s of [-1, 1]) { l.tube([[-.32, .31, s * .13], [.12, .43, s * .19], [.52, .19, s * .17]], .068, JE, 9); l.box(.6, .19, s * .17, .1, .2, .09, [.09, .09, .1], M.rz(-.35)); } this.legs = this._mesh(l);
      const f = new Mesh(); f.wheel(.127, .125, TY, GY); this.fw = this._mesh(f); const r = new Mesh(); r.wheel(.139, .175, TY, GY); this.rw = this._mesh(r);
      // steering wheel: local x = column axis toward the driver's feet, rim in y/z
      const w = new Mesh(), rim = [], BL = [.25, .29, .34], wt = new V.Tex(this.signUV); for (let i = 0; i < 44; i++) { const a = i / 44 * 6.28318, c = Math.cos(a), s = Math.sin(a), f = Math.pow(Math.abs(c) ** 3.2 + Math.abs(s) ** 3.2, -1 / 3.2); rim.push([0, c * f * .108, s * f * .150]); }
      w.tube(rim, .019, BL, 9, true); w.box(.004, 0, 0, .026, .175, .19, BL); for (const s of [-1, 1]) w.box(.004, .02, s * .11, .02, .05, .08, BL); w.tube([[.02, 0, 0], [.09, 0, 0]], .03, BK, 8);
      wt.quad([-.0105, .078, -.088], [-.0105, .078, .088], [-.0105, -.066, .068], [-.0105, -.066, -.068], "pad"); this.swT = this._vao(wt.v, [3, 3, 2, 1]); this.sw = this._mesh(w);
      const h = new Mesh(); for (const s of [-1, 1]) { h.box(-.006, .01, s * .158, .055, .078, .04, SK, M.rx(s * -.12)); for (let k = 0; k < 4; k++) h.tube([[-.03, .04 - k * .021, s * .172], [-.036, .04 - k * .021, s * .150], [-.016, .04 - k * .021, s * .128]], .0105, SK, 6); h.tube([[-.03, .03, s * .165], [-.028, .062, s * .135]], .012, SK, 6); } this.hands = this._mesh(h);
      // forearms are rebuilt every frame between elbow and hand
      this.armV = null; const a = new Mesh(); a.tube([[0, 0, 0], [1, 0, 0]], 1, SK, 10); this.arm = this._mesh(a);
    }

    /* Coaching ribbon, from the reference lap's pedal: green = full gas, yellow = part gas, red = let go */
    setLine(L) {
      this.lineL = L; if (this.lost) return;
      const n = L.length, d = [], C = L.map(p => p.th < .2 ? [1, .18, .12, .72] : p.th > .8 ? [.15, .85, .35, .55] : [1, .80, .15, .62]);
      const N = L.map((p, i) => { const a = L[(i + n - 1) % n], b = L[(i + 1) % n], l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return [-(b.y - a.y) / l * .09, (b.x - a.x) / l * .09]; });
      for (let i = 0; i < n; i++) { const j = (i + 1) % n, v = (q, s) => [L[q].x + N[q][0] * s, .012, L[q].y + N[q][1] * s, ...C[q]]; d.push(...v(i, -1), ...v(j, -1), ...v(j, 1), ...v(i, -1), ...v(j, 1), ...v(i, 1)); }
      this.lineV = this._vao(d, [3, 4]);
    }

    resize() { const r = Math.min(2, root.devicePixelRatio || 1) * this.scale, w = Math.round(this.cv.clientWidth * r), h = Math.round(this.cv.clientHeight * r); if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; } }

    /* s: {kart, ghost, cam:{mode,fov,height,look,shake,lean}, line, spin:[f,r]} */
    draw(s) {
      if (this.lost || this.gl.isContextLost()) return; this.resize(); const gl = this.gl, k = s.kart, c = s.cam, K = kartMat(k.x, k.y, k.yaw); gl.viewport(0, 0, this.cv.width, this.cv.height);
      let eyeL, yaw = 0, pitch, V, eye;
      if (c.mode === 3) { // whole-track view
        const H = this.hall, cx = (H.x0 + H.x1) / 2, cz = (H.z0 + H.z1) / 2, asp = this.cv.width / this.cv.height, sh = c.inset ? Math.min(.45, c.inset / this.cv.clientWidth) : 0, ht = Math.max((H.z1 - H.z0) / 2, (H.x1 - H.x0) / 2 / asp / (1 - sh)) / Math.tan(.42); eye = [cx, ht, cz];
        V = M.mul(M.rx(Math.PI / 2), M.tr(-cx, -ht, -cz)); this._go(M.chain(M.tr(sh, 0, 0), M.persp(.84, asp, 1, 400), V), eye, s, K, true); return;
      }
      if (c.mode === 0) { eyeL = [-.30 + (c.shake[0] || 0), c.height + (c.shake[1] || 0), c.lean]; pitch = -.20; yaw = c.look; }
      else if (c.mode === 1) { eyeL = [.80, .42, 0]; pitch = -.06; yaw = c.look * .5; }
      else { eyeL = [-2.7, 1.55, 0]; pitch = -.27; yaw = c.chase || 0; }
      eye = xf(K, eyeL);
      if (c.mode === 2) { const a = k.yaw - yaw; eye = [k.x - Math.cos(a) * 2.7, 1.55, k.y - Math.sin(a) * 2.7]; V = M.chain(M.rx(-pitch), M.ry(a + Math.PI / 2), M.tr(-eye[0], -eye[1], -eye[2])); }
      else V = M.chain(M.rz(c.roll || 0), M.rx(-pitch), M.ry(k.yaw + yaw + Math.PI / 2), M.tr(-eye[0], -eye[1], -eye[2]));
      this._go(M.mul(M.persp(c.fov * Math.PI / 180, this.cv.width / this.cv.height, .06, 160), V), eye, s, K, false);
    }
    _go(VP, eye, s, K, top) {
      const gl = this.gl, k = s.kart, G = s.ghost; gl.clearColor(.5, .5, .52, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      let P = this.floor; gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.VP, false, VP); gl.uniform3fv(P.u.eye, eye); const B = V.B; gl.uniform4f(P.u.box, B.u0, B.v0, B.u1 - B.u0, B.v1 - B.v0); gl.uniform4f(P.u.kart, k.x, k.y, k.yaw, 1); gl.uniform4f(P.u.kart2, G ? G.x : 0, G ? G.y : 0, G ? G.yaw : 0, G ? .5 : 0); const O = (s.others || []).slice(0, 10); gl.uniform1i(P.u.nk, O.length); if (O.length) gl.uniform4fv(P.u["others[0]"], O.flatMap(o => [o.x, o.y, o.yaw, 1])); gl.bindTexture(gl.TEXTURE_2D, this.tex); this._dr(this.floorV); this.VP = VP; this.eye = eye;
      if (s.line) { P = this.lineP; gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.VP, false, VP); gl.uniform3fv(P.u.eye, eye); gl.uniform1f(P.u.far, top ? 9 : 1); gl.enable(gl.BLEND); gl.depthMask(false); this._dr(this.lineV); gl.depthMask(true); gl.disable(gl.BLEND); }
      P = this.main; gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.VP, false, VP); gl.uniform3fv(P.u.eye, eye); this._st(P, 1, .045, [1, 1, 1]);
            this._m(P, M.id()); if (!top) this._dr(this.stat); else { gl.uniformMatrix4fv(P.u.W, false, M.id()); this._topStatics(); }
      if (!top) this._drawTex(this.statT, M.id(), VP, eye); gl.useProgram(P.p); this._drawKart(P, K, k.steerRoad || 0, k.steerWheel || 0, s.spin, s.cam.mode !== 0 || top, s.cam.mode === 0 && !top); this._drawTex(this.bodyT, K, VP, eye); this._drawTex(this.swT, M.chain(K, M.tr(.24, .535, 0), M.rz(-.62), M.rx(k.steerWheel || 0)), VP, eye); gl.useProgram(P.p);
      for (const o of O) { const W = kartMat(o.x, o.y, o.yaw); gl.useProgram(P.p); this._st(P, 1, .045, [1, 1, 1]); this._drawKart(P, W, o.steer || 0, (o.steer || 0) * 3, [o.spin || 0, o.spin || 0], true, false); this._livery(P, W, o.col); this._drawTex(this.bodyT, W, VP, eye); }
      gl.useProgram(P.p); if (s.col && s.cam.mode !== 0) this._livery(P, K, s.col); this._st(P, 1, .045, [1, 1, 1]);
      if (G) { gl.enable(gl.BLEND); this._st(P, .34, .2, [.65, 1.25, 1.9]); this._drawKart(P, kartMat(G.x, G.y, G.yaw), G.st || 0, 0, s.spin, true, false); gl.disable(gl.BLEND); }
    }
    /* helmet and side panels in the driver's own colour, so you can tell the field apart */
    _livery(P, W, col) {
      if (!this.liv) { const m = new Mesh(), w = [1, 1, 1], C = [-.44, 1.0, 0], R = [.165, .165, .145], N = 14, H = 9, p = (i, j) => { const a = i / N * 6.28318, b = j / H * Math.PI, n = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]; return [n.map((q, k) => C[k] + q * R[k]), n]; };
        for (let i = 0; i < N; i++) for (let j = 0; j < H; j++) { const a = p(i, j), b = p(i + 1, j), c = p(i + 1, j + 1), d = p(i, j + 1), vis = (i < 2 || i >= N - 2) && j >= 3 && j < 5 ? [.05, .05, .06] : w; m.tri(a[0], b[0], c[0], vis, 0, a[1], b[1], c[1]); m.tri(a[0], c[0], d[0], vis, 0, a[1], c[1], d[1]); }
        for (const s of [-1, 1]) { m.box(-.14, .20, s * .622, .72, .11, .012, w); m.box(-.14, .30, s * .56, .72, .024, .06, w); } m.box(-.935, .345, 0, .04, .045, .56, w); m.box(.83, .29, 0, .06, .024, .72, w); this.liv = this._mesh(m); }
      this._st(P, 1, .16, col.map(v => Math.pow(v, 2.2) * 1.15 + .01)); this._m(P, W); this._dr(this.liv);
    }
    /* where a point on the track lands on screen, 0..1, or null when it is behind you */
    project(x, h, y) { const m = this.VP; if (!m) return null; const w = m[3] * x + m[7] * h + m[11] * y + m[15]; if (w < .3) return null; return [((m[0] * x + m[4] * h + m[8] * y + m[12]) / w + 1) / 2, (1 - (m[1] * x + m[5] * h + m[9] * y + m[13]) / w) / 2, w]; }
    _topStatics() { // walls only: skip the roof by clipping with depth range is messy, so keep a separate mesh
      if (!this.topV) { const m = new Mesh(); for (const [P, R] of [[this.track.outer, V.RUNS.outer], [this.track.inner, V.RUNS.inner]]) m.tube(P.map(p => [p[0], .3, p[1]]), .16, i => V.runCol(R, i / P.length), 6, true); this.topV = this._mesh(m); } this._dr(this.topV);
    }
    _drawTex(v, W, VP, eye) { const gl = this.gl, P = this.texP; gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.VP, false, VP); gl.uniformMatrix4fv(P.u.W, false, W); gl.uniform3fv(P.u.eye, eye); gl.bindTexture(gl.TEXTURE_2D, this.signTex); this._dr(v); }
    _st(P, a, g, t) { const gl = this.gl; gl.uniform1f(P.u.alpha, a); gl.uniform1f(P.u.gloss, g); gl.uniform3fv(P.u.tint, t); }
    _m(P, m) { this.gl.uniformMatrix4fv(P.u.W, false, m); }
    _dr(v) { this.gl.bindVertexArray(v.a); this.gl.drawArrays(this.gl.TRIANGLES, 0, v.n); }
    _drawKart(P, K, road, wheel, spin, driver, arms) {
      this._m(P, K); this._dr(this.body); this.gl.uniform1f(P.u.gloss, 0); this._dr(this.legs); if (driver) this._dr(this.driver);
      for (const s of [-1, 1]) { this._m(P, M.chain(K, M.tr(.62, .127, s * .53), M.ry(-road), M.rz(-spin[0]))); this._dr(this.fw); this._m(P, M.chain(K, M.tr(-.48 - .02, .139, s * .56), M.rz(-spin[1]))); this._dr(this.rw); }
      const S = M.chain(K, M.tr(.24, .535, 0), M.rz(-.62), M.rx(wheel)); this._m(P, S); this._dr(this.sw); this._dr(this.hands);
      if (arms || driver) for (const s of [-1, 1]) { // forearm from the elbow to the glove
        const L = M.chain(M.tr(.24, .535, 0), M.rz(-.62), M.rx(wheel)), h = xf(L, [-.02, 0, s * .16]), e = [-.26, .50, s * .33], d = [h[0] - e[0], h[1] - e[1], h[2] - e[2]], n = Math.hypot(...d), x = d.map(q => q / n);
        let z = [-x[2], 0, x[0]]; const q = Math.hypot(...z) || 1; z = z.map(v => v / q); const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], r = .034;
        this._m(P, M.mul(K, [x[0] * n, x[1] * n, x[2] * n, 0, y[0] * r, y[1] * r, y[2] * r, 0, z[0] * r, z[1] * r, z[2] * r, 0, ...e, 1])); this._dr(this.arm);
      }
    }
  }
  root.Renderer = Renderer;
})(window);
