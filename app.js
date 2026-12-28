{
const $ = (id) => document.getElementById(id);
const N = DATA.names;
const slug = (n) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const potHex = (p) => Paint.hexOf(Paint.potArr(p));

// ---------- saved progress (this browser only) ----------
const KEY = 'paintpots-v1', GKEY = 'paintpots-gallery-v1', SKEY = 'paintpots-stickers-v1';
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
const store = Object.assign({ done: {}, book: {}, mine: [], solved: 0, sound: true, unlockAll: false, langs: true, deviceWords: false }, load(KEY, {}));
let gallery = load(GKEY, []), stickerSet = load(SKEY, {});
function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { toast('Could not save progress in this browser'); } }
function saveSticker(id, url) {
  const next = { ...stickerSet, [id]: url };
  try { localStorage.setItem(SKEY, JSON.stringify(next)); stickerSet = next; return true; } catch (e) { return false; }
}
function saveGallery(list) {
  try { localStorage.setItem(GKEY, JSON.stringify(list)); gallery = list; return true; } catch (e) { return false; }
}
const stars = () => Object.keys(store.done).length + Object.keys(store.book).length + store.solved;
function showStars() { $('stars').querySelector('span').textContent = stars(); }

// ---------- sound: voice clips and little effects ----------
let voiceList = null;
function loadVoices() {
  const synth = window.speechSynthesis;
  if (!synth) return Promise.resolve([]);
  const now = synth.getVoices();
  if (now.length) return Promise.resolve(now);
  return voiceList || (voiceList = new Promise((ok) => {
    const t = setTimeout(() => ok(synth.getVoices()), 1500);
    synth.addEventListener('voiceschanged', () => { clearTimeout(t); ok(synth.getVoices()); }, { once: true });
  }).then((v) => { voiceList = null; return v; }));
}
loadVoices();
const Sound = {
  ctx: null, buf: {}, pending: {}, playing: [], timers: [], token: null, swishGain: null, swishFilter: null,
  unlock() {
    if (window.speechSynthesis && !this.primed) { this.primed = true; const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); }
    if (this.ctx) { if (this.ctx.state !== 'running' && this.ctx.state !== 'closed') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
      this.ctx = new C();
      const len = this.ctx.sampleRate * 2, b = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = b.getChannelData(0);
      let v = 0;
      for (let i = 0; i < len; i++) { v = v * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = v * 6; }
      const src = this.ctx.createBufferSource();
      src.buffer = b; src.loop = true;
      this.swishFilter = this.ctx.createBiquadFilter();
      this.swishFilter.type = 'bandpass'; this.swishFilter.frequency.value = 400; this.swishFilter.Q.value = 0.8;
      this.swishGain = this.ctx.createGain(); this.swishGain.gain.value = 0;
      src.connect(this.swishFilter).connect(this.swishGain).connect(this.ctx.destination);
      src.start();
    } catch (e) { this.ctx = null; }
  },
  clip(id) {
    if (this.buf[id]) return Promise.resolve(this.buf[id]);
    if (!this.pending[id]) {
      this.pending[id] = fetch(id.startsWith('w:') ? 'media/words/' + id.slice(2) + '.mp3' : 'media/voice/' + id + '.mp3')
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(id))))
        .then((a) => (this.ctx ? this.ctx.decodeAudioData(a) : Promise.reject(new Error('no audio'))))
        .then((d) => (this.buf[id] = d))
        .catch(() => { delete this.pending[id]; return null; });
    }
    return this.pending[id];
  },
  preload(ids) { if (this.ctx) ids.forEach((i) => this.clip(i)); },
  hush() {
    this.seqToken = {};
    if (this.spoken) { const f = this.spoken; this.spoken = null; f(false); }
    if (window.speechSynthesis) speechSynthesis.cancel();
    this.stopClips();
  },
  stopClips() {
    this.token = {};
    if (this.finish) { const f = this.finish; this.finish = null; f(false); }
    this.timers.forEach(clearTimeout); this.timers = [];
    this.playing.forEach((s) => { try { s.stop(); } catch (e) { /* already stopped */ } }); this.playing = [];
  },
  // device voice for ar/ms/ur words
  async speak(id) {
    const synth = window.speechSynthesis;
    if (!store.sound) return false;
    if (!synth) return this.say([id], null, true);
    const [lang, key] = [id.slice(2, 4), id.slice(5)], w = DATA.words[key];
    const voices = await loadVoices(), pick = (pre) => voices.filter((v) => (v.lang || '').toLowerCase().replace('_', '-').startsWith(pre));
    let list = pick(lang), text = w[lang];
    if (!list.length && lang === 'ms') list = pick('id');
    if (!list.length && lang === 'ur' && pick('hi').length) { list = pick('hi'); text = w.urSay; }
    if (!list.length) return this.say([id], null, true);
    const score = (v) => (/premium|enhanced|natural|neural/i.test(v.name) ? 4 : 0) + (/google/i.test(v.name) ? 2 : 0) + (v.localService ? 0 : 1);
    const voice = list.sort((a, b) => score(b) - score(a))[0];
    const u = new SpeechSynthesisUtterance(text);
    u.lang = voice ? voice.lang : { ar: 'ar-SA', ms: 'ms-MY', ur: 'ur-PK' }[lang];
    if (voice) u.voice = voice;
    u.rate = 0.85; u.pitch = 1.1;
    return new Promise((ok) => {
      let t = 0;
      const done = (v) => { if (this.spoken === ok) { this.spoken = null; clearTimeout(t); ok(v); } };
      const limit = (ms) => { clearTimeout(t); t = setTimeout(() => { synth.cancel(); done(true); }, ms); };
      limit(6000);
      this.spoken = ok;
      u.onstart = () => limit(4000);
      u.onend = () => setTimeout(() => done(true), 200);
      u.onerror = () => done(true);
      synth.speak(u);
    });
  },
  // clips and device words in order
  async seq(ids, onItem) {
    this.hush();
    const my = (this.seqToken = {});
    for (let i = 0; i < ids.length; i++) {
      if (this.seqToken !== my) return false;
      if (onItem) onItem(i);
      const ok = ids[i].startsWith('w:') && (store.deviceWords || DEVICE_WORDS.has(ids[i])) ? await this.speak(ids[i]) : await this.say([ids[i]], null, true);
      if (!ok || this.seqToken !== my) return false;
    }
    return true;
  },
  // clips in order; true if all played
  async say(ids, onItem, inSeq) {
    if (!store.sound) return false;
    this.unlock();
    if (!this.ctx) return false;
    if (inSeq) this.stopClips(); else this.hush();
    const token = (this.token = {});
    const bufs = await Promise.all(ids.map((i) => this.clip(i)));
    if (this.token !== token || !store.sound) return false;
    const now = this.ctx.currentTime;
    let t = now + 0.03;
    bufs.forEach((b, i) => {
      if (!b) return;
      const s = this.ctx.createBufferSource();
      s.buffer = b; s.connect(this.ctx.destination); s.start(t);
      this.playing.push(s);
      if (onItem) this.timers.push(setTimeout(() => { if (this.token === token) onItem(i); }, (t - now) * 1000));
      t += b.duration + 0.12;
    });
    return new Promise((ok) => {
      this.finish = ok;
      this.timers.push(setTimeout(() => { this.finish = null; ok(this.token === token); }, (t - now) * 1000));
    });
  },
  tone(f, t0, dur, vol, type = 'sine') {
    if (!store.sound || !this.ctx) return;
    const a = this.ctx, o = a.createOscillator(), g = a.createGain(), t = a.currentTime + t0;
    o.type = type; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.05);
  },
  squish() {
    if (!store.sound || !this.ctx) return;
    const a = this.ctx, o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
    o.type = 'triangle'; o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(80, t + 0.2);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.3);
  },
  chime() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, i * 0.09, 0.35, 0.09)); },
  swish(level, low) {
    if (!this.swishGain) return;
    const t = this.ctx.currentTime;
    this.swishGain.gain.setTargetAtTime(store.sound ? Math.min(low ? 0.1 : 0.18, level * 0.08) : 0, t, 0.06);
    this.swishFilter.frequency.setTargetAtTime((low ? 220 : 300) + Math.min(900, level * 260), t, 0.06);
  },
};
const buzz = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* not supported */ } };
for (const t of ['pointerdown', 'touchend', 'click', 'keydown']) addEventListener(t, () => Sound.unlock(), { capture: true });

