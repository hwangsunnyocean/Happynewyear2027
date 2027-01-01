const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = ms => new Promise(r => setTimeout(r, ms));
const u = n => `calc(${n} * var(--u))`;
const move = (el, frames, duration, easing = 'cubic-bezier(.45,0,.2,1)') =>
  el.animate(frames, { duration: calm ? 1 : duration, easing, fill: 'forwards' }).finished;

/* ---------- 1. 봉투에서 연하장이 나온다 ---------- */
const env = $('env'), card = $('card'), mail = $('mail'), write = $('write');
const OUT = `translateY(${u(-226)}) scale(1.28)`;

/* 주소 뒤의 이름(.../민지 또는 .../?민지)을 카드의 이름표에 적는다. 없으면 아무것도 바뀌지 않는다.
   .../민지 는 404.html 이 .../?민지 로 넘겨준다 */
const nameInAddress = () => {
  const q = new URLSearchParams(location.search); if (q.get('to')) return q.get('to');
  if (q.get('n')) try { return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(q.get('n').replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))); } catch { return ''; }
  const first = location.search.slice(1).split('&')[0]; // ?1 처럼 숫자만 있으면 이름이 아니다
  return first.includes('=') || /^\d*$/.test(first) ? '' : [...q.keys()][0];
};
/* 인스타그램은 한글이 든 주소의 미리보기를 못 만든다. 한글 이름으로 열면 주소창을 영어 글자(?n=...)로 바꿔 두어, 복사해서 바로 보낼 수 있게 한다 */
const plainAddress = name => '?n=' + btoa(String.fromCharCode(...new TextEncoder().encode(name))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function addressTo() {
  const name = [...nameInAddress().normalize('NFC').replace(/\s+/g, ' ').trim()].slice(0, 16).join('');
  if (!name) return;
  if (/[^\x20-\x7e]/.test(name)) history.replaceState(null, '', location.pathname + plainAddress(name));
  const tag = $('to'), text = tag.firstElementChild;
  text.textContent = 'To. ' + name; tag.classList.toggle('long', [...name].length > 8); // 긴 이름은 두 줄로
  card.setAttribute('aria-label', `To. ${name}. Open the sheep card`);
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://fonts.googleapis.com/css2?family=Gaegu:wght@700&display=swap';
  const loaded = new Promise(r => { css.onload = css.onerror = r; }); document.head.append(css);
  await Promise.race([loaded.then(() => document.fonts.load('700 40px Gaegu', text.textContent)).catch(() => {}), wait(2500)]);
  tag.hidden = false;
  const fitName = () => { // 종이에 들어가는 가장 큰 글씨를 찾는다
    for (let k = 1; k > .3; k -= .04) { text.style.setProperty('--fit', k); if (text.scrollWidth <= tag.clientWidth * .82 && text.offsetWidth <= tag.clientWidth * .82 && text.offsetHeight <= tag.clientHeight * .74) break; }
  };
  fitName(); document.fonts.addEventListener('loadingdone', fitName);
}

let wool;
/* 첫 화면에 필요한 것만 먼저 받고, 뒤 화면의 그림과 털 사진은 봉투가 도착한 뒤에 받는다 */
let later;
const fetchRest = () => later ||= new Promise((ok, no) => {
  for (const id of ['load', 'write']) $(id).querySelectorAll('[data-src],[data-srcset]').forEach(el => { for (const k of ['srcset', 'src']) if (el.dataset[k]) { el[k] = el.dataset[k]; delete el.dataset[k]; } });
  const s = document.createElement('script'); s.src = 'fur-photo.js?68'; s.onload = ok;
  s.onerror = () => { later = null; s.remove(); no(new Error('털 사진을 받지 못했습니다')); };
  document.body.append(s);
});
const PACE = .9; // 봉투가 열리는 빠르기. 작을수록 빠르다
async function deliver() {
  const at = (y, r = 0) => `translateY(${u(y)}) rotate(${r}deg)`, ms = n => calm ? 1 : n * PACE;
  const out = t => 1 - Math.pow(1 - t, 3);
  await Promise.all([...mail.querySelectorAll('img')].map(i => i.decode().catch(() => {})));
  wool = await new Envelope3D($('woolBack'), $('woolFront')).load();
  move(card, [{ transform: `translateY(${u(370)})` }, { transform: `translateY(${u(370)})` }], 1);
  // 닫힌 봉투가 안개 속에서 떠오르듯 천천히 선명해지며 도착한다
  const float = t => 1 - Math.pow(1 - t, 2.4);
  await wool.to('yaw', calm ? 0 : -.34, 1); await wool.to('pitch', calm ? 0 : .10, 1);
  // 첫 장면은 준비에 시간이 걸린다. 안 보일 때 미리 그려 두어야 움직임의 앞부분을 건너뛰지 않는다
  wool.draw(); wool.gl.readPixels(0, 0, 1, 1, wool.gl.RGBA, wool.gl.UNSIGNED_BYTE, new Uint8Array(4));
  env.style.opacity = .004; // 눈에는 안 보이지만 브라우저가 그림과 그림자를 미리 그린다
  for (let last = performance.now(), from = last, calmFrames = 0; calmFrames < 6 && last - from < 1000;) { // 화면이 매끄러워질 때까지 기다린다
    await new Promise(requestAnimationFrame); const now = performance.now(); calmFrames = now - last < 40 ? calmFrames + 1 : 0; last = now;
  }
  wool.to('yaw', 0, ms(2100), float); wool.to('pitch', 0, ms(2100), float);
  env.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms(1300), easing: 'cubic-bezier(.4,0,.5,1)', fill: 'forwards' });
  await move(env, [{ transform: at(-50, -1.5) + ' scale(.95)' }, { transform: at(-125) + ' scale(1)' }], ms(2000), 'cubic-bezier(.25,.5,.3,1)');
  fetchRest().catch(() => {});
  await wait(calm ? 0 : ms(300));
  // 덮개가 들썩이고, 쿠션처럼 휘며 활짝 열린다
  await wool.to('open', .34, ms(360), out);
  await wool.to('open', .08, ms(300));
  wool.to('pitch', -.20, ms(700)); wool.to('yaw', .16, ms(900));
  env.animate([{ transform: at(-125) }, { transform: at(20) }], { duration: ms(1500), easing: 'cubic-bezier(.45,0,.2,1)', fill: 'forwards' });
  await wool.to('open', 3.06, ms(1450), t => t < .5 ? 2*t*t : 1 - Math.pow(-2*t + 2, 2) / 2);
  wool.to('pitch', 0, ms(800)); wool.to('yaw', 0, ms(800));
  await wait(calm ? 0 : ms(750));
  // 양이 살짝 꿈틀거린 뒤 쑥 올라온다
  wool.shove(0, -260, 0);
  await move(card, [{ transform: `translateY(${u(370)})` }, { transform: `translateY(${u(-26)}) rotate(1.2deg)`, offset: .75 }, { transform: `translateY(${u(-12)}) rotate(-.6deg)` }], ms(1250));
  env.animate([{ transform: at(20) }, { transform: at(90) }], { duration: ms(1500), easing: 'cubic-bezier(.45,0,.2,1)', fill: 'forwards' });
  await move(card, [{ transform: `translateY(${u(-12)}) rotate(-.6deg)` }, { transform: `translateY(${u(-252)})` }], ms(1500));
  $('slot').classList.add('out');
  env.animate([{ transform: at(90) }, { transform: at(230) }], { duration: ms(950), easing: 'cubic-bezier(.3,0,.15,1)', fill: 'forwards' });
  await move(card, [{ transform: `translateY(${u(-252)})` }, { transform: OUT }], ms(950), 'cubic-bezier(.3,0,.15,1)');
  card.disabled = false; card.classList.add('ready'); $('openHint').classList.add('show');
}

