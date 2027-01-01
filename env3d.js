/* 3D 양털 봉투. 쿠션처럼 부푼 다섯 조각(등판, 좌우 깃, 아래 깃, 덮개) 위에
   털을 얇은 층으로 쌓아 올려(셸 기법) 두께와 그늘을 만든다.
   좌표: 봉투 그림틀과 같은 단위. x 오른쪽, y 아래, z 보는 사람 쪽. 접는 선은 y=330. */
class Envelope3D {
  constructor(back, front) {
    this.out = [back, front].map(c => [c, c.getContext('2d')]);
    this.s = { open: 0, tip: 0, vTip: 0, yaw: 0, pitch: 0, sway: [0,0,0], vSway: [0,0,0] };
    this.lastOpen = 0; this.wake = 0;
    // 휴대폰은 화면이 촘촘해 가장자리 다듬기와 가닥 마디를 줄여도 티가 나지 않는다
    this.small = Math.min(innerWidth, innerHeight) < 560;
    this.shells = this.small ? 12 : 18; this.seg = this.small ? 6 : 10;
    this.build();
  }
  build() {
    this.tex = null;
    const c = this.c = document.createElement('canvas');
    const gl = this.gl = c.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: !this.small, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 없음');
    this.shell = this.program(Envelope3D.VS, Envelope3D.FS); this.lock = this.program(Envelope3D.LVS, Envelope3D.LFS);
    this.parts = {
      body: this.pillow([[74,362],[96,346],[644,346],[666,362],[666,742],[642,764],[98,764],[74,742]], 12, -12),
      left: this.pillow([[70,352],[92,350],[170,410],[306,542],[300,590],[120,752],[84,752],[70,730]], 17, 25),
      right: this.pillow([[670,352],[648,350],[570,410],[434,542],[440,590],[620,752],[656,752],[670,730]], 17, 25),
      bottom: this.pillow([[76,752],[300,556],[342,532],[398,532],[440,556],[664,752],[648,768],[92,768]], 21, 40),
      flap: this.pillow([[74,-12],[94,-26],[646,-26],[666,-12],[662,30],[418,284],[394,302],[346,302],[322,284],[78,30]], 17, 0),
    };
    this.sharp = this.small ? 1.5 : 1.7;
    const few = this.small ? .6 : 1;
    for (const [k, n] of [['body', 620], ['left', 560], ['right', 560], ['bottom', 760], ['flap', 1650]]) this.plant(this.parts[k], Math.round(n * few), k === 'flap');
    // 그래픽 연결이 끊기면 새로 만들어 이어서 그린다
    c.addEventListener('webglcontextlost', () => { if (this.c === c) { this.tex = null; setTimeout(() => this.revive(), 60); } });
  }
  revive(tries = 5) {
    try { this.build(); this.load().catch(() => {}); } catch (e) { if (tries) setTimeout(() => this.revive(tries - 1), 300); }
  }
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
      gl.attachShader(p, o);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const a = gl.getActiveUniform(p, i).name; u[a.replace('[0]', '')] = gl.getUniformLocation(p, a);
    }
    return { p, u };
  }
  /* 윤곽선을 둥글려 쿠션 모양 그물로 만든다 */
  pillow(pts, thick, z0) {
    for (let k = 0; k < 3; k++) pts = pts.flatMap((a, i) => { const b = pts[(i + 1) % pts.length];
      return [[a[0]*.78+b[0]*.22, a[1]*.78+b[1]*.22], [a[0]*.22+b[0]*.78, a[1]*.22+b[1]*.78]]; });
    const len = pts.map((a, i) => Math.hypot(a[0]-pts[(i+1)%pts.length][0], a[1]-pts[(i+1)%pts.length][1]));
    const total = len.reduce((a, b) => a + b), T = 128, ring = [];
    for (let i = 0, j = 0, acc = 0; i < T; i++) { const t = i / T * total;
      while (acc + len[j] < t) acc += len[j++];
      const a = pts[j], b = pts[(j + 1) % pts.length], f = (t - acc) / len[j]; ring.push([a[0]+(b[0]-a[0])*f, a[1]+(b[1]-a[1])*f]); }
    const cx = ring.reduce((a, b) => a + b[0], 0) / T, cy = ring.reduce((a, b) => a + b[1], 0) / T;
    // 앞면 가운데 -> 가장자리 -> 뒷면 가운데
    const R = 15, rows = [];
    for (let i = 0; i <= 2 * R; i++) { const a = i / (2 * R) * Math.PI; rows.push([Math.pow(Math.sin(a), .42), Math.cos(a)]); }
    const P = [], at = (i, j) => { const [r, h] = rows[i], q = ring[(j + T) % T];
      return [cx + (q[0]-cx)*r, cy + (q[1]-cy)*r, Math.sign(h) * Math.pow(Math.abs(h), .55) * thick * (1 + .5 * (1 - r))]; };
    const nr = rows.length, v = [], idx = [];
    for (let i = 0; i < nr; i++) for (let j = 0; j < T; j++) P.push(at(i, j));
    for (let i = 0; i < nr; i++) for (let j = 0; j < T; j++) {
      const a = at(Math.min(i+1, nr-1), j), b = at(Math.max(i-1, 0), j), c = at(i, j+1), d = at(i, j-1);
      const e = [a[0]-b[0],a[1]-b[1],a[2]-b[2]], f = [c[0]-d[0],c[1]-d[1],c[2]-d[2]];
      let n = [f[1]*e[2]-f[2]*e[1], f[2]*e[0]-f[0]*e[2], f[0]*e[1]-f[1]*e[0]];
      const p = P[i*T+j], l = Math.hypot(...n);
      n = l < 1e-4 ? [0, 0, Math.sign(rows[i][1])] : n.map(x => x / l);
      const out = [(p[0]-cx)*.02, (p[1]-cy)*.02, p[2]];
      if (n[0]*out[0]+n[1]*out[1]+n[2]*out[2] < 0) n = n.map(x => -x);
      v.push(p[0], p[1], p[2] , ...n);
      if (i < nr - 1) { const q = i*T+j, s = i*T+(j+1)%T; idx.push(q, s, q+T, s, s+T, q+T); }
    }
    if (z0) for (let i = idx.length - 3; i >= 0; i -= 3) if ([0, 1, 2].every(k => v[idx[i+k]*6+5] < -.84)) idx.splice(i, 3); // 늘 뒤를 보는 면은 뺀다 (덮개만 뒤집힌다)
    const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    for (const k of [0, 1]) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 24, k * 12); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    return { vao, n: idx.length, z0, v, idx };
  }
  /* 긴 곱슬 가닥 심기: 한 뭉치의 가닥들은 같은 결로 물결친다 */
  plant(part, locks, both) {
    const { v, idx } = part, area = [], rnd = Math.random; let sum = 0;
    const V = i => [v[i*6], v[i*6+1], v[i*6+2], v[i*6+3], v[i*6+4], v[i*6+5]];
    for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [V(idx[i]), V(idx[i+1]), V(idx[i+2])];
      const e = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], f = [c[0]-a[0], c[1]-a[1], c[2]-a[2]];
      const k = Math.hypot(e[1]*f[2]-e[2]*f[1], e[2]*f[0]-e[0]*f[2], e[0]*f[1]-e[1]*f[0]);
      area.push(sum += !both && a[5] < -.1 ? 0 : k); }
    const out = [];
    for (let n = 0; n < locks; n++) {
      const q = rnd() * sum; let lo = 0, hi = area.length - 1; while (lo < hi) { const m = lo + hi >> 1; area[m] < q ? lo = m + 1 : hi = m; }
      const A = V(idx[lo*3]), B = V(idx[lo*3+1]), C = V(idx[lo*3+2]); let r = rnd(), t = rnd(); if (r + t > 1) { r = 1 - r; t = 1 - t; }
      const P = A.map((x, i) => x + (B[i]-x)*r + (C[i]-x)*t);
      const flow = 1.57 + 1.5 * Math.sin(P[0]/83 + 1.3*Math.sin(P[1]/71)) + .8 * Math.sin(P[1]/47 + P[0]/131) + (rnd()-.5) * .7;
      const high = rnd(), wave = rnd() * 6.3, len = 50 + rnd() * 42, amp = 4.5 + rnd() * 5, turns = 1.3 + rnd() * 1.2, count = 11 + rnd() * 9 | 0, wide = 5 + rnd() * 6;
      for (let i = 0; i < count; i++) { const o = (rnd() + rnd() - 1) * wide, d = (rnd() - .5) * 14, c = Math.cos(flow), s = Math.sin(flow);
        out.push([P[0] - s*o + c*d, P[1] + c*o + s*d, P[2], P[3], P[4], P[5],
          flow + (rnd()-.5) * .13, len * (.75 + rnd() * .5), amp * (.8 + rnd() * .4), turns, wave + (rnd()-.5) * .45, .2 * rnd() + .5 * high + .3 * (1 - (o / wide) ** 2)]); }
    }
    out.sort((a, b) => a[11] - b[11]); // 높은 뭉치가 낮은 뭉치를 덮는다
    const gl = this.gl; part.hair = gl.createVertexArray(); part.hairs = out.length; gl.bindVertexArray(part.hair);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out.flat()), gl.STATIC_DRAW);
    for (let k = 0; k < 4; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 48, k * 12); gl.vertexAttribDivisor(k, 1); }
    delete part.v; delete part.idx;
  }
  async load() {
    const gl = this.gl;
    const c = this.c, tex = await Promise.all([WOOL_COLOR, WOOL_HEIGHT, WOOL_HAIR].map(async src => {
      const im = new Image(); im.src = src; await im.decode();
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      const x = gl.getExtension('EXT_texture_filter_anisotropic'); if (x) gl.texParameteri(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      return t;
    }));
    if (this.c === c) { this.tex = tex; this.resize(); this.kick(); }
    return this;
  }
  resize() {
    const c = this.out[0][0], dpr = Math.min(devicePixelRatio || 1, this.sharp || 1.7, 1560 / (c.clientWidth || 1)), w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
    if (!w || (w === this.c.width && h === this.c.height)) return;
    for (const k of [this.c, ...this.out.map(o => o[0])]) { k.width = w; k.height = h; }
    this.kick();
  }
  /* 덮개의 휜 옆선: 접는 선에서 둥글게 넘어와 끝으로 갈수록 늦게 따라온다 */
  curve() {
    const { open, tip } = this.s, N = 33, a = new Float32Array(N * 3), shut = Math.max(0, 1 - open / Math.PI);
    let y = 330, z = 8 * shut; const ds = 352 / (N - 1), s0 = -32;
    const ang = s => open + (tip - open) * Math.pow(Math.max(0, s) / 310, 1.4) + shut * (1.75 * Math.exp(-Math.max(0, s) / 44) + .09);
    y -= Math.cos(ang(0)) * 32; z -= Math.sin(ang(0)) * 32;
    for (let i = 0; i < N; i++) { const A = ang(s0 + i * ds); a.set([y, z, A], i * 3); const M = ang(s0 + (i + .5) * ds); y += Math.cos(M) * ds; z += Math.sin(M) * ds; }
    return a;
  }
  draw() {
    if (!this.tex || this.gl.isContextLost()) return;
    const gl = this.gl, s = this.s, { width: w, height: h } = this.c, over = s.open > 1.75;
    gl.viewport(0, 0, w, h); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
    const curve = this.curve();
    for (const { p, u } of [this.shell, this.lock]) { gl.useProgram(p);
      ['color', 'height', 'hair'].forEach((n, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.tex[i]); gl.uniform1i(u[n] ?? null, i); });
      gl.uniform3fv(u.curve, curve); gl.uniform2f(u.look, s.yaw, s.pitch); gl.uniform1f(u.shells ?? null, this.shells); gl.uniform1f(u.seg ?? null, this.seg);
      gl.uniform1f(u.open, s.open); gl.uniform3fv(u.sway, s.sway); gl.uniform1f(u.spin, this.spin || 0); }
    const KIND = { body: 0, left: 1, right: 1, bottom: 2, flap: 3 };
    const parts = names => {
      gl.useProgram(this.shell.p);
      for (const n of names) { const q = this.parts[n], u = this.shell.u; gl.uniform1i(u.kind, KIND[n]); gl.uniform1f(u.z0, q.z0);
        gl.bindVertexArray(q.vao); gl.drawElementsInstanced(gl.TRIANGLES, q.n, gl.UNSIGNED_SHORT, 0, this.shells); }
      gl.useProgram(this.lock.p); gl.depthMask(false);
      for (const n of names) { const q = this.parts[n], u = this.lock.u; gl.uniform1i(u.kind, KIND[n]); gl.uniform1f(u.z0, q.z0);
        gl.bindVertexArray(q.hair); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, this.seg * 2 + 2, q.hairs); }
      gl.depthMask(true);
    };
    const layer = (i, draw) => { gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); draw();
      const ctx = this.out[i][1]; ctx.clearRect(0, 0, w, h); ctx.drawImage(this.c, 0, 0); };
    layer(0, () => parts(over ? ['flap', 'body'] : ['body']));
    layer(1, () => parts(over ? ['left', 'right', 'bottom'] : ['left', 'right', 'bottom', 'flap']));
  }
  /* 값 하나를 부드럽게 옮긴다 */
  to(key, v, ms, ease = t => t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3) / 2) {
    const a = this.s[key]; this.tweens = (this.tweens || []).filter(t => t.key !== key);
    if (ms <= 1) { this.s[key] = v; if (key === 'open') { this.s.tip = v; this.lastOpen = v; } this.kick(); return Promise.resolve(); }
    return new Promise(done => { this.tweens.push({ key, a, v, ms, ease, t: 0, done }); this.kick(); });
  }
  shove(x, y, z) { [x, y, z].forEach((k, i) => this.s.vSway[i] += k); this.kick(); }
  kick() { this.wake = 1.2; if (!this.running) { this.running = true; this.prev = 0; requestAnimationFrame(t => this.frame(t)); } }
  frame(now) {
    const dt = Math.min(.04, this.prev ? (now - this.prev) / 1000 : .016); this.prev = now;
    for (const t of this.tweens || []) { t.t += dt * 1000; const k = Math.min(1, t.t / t.ms); this.s[t.key] = t.a + (t.v - t.a) * t.ease(k); if (k === 1) t.end = true; }
    const done = (this.tweens || []).filter(t => t.end); this.tweens = (this.tweens || []).filter(t => !t.end);
    // 기기가 버거워하면 선명도를 한 단계씩 낮춰 움직임을 지킨다
    this.slow = (this.slow || 16) * .9 + dt * 100; this.seen = (this.seen || 0) + 1;
    if (this.seen > 24 && this.slow > 21 && (this.sharp || 1.7) > 1) { this.sharp = (this.sharp || 1.7) - .25; this.seen = 0; this.resize(); }
    this.step(dt); this.draw(); done.forEach(t => t.done());
    const s = this.s, moving = Math.abs(s.vTip) + Math.abs(s.tip - s.open) + Math.hypot(...s.vSway) * .01 + Math.hypot(...s.sway) * .05 + Math.abs(this.spin) ;
    this.wake = moving > .02 || this.tweens.length ? 1.2 : this.wake - dt;
    if (this.wake > 0) requestAnimationFrame(t => this.frame(t)); else this.running = false;
  }
  /* 덮개 끝과 털은 용수철처럼 한 박자 늦게 따라온다 */
  step(dt) {
    const s = this.s, el = this.out[0][0].getBoundingClientRect(), un = el.width / 1000 || 1, pos = [el.left / un, el.top / un];
    const v = this.pos ? [(pos[0]-this.pos[0])/dt, (pos[1]-this.pos[1])/dt] : [0, 0]; this.pos = pos;
    const n = 5, h = dt / n, om = (s.open - this.lastOpen) / dt; this.lastOpen = s.open;
    for (let i = 0; i < n; i++) {
      s.vTip += ((s.open - s.tip) * 130 - s.vTip * 9) * h; s.tip += s.vTip * h;
      const want = [-v[0] * .035, -v[1] * .035, 0];
      for (let k = 0; k < 3; k++) { s.vSway[k] += ((Math.max(-26, Math.min(26, want[k])) - s.sway[k]) * 170 - s.vSway[k] * 9) * h; s.sway[k] += s.vSway[k] * h; }
      this.vSpin = (this.vSpin || 0) + ((Math.max(-26, Math.min(26, s.vTip * 6)) - (this.spin || 0)) * 200 - (this.vSpin || 0) * 10) * h; this.spin = (this.spin || 0) + this.vSpin * h;
    }
  }
}
Envelope3D.BEND = `uniform vec3 curve[33]; uniform vec2 look; uniform float z0,spin; uniform vec3 sway; uniform int kind;
out vec3 N,V,W;
void bend(inout vec3 p,inout vec3 n,inout vec3 push){
  if(kind!=3){ p.z+=z0; return; }
  float t=clamp((p.y+32.)/352.*32.,0.,31.999); int i=int(t); vec3 c=mix(curve[i],curve[i+1],t-float(i));
  float ca=cos(c.z), sa=sin(c.z); vec2 d=vec2(ca,sa), m=vec2(-sa,ca);
  push.yz+=-m*spin*smoothstep(0.,300.,p.y)*1.2;
  p=vec3(p.x,c.xy+m*p.z+d*max(0.,p.y-320.)); n=normalize(vec3(n.x,d*n.y+m*n.z));
}
void place(vec3 p,vec3 n){
  vec3 c=vec3(370,520,20); p-=c;
  float cy=cos(look.x),sy=sin(look.x),cx=cos(look.y),sx=sin(look.y);
  mat3 R=mat3(1,0,0, 0,cx,sx, 0,-sx,cx)*mat3(cy,0,-sy, 0,1,0, sy,0,cy);
  p=R*p; N=R*n; W=p; V=normalize(vec3(0,0,1750)-p);
  float q=1750./(1750.-p.z); vec2 s=p.xy*q+c.xy;
  gl_Position=vec4((s.x+130.)/1000.*2.-1.,1.-(s.y+130.)/1060.*2.,-p.z/900.,1);
}`;
Envelope3D.SHADE = `uniform int kind; uniform float open;
float shadeAt(vec2 q){
  float shade=0.;
  float ax=abs(q.x-370.);
  if(kind==0){ // 주머니 속: 깃 아래로 들어갈수록 어둡다
    float rim=352.+(278.-ax)*.89;
    shade=.30+.55*smoothstep(-95.,20.,q.y-min(rim,545.))*(1.-smoothstep(700.,735.,q.y));
    shade=mix(shade,.1,smoothstep(262.,285.,ax));
  }
  if(kind==1){ // 아래 깃이 좌우 깃에 드리우는 그늘
    shade=.72*smoothstep(-58.,6.,q.y-(545.+max(0.,ax-50.)*.80));
  }
  if(kind==1||kind==2){ // 닫힌 덮개가 드리우는 그늘
    float edge=330.+min(312.,(300.-ax)*1.04+28.);
    shade=max(shade,.86*smoothstep(2.2,.0,open)*(1.-smoothstep(-4.,mix(46.,130.,min(open,1.)),q.y-edge)));
  }
  return shade;
}
vec3 tint(vec3 c,float shade,vec2 q){
  if(kind==3)c*=mix(1.,.86,smoothstep(1.6,3.,open)*smoothstep(170.,-20.,q.y)*.8);
  return c*vec3(1.27,1.21,1.11)*mix(vec3(1),vec3(.43,.36,.29),shade);
}
vec3 tone(vec3 c){ c=max(c,0.)*1.16; vec3 top=vec3(.995,.955,.875); c=top*(1.-exp(-c*1.18/top-c*c*.55)); return sqrt(c); }`;
Envelope3D.VS = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in vec3 pos; layout(location=1) in vec3 nor;
uniform float shells;
out vec2 uv; out float h; out vec2 rest; out vec3 curl;
uniform sampler2D height;
${Envelope3D.BEND}
void main(){
  h=float(gl_InstanceID)/(shells-1.);
  float furLen=kind==0?17.:kind==3?25.:23.;
  vec3 p=pos, n=nor; rest=pos.xy;
  // 옆면으로 넘어가도 털 무늬가 늘어나지 않게 둘레를 따라 편다
  uv=p.xy+n.xy*max(0.,20.-p.z)*.9+vec2(float(kind)*171.,float(kind)*263.);
  // 곱슬 뭉치의 큰 흐름은 완만해서 꼭짓점에서만 읽어도 된다
  vec2 t=uv/800.; float e=.018;
  curl=vec3(textureLod(height,t+vec2(e,0),3.5).r-textureLod(height,t-vec2(e,0),3.5).r,textureLod(height,t+vec2(0,e),3.5).r-textureLod(height,t-vec2(0,e),3.5).r,textureLod(height,t,4.).r);
  vec3 swayL=sway;
  bend(p,n,swayL);
  // 층이 올라갈수록 털끝: 아래로 처지고, 움직임에 밀린다
  float k=h*h;
  vec3 fur=n*furLen*h+vec3(0,1,0)*furLen*.20*k+(swayL-n*dot(swayL,n)*.7)*k;
  p+=fur;
  place(p,n);
}`;
Envelope3D.FS = `#version 300 es
precision highp float; precision highp int;
in vec3 N,V,W; in vec2 uv; in float h; in vec2 rest; in vec3 curl;
uniform sampler2D color,height,hair;
${Envelope3D.SHADE}
out vec4 o;
void main(){
  vec3 n=normalize(N), v=normalize(V); float nv=dot(n,v); if(nv<-.35)discard;
  vec2 t=uv/800.;
  // 곱슬 뭉치가 기우는 방향으로 털을 휘게 한다
  vec2 lean=curl.xy;
  vec2 tt=t+lean*h*.016;
  float H=texture(height,tt).r, big=curl.z;
  float f=texture(hair,uv/210.+lean*h*.10).r;
  float clump=smoothstep(.12,.88,H*.72+big*.28);
  float tall=.40+.42*clump+.34*(f-.42);          // 이 자리 털이 닿는 높이
  float a=h<.001?1.:smoothstep(-.05,.07,tall-h);
  if(a<.12)discard;
  float deep=clamp(h/max(tall,.25),0.,1.);
  // 뭉치의 기울기로 빛을 다시 받는다
  float g=.006; vec2 gr=(vec2(texture(height,tt+vec2(g,0)).r,texture(height,tt+vec2(0,g)).r)-H)*1.7;
  vec3 nn=normalize(n-vec3(gr,0)*.52);
  vec3 L=normalize(vec3(-.48,-.72,.62));
  float dif=clamp(dot(nn,L)*.5+.5,0.,1.);
  float ao=mix(.46,1.,smoothstep(0.,1.,deep))*mix(.86,1.,smoothstep(.0,.75,h*.6+clump*.5));
  float light=(.34+.70*dif*dif)*ao;
  light+=.12*pow(1.-clamp(nv,0.,1.),2.5)*h*ao;    // 가장자리 털끝에 비치는 빛
  float shade=shadeAt(rest);
  vec3 alb=texture(color,tt).rgb; alb=alb*alb*1.04;
  alb*=mix(vec3(.86,.77,.64),vec3(1.),smoothstep(.05,.85,deep*.6+h*.5));   // 속털은 더 따뜻한 색
  vec3 c=alb*light*(.84+.30*f)*1.02;
  c=tint(c,shade,rest);
  c=tone(c);
  o=vec4(c*a,a);
}`;
/* 긴 가닥: 털 위로 솟았다가 결을 따라 물결치며 눕는다 */
Envelope3D.LVS = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in vec3 pos; layout(location=1) in vec3 nor; layout(location=2) in vec3 a; layout(location=3) in vec3 b;
out float t,side,rnd; out vec2 rest; out vec3 T; uniform float seg;
${Envelope3D.BEND}
vec3 at(float t,out vec3 nn){
  float furLen=kind==0?17.:kind==3?25.:23.;
  vec3 f=vec3(cos(a.x),sin(a.x),0), n=nor; f=normalize(f-n*dot(f,n)+1e-4); vec3 s=cross(n,f);
  float w=b.x*6.283*t+b.y, along=(t-.5)*a.y;
  float lift=furLen*(.42+.62*sin(3.14*min(1.,t*.80+.10)))+a.z*.55*cos(w)*t+(b.z-.5)*17.;
  // 모서리를 넘는 가닥은 바깥으로 살짝 늘어진다
  vec3 p=pos+f*along+s*a.z*sin(w)*(.35+t)+n*lift;
  p.z-=sign(n.z)*.010*along*along*(1.-abs(n.z));
  vec3 push=sway; nn=n; bend(p,nn,push);
  return p+(push*(.7+b.z*.7)+vec3(0,4,0))*t*t;
}
void main(){
  int i=gl_VertexID/2; side=float(gl_VertexID%2)*2.-1.; t=float(i)/seg; rnd=b.z; rest=pos.xy;
  vec3 n,m; vec3 p=at(t,n), q=at(t+.03,m); T=normalize(q-p);
  vec2 d=normalize(q.xy-p.xy+1e-4);
  p.xy+=vec2(-d.y,d.x)*side*(.60*(1.-.65*t*t)+.24);
  place(p,n);
}`;
Envelope3D.LFS = `#version 300 es
precision highp float; precision highp int;
in float t,side,rnd; in vec2 rest; in vec3 T,N,V,W; out vec4 o;
${Envelope3D.SHADE}
void main(){
  vec3 L=normalize(vec3(-.48,-.72,.62)), n=normalize(N), v=normalize(V);
  if(dot(n,v)<-.3)discard;
  float dif=clamp(dot(n,L)*.5+.5,0.,1.), tl=dot(normalize(T),L), gloss=sqrt(max(0.,1.-tl*tl));
  float nv=clamp(dot(n,v),0.,1.);
  // 털은 빛을 머금어 옆면도 까맣게 죽지 않는다
  float light=(.36+.68*dif*dif)*(.66+.40*gloss)*mix(.50,1.14,smoothstep(.12,.88,rnd))*mix(.60,1.,smoothstep(0.,.35,t))*mix(1.10,1.,nv);
  light+=.10*pow(gloss,14.)*dif;
  float a=smoothstep(1.,.35,abs(side))*smoothstep(0.,.10,t)*smoothstep(1.,.78,t)*.86;
  if(a<.04)discard;
  vec3 c=mix(vec3(.86,.755,.60),vec3(.92,.855,.745),smoothstep(0.,.5,t)*.6+rnd*.4)*light*1.06;
  c=tone(tint(c,shadeAt(rest),rest));
  o=vec4(c*a,a);
}`;