// ---------- little drawings ----------
function splat(c, seed = 1, size = 60, label = '') {
  const p = [];
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * Math.PI * 2, r = 37 + 6 * Math.sin(k * 2.1 + seed) + (k % 2 ? 4 : -1);
    p.push([50 + r * Math.cos(a), 50 + r * Math.sin(a)]);
  }
  const m = (a, b) => ((a[0] + b[0]) / 2).toFixed(1) + ' ' + ((a[1] + b[1]) / 2).toFixed(1);
  let d = 'M' + m(p[10], p[0]);
  p.forEach((q, k) => { d += 'Q' + q[0].toFixed(1) + ' ' + q[1].toFixed(1) + ' ' + m(q, p[(k + 1) % 11]); });
  const w = c.toLowerCase() === '#ffffff' ? ' stroke="#cfd2e2" stroke-width="2.5"' : '';
  const sz = size ? ` width="${size}" height="${size}"` : '';
  return `<svg viewBox="0 0 100 100"${sz} aria-hidden="true"${label}><path d="${d}Z" fill="${c}"${w}/><ellipse cx="36" cy="33" rx="13" ry="7" transform="rotate(-25 36 33)" fill="#fff" opacity=".35"/></svg>`;
}
function potSvg(c) {
  const edge = c.toLowerCase() === '#ffffff' ? '#e3e5ef' : 'none';
  return `<svg viewBox="0 0 60 64" aria-hidden="true"><rect x="7" y="11" width="46" height="50" rx="12" fill="#fff" stroke="#cdd2e4" stroke-width="2"/><rect x="10" y="25" width="40" height="33" rx="9" fill="${c}"/><ellipse cx="30" cy="26" rx="20" ry="5" fill="${c}" stroke="${edge}"/><ellipse cx="30" cy="25" rx="13" ry="2.4" fill="#fff" opacity=".4"/><rect x="4" y="5" width="52" height="9" rx="4.5" fill="#2b2d45"/><rect x="14" y="31" width="5" height="21" rx="2.5" fill="#fff" opacity=".45"/></svg>`;
}
const speaker = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const tick = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const lock = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';
const starSvg = '<svg viewBox="0 0 20 20"><path d="M10 0l2.6 7.4L20 10l-7.4 2.6L10 20l-2.6-7.4L0 10l7.4-2.6z" fill="#ffd400" stroke="#d9a300" stroke-width=".8"/></svg>';
const rainbow = '<svg viewBox="0 0 120 64" width="96" height="52" aria-hidden="true">' + ['red', 'orange', 'yellow', 'green', 'blue', 'purple'].map(potHex).map((c, i) => `<path d="M${8 + i * 6} 60a${52 - i * 6} ${52 - i * 6} 0 0 1 ${104 - i * 12} 0" fill="none" stroke="${c}" stroke-width="6.5"/>`).join('') + '</svg>';
function ingredients(r) {
  return Object.entries(r).map(([k, a]) => `<span style="white-space:nowrap">${a < 1 ? 'a dot of' : a} <u class="dot" style="background:${DATA.pigments[k].hex}"></u>${k}</span>`).join(' + ');
}
function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}
function ask(msg, yes) {
  const d = document.createElement('div');
  d.className = 'dialog';
  d.innerHTML = `<div><b class="f" style="font-size:22px"></b><div class="row"><button class="go" type="button">Yes</button><button class="plain" type="button">No</button></div></div>`;
  d.querySelector('b').textContent = msg;
  const [y, n] = d.querySelectorAll('button');
  y.onclick = () => { d.remove(); yes(); };
  n.onclick = () => d.remove();
  document.body.appendChild(d);
  n.focus();
}

