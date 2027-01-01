/* 양털: 털 사진을 바탕에 깔고, 사진에서 읽은 색과 결을 따라 수만 가닥을 그 위에 심는다.
   손가락이 지나간 자리는 '빗질 지도'에 기록한다.
   지도 R,G = 털이 밀린 방향, B = 헤쳐진 깊이. 깊어지면 털이 갈라져 붉은 바탕이 드러난다 */
class Fur {
  constructor(canvas) {
    this.c = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: Math.min(innerWidth, innerHeight) >= 560, alpha: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2를 사용할 수 없습니다');
    this.hair = this.program(Fur.HAIR_VS, Fur.HAIR_FS);
    this.base = this.program(Fur.BASE_VS, Fur.BASE_FS);
    this.stampP = this.program(Fur.STAMP_VS, Fur.STAMP_FS);
    this.hairVAO = gl.createVertexArray();
    this.quadVAO = gl.createVertexArray();
    this.seg = gl.createBuffer(); this.inst = gl.createBuffer(); this.quad = gl.createBuffer();
    gl.bindVertexArray(this.quadVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const S = Fur.SEG, v = [];
    for (let i = 0; i <= S; i++) v.push(i / S, -1, i / S, 1);
    gl.bindVertexArray(this.hairVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.seg);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
    for (const k of [1]) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 16, 0); gl.vertexAttribDivisor(k, 1); }
    this.map = gl.createTexture(); this.fbo = gl.createFramebuffer();
  }
  /* 사진과 털결을 텍스처로 올린다. 그리기 전에 한 번 기다려야 한다 */
  async load() {
    const gl = this.gl;
    const up = async src => {
      const im = new Image(); im.src = src; await im.decode();
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT], [gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      return [t, im.naturalWidth, im.naturalHeight];
    };
    [this.photo, this.pw, this.ph] = await up(FUR_PHOTO);
    [this.flow] = await up(FUR_FLOW);
    return this;
  }
  bindLook(u) {
    const gl = this.gl;
    for (const [i, t, n] of [[0, this.map, 'map'], [1, this.photo, 'photo'], [2, this.flow, 'flowT']]) {
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); if (u[n]) gl.uniform1i(u[n], i);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform2f(u.res, this.w, this.h); gl.uniform2f(u.ps, this.pw, this.ph); gl.uniform2f(u.fitP, this.scale, this.turn);
  }
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
      gl.attachShader(p, o);
    }
    gl.linkProgram(p);
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i).name; u[a] = gl.getUniformLocation(p, a); }
    return { p, u };
  }
  resize(w, h) {
    const gl = this.gl, dpr = Math.min(devicePixelRatio || 1, 2);
    this.w = w; this.h = h; this.dpr = dpr;
    this.c.width = Math.round(w * dpr); this.c.height = Math.round(h * dpr);
    // 가로 화면에서는 사진을 눕혀서 꽉 채운다
    this.turn = w > h ? 1 : 0;
    const [iw, ih] = this.turn ? [this.ph, this.pw] : [this.pw, this.ph];
    this.scale = Math.max(w / iw, h / ih);
    const fit = this.fit = Math.max(.72, Math.min(1.25, this.scale * .8)), m = 60 * fit;
    const N = this.n = Math.min(230000, Math.round((w + 2 * m) * (h + 2 * m) / (5.2 * fit))), d = new Float32Array(N * 4);
    let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < N; i++) d.set([r() * (w + 2 * m) - m, r() * (h + 2 * m) - m, r(), i / N], i * 4);
    this.sortHairs(d, w, h, m);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
    gl.bindTexture(gl.TEXTURE_2D, this.map);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.map, 0);
    this.clear();
  }
  /* 쓰는 동안 손가락 주변 가닥만 그릴 수 있게, 같은 높이의 털끼리 층을 나누고 층 안에서는 칸별로 모은다 */
  sortHairs(d, w, h, m) {
    const N = this.n, L = 10, S = 64, cols = Math.ceil((w + 2 * m) / S), rows = Math.ceil((h + 2 * m) / S), cells = L * rows * cols;
    const key = new Uint32Array(N), start = new Uint32Array(cells + 1), src = d.slice();
    for (let i = 0; i < N; i++) { key[i] = ((i * L / N | 0) * rows + ((src[i*4+1] + m) / S | 0)) * cols + ((src[i*4] + m) / S | 0); start[key[i] + 1]++; }
    for (let i = 0; i < cells; i++) start[i + 1] += start[i];
    const at = start.slice(); for (let i = 0; i < N; i++) { const j = at[key[i]]++; for (let k = 0; k < 4; k++) d[j*4+k] = src[i*4+k]; }
    this.grid = { L, S, m, cols, rows, start };
  }
  /* 네모 안에 닿을 수 있는 가닥만 그린다 */
  hairsIn(x0, y0, x1, y1) {
    const gl = this.gl, { L, S, m, cols, rows, start } = this.grid, cut = (v, n) => Math.max(0, Math.min(n - 1, Math.floor((v + m) / S)));
    const a = cut(x0, cols), b = cut(x1, cols), c = cut(y0, rows), e = cut(y1, rows);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
    for (let l = 0; l < L; l++) for (let y = c; y <= e; y++) {
      const k = (l * rows + y) * cols, from = start[k + a], n = start[k + b + 1] - from; if (!n) continue;
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 16, from * 16); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (Fur.SEG + 1) * 2, n);
    }
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 16, 0);
  }
  clear() {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.clearColor(128/255, 128/255, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.dirty = true;
  }
  /* stamps: [x, y, 이동방향x, 이동방향y, 반지름] */
  press(stamps, tool) { // palm: 털을 다시 펼친다. sheep, dog: 발자국을 찍는다 (이동방향 = 발끝 방향)
    const palm = tool === 'palm', print = { sheep: 1, dog: 2 }[tool] || 0;
    const gl = this.gl, { p, u } = this.stampP;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, this.w, this.h);
    gl.useProgram(p); gl.bindVertexArray(this.quadVAO); gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform2f(u.res, this.w, this.h); gl.uniform1f(u.relax, palm ? 1 : 0); gl.uniform1f(u.print, print);
    // 지도의 알파: 1 = 보통 털, 0 = 발자국 둘레 (작은 발가락에 맞게 그림자를 좁히고 넘어온 털을 조금 걷는다)
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, palm ? gl.ONE : gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
    for (const mode of palm ? [2] : print ? [0, 1, 3] : [0, 1]) {
      gl.colorMask(mode === 0 || palm, mode === 0 || palm, mode === 1 || palm, palm || mode === 3); gl.uniform1f(u.mode, mode);
      for (const [x, y, dx, dy, r] of stamps) {
        gl.uniform3f(u.at, x, y, palm ? r : print ? r * 1.5 : mode ? r * 1.75 : r * 2.3); gl.uniform2f(u.move, dx, dy);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    }
    gl.colorMask(true, true, true, true); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const a = this.area ||= [1e9, 1e9, -1e9, -1e9];
    for (const [x, y, , , r] of stamps) { const k = palm ? r : print ? r * 1.5 : 0; a[0] = Math.min(a[0], x - k); a[1] = Math.min(a[1], y - k); a[2] = Math.max(a[2], x + k); a[3] = Math.max(a[3], y + k); }
  }
  draw() {
    if (!this.dirty && !this.area) return;
    const gl = this.gl, { p, u } = this.hair, a = this.dirty ? null : this.area;
    this.dirty = false; this.area = null;
    if (a) { // 쓰는 동안에는 손가락 주변만 다시 그린다
      const d = this.dpr, m = 110 * this.fit;
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(Math.floor((a[0]-m)*d), Math.floor((this.h-a[3]-m)*d), Math.ceil((a[2]-a[0]+2*m)*d), Math.ceil((a[3]-a[1]+2*m)*d));
    }
    gl.viewport(0, 0, this.c.width, this.c.height);
    gl.clearColor(.56, .50, .44, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.BLEND); gl.useProgram(this.base.p); gl.bindVertexArray(this.quadVAO);
    this.bindLook(this.base.u); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.useProgram(p); gl.bindVertexArray(this.hairVAO); gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this.bindLook(u); gl.uniform1f(u.dpr, this.dpr); gl.uniform1f(u.fit, this.fit);
    if (a) { const k = 190 * this.fit; this.hairsIn(a[0] - k, a[1] - k, a[2] + k, a[3] + k); } // 다시 그리는 110 + 가장 긴 털 80
    else gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (Fur.SEG + 1) * 2, this.n);
    gl.disable(gl.SCISSOR_TEST);
  }
}
Fur.SEG = 7;
Fur.LOOK = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D map,photo,flowT; uniform vec2 res,ps,fitP;
vec2 toPhoto(vec2 p){ // 화면 좌표 -> 사진 좌표
  vec2 q=(p-res*.5)/fitP.x; if(fitP.y>.5)q=vec2(-q.y,q.x);
  return (q+ps*.5)/ps;
}
vec2 flow(vec2 p){vec2 f=texture(flowT,toPhoto(p)).rg*2.-1.; return normalize((fitP.y>.5?vec2(f.y,-f.x):f)+.0001);}
vec3 comb(vec2 p){vec3 c=textureLod(map,p/res,0.).rgb;c.rg=(c.rg-128./255.)*2.;return c;}
const vec2 Lt=vec2(-.62,-.78); // 빛이 오는 쪽
// 갈라진 골 둘레: 빛 쪽 벽은 그늘지고 반대쪽 둔덕은 밝다
vec3 carve(vec3 c,vec2 p,float keep){
  float wide=textureLod(map,p/res,0.).a, w=mix(4.5,11.,wide); // 발자국은 그림자를 좁고 옅게
  float d=comb(p).b, near=comb(p+Lt*w).b, far=comb(p-Lt*w).b;
  c*=1.-keep*(mix(.26,.34,wide)*d+mix(.20,.34,wide)*max(far-near,0.)*(1.-d*.4));
  return c+max(near-far,0.)*(1.-d*.5)*mix(.05,.07,wide);
}`;
Fur.BASE_VS = `#version 300 es
precision highp float; layout(location=0) in vec2 q; uniform vec2 res; out vec2 p;
void main(){p=(q*vec2(1,-1)*.5+.5)*res;gl_Position=vec4(q,0,1);}`;
Fur.BASE_FS = Fur.LOOK + `
in vec2 p; out vec4 o;
float hash(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5);}
float noise(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
void main(){vec3 c=comb(p);float k=min(1.,length(c.rg)*1.5+c.b);
  vec3 t=carve(textureLod(photo,toPhoto(p),k*3.2).rgb*.97,p,1.);
  // 붉은 바탕: 벨벳처럼 고운 결, 벽 밑은 더 어둡다
  float n=noise(p*.9)*.5+noise(p*.28)*.3+noise(p*2.1)*.2;
  float wide=textureLod(map,p/res,0.).a, wall=max(c.b-comb(p+Lt*mix(4.,9.,wide)).b,0.)*mix(.6,1.,wide);
  vec3 red=mix(vec3(.47,.030,.045),vec3(.66,.060,.068),n)*(1.-.62*wall);
  vec2 f=flow(p), q=vec2(dot(p,f)*.07,dot(p,vec2(-f.y,f.x))*.42);
  float ragged=noise(q)*.55+noise(q*2.3)*.45;
  float open=smoothstep(.44,.60,c.b+(ragged-.5)*.75+(n-.5)*.25);
  o=vec4(mix(t,red,open),1);}`;
Fur.HAIR_VS = Fur.LOOK + `
layout(location=0) in vec2 v; layout(location=1) in vec4 a;
uniform float dpr,fit; out vec4 col; out float side;
void main(){
  float s=v.x, r1=a.z, r2=fract(a.z*71.7), r3=fract(a.z*913.1);
  vec2 p=a.xy, root=p; vec3 c0=comb(root); float push=length(c0.rg);
  float stray=step(.985,r3), r4=fract(a.z*367.3);
  // 헤쳐진 자리의 털은 가닥마다 다른 깊이에서 사라지고, 몇 올만 남아 붉은 바탕을 덮는다
  float gone=smoothstep(0.,.14,c0.b-mix(.22,.84,r4*r4)-step(.975,r4)*.6);
  if(gone>.98){gl_Position=vec4(2,2,0,1);col=vec4(0);side=0.;return;}
  float len=fit*mix(30.,74.,r2)*mix(1.,.42,c0.b), step_=len/float(SEG);
  float off=(r1-.5)*mix(.20+.75*c0.b,1.3,stray), curl=(r2-.5)*mix(.35,1.1,stray);
  float yield_=mix(1.,.12,step(.62,r2)); // 일부 가닥은 밀리지 않고 골 위로 넘어온다
  vec2 d=vec2(0,1); int n=int(s*float(SEG)+.5);
  for(int i=0;i<=SEG;i++){ // 결을 따라 한 마디씩 자란다
    if(i>n)break;
    vec2 f=flow(p); vec3 c=comb(p);
    float an=off+curl*(float(i)/float(SEG)-.3), ca=cos(an), sa=sin(an);
    d=normalize(mat2(ca,sa,-sa,ca)*f+(c.rg*1.9+c0.rg*.8)*yield_);
    if(i<n)p+=d*step_;
  }
  // 색은 원래 자라던 자리의 사진에서 가져와 한 올 전체에 쓴다
  vec2 at=root+flow(root)*fit*mix(6.,26.,r1);
  vec3 fine=textureLod(photo,toPhoto(at),0.).rgb, soft=textureLod(photo,toPhoto(at),3.).rgb;
  vec3 c=soft+(fine-soft)*1.5;
  c*=mix(.88,1.10,r3)*mix(.90,1.05,smoothstep(0.,.8,s));
  c+=.05*smoothstep(.96,1.,r1)*(1.-c0.b);
  c=min(c,vec3(1.,.992,.975));
  col.rgb=carve(c,p,mix(1.,.45,step(.93,r1)));
  float body=smoothstep(0.,.22,s)*(1.-smoothstep(.55,1.,s));
  col.a=body*mix(.34,.80,a.w)*(1.-gone);
  col.a*=1.-smoothstep(.50,.98,comb(p).b)*(1.-step(.80,r1)*.75); // 골로 넘어온 가닥은 몇 올만 남는다
  float wd=max(fit*mix(.9,1.7,r1)*(1.-.65*s),.75/dpr);
  p+=vec2(-d.y,d.x)*v.y*wd*.75; side=v.y;
  gl_Position=vec4(p.x/res.x*2.-1.,1.-p.y/res.y*2.,0,1);
}`.replaceAll('SEG', '7');
Fur.HAIR_FS = `#version 300 es
precision highp float; precision highp sampler2D; in vec4 col; in float side; out vec4 o;
uniform sampler2D map; uniform vec2 res; uniform float dpr;
void main(){vec2 p=gl_FragCoord.xy/dpr/res; vec4 m=texture(map,vec2(p.x,1.-p.y)); float keep=1.-(1.-m.a)*smoothstep(.35,.8,m.b);
  o=vec4(col.rgb,col.a*smoothstep(1.,.35,abs(side))*mix(.42,1.,keep));}`;
Fur.STAMP_VS = `#version 300 es
precision highp float; layout(location=0) in vec2 q; uniform vec2 res; uniform vec3 at; out vec2 d;
void main(){d=q;vec2 p=(at.xy+q*at.z)/res;gl_Position=vec4(p*2.-1.,0,1);}`;
Fur.STAMP_FS = `#version 300 es
precision highp float; in vec2 d; uniform vec2 move; uniform float mode,relax,print; out vec4 o;
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float toe(vec2 p,vec2 c,float t){p-=c;float a=cos(t),s=sin(t);p=vec2(a*p.x+s*p.y,-s*p.x+a*p.y);
  return (length(p/vec2(.205*(1.+.55*clamp(p.y,-.3,.3)),.285))-1.)*.205;}
float foot(vec2 p){ // 발자국 모양. 위쪽이 발끝, 안쪽이 음수
  vec2 m=vec2(abs(p.x),p.y);
  if(print<1.5)return -smin(-(length(vec2(p.x/.68,(p.y-.02)/.94))-1.)*.68,(m.x+(p.y-.34)*.30)/1.044,.10);
  float pad=smin(smin(length(p-vec2(0,.27))-.28,length(p-vec2(-.27,.50))-.22,.22),length(p-vec2(.27,.50))-.22,.22);
  return min(pad,min(toe(m,vec2(.70,-.08),.35),toe(m,vec2(.27,-.58),.10)));
}
void main(){
  float l=length(d);
  if(print>.5){
    vec2 side=vec2(-move.y,move.x), p=vec2(dot(d,side),-dot(d,move))*1.5;
    float s=foot(p);
    if(mode>2.5){o=vec4(0,0,0,smoothstep(.48,.22,s));return;}
    if(mode>.5){o=vec4(0,0,1,.95*smoothstep(.17,-.13,s));return;} // 가장자리는 서서히 깊어져 털결대로 헝클어진다
    vec2 g=vec2(foot(p+vec2(.02,0))-foot(p-vec2(.02,0)),foot(p+vec2(0,.02))-foot(p-vec2(0,.02)))/.04;
    vec2 v=(side*g.x-move*g.y)*.75; v/=max(1.,length(v)); // 가장자리 털은 바깥으로 눕는다
    o=vec4(v*.5+128./255.,0,.85*smoothstep(.26,.02,s)*smoothstep(-.30,-.05,s));return;
  }
  if(relax>0.){o=vec4(move*.10+128./255.,0.,.34*smoothstep(1.,.45,l));return;} // 쓸어 준 쪽으로 살짝 눕는다
  if(mode>.5){o=vec4(0,0,1,.36*pow(smoothstep(1.,.05,l),1.9));return;}
  vec2 out_=d-move*dot(d,move);
  vec2 v=out_*1.5+move*.45; v/=max(1.,length(v));
  o=vec4(v*.5+128./255.,0,.22*smoothstep(1.,.25,l));
}`;
