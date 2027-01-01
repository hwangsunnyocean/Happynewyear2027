/* 털 만지는 소리. 녹음 파일 없이 만든다.
   귀 가까이에서 솜을 문지르는 듯 포근하고 낮은 듯한 소리가 폭닥폭닥 1초에 몇 번씩 둥글게 부풀고, 양쪽 귀를 오간다.
   날카로운 소리와 끊김 없이 이어지는 바람 소리는 쓰지 않는다 */
class FurSound {
  constructor() { this.on = true; try { this.on = localStorage.getItem('fur-sound') !== 'off'; } catch {} }
  /* 소리는 사람이 누른 순간에만 켤 수 있다 */
  wake() {
    if (!this.on) return;
    try { if (!this.ctx) this.build(new (window.AudioContext || window.webkitAudioContext)()); if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); } catch { this.ctx = null; }
  }
  build(ctx) {
    this.ctx = ctx;
    const node = (type, set, to) => { const n = ctx['create' + type](); for (const k in set) n[k].value !== undefined ? n[k].value = set[k] : n[k] = set[k]; n.connect(to); return n; };
    const warm = node('BiquadFilter', { type: 'highpass', frequency: 130, Q: .4 }, node('BiquadFilter', { type: 'lowpass', frequency: 1500, Q: .2 }, ctx.destination));
    this.master = node('Gain', { gain: .38 }, warm);
    this.pan = ctx.createStereoPanner ? node('StereoPanner', {}, this.master) : this.master;
    const loop = (buffer, to) => { const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true; s.connect(to); s.start(); return s; };
    this.deep = this.fluff(9, 6.5, .13, .26, .042, .8);
    this.puffs = this.fluff(7, 26, .08, .18, .085, .6);
    const layer = (buffer, type, frequency, Q) => { const g = node('Gain', { gain: 0 }, this.pan), f = node('BiquadFilter', { type, frequency, Q }, g); return { g: g.gain, f: f.frequency, s: loop(buffer, f).playbackRate }; };
    this.body = layer(this.deep, 'lowpass', 750, .1);
    this.hairs = layer(this.puffs, 'lowpass', 1100, .1);
  }
  buffer(sec, fill) { const r = this.ctx.sampleRate, n = r * sec | 0, b = this.ctx.createBuffer(2, n, r); fill(b.getChannelData(0), b.getChannelData(1), n, r); return b; }
  /* 둥글게 부풀었다 꺼지는 소리들: 1초에 몇 개, 길이(초), 밝기, 좌우로 퍼지는 정도 */
  fluff(sec, rate, short, long, bright, wide) {
    return this.buffer(sec, (L, R, n, r) => {
      for (let k = 0; k < sec * rate; k++) {
        const at = (k + Math.random()) / rate * r | 0, len = r * (short + Math.random() * (long - short)) | 0, v = .45 + Math.random() * .55;
        const p = .5 + (k % 2 ? 1 : -1) * Math.random() ** .6 * wide / 2, l = Math.cos(p * Math.PI / 2), q = Math.sin(p * Math.PI / 2), c = bright * 44100 / r; let a = 0, b = 0;
        for (let i = 0; i < len; i++) { const e = Math.sin(Math.PI * (i / len) ** .6) ** 2; a += (Math.random() * 2 - 1 - a) * c; b += (a - b) * c; const j = (at + i) % n; L[j] += b * e * v * l; R[j] += b * e * v * q; }
      }
      let t = 0; for (let i = 0; i < n; i++) t += L[i] * L[i] + R[i] * R[i];
      const g = .12 / Math.sqrt(t / n / 2); for (let i = 0; i < n; i++) { L[i] *= g; R[i] *= g; } // 크기를 늘 같게
    });
  }
  /* speed: 초당 움직인 정도(0~1), x: 화면 왼쪽 -1 ~ 오른쪽 1 */
  rub(speed, x, palm) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, v = this.on ? Math.min(1, speed) : 0, go = (p, to, k = v ? .11 : .2) => p.setTargetAtTime(to, t, k), e = v ** .35; // 속도가 달라도 크기는 비슷하게
    go(this.body.g, e * (palm ? 1.15 : .95)); go(this.hairs.g, e * (palm ? .22 : .34));
    if (!v) return;
    go(this.body.s, .85 + v * .35); // 빨리 문지르면 더 자주 부푼다
    if (this.pan.pan) go(this.pan.pan, x * .35);
  }
  /* 발자국: 솜을 살짝 누르는 소리 */
  pat(x, big) {
    if (!this.ctx || !this.on) return;
    const c = this.ctx, t = c.currentTime + .005, g = c.createGain(), f = c.createBiquadFilter(), s = c.createBufferSource();
    s.buffer = this.puffs; f.type = 'lowpass'; f.Q.value = .1; f.frequency.value = big ? 620 : 850;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.9, t + .035); g.gain.setTargetAtTime(0, t + .04, .045);
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random() * 6, .35);
  }
  toggle() { this.on = !this.on; try { localStorage.setItem('fur-sound', this.on ? 'on' : 'off'); } catch {} if (this.on) { this.wake(); this.pat(0); } else this.rub(0, 0); return this.on; }
}