// ---------- the mixer: palette, pots and stirring ----------
const SPARKS = [[12, 18], [82, 16], [86, 60], [14, 60], [46, 8], [62, 76]];
function Mixer(root, opt) {
  // opt: pots, once, sizes, onReveal, onAdd
  root.innerHTML = `<div class="mixer"><div><div class="pal">
    <svg viewBox="0 0 300 200" aria-hidden="true"><ellipse cx="153" cy="106" rx="146" ry="93" fill="#000" opacity=".16"/><path d="M150 6C232 6 296 46 296 100s-64 94-146 94S4 154 4 100 68 6 150 6Z" fill="#fbfbfe"/><ellipse cx="150" cy="100" rx="123" ry="82" fill="#f2f2f8" stroke="#e1e2ee" stroke-width="2"/><circle cx="260" cy="152" r="10" fill="#d9dbea"/><circle cx="260" cy="150" r="9" style="fill:var(--bg)"/></svg>
    <canvas aria-label="Paint palette. Drag on the paint to stir it."></canvas>
    <div class="hint off"><svg viewBox="0 0 300 200" aria-hidden="true"><g class="spin"><path d="M176 55A52 52 0 1 1 124 55" fill="none" stroke="#1d1a3a" stroke-opacity=".35" stroke-width="10" stroke-linecap="round"/><path d="M176 55A52 52 0 1 1 124 55" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 11"/><path d="M134 49L127 63 118 47Z" fill="#fff" stroke="#1d1a3a" stroke-opacity=".35" stroke-width="2" stroke-linejoin="round"/></g></svg><span class="tip">Stir in circles</span></div>
    <div class="cnt" aria-hidden="true"></div>
    <div class="spark" aria-hidden="true">${SPARKS.map(([x, y]) => starSvg.replace('<svg ', `<svg style="left:${x}%;top:${y}%" `)).join('')}</div>
    <img class="brushimg" src="media/meet/paintbrush.svg" alt="">
  </div></div><div class="side">
    <div class="pots${opt.pots.length <= 2 ? ' two' : ''}">${opt.pots.map((p) => `<button class="pot" type="button" data-p="${p}">${potSvg(potHex(p))}${N[p]}</button>`).join('')}</div>
    ${opt.sizes ? '<div class="seg" role="group" aria-label="Amount"><button type="button" data-s="1" aria-pressed="true">Scoop</button><button type="button" data-s="0.25" aria-pressed="false">A dot</button></div>' : ''}
    <div class="res" aria-live="polite"><div class="sw"></div><div style="flex:1"><div class="rt"></div><div class="meter"><i></i></div></div></div>
    <div class="row"><button class="go auto" type="button">Stir for me</button>${opt.once ? '' : '<button class="plain clean" type="button">Clean palette</button>'}</div>
    <div class="extra"></div>
  </div></div>`;
  const q = (s) => root.querySelector(s);
  const cv = q('canvas'), pal = new Paint.Palette(cv);
  const m = { pal, counts: {}, size: 1, done: false, alive: true, auto: 0, th: 0, last: null, drag: false, stirs: 0, acc: 0, pa: null, fd: [0, 0], unmix0: 0.5 };
  const badge = () => root.querySelectorAll('.pot').forEach((b) => {
    const n = m.counts[b.dataset.p];
    let e = b.querySelector('.n');
    if (!n) { if (e) e.remove(); b.classList.remove('on'); return; }
    if (!e) { e = document.createElement('span'); e.className = 'n'; b.appendChild(e); }
    e.textContent = Number.isInteger(n) ? n : n.toFixed(2).replace(/\.?0+$/, '');
    b.classList.add('on');
  });
  const kinds = () => Object.keys(m.counts).length;
  function ui() {
    const sw = q('.sw'), rt = q('.rt'), mb = q('.meter i');
    q('.hint').classList.toggle('off', kinds() < 2 || pal.stirred > 0 || m.done);
    if (pal.empty()) { sw.style.background = 'transparent'; rt.textContent = opt.once ? 'Tap the pots to squeeze the paint' : 'Pick some paints'; mb.style.width = '0'; return; }
    const ks = Object.keys(m.counts);
    sw.style.background = opt.once && !m.done && ks.length > 1 ? `linear-gradient(90deg,${ks.map((k, i) => `${potHex(k)} ${i * 50}% ${i * 50 + 50}%`).join(',')})` : Paint.hexOf(Paint.scoopsArr(m.counts));
    if (kinds() < 2) { rt.textContent = opt.once ? 'Now squeeze the other pot' : 'Add another paint'; mb.style.width = '0'; return; }
    const u = pal.unmixed();
    mb.style.width = m.done ? '100%' : (Math.max(0, Math.min(0.97, 1 - (u - 0.035) / (m.unmix0 - 0.035))) * 100).toFixed(0) + '%';
    if (!m.done && u < 0.065 && pal.left < 0.02 && pal.stirred > 20) { reveal(); mb.style.width = '100%'; }
    else if (!m.done) rt.textContent = pal.stirred ? 'Keep stirring…' : 'Stir the paint in circles';
  }
  function reveal() {
    m.done = true;
    m.auto = Math.min(m.auto, 90);
    q('.spark').classList.add('on');
    Sound.chime(); buzz([30, 40, 30]);
    const a = Paint.scoopsArr(m.counts), nm = Paint.nameOf(a);
    const res = { a, hex: Paint.hexOf(a), name: nm.d < 0.045 ? nm.name : null };
    q('.rt').textContent = res.name ? res.name + ' it is!' : 'A new color!';
    if (opt.onReveal) opt.onReveal(res);
  }
  function counted() {
    if (m.done) return;
    const c = q('.cnt');
    c.textContent = m.stirs; c.classList.add('on'); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump');
    if (m.stirs <= 10) Sound.say(['n' + m.stirs]);
    Sound.tone(500 + Math.min(m.stirs, 10) * 45, 0, 0.14, 0.1); buzz(18);
  }
  function turn(x, y) {
    let sx = 0, sy = 0, sh = 0;
    const { W, H, F } = pal;
    for (let i = 0; i < pal.N; i += 7) { const h = F[0][i] + F[1][i] + F[2][i] + F[3][i] + F[4][i]; if (h > 0.05) { sh += h; sx += h * (i % W); sy += h * ((i / W) | 0); } }
    const cx = sh ? sx / sh : W / 2, cy = sh ? sy / sh : H / 2, dx = x - cx, dy = (y - cy) * 1.4;
    if (dx * dx + dy * dy < 30) { m.pa = null; return; }
    const a = Math.atan2(dy, dx);
    if (m.pa !== null) {
      let d = a - m.pa;
      if (d > Math.PI) d -= 2 * Math.PI;
      if (d < -Math.PI) d += 2 * Math.PI;
      m.acc += d;
      if (Math.abs(m.acc) >= 2 * Math.PI) { m.acc -= Math.sign(m.acc) * 2 * Math.PI; m.stirs++; counted(); }
    }
    m.pa = a;
  }
  let raf = 0;
  function frame() {
    raf = 0;
    if (!m.alive) return;
    let moved = 0;
    if (m.auto > 0 && kinds() >= 2) {
      m.th += 0.28;
      const r = pal.W * (0.03 + 0.25 * (0.5 - 0.5 * Math.cos(m.th * 0.3))), nx = pal.W / 2 + r * Math.cos(m.th), ny = pal.H / 2 + r * 0.72 * Math.sin(m.th);
      if (m.last) { pal.brush(nx, ny, nx - m.last[0], ny - m.last[1]); moved = pal.bd; turn(nx, ny); }
      m.last = [nx, ny]; m.auto--;
      if (!m.auto) m.last = null;
    } else m.auto = 0;
    if (m.drag && (m.fd[0] || m.fd[1])) { pal.brush(m.bx, m.by, m.fd[0], m.fd[1]); moved = pal.bd; turn(m.bx, m.by); m.fd = [0, 0]; }
    const mv = pal.step();
    pal.render();
    ui();
    Sound.swish(moved);
    const b = q('.brushimg'), w = cv.clientWidth / pal.W, show = m.drag || m.auto > 0;
    b.style.opacity = show ? 1 : 0;
    if (show) b.style.transform = `translate(${pal.bx * w - b.clientWidth * 0.12}px,${pal.by * w - b.clientHeight * 0.88}px)`;
    if (m.drag || m.auto > 0 || mv > 0.01) raf = requestAnimationFrame(frame);
    else Sound.swish(0);
  }
  const kick = () => { if (!raf && m.alive) raf = requestAnimationFrame(frame); };
  const pos = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * pal.W, ((e.clientY - r.top) / r.height) * pal.H]; };
  let pid = null;
  cv.addEventListener('pointerdown', (e) => { if (pal.empty() || pid !== null) return; pid = e.pointerId; m.drag = true; m.pa = null; pal.tB = null; cv.setPointerCapture(e.pointerId); [m.bx, m.by] = pos(e); kick(); });
  cv.addEventListener('pointermove', (e) => { if (!m.drag || e.pointerId !== pid) return; const [x, y] = pos(e); m.fd[0] += x - m.bx; m.fd[1] += y - m.by; m.bx = x; m.by = y; kick(); });
  for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, (e) => { if (e.pointerId !== pid) return; pid = null; m.drag = false; kick(); });
  function add(p, size = m.size, quiet) {
    if (m.done) clean(true);
    if (opt.once && m.counts[p]) return;
    if (!opt.once && pal.blobs >= 20) { toast('The palette is full. Stir it, or clean it.'); return; }
    pal.add(Paint.potArr(p), size);
    m.counts[p] = (m.counts[p] || 0) + size;
    m.unmix0 = Math.max(0.2, pal.unmixed());
    badge();
    if (!quiet) { Sound.squish(); Sound.say(['pot-' + p]); }
    pal.render(); ui();
    if (opt.onAdd) opt.onAdd(p);
  }
  function clean(keepGlow) {
    pal.clear(); m.counts = {}; m.done = false; m.stirs = 0; m.acc = 0; m.pa = null; m.auto = 0;
    q('.cnt').classList.remove('on'); q('.spark').classList.remove('on');
    if (!keepGlow) root.querySelectorAll('.pot').forEach((b) => b.classList.remove('glow'));
    badge(); pal.render(); ui();
  }
  root.querySelectorAll('.pot').forEach((b) => b.addEventListener('click', () => add(b.dataset.p)));
  root.querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', () => {
    m.size = +b.dataset.s;
    root.querySelectorAll('.seg button').forEach((x) => x.setAttribute('aria-pressed', x === b));
  }));
  q('.auto').addEventListener('click', () => {
    if (kinds() < 2) { Sound.say([opt.once ? 'squeeze' : 'pick-two']); return; }
    m.auto = 900; m.th = 0; m.last = null; pal.tB = null; m.pa = null; kick();
  });
  if (q('.clean')) q('.clean').addEventListener('click', () => clean());
  pal.render(); ui();
  return {
    add, clean, root,
    glow(list) { root.querySelectorAll('.pot').forEach((b) => b.classList.toggle('glow', !!list && list.includes(b.dataset.p))); },
    extra: q('.extra'),
    say(text) { q('.rt').textContent = text; },
    destroy() { m.alive = false; Sound.swish(0); },
  };
}