/* ---------- 2. 연하장을 누르면 양털 속으로 ---------- */
let fur, strokes = [], ready = false;
/* 인사 화면: 양털 위에 편지지가 내려앉고, 글자가 통통 튀어 오르고, 꽃이 하나씩 빨갛게 차오른다 */
const load = $('load'), fleece = load.querySelector('.fleece'), letter = load.querySelector('.letter'), yarn = load.querySelector('.yarn');
const letters = [...load.querySelectorAll('#title .w .t')], flowers = [...load.querySelectorAll('.row .t')];
const TILT = 'rotate(-1.6deg)';
async function greet() {
  await Promise.all([...load.querySelectorAll('img')].map(i => i.decode().catch(() => {})));
  const keep = { duration: 1, fill: 'forwards' };
  if (calm) {
    [letter, ...letters].forEach(el => el.animate({ opacity: [1, 1] }, keep)); flowers.forEach(el => el.animate({ color: ['#c3201c', '#c3201c'] }, keep));
    return wait(1800);
  }
  fleece.animate([{ transform: 'scale(1.22)' }, { transform: 'scale(1.04)' }], { duration: 3600, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'both' });
  letter.animate([{ opacity: 0, transform: 'translateY(-14vh) scale(1.25) rotate(5deg)' }, { opacity: 1, offset: .35 }, { opacity: 1, transform: TILT }], { duration: 760, easing: 'cubic-bezier(.3,.6,.25,1)', fill: 'both' });
  yarn.animate([{ transform: 'translateX(-5em) rotate(-4deg)' }, { transform: 'translate(-3em,-.9em) rotate(3deg)' }, { transform: 'translateX(-1.5em) rotate(-3deg)' }, { transform: 'translate(-.5em,-.6em) rotate(2deg)' }, { transform: 'none' }], { duration: 1500, delay: 250, fill: 'both' });
  await Promise.all(letters.map((el, i) => el.animate([
    { opacity: 0, transform: 'translateY(.7em) scale(.2) rotate(-25deg)' }, { opacity: 1, transform: 'translateY(-.14em) scale(1.12) rotate(5deg)', offset: .6 }, { opacity: 1, transform: 'none' }],
    { duration: 560, delay: 480 + i * 42, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'both' }).finished));
  await Promise.all(flowers.map((el, i) => el.animate([
    { color: '#e9c3bd', transform: 'none' }, { color: '#c3201c', transform: 'scale(1.5) rotate(40deg)', offset: .5 }, { color: '#c3201c', transform: 'rotate(60deg)' }],
    { duration: 380, delay: i * 90, easing: 'ease-out', fill: 'forwards' }).finished));
  await wait(450);
}
async function openCard() {
  if (card.disabled) return;
  sound.wake();
  card.disabled = true; card.classList.remove('ready'); $('openHint').classList.remove('show');
  // 연하장이 눈앞까지 다가오고, 인사 화면으로 넘어간다
  mail.classList.add('dive'); load.hidden = false;
  card.style.transformOrigin = '48% 64%';
  const dive = move(card, [{ transform: OUT }, { transform: `translateY(${u(-290)}) scale(9)` }], 1000, 'cubic-bezier(.6,0,.75,.4)');
  await wait(calm ? 0 : 480);
  load.classList.add('show');
  await dive; await wait(calm ? 500 : 60);
  mail.style.visibility = 'hidden';
  // 인사가 나오는 동안 뒤에서 털을 준비한다
  const hello = greet();
  let broken = false;
  try { await fetchRest(); fur ||= await new Fur($('fur')).load(); } catch (e) { broken = true; }
  await hello;
  if (broken) {
    endGreet(); mail.style.visibility = ''; mail.classList.remove('dive'); move(card, [{ transform: OUT }, { transform: OUT }], 1); card.style.transformOrigin = '';
    const say = $('openHint'); say.classList.add('say', 'show'); say.textContent = 'This browser cannot draw the fur. Please open it in the latest Chrome or Safari.'; say.removeAttribute('aria-label');
    card.classList.add('ready'); return;
  }
  write.hidden = false; write.classList.add('show');
  pick('finger'); fit(); loop();
  await wait(120);
  // 편지지가 떠오르고, 양털 속으로 들어가면 흰 털이 된다
  if (!calm) {
    letter.animate([{ opacity: 1, transform: TILT }, { opacity: 1, transform: 'translateY(-115vh) rotate(7deg)' }], { duration: 720, easing: 'cubic-bezier(.6,-.15,.8,.5)', fill: 'forwards' });
    fleece.animate([{ transform: 'scale(1.04)' }, { transform: 'scale(2.4)' }], { duration: 1150, easing: 'cubic-bezier(.6,0,.8,.5)', fill: 'forwards' });
  }
  await wait(calm ? 0 : 520);
  await endGreet();
  ready = true; $('writeHint').classList.toggle('show', !strokes.length);
  glove.x = innerWidth * 1.15; glove.y = innerHeight * 1.1;
  glove.tx = innerWidth * .5; glove.ty = innerHeight * .42; glove.show = true;
}
async function endGreet() {
  load.classList.remove('show');
  await wait(520);
  load.hidden = true; [letter, fleece, yarn, ...letters, ...flowers].forEach(el => el.getAnimations().forEach(a => a.cancel()));
}
async function backToMail() {
  ready = false; glove.show = false;
  mail.style.visibility = ''; write.classList.remove('show');
  await move(card, [{ transform: `translateY(${u(-290)}) scale(9)` }, { transform: OUT }], 900, 'cubic-bezier(.2,.7,.2,1)');
  write.hidden = true; mail.classList.remove('dive'); card.style.transformOrigin = '';
  card.disabled = false; card.classList.add('ready'); $('openHint').classList.add('show'); card.focus({ preventScroll: true });
}

/* ---------- 3. 빨간 장갑으로 글씨 쓰기 ---------- */
const canvas = $('fur'), sound = new FurSound(), gloveEl = $('glove'), stampEl = $('stamp');
const glove = { x: 0, y: 0, tx: 0, ty: 0, lift: 1, tl: 1, tilt: 0, show: false };
let size = { w: 0, h: 0 }, current = null, tool = 'finger';
const radius = () => Math.max(13.5, Math.min(17, Math.min(innerWidth, innerHeight) * .019 + 3));

const palmRadius = () => Math.max(44, Math.min(78, Math.min(innerWidth, innerHeight) * .1));

// 획은 화면 가운데 기준으로 저장해 창 크기가 바뀌어도 자리를 지킨다
const stampsOf = s => s.stamps.map(([x, y, dx, dy, r]) => [x + size.w / 2, y + size.h / 2, dx, dy, r]);
function redrawAll() { fur.clear(); for (const s of strokes) fur.press(stampsOf(s), s.tool); }
function fit() {
  const w = innerWidth, h = innerHeight;
  if (w === size.w && h === size.h) return;
  size = { w, h }; fur.resize(w, h); redrawAll();
}
// 발자국: 누르면 하나, 끌면 왼발 오른발 번갈아 걸어간다
const isPrint = t => t === 'sheep' || t === 'dog';
const printRadius = () => Math.max(22, Math.min(35, Math.min(innerWidth, innerHeight) * .0264 + 13.2));
function addPrint(x, y) {
  const s = current, r = printRadius(), step = r * (s.tool === 'dog' ? 2.1 : 2), fresh = [];
  const put = (x, y, dx, dy) => { fresh.push([x, y, dx, dy, r]); s.stamps.push([x - size.w / 2, y - size.h / 2, dx, dy, r]); };
  if (!s.stamps.length) { const a = (Math.random() - .5) * .35; put(x, y, Math.sin(a), -Math.cos(a)); }
  let dx = x - s.x, dy = y - s.y, dist = Math.hypot(dx, dy);
  while (dist >= step) {
    dx /= dist; dy /= dist; s.x += dx * step; s.y += dy * step;
    if (s.stamps.length === 1) { s.stamps[0][2] = dx; s.stamps[0][3] = dy; redrawAll(); } // 첫 발도 걷는 쪽을 보게 돌린다
    s.foot = -(s.foot || 1);
    put(s.x - dy * r * .5 * s.foot, s.y + dx * r * .5 * s.foot, dx, dy);
    s.dx = dx; s.dy = dy; dx = x - s.x; dy = y - s.y; dist = Math.hypot(dx, dy);
  }
  if (fresh.length) { fur.press(fresh, s.tool); sound.pat(x / innerWidth * 2 - 1, s.tool === 'sheep'); }
}
function addPoint(x, y) {
  if (isPrint(current.tool)) return addPrint(x, y);
  const s = current, palm = s.tool === 'palm', r = palm ? palmRadius() : radius(), step = r * (palm ? .18 : .28), fresh = [];
  let dx = x - s.x, dy = y - s.y, dist = Math.hypot(dx, dy);
  if (!s.stamps.length) for (let i = 0; i < 4; i++) fresh.push([x, y, 0, 0, r]);
  else {
    if (dist < step) return;
    dx /= dist; dy /= dist;
    for (let d = step; d <= dist; d += step) fresh.push([s.x + dx * d, s.y + dy * d, dx, dy, r]);
    const last = fresh[fresh.length - 1]; x = last[0]; y = last[1];
  }
  s.x = x; s.y = y;
  s.stamps.push(...fresh.map(([a, b, ...k]) => [a - size.w / 2, b - size.h / 2, ...k]));
  fur.press(fresh, s.tool);
}
// 손 떨림을 살짝 걸러 내고, 점과 점 사이를 곡선으로 잇는다
function writeTo(x, y, last) {
  const s = current;
  if (s.tool !== 'finger') return addPoint(x, y);
  const p = s.pen ||= { x, y, mx: x, my: y }, nx = p.x + (x - p.x) * .55, ny = p.y + (y - p.y) * .55;
  const ex = last ? x : (p.x + nx) / 2, ey = last ? y : (p.y + ny) / 2, n = Math.max(1, Math.ceil(Math.hypot(ex - p.mx, ey - p.my) / 4));
  for (let i = 1; i <= n; i++) { const t = i / n, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t; addPoint(a * p.mx + b * p.x + c * ex, a * p.my + b * p.y + c * ey); }
  Object.assign(p, { x: nx, y: ny, mx: ex, my: ey });
}
function sync() {
  for (const id of ['undo', 'save']) $(id).disabled = !strokes.length;
}
canvas.addEventListener('pointerdown', e => {
  if (!ready || current || e.button) return;
  canvas.setPointerCapture(e.pointerId); clearTimeout(rest);
  current = { id: e.pointerId, x: e.clientX, y: e.clientY, stamps: [], tool };
  strokes.push(current);
  glove.tx = e.clientX; glove.ty = e.clientY; glove.tl = 0; glove.show = true;
  if (e.pointerType !== 'mouse') { glove.x = e.clientX; glove.y = e.clientY; }
  sound.wake(); writeTo(e.clientX, e.clientY); glove.px = e.clientX; glove.py = e.clientY;
  $('writeHint').classList.remove('show'); sync();
});
canvas.addEventListener('pointermove', e => {
  if (!ready || (current && e.pointerId !== current.id)) return;
  glove.tx = e.clientX; glove.ty = e.clientY; glove.show = true;
  if (!current) return;
  const all = e.getCoalescedEvents?.() || [];
  for (const p of all.length ? all : [e]) writeTo(p.clientX, p.clientY);
});
// 손가락은 털을 갈라 쓰고, 손바닥은 털을 다시 펼쳐 덮는다
function pick(t) {
  tool = t; gloveEl.classList.toggle('palm', t === 'palm');
  stampEl.className = t; glove.px = null;
  for (const id of ['finger', 'palm', 'sheep', 'dog']) $(id).setAttribute('aria-pressed', id === t);
}
let rest = 0; // 손가락으로 쓸 때는 손을 떼면 장갑이 비켜서 글씨가 다 보인다
const end = e => { if (current && e.pointerId === current.id) { sound.wake(); if (e.type === 'pointerup') writeTo(e.clientX, e.clientY, true); if (isPrint(current.tool)) { glove.px = e.clientX; glove.py = e.clientY; } current = null; glove.tl = 1; if (e.pointerType !== 'mouse') rest = setTimeout(() => { glove.show = false; }, 450); } };
canvas.addEventListener('pointerup', end);
canvas.addEventListener('pointercancel', end);
canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !current) glove.show = false; });