// ---------- the painter: paper, brush and pots ----------
const pageCache = {};
async function pageData(key, studio) {
  const id = key + (studio ? ':s' : ':l');
  if (pageCache[id]) return pageCache[id];
  const p = DATA.pages[key], S = 420;
  const r = await fetch(`media/pages/${key}.svg`);
  if (!r.ok) throw new Error(key);
  const doc = new DOMParser().parseFromString(await r.text(), 'image/svg+xml');
  const svg = doc.documentElement;
  if (svg.nodeName !== 'svg' || !doc.getElementById('color')) throw new Error(key);
  svg.setAttribute('viewBox', '2 2 68 68');
  svg.removeAttribute('width'); svg.removeAttribute('height'); svg.removeAttribute('id');
  const color = doc.getElementById('color');
  const norm = (f) => { f = (f || '').toLowerCase(); return /^#[0-9a-f]{3}$/.test(f) ? '#' + f[1] + f[1] + f[2] + f[2] + f[3] + f[3] : f; };
  const shapes = color ? [...color.querySelectorAll('path,circle,ellipse,polygon,rect,polyline')] : [];
  const raster = async (els) => {
    const body = els.map((e) => { const c = e.cloneNode(); c.setAttribute('fill', '#000'); c.removeAttribute('stroke'); return new XMLSerializer().serializeToString(c); }).join('');
    const url = URL.createObjectURL(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="2 2 68 68" width="${S}" height="${S}">${body}</svg>`], { type: 'image/svg+xml' }));
    const img = new Image();
    await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; });
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0, S, S);
    URL.revokeObjectURL(url);
    return x.getImageData(0, 0, S, S).data;
  };
  let mask = null, bands = null;
  if (studio) { if (color) color.remove(); }
  else if (p.bands) {
    bands = new Uint8Array(S * S);
    for (let b = 0; b < p.bands.length; b++) {
      const els = shapes.filter((e) => norm(e.getAttribute('fill')) === p.bands[b]);
      const d = await raster(els);
      for (let i = 0; i < S * S; i++) if (d[i * 4 + 3] > 120) bands[i] = b + 1;
      els.forEach((e) => e.remove());
    }
    mask = bands.map((v) => (v ? 1 : 0));
  } else {
    const want = p.paint.map(norm), els = shapes.filter((e) => want.includes(norm(e.getAttribute('fill'))));
    const first = shapes.indexOf(els[0]);
    const under = shapes.slice(0, Math.max(0, first)), over = shapes.filter((e, i) => i > first && !els.includes(e));
    const d = await raster(els), o = over.length ? await raster(over) : null;
    mask = new Uint8Array(S * S);
    for (let i = 0; i < S * S; i++) mask[i] = d[i * 4 + 3] > 120 && !(o && o[i * 4 + 3] > 120) ? 1 : 0;
    if (under.length) {
      // shapes under the paint stay hidden where the paint goes
      const NS = 'http://www.w3.org/2000/svg', mk = doc.createElementNS(NS, 'mask'), bg = doc.createElementNS(NS, 'rect');
      mk.setAttribute('id', 'pp-under'); mk.setAttribute('maskUnits', 'userSpaceOnUse');
      for (const [k, v] of [['x', 0], ['y', 0], ['width', 72], ['height', 72], ['fill', '#fff']]) bg.setAttribute(k, v);
      mk.appendChild(bg);
      els.forEach((e) => { const c = e.cloneNode(); c.setAttribute('fill', '#000'); c.removeAttribute('stroke'); mk.appendChild(c); });
      svg.insertBefore(mk, svg.firstChild);
      under.forEach((e) => e.setAttribute('mask', 'url(#pp-under)'));
    }
    els.forEach((e) => e.remove());
  }
  return (pageCache[id] = { overlay: new XMLSerializer().serializeToString(svg), mask, bands, paper: p.paper || null });
}

function Painter(root, opt) {
  // opt: pots, page, studio, onProgress
  root.innerHTML = `<div class="painter"><div class="paper"><canvas></canvas><div class="ov"></div><div class="cursor"></div></div><div class="side">
    <div class="pots">${opt.pots.map((p, i) => `<button class="pot" type="button" data-i="${i}">${potSvg(p.hex)}${esc(p.label)}</button>`).join('')}</div>
    ${opt.studio ? `<div class="sizes" role="group" aria-label="Brush size">${[9, 16, 28].map((s, i) => `<button type="button" data-r="${s}" aria-pressed="${i === 1}" aria-label="${['Small', 'Medium', 'Big'][i]} brush"><i style="width:${8 + i * 8}px;height:${8 + i * 8}px"></i></button>`).join('')}</div>` : ''}
    <div class="extra"></div>
  </div></div>`;
  const q = (s) => root.querySelector(s);
  const box = q('.paper'), cv = q('canvas'), paper = new Paint.Paper(cv), cur = q('.cursor');
  let alive = true, raf = 0, dryT = 0, active = -1, loading = false, pageReq = 0;
  paper.radius = opt.studio ? 16 : 18;
  const setPage = async (key) => {
    const req = ++pageReq;
    if (paper.down) paper.end();
    loading = true;
    let d = null;
    if (key) {
      try { d = await pageData(key, opt.studio); } catch (e) { if (req === pageReq && alive) { loading = false; toast('Could not load the picture. Check the connection.'); } return false; }
      if (!alive || req !== pageReq) return false;
    }
    q('.ov').innerHTML = d ? d.overlay : '';
    paper.setMask(d ? d.mask : null, d ? d.bands : null);
    paper.setPaper(d ? d.paper : null);
    paper.clearAll();
    loading = false;
    return true;
  };
  const ready = setPage(opt.page);
  const dip = (i) => {
    active = i;
    paper.dip(opt.pots[i].a);
    Sound.squish();
    root.querySelectorAll('.pot').forEach((b) => { b.classList.toggle('on', +b.dataset.i === i); b.classList.remove('dipme'); });
    cur.style.background = opt.pots[i].hex + '55';
  };
  root.querySelectorAll('.pot').forEach((b) => b.addEventListener('click', () => dip(+b.dataset.i)));
  root.querySelectorAll('.sizes button').forEach((b) => b.addEventListener('click', () => {
    paper.radius = +b.dataset.r;
    root.querySelectorAll('.sizes button').forEach((x) => x.setAttribute('aria-pressed', x === b));
  }));
  let lastEmpty = 0;
  paper.onEmpty = () => {
    root.querySelectorAll('.pot').forEach((b) => b.classList.toggle('dipme', active < 0 || +b.dataset.i === active));
    if (Date.now() - lastEmpty > 6000) { lastEmpty = Date.now(); Sound.say(['dip']); }
  };
  const loop = () => {
    raf = 0;
    if (!alive) return;
    paper.render();
    if (paper.down) raf = requestAnimationFrame(loop);
  };
  const kick = () => { if (!raf && alive) raf = requestAnimationFrame(loop); };
  dryT = setInterval(() => { if (paper.dry()) { paper.render(); } }, 250);
  const pos = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * paper.S, ((e.clientY - r.top) / r.height) * paper.S]; };
  const showCursor = (e) => {
    const r = box.getBoundingClientRect(), d = (paper.radius * 2 * r.width) / paper.S;
    Object.assign(cur.style, { left: e.clientX - r.left + 'px', top: e.clientY - r.top + 'px', width: d + 'px', height: d + 'px', opacity: 1 });
  };
  let lastPos = null, progT = 0, pid = null;
  box.addEventListener('pointerdown', (e) => {
    if (loading || pid !== null) return;
    if (active < 0) { paper.onEmpty(); return; }
    pid = e.pointerId;
    box.setPointerCapture(e.pointerId);
    const [x, y] = pos(e);
    lastPos = [x, y];
    paper.start(x, y); showCursor(e); kick();
  });
  box.addEventListener('pointermove', (e) => {
    if (pid !== null && e.pointerId !== pid) return;
    showCursor(e);
    if (!paper.down) return;
    const [x, y] = pos(e);
    if (lastPos) Sound.swish(Math.hypot(x - lastPos[0], y - lastPos[1]) / 4, true);
    lastPos = [x, y];
    paper.move(x, y); kick();
    if (opt.onProgress && Date.now() - progT > 400) { progT = Date.now(); opt.onProgress(paper); }
  });
  const up = (e) => { if (e.pointerId !== pid) return; pid = null; if (!paper.down) return; paper.end(); Sound.swish(0); kick(); if (opt.onProgress) opt.onProgress(paper); };
  box.addEventListener('pointerup', up);
  box.addEventListener('pointercancel', up);
  box.addEventListener('pointerleave', (e) => { if (pid === null || e.pointerId === pid) cur.style.opacity = 0; });
  // painting plus outline as an image
  async function picture(size = 512, type = 'image/jpeg') {
    paper.render(true);
    const blank = () => {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const x = c.getContext('2d');
      x.fillStyle = '#ffffff'; x.fillRect(0, 0, size, size);
      x.drawImage(cv, 0, 0, size, size);
      return [c, x];
    };
    const [c, x] = blank();
    const svg = q('.ov svg');
    if (svg) {
      const s = new XMLSerializer().serializeToString(svg).replace('<svg ', `<svg width="${size}" height="${size}" `);
      const url = URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' }));
      const img = new Image();
      await new Promise((ok) => { img.onload = ok; img.onerror = ok; img.src = url; });
      try { x.drawImage(img, 0, 0, size, size); } catch (e) { /* outline missing */ }
      URL.revokeObjectURL(url);
    }
    try { return c.toDataURL(type, 0.85); } catch (e) {
      return blank()[0].toDataURL(type, 0.85);
    }
  }
  return {
    paper, ready, dip, setPage, picture, extra: q('.extra'), root,
    destroy() { alive = false; clearInterval(dryT); Sound.swish(0); },
  };
}

// ---------- screens ----------
let current = null; // the mixer or painter on screen
let gen = 0; // bumps whenever the screen or lesson step changes, so late timers can tell
function stopCurrent() { gen++; if (current) { current.destroy(); current = null; } Sound.hush(); }
const titles = { home: 'Paint Pots', learn: 'Learn colors', lab: 'Mix lab', studio: 'Paint studio', book: 'Recipe book', stickers: 'Stickers', gallery: 'My paintings', words: 'Colors in 4 languages', 'grown-ups': 'Grown-ups' };
function setTitle(t) {
  $('title').querySelector('span').textContent = t;
  $('title').querySelector('img').hidden = t !== 'Paint Pots';
}

function home() {
  $('homePots').innerHTML = ['red', 'yellow', 'blue'].map((c) => potSvg(potHex(c))).join('');
  $('homeTrail').innerHTML = '<span>Your path</span>' + DATA.steps.map((s) => {
    const c = s.kind === 'rainbow' ? '#ffd400' : potHex(s.color);
    return store.done[s.id] ? `<i style="background:${c};border-color:${c}"></i>` : '<i></i>';
  }).join('');
}

const unlocked = (i) => store.unlockAll || i === 0 || !!store.done[DATA.steps[i - 1].id];
function learn() {
  const next = DATA.steps.findIndex((s, i) => !store.done[s.id] && unlocked(i));
  $('path').innerHTML = DATA.steps.map((s, i) => {
    let v;
    if (s.kind === 'rainbow') v = rainbow;
    else if (s.kind === 'mix') v = splat(potHex(s.a), i, 34) + '<span class="op">+</span>' + splat(potHex(s.b), i + 3, 34) + '<span class="op">=</span>' + splat(potHex(s.color), i + 5, 54);
    else v = splat(potHex(s.color), i, 64);
    const label = s.kind === 'rainbow' ? 'Rainbow' : s.kind === 'mix' ? `${N[s.a]} + ${s.b}` : N[s.color];
    const st = store.done[s.id] ? 'done' : unlocked(i) ? (i === next ? 'next' : '') : 'lock';
    const badge = st === 'done' ? `<span class="badge">${tick}</span>` : st === 'lock' ? `<span class="badge">${lock}</span>` : '';
    return `<button class="stp ${st}" type="button" data-i="${i}" ${st === 'lock' ? 'aria-disabled="true"' : ''} aria-label="${esc(label)}${st === 'done' ? ', done' : st === 'lock' ? ', locked' : ''}"><span class="vis">${v}</span>${esc(label)}${badge}</button>`;
  }).join('');
  $('path').querySelectorAll('.stp').forEach((b) => b.addEventListener('click', () => {
    const i = +b.dataset.i;
    if (!unlocked(i)) { b.classList.remove('wiggle'); void b.offsetWidth; b.classList.add('wiggle'); Sound.say(['locked']); return; }
    location.hash = 'lesson-' + DATA.steps[i].id;
  }));
}

// ----- a lesson -----
function lesson(id) {
  const si = DATA.steps.findIndex((s) => s.id === id);
  if (si < 0 || !unlocked(si)) { location.hash = 'learn'; return; }
  const s = DATA.steps[si], root = $('lesson');
  const phases = s.kind === 'color' ? ['meet', 'find', 'paint', 'sticker'] : s.kind === 'mix' ? ['know', ...(s.guess ? ['guess'] : []), 'mix', ...(s.ways ? ['ways'] : []), 'paint', 'sticker'] : ['paint', 'sticker'];
  const st = { guess: null };
  setTitle(s.kind === 'rainbow' ? 'Rainbow' : s.kind === 'mix' ? `${N[s.a]} + ${s.b}` : N[s.color]);
  const go = (k) => { stopCurrent(); root.innerHTML = ''; $('main').scrollTop = 0; P[phases[k]](k); };
  const nextBtn = (k, label = 'Next') => `<div class="foot"><button class="go" type="button" id="nx">${label}</button></div>`;
  const bindNext = (k) => { $('nx').onclick = () => go(k + 1); };
  const thingsHtml = (c, cls = 'things') => `<div class="${cls}">${DATA.meet[c].map(([k]) => `<button class="th" type="button" data-k="${k}"><img src="media/meet/${k}.svg" alt="">${esc(thingName(k))}</button>`).join('')}</div>`;
  const bindThings = () => root.querySelectorAll('.th').forEach((b) => b.addEventListener('click', () => { Sound.say(['thing-' + b.dataset.k]); b.classList.remove('bounce'); void b.offsetWidth; b.classList.add('bounce'); }));
  const P = {
    meet(k) {
      const hex = potHex(s.color), ink = ['white', 'yellow'].includes(s.color) ? '#1d1a3a' : '#fff';
      root.innerHTML = `<div class="meet"><div class="bigsplat">${splat(hex, si + 4, 0)}<b style="color:${ink}">${N[s.color]}</b></div>
        <div><p class="lead">This is ${s.color}! <button class="say" type="button" aria-label="Say it again">${speaker}</button></p>${langRow(s.color)}${thingsHtml(s.color)}</div></div>${nextBtn(k)}`;
      bindLangRow(root);
      Sound.preload(DATA.meet[s.color].map(([t]) => 'thing-' + t));
      Sound.say(['this-' + s.color]);
      root.querySelector('.say').onclick = () => Sound.say(['this-' + s.color]);
      bindThings(); bindNext(k);
    },
    find(k) {
      const mine = shuffle(DATA.meet[s.color].slice()).slice(0, 3).map(([t]) => [t, s.color]);
      const others = [];
      for (const c of Object.keys(DATA.meet)) if (c !== s.color && !DATA.lookalike[s.color].includes(c)) for (const [t] of DATA.meet[c]) others.push([t, c]);
      const cards = shuffle([...mine, ...shuffle(others).slice(0, 3)]);
      root.innerHTML = `<p class="lead">Find the ${s.color} things! <button class="say" type="button" aria-label="Say it again">${speaker}</button></p>
        <div class="things find">${cards.map(([t, c]) => `<button class="th" type="button" data-k="${t}" data-c="${c}"><img src="media/meet/${t}.svg" alt="">${esc(thingName(t))}</button>`).join('')}</div>${nextBtn(k)}`;
      $('nx').disabled = true;
      Sound.say(['find-' + s.color]);
      root.querySelector('.say').onclick = () => Sound.say(['find-' + s.color]);
      let found = 0;
      root.querySelectorAll('.th').forEach((b) => b.addEventListener('click', () => {
        if (b.classList.contains('ok')) return;
        if (b.dataset.c === s.color) {
          b.classList.add('ok'); found++;
          Sound.tone(660 + found * 120, 0, 0.18, 0.1);
          if (found === 3) { Sound.chime(); Sound.say(['thing-' + b.dataset.k, 'find-all']); $('nx').disabled = false; $('nx').classList.add('bounce'); }
          else Sound.say(['thing-' + b.dataset.k]);
        } else {
          b.classList.remove('wiggle'); void b.offsetWidth; b.classList.add('wiggle');
          Sound.say(['wrong-' + b.dataset.c]);
        }
      }));
      bindNext(k);
    },
    know(k) {
      root.innerHTML = `<p class="lead">You know ${s.a}, and you know ${s.b}. <button class="say" type="button" aria-label="Say it again">${speaker}</button></p>
        <div class="know"><div>${potSvg(potHex(s.a))}${N[s.a]}</div><span class="op">+</span><div>${potSvg(potHex(s.b))}${N[s.b]}</div><span class="op">=</span><div>${splat('#c9c6dc', 3, 0).replace('<svg ', '<svg style="width:clamp(110px,22vw,190px)" ')}?</div></div>${nextBtn(k)}`;
      Sound.say(['know-' + s.id]);
      root.querySelector('.say').onclick = () => Sound.say(['know-' + s.id]);
      bindNext(k);
    },
    guess(k) {
      const pool = DATA.steps.filter((x) => x.kind === 'mix' && x.color !== s.color).map((x) => x.color);
      const opts = shuffle([s.color, ...shuffle(pool).slice(0, 2)]);
      root.innerHTML = `<p class="lead">What will ${s.a} and ${s.b} make? <button class="say" type="button" aria-label="Say it again">${speaker}</button></p>
        <div class="guess">${opts.map((c, i) => `<button type="button" data-c="${c}" aria-label="${N[c]}">${splat(potHex(c), i + 2, 0)}</button>`).join('')}</div>`;
      Sound.say(['guess']);
      root.querySelector('.say').onclick = () => Sound.say(['guess']);
      root.querySelectorAll('.guess button').forEach((b) => b.addEventListener('click', async () => {
        if (st.guess) return;
        st.guess = b.dataset.c;
        root.querySelectorAll('.guess button').forEach((x) => { x.disabled = x !== b; });
        b.classList.add('bounce');
        Sound.say(['find-out']);
        const g = gen;
        await wait(1100);
        if (g === gen) go(k + 1);
      }));
    },
    mix(k) {
      root.innerHTML = `<p class="lead">Squeeze ${s.a} and ${s.b}, then stir!</p><div id="mx"></div>`;
      Sound.say(['squeeze']);
      let squeezed = 0;
      const mx = Mixer($('mx'), {
        pots: [s.a, s.b], once: true,
        onAdd() { squeezed++; const g = gen; if (squeezed === 2) setTimeout(() => { if (g === gen) Sound.say(['stir']); }, 700); },
        onReveal() {
          const right = st.guess === s.color;
          Sound.say(['mix-' + s.id, ...(st.guess ? (right ? ['guessed'] : []) : [])]);
          mx.say(N[s.color] + ' it is!');
          mx.extra.innerHTML = `${langRow(s.color)}<p class="lead" style="font-size:22px;margin:4px 0 8px">${N[s.color]} things</p>${thingsHtml(s.color, 'things4')}<div class="foot"><button class="go" type="button" id="nx">${s.ways ? 'More ways to make brown' : 'Paint with ' + s.color}</button></div>`;
          bindLangRow(mx.extra);
          Sound.preload(DATA.meet[s.color].map(([t]) => 'thing-' + t));
          bindThings(); bindNext(k);
        },
      });
      current = mx;
    },
    ways(k) {
      root.innerHTML = `<p class="lead">More ways to make brown <button class="say" type="button" aria-label="Say it again">${speaker}</button></p>
        <div class="ways">${DATA.brownWays.map((w, i) => `<button class="way${i ? '' : ' on'}" type="button" data-i="${i}"><span class="vis">${Object.entries(w.scoops).map(([p, n]) => (n > 1 ? `<b class="f">${n}×</b>` : '') + splat(potHex(p), i * 3 + n, 30)).join('<span class="op">+</span>')}</span><b class="f">${esc(w.name)}</b><small>${esc(w.note)}</small></button>`).join('')}</div>
        <div id="mx"></div>${nextBtn(k, 'Paint the bear')}`;
      Sound.say(['more-brown']);
      root.querySelector('.say').onclick = () => Sound.say(['more-brown']);
      const pots = ['red', 'yellow', 'blue', 'orange', 'green', 'purple'];
      const mx = Mixer($('mx'), { pots, onReveal(res) { Sound.say([res.name ? 'is-' + slug(res.name) : 'new-color']); } });
      current = mx;
      const use = (i) => {
        root.querySelectorAll('.way').forEach((b) => b.classList.toggle('on', +b.dataset.i === i));
        mx.clean();
        for (const [p, n] of Object.entries(DATA.brownWays[i].scoops)) for (let j = 0; j < n; j++) mx.add(p, 1, true);
        Sound.squish();
      };
      root.querySelectorAll('.way').forEach((b) => b.addEventListener('click', () => use(+b.dataset.i)));
      use(1);
      bindNext(k);
    },
    paint(k) {
      const rain = s.kind === 'rainbow';
      const pots = rain ? ['red', 'orange', 'yellow', 'green', 'blue', 'purple'] : [s.color];
      root.innerHTML = `<p class="lead">${esc(s.paint)} <button class="say" type="button" aria-label="Say it again">${speaker}</button></p><div id="pp"></div>`;
      Sound.say(['paint-' + s.id]);
      root.querySelector('.say').onclick = () => Sound.say(['paint-' + s.id]);
      let finished = false, cheered = 0;
      const pt = Painter($('pp'), {
        pots: pots.map((p) => ({ id: p, a: Paint.potArr(p), hex: potHex(p), label: N[p] })), page: s.page,
        async onProgress(paper) {
          if (rain ? !paper.bands : !paper.mask) return;
          let cov;
          if (rain) { cov = 1; for (let b = 1; b <= DATA.pages.rainbow.bands.length; b++) cov = Math.min(cov, paper.coverage(b) / 0.8); }
          else cov = paper.coverage() / 0.86;
          cov = Math.min(1, cov);
          pt.extra.querySelector('.meter i').style.width = (cov * 100).toFixed(0) + '%';
          if (cov > 0.5 && cheered === 0) { cheered = 1; Sound.say(['keep-going']); }
          if (cov > 0.85 && cheered === 1) { cheered = 2; Sound.say(['almost']); }
          if (cov >= 1 && !finished) {
            finished = true;
            Sound.chime(); buzz([30, 40, 30]);
            Sound.say([rain ? 'rainbow-done' : 'beautiful']);
            const g = gen;
            await wait(900);
            if (g !== gen) return;
            try { st.sticker = await pt.picture(320); } catch (e) { st.sticker = null; }
            if (g === gen) go(k + 1);
          }
        },
      });
      pt.extra.innerHTML = `<div class="res"><div style="flex:1"><div class="rt" style="font-size:19px">${rain ? 'Fill every stripe' : 'Fill the picture'}</div><div class="meter"><i></i></div></div></div><p class="csub" style="margin:0">Tap a pot to dip the brush.</p>`;
      const g = gen;
      const loaded = (ok) => {
        if (g !== gen) return;
        if (ok) { if (!pt.root.querySelector('.pot.on')) pt.root.querySelectorAll('.pot').forEach((b) => b.classList.add('dipme')); return; }
        const r = document.createElement('button');
        r.className = 'go'; r.type = 'button'; r.textContent = 'Try again';
        r.onclick = () => { r.remove(); pt.setPage(s.page).then(loaded); };
        pt.extra.appendChild(r);
      };
      pt.ready.then(loaded);
      current = pt;
    },
    sticker() {
      const first = !store.done[s.id];
      store.done[s.id] = true;
      if (st.sticker && !saveSticker(s.id, st.sticker)) { st.sticker = null; toast('No room to keep the sticker in this browser'); }
      save(); showStars();
      const nxt = DATA.steps[si + 1];
      root.innerHTML = `<div class="reward"><p class="lead">You got a sticker!</p><img src="${esc(st.sticker || 'media/meet/star.svg')}" alt="Your painting">
        <div class="row" style="justify-content:center">${nxt ? `<button class="go" type="button" id="nx">Next: ${nxt.kind === 'rainbow' ? 'Rainbow' : nxt.kind === 'mix' ? N[nxt.a] + ' + ' + nxt.b : N[nxt.color]}</button>` : '<button class="go" type="button" id="nx">Open the recipe book</button>'}<button class="plain" type="button" id="pathb">Back to the path</button></div></div>`;
      Sound.say(['sticker', ...(nxt ? [] : ['book-open'])]);
      if (first) Sound.chime();
      $('nx').onclick = () => { location.hash = nxt ? 'lesson-' + nxt.id : 'book'; };
      $('pathb').onclick = () => { location.hash = 'learn'; };
    },
  };
  go(0);
}
const thingNames = { 'fire-engine': 'Fire engine', 'purple-heart': 'Heart', 'black-heart': 'Heart', 'top-hat': 'Top hat', 'eight-ball': 'Ball', droplet: 'Water drop', hyacinth: 'Flower', blossom: 'Flower' };
const thingName = (k) => thingNames[k] || k[0].toUpperCase() + k.slice(1).replace(/-/g, ' ');

// ----- mix lab -----
let labTarget = null; // a recipe book color to make, set from the book
function bookList() { const out = []; for (const [, items] of DATA.book) for (const [name, r] of items) out.push({ name, r }); return out; }
function unlockBook(res) {
  const lab = Paint.exact(res.a).OKLab, far = (b) => { const q = Paint.exact(Paint.arr(b.r)).OKLab; return Math.hypot(lab[0] - q[0], lab[1] - q[1], lab[2] - q[2]); };
  const locked = bookList().filter((b) => !store.book[b.name]);
  const b = locked.find((x) => x.name === res.name) || locked.filter((x) => far(x) < 0.03).sort((x, y) => far(x) - far(y))[0];
  if (!b) return null;
  store.book[b.name] = true; save(); showStars(); toast(`${b.name} is now in your recipe book!`);
  return b.name;
}
function lab() {
  const root = $('lab');
  root.innerHTML = `<div class="seg" role="group" aria-label="Mode" style="max-width:420px;margin-bottom:12px"><button type="button" id="mFree" aria-pressed="true">Free mix</button><button type="button" id="mCh" aria-pressed="false">Challenge</button></div>
    <div class="chal" id="chal" hidden style="margin-bottom:12px"><div class="sw" id="csw"></div><div><div class="rt" id="ct"></div><div class="csub" id="cs"></div></div><button class="plain" type="button" id="cnext">New challenge</button></div><div id="mx"></div>`;
  let mode = 'free', target = null, timer = 0, solved = false;
  const mx = Mixer($('mx'), {
    pots: DATA.potOrder, sizes: true,
    onReveal(res) {
      unlockBook(res);
      if (mode === 'ch' && target && !solved) {
        if (res.name === target.name || Paint.closeTo(res.a, Paint.arr(target.r), 0.035)) {
          solved = true; clearTimeout(timer); mx.glow(null); mx.say(target.name + ' it is!');
          store.solved++; store.book[target.name] = true; save(); showStars();
          $('ct').textContent = `You made ${target.name.toLowerCase()}!`; $('cs').textContent = 'Tap New challenge for another one.';
          Sound.say(['is-' + slug(target.name), 'yay']);
          return;
        }
        $('cs').textContent = `That made ${res.name ? res.name.toLowerCase() : 'a new color'}. Clean the palette and try again!`;
        Sound.say([res.name ? 'is-' + slug(res.name) : 'new-color', 'try-again']);
        return;
      }
      Sound.say([res.name ? 'is-' + slug(res.name) : 'new-color']);
      const have = [...DATA.potOrder.map(Paint.potArr), ...store.mine.map((p) => p.a)].some((a) => Paint.closeTo(a, res.a, 0.02));
      if (have) return;
      mx.extra.innerHTML = '<button class="alt" type="button" id="keep" style="width:100%">Save this paint for the studio</button>';
      $('keep').onclick = () => {
        store.mine.push({ name: res.name || 'My color', a: res.a.map((v) => +v.toFixed(4)), hex: res.hex });
        if (store.mine.length > 12) store.mine.shift();
        save(); Sound.say(['saved']); mx.extra.innerHTML = '';
      };
    },
    onAdd() { mx.extra.innerHTML = ''; },
  });
  current = mx;
  const hint = () => {
    if (mode !== 'ch' || solved) return;
    mx.glow(Object.keys(target.r));
    $('cs').innerHTML = 'Hint: try ' + ingredients(target.r);
    Sound.say(['hint-' + slug(target.name)]);
  };
  const newChallenge = (t) => {
    const all = bookList(), locked = all.filter((b) => !store.book[b.name]);
    target = t || shuffle((locked.length ? locked : all).slice())[0];
    solved = false; mx.clean(); mx.glow(null);
    $('csw').style.background = Paint.hexOf(Paint.arr(target.r));
    $('ct').textContent = `Can you make ${target.name.toLowerCase()}?`;
    $('cs').textContent = 'Pick paints, then stir. A hint comes after 30 seconds.';
    Sound.say(['ask-' + slug(target.name)]);
    clearTimeout(timer); timer = setTimeout(hint, 30000);
  };
  const setMode = (m, t) => {
    mode = m;
    $('mFree').setAttribute('aria-pressed', m === 'free'); $('mCh').setAttribute('aria-pressed', m === 'ch');
    $('chal').hidden = m !== 'ch';
    clearTimeout(timer); mx.glow(null);
    if (m === 'ch') newChallenge(t); else mx.clean();
  };
  $('mFree').onclick = () => setMode('free');
  $('mCh').onclick = () => setMode('ch');
  $('cnext').onclick = () => newChallenge();
  const d = mx.destroy;
  mx.destroy = () => { clearTimeout(timer); d(); };
  if (labTarget) {
    const t = labTarget; labTarget = null;
    if (t.make) { for (const [p, n] of Object.entries(t.r)) { if (n < 1) mx.add(p, 0.25, true); else for (let j = 0; j < n; j++) mx.add(p, 1, true); } }
    else setMode('ch', t);
  }
}

// ----- studio -----
function studio() {
  const root = $('studio');
  const pages = [null, ...Object.keys(DATA.pages)];
  const pots = [...DATA.potOrder.map((p) => ({ a: Paint.potArr(p), hex: potHex(p), label: N[p] })), ...store.mine.map((m) => ({ a: m.a, hex: m.hex, label: m.name }))];
  root.innerHTML = `<div class="pages" role="group" aria-label="Pictures">${pages.map((p, i) => `<button type="button" data-i="${i}" aria-pressed="${i === 0}" aria-label="${p ? DATA.pages[p].name : 'Blank paper'}">${p ? `<img src="media/pages/${p}.svg" alt="">` : ''}</button>`).join('')}</div><div id="pp"></div>`;
  const pt = Painter($('pp'), { pots, page: null, studio: true });
  current = pt;
  pt.extra.innerHTML = `<div class="row"><button class="plain" type="button" id="undo">Undo</button><button class="plain" type="button" id="wipe">Clear</button></div>
    <button class="alt" type="button" id="keep">Save to my paintings</button>${top === self ? '<button class="plain" type="button" id="dl">Download picture</button>' : ''}`;
  root.querySelectorAll('.pages button').forEach((b) => b.addEventListener('click', () => {
    const go = () => {
      root.querySelectorAll('.pages button').forEach((x) => x.setAttribute('aria-pressed', x === b));
      pt.setPage(pages[+b.dataset.i]);
    };
    if (pt.paper.undos.length) ask('Start a new picture?', go); else go();
  }));
  $('undo').onclick = () => { if (!pt.paper.undo()) toast('Nothing to undo'); };
  $('wipe').onclick = () => pt.paper.wipe();
  let saving = false;
  $('keep').onclick = async () => {
    if (saving) return;
    saving = true;
    const g = gen;
    let url;
    try { url = await pt.picture(512); } catch (e) { url = null; }
    saving = false;
    if (g !== gen) return;
    if (!url) { toast('Could not make a picture of this painting'); return; }
    if (gallery.length >= 24) { toast('My paintings is full. Delete one to save a new one.'); return; }
    if (saveGallery([{ id: Date.now(), url }, ...gallery])) { Sound.say(['painting-saved']); toast('Saved to My paintings'); }
    else toast('There is no room to save it in this browser. Delete an old painting first.');
  };
  if ($('dl')) $('dl').onclick = async () => {
    const a = document.createElement('a');
    a.href = await pt.picture(1024, 'image/png'); a.download = 'paint-pots.png'; a.click();
  };
  pt.dip(0);
}

// ----- recipe book -----
function book() {
  const root = $('book');
  const open = !!store.done.rainbow || store.unlockAll;
  root.innerHTML = `<p class="csub" style="font-size:17px;margin:0 0 6px">${open ? 'Make a color in the Mix lab to unlock its card. Tap a locked card for a challenge.' : 'Finish the rainbow lesson to open the whole book. You can still unlock cards in the Mix lab.'}</p>` +
    DATA.book.map(([g, items]) => `<div class="grp"><h2>${esc(g)}</h2><div class="book">${items.map(([name, r]) => {
      const on = !!store.book[name];
      return `<button class="bk${on ? '' : ' lock'}" type="button" data-n="${esc(name)}"><i style="background:${Paint.hexOf(Paint.arr(r))}"></i><span><b>${esc(name)}</b><span class="ing">${on || open ? ingredients(r) : 'Locked'}</span></span></button>`;
    }).join('')}</div></div>`).join('');
  root.querySelectorAll('.bk').forEach((b) => b.addEventListener('click', () => {
    const t = bookList().find((x) => x.name === b.dataset.n);
    labTarget = store.book[t.name] ? { ...t, make: true } : t;
    location.hash = 'lab';
  }));
}

function stickers() {
  $('stickers').innerHTML = DATA.steps.map((s) => {
    const label = s.kind === 'rainbow' ? 'Rainbow' : N[s.color];
    const img = stickerSet[s.id];
    return `<figure>${img ? `<img src="${esc(img)}" alt="Your ${esc(label.toLowerCase())} painting">` : `<div class="empty">${lock}</div>`}<figcaption>${esc(label)}</figcaption></figure>`;
  }).join('');
  $('stickers').querySelectorAll('.empty svg').forEach((s) => { s.style.width = '36px'; });
}

function galleryScreen() {
  const root = $('gallery');
  if (!gallery.length) { root.innerHTML = '<p class="lead">No paintings yet.</p><p class="csub">Paint something in the studio and tap Save.</p><div class="foot" style="justify-content:flex-start"><button class="go" type="button" data-go="studio">Go to the studio</button></div>'; return; }
  root.innerHTML = `<div class="gal">${gallery.map((g, i) => `<button type="button" data-i="${i}" aria-label="Painting ${i + 1}"><img src="${esc(g.url)}" alt=""></button>`).join('')}</div>`;
  root.querySelectorAll('.gal button').forEach((b) => b.addEventListener('click', () => {
    const g = gallery[+b.dataset.i], v = document.createElement('div');
    v.className = 'view';
    v.innerHTML = `<div><img src="${esc(g.url)}" alt="Your painting"><div class="row">${top === self ? '<button class="alt" type="button" data-a="dl">Download</button>' : ''}<button class="plain" type="button" data-a="del">Delete</button><button class="go" type="button" data-a="x">Close</button></div></div>`;
    v.addEventListener('click', (e) => {
      const a = e.target.closest('button')?.dataset.a;
      if (e.target === v || a === 'x') v.remove();
      if (a === 'dl') { const l = document.createElement('a'); l.href = g.url; l.download = 'paint-pots.jpg'; l.click(); }
      if (a === 'del') ask('Delete this painting?', () => { if (!saveGallery(gallery.filter((x) => x !== g))) toast('Could not delete it'); v.remove(); galleryScreen(); });
    });
    document.body.appendChild(v);
    v.querySelector('[data-a=x]').focus();
  }));
}

// ----- colors in other languages -----
const DEVICE_WORDS = new Set(['w:ur-brown']); // clips not good yet
const WORD_ORDER = ['red', 'blue', 'purple', 'yellow', 'orange', 'green', 'white', 'pink', 'black', 'gray', 'brown'];
const clipFor = (c, l) => (l === 'en' ? (c === 'colors' ? 'colors' : 'pot-' + c) : `w:${l}-${c}`);
function wordBtn(c, l, cls) {
  const w = DATA.words[c], lang = DATA.langs.find((x) => x.id === l);
  const text = l === 'en' ? (c === 'colors' ? w.en : N[c]) : w[l];
  const alt = l === 'ar' && w.arAlt ? `<small lang="ar"> or ${w.arAlt}</small>` : '';
  const attrs = l === 'en' ? '' : ` lang="${l}" dir="${lang.dir}"`;
  return `<button class="${cls} ${l}" type="button" data-c="${c}" data-l="${l}" aria-label="Say ${esc(N[c] || 'colors')} in ${l === 'en' ? 'English' : lang.name}"><span${attrs}>${esc(text)}${alt}</span><i>${l === 'en' ? 'English' : lang.name}</i></button>`;
}
function langRow(c) {
  if (!store.langs) return '';
  return `<div class="langs">${DATA.langs.map((l) => wordBtn(c, l.id, 'lchip')).join('')}</div>`;
}
let wordCall = 0;
function sayWords(btns) {
  const my = ++wordCall;
  document.querySelectorAll('.lchip.on, .chip.on, .wl.on').forEach((b) => b.classList.remove('on'));
  return Sound.seq(btns.map((b) => clipFor(b.dataset.c, b.dataset.l)), (i) => {
    btns.forEach((b, j) => b.classList.toggle('on', i === j));
  }).then((ok) => { if (my === wordCall) btns.forEach((b) => b.classList.remove('on')); return ok; });
}
function bindLangRow(root) {
  root.querySelectorAll('.lchip').forEach((b) => b.addEventListener('click', () => {
    if (!store.sound) { toast('Sound is off'); return; }
    sayWords([b]);
  }));
}
function inkFor(hex) {
  const lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const L = lum(hex), dark = (L + 0.05) / (lum('#1d1a3a') + 0.05), light = 1.05 / (L + 0.05);
  return dark >= light ? '#1d1a3a' : '#ffffff';
}
function words() {
  const root = $('words'), all = ['en', ...DATA.langs.map((l) => l.id)];
  root.innerHTML = `<div class="wtop" role="group" aria-label="The word colors in four languages">${all.map((l) => wordBtn('colors', l, 'chip')).join('')}</div>
    <p class="csub" style="margin:0 0 12px">Tap a word to hear it. Tap the round button to hear a color in all four languages.</p>
    <div class="row" style="margin-bottom:16px"><button class="go" type="button" id="wall">Play all colors</button></div>
    <div class="wgrid">${WORD_ORDER.map((c) => {
      const hex = potHex(c), ink = inkFor(hex);
      return `<article class="wt" style="--c:${hex};--t:${ink}${c === 'white' ? ';--b:var(--line)' : ''}"><button class="all" type="button" aria-label="Say ${N[c]} in all four languages"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></button>${all.map((l) => wordBtn(c, l, 'wl')).join('')}</article>`;
    }).join('')}</div>`;
  const quiet = () => { if (!store.sound) { toast('Sound is off. Tap the speaker at the top to turn it on.'); return true; } return false; };
  root.querySelectorAll('.chip, .wl').forEach((b) => b.addEventListener('click', () => { if (!quiet()) sayWords([b]); }));
  root.querySelectorAll('.wt .all').forEach((b) => b.addEventListener('click', () => { if (!quiet()) sayWords([...b.parentElement.querySelectorAll('.wl')]); }));
  const btn = $('wall');
  let playing = false;
  btn.onclick = async () => {
    if (playing) { Sound.hush(); return; }
    if (quiet()) return;
    playing = true; btn.textContent = 'Stop';
    const g = gen, smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const tile of root.querySelectorAll('.wt')) {
      tile.scrollIntoView({ block: 'nearest', behavior: smooth ? 'smooth' : 'auto' });
      if (!(await sayWords([...tile.querySelectorAll('.wl')])) || g !== gen) break;
    }
    playing = false;
    if (g === gen) btn.textContent = 'Play all colors';
  };
}

function grownUps() {
  const root = $('grown');
  root.innerHTML = `<p>This part is for grown-ups. Press and hold the button to open it.</p><button class="plain hold" type="button" id="hold">Press and hold<i></i></button>`;
  let t = 0, start = 0, pid = null, key = false;
  const bar = root.querySelector('.hold i'), btn = $('hold'), g = gen;
  const stop = () => { cancelAnimationFrame(t); t = 0; pid = null; key = false; bar.style.width = '0'; };
  const tickHold = () => {
    if (g !== gen) return;
    const p = (Date.now() - start) / 1500;
    bar.style.width = Math.min(100, p * 100) + '%';
    if (p >= 1) { stop(); grownPanel(); return; }
    t = requestAnimationFrame(tickHold);
  };
  const begin = () => { cancelAnimationFrame(t); start = Date.now(); tickHold(); };
  btn.addEventListener('pointerdown', (e) => { if (pid !== null || key) return; pid = e.pointerId; begin(); });
  for (const n of ['pointerup', 'pointerleave', 'pointercancel']) btn.addEventListener(n, (e) => { if (e.pointerId === pid) stop(); });
  btn.addEventListener('keydown', (e) => { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); if (!key && pid === null && !e.repeat) { key = true; begin(); } });
  btn.addEventListener('keyup', (e) => { if (key && (e.key === 'Enter' || e.key === ' ')) stop(); });
  btn.addEventListener('blur', () => { if (key) stop(); });
}
function grownPanel() {
  const root = $('grown');
  root.innerHTML = `<h2 style="margin:0">Grown-ups</h2>
    <p>Progress, stickers and paintings are saved only in this browser. There are no accounts, ads or tracking.</p>
    <button class="plain" type="button" id="gSound">${store.sound ? 'Turn sound off' : 'Turn sound on'}</button>
    <button class="plain" type="button" id="gLangs">${store.langs ? 'Hide Arabic, Malay and Urdu in lessons' : 'Show Arabic, Malay and Urdu in lessons'}</button>
    <button class="plain" type="button" id="gWordVoice">${store.deviceWords ? 'Use the recorded voice for Arabic, Malay and Urdu' : 'Use the device voice for Arabic, Malay and Urdu'}</button>
    <button class="plain" type="button" id="gUnlock">${store.unlockAll ? 'Lock lessons again (play in order)' : 'Unlock all lessons'}</button>
    <button class="plain" type="button" id="gReset">Reset all progress</button>
    <div class="credits"><b>Credits.</b> Pictures: <a href="https://openmoji.org">OpenMoji</a> (CC BY-SA 4.0). Paint mixing: <a href="https://github.com/rvanwijnen/spectral.js">spectral.js</a> by Ronald van Wijnen (MIT). English voice made with <a href="https://huggingface.co/hexgrad/Kokoro-82M">Kokoro</a> (Apache 2.0). Arabic, Malay and Urdu words voiced with <a href="https://github.com/resemble-ai/chatterbox">Chatterbox Multilingual</a> by Resemble AI (MIT); Urdu is read by its Hindi voice. Fonts: Grandstander, Andika, Noto Kufi Arabic and Noto Nastaliq Urdu (SIL Open Font License).</div>`;
  $('gSound').onclick = () => { setSound(!store.sound); grownPanel(); };
  $('gLangs').onclick = () => { store.langs = !store.langs; save(); grownPanel(); };
  $('gWordVoice').onclick = () => { store.deviceWords = !store.deviceWords; save(); grownPanel(); toast(store.deviceWords ? 'Words use the device voice' : 'Words use the recorded voice'); };
  $('gUnlock').onclick = () => { store.unlockAll = !store.unlockAll; save(); grownPanel(); };
  $('gReset').onclick = () => ask('Reset all progress, stickers and saved paints?', () => {
    Object.assign(store, { done: {}, book: {}, mine: [], solved: 0, unlockAll: false });
    stickerSet = {}; try { localStorage.removeItem(SKEY); } catch (e) { /* ignore */ }
    save(); showStars(); toast('Progress reset'); grownPanel();
  });
}

function setSound(on) {
  store.sound = on; save();
  $('snd').setAttribute('aria-pressed', on);
  if (!on) { Sound.hush(); Sound.swish(0); }
  if ($('gSound')) $('gSound').textContent = on ? 'Turn sound off' : 'Turn sound on';
}
$('snd').onclick = () => setSound(!store.sound);

// ---------- routing: #home, #learn, #lesson-red, #lab, ... ----------
const parents = { lesson: 'learn' };
function route() {
  const h = location.hash.slice(1) || 'home';
  const [name, ...rest] = h.split('-');
  const screen = name === 'lesson' ? 'lesson' : h;
  const el = $('s-' + screen);
  if (!el) { location.hash = 'home'; return; }
  stopCurrent();
  document.querySelectorAll('.dialog, .view').forEach((d) => d.remove());
  document.querySelectorAll('.scr').forEach((s) => {
    s.hidden = s !== el;
    if (s !== el && s.id !== 's-home') s.firstElementChild.innerHTML = '';
  });
  $('back').hidden = screen === 'home';
  $('main').scrollTop = 0;
  if (screen !== 'lesson') setTitle(titles[screen]);
  ({ home, learn, lab, studio, book, stickers, gallery: galleryScreen, words, 'grown-ups': grownUps }[screen] || (() => lesson(rest.join('-'))))();
}
$('back').onclick = () => {
  const h = location.hash.slice(1), name = h.split('-')[0];
  location.hash = name === 'lesson' ? parents.lesson : 'home';
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) location.hash = b.dataset.go; });
addEventListener('hashchange', route);
$('snd').setAttribute('aria-pressed', store.sound);
showStars();
route();
}