function undo() { if (!ready || current || !strokes.length) return; strokes.pop(); redrawAll(); sync(); }
function save() {
  fur.dirty = true; fur.draw();
  canvas.toBlob(b => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = '2027-happy-new-year.png';
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }, 'image/png');
}

let running = false;
function loop() {
  if (running) return; running = true;
  let then = performance.now(), lx = glove.tx, ly = glove.ty, speed = 0;
  const frame = now => {
    if (write.hidden) { running = false; sound.rub(0, 0); return; }
    // 빠르게 쓸수록 털 소리가 커지고 밝아진다
    const moved = Math.hypot(glove.tx - lx, glove.ty - ly) / Math.max(4, now - then), rubbing = current && !isPrint(tool); then = now; lx = glove.tx; ly = glove.ty;
    speed = rubbing ? speed + (moved - speed) * .22 : 0;
    sound.rub(speed < .015 ? 0 : speed / 1.5, lx / innerWidth * 2 - 1, tool === 'palm');
    fur.draw();
    const g = glove, k = current ? .75 : .3, vx = (g.tx - g.x) * k;
    g.x += vx; g.y += (g.ty - g.y) * k; g.lift += (g.tl - g.lift) * .3;
    g.tilt += (Math.max(-9, Math.min(9, vx * .5)) - g.tilt) * .15;
    const print = isPrint(tool);
    gloveEl.style.opacity = g.show && !print ? 1 : 0;
    // 도장은 찍는 순간 사라지고, 그 자리를 벗어나면 다시 나타나 찍힌 자국을 가리지 않는다
    const r = printRadius(), away = g.px == null || Math.hypot(g.tx - g.px, g.ty - g.py) > r * .8;
    stampEl.style.opacity = g.show && print && !current && away ? .92 : 0;
    if (print) { stampEl.style.width = r * 2.24 + 'px'; stampEl.style.transform = `translate(${g.x}px,${g.y}px) translate(-50%,-50%) translateY(${-g.lift * 8}px) rotate(${g.tilt}deg)`; }
    const palm = tool === 'palm', tip = TIP[tool] || TIP.finger, w = gloveEl.offsetWidth * tip.size;
    const turn = pad => `rotate(${tip.turn + g.tilt}deg) translate(${-w * (tip.x + pad)}px,${-w * (tip.y + pad)}px)`;
    gloveEl.style.transform = `translate(${g.x}px,${g.y}px)`;
    const [shade, hand] = [...gloveEl.children].slice(palm ? 2 : 0);
    hand.style.transformOrigin = shade.style.transformOrigin = '0 0';
    hand.style.transform = `translate(${g.lift * 5}px,${-g.lift * 12}px) ${turn(0)}`;
    shade.style.transform = `translate(${5 + g.lift * 14}px,${7 + g.lift * 18}px) ${turn(palm ? .135 : .15)}`;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
// 장갑 그림에서 털에 닿는 자리(그림 너비 기준), 기울기, 그림 크기
const TIP = { finger: { x: .018, y: .055, turn: 36, size: 1 }, palm: { x: .56, y: .72, turn: -8, size: .9 } };

card.addEventListener('click', openCard);
$('back').addEventListener('click', () => ready && !current && backToMail());
$('undo').addEventListener('click', undo);
$('finger').addEventListener('click', () => pick('finger'));
$('palm').addEventListener('click', () => pick('palm'));
$('sheep').addEventListener('click', () => pick('sheep'));
$('dog').addEventListener('click', () => pick('dog'));
$('save').addEventListener('click', save);
addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key === 'z' && ready) { e.preventDefault(); undo(); } });
addEventListener('resize', () => { wool?.resize(); if (fur && !write.hidden && !current) fit(); });
addressTo();
deliver();
