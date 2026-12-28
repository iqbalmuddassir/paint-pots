// Paint engine: pigment mixing (Kubelka-Munk through spectral.js), a palette to stir, and paper to paint on.
const Paint = (() => {
  const KEYS = ['red', 'yellow', 'blue', 'white', 'black'];
  const NP = KEYS.length;
  const base = KEYS.map((k) => {
    const c = new spectral.Color(DATA.pigments[k].hex);
    c.tintingStrength = DATA.pigments[k].strength;
    return c;
  });
  const hexRgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

  // pigment amounts {red: 2, ...} -> array of 5
  const arr = (o) => KEYS.map((k) => o[k] || 0);
  const potArr = (pot) => arr(DATA.pots[pot]);
  function scoopsArr(scoops) {
    const a = new Array(NP).fill(0);
    for (const [pot, n] of Object.entries(scoops)) {
      const p = DATA.pots[pot] ? potArr(pot) : arr({ [pot]: 1 });
      for (let k = 0; k < NP; k++) a[k] += p[k] * n;
    }
    return a;
  }

  function exact(a) {
    const parts = [];
    a.forEach((v, k) => { if (v > 1e-9) parts.push([base[k], v]); });
    if (!parts.length) return new spectral.Color('#ffffff');
    return parts.length === 1 ? parts[0][0] : spectral.mix(...parts);
  }
  const hexOf = (a) => exact(a).toString();

  // fast per-pixel color: quantized composition -> rgb, cached
  const Q = 48;
  const cache = new Map();
  function rgb(v0, v1, v2, v3, v4) {
    const t = v0 + v1 + v2 + v3 + v4;
    const q0 = Math.round((v0 / t) * Q), q1 = Math.round((v1 / t) * Q), q2 = Math.round((v2 / t) * Q), q3 = Math.round((v3 / t) * Q), q4 = Math.round((v4 / t) * Q);
    const key = (((q0 * 49 + q1) * 49 + q2) * 49 + q3) * 49 + q4;
    let c = cache.get(key);
    if (c === undefined) {
      c = hexRgb(hexOf([q0, q1, q2, q3, q4]));
      cache.set(key, c);
    }
    return c;
  }

  // names for colors, nearest match in OKLab
  let named = null;
  function names() {
    if (named) return named;
    named = [];
    const add = (name, a) => named.push({ name, a, lab: exact(a).OKLab, hex: hexOf(a) });
    for (const k of Object.keys(DATA.pots)) add(DATA.names[k], potArr(k));
    for (const [pair, name] of Object.entries(DATA.pairNames)) {
      const [x, y] = pair.split('-');
      add(name, scoopsArr({ [x]: 1, [y]: 1 }));
    }
    for (const [, items] of DATA.book) for (const [name, r] of items) add(name, arr(r));
    return named;
  }
  const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  function nameOf(a) {
    const lab = exact(a).OKLab;
    let best = null;
    for (const n of names()) {
      const d = dist(lab, n.lab);
      if (!best || d < best.d) best = { name: n.name, d };
    }
    return best;
  }
  const closeTo = (a, b, tol = 0.03) => dist(exact(a).OKLab, exact(b).OKLab) < tol;

  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

  // -------- the palette: blobs of paint you stir with a brush --------
  class Palette {
    constructor(canvas, W = 210, H = 140) {
      this.cv = canvas;
      canvas.width = W;
      canvas.height = H;
      this.ctx = canvas.getContext('2d');
      this.img = this.ctx.createImageData(W, H);
      Object.assign(this, { W, H, N: W * H });
      const f = () => new Float32Array(this.N);
      this.F = KEYS.map(f);
      this.G = KEYS.map(f);
      this.VX = f(); this.VY = f(); this.T1 = f(); this.T2 = f();
      this.MK = new Uint8Array(this.N);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const dx = (x + 0.5 - W / 2) / (W * 0.405), dy = (y + 0.5 - H / 2) / (H * 0.405);
        this.MK[y * W + x] = dx * dx + dy * dy < 1 ? 1 : 0;
      }
      this.S = new Float64Array(NP);
      this.tB = null;
      this.blobs = 0;
      this.stirred = 0;
      this.left = 0;
      this.bx = 0; this.by = 0; this.bd = 0;
    }
    clear() {
      for (let k = 0; k < NP; k++) this.F[k].fill(0);
      this.VX.fill(0); this.VY.fill(0); this.S.fill(0);
      this.blobs = 0; this.stirred = 0; this.tB = null;
    }
    empty() { return this.S.every((v) => v === 0); }
    total() { return Array.from(this.S); }
    // add one scoop (size 1) or a dot (size 0.25) of a pigment mix
    add(a, size = 1) {
      const { W, H } = this;
      const n = this.blobs++;
      let cx, cy;
      if (n === 0) { cx = W * 0.37; cy = H * 0.5; }
      else if (n === 1) { cx = W * 0.63; cy = H * 0.5; }
      else {
        const ang = n * 2.39996, r = W * Math.min(0.2, 0.05 + 0.03 * Math.sqrt(n));
        cx = W / 2 + r * Math.cos(ang); cy = H / 2 + r * 0.7 * Math.sin(ang);
      }
      const r = W * 0.125 * Math.sqrt(size), tot = a.reduce((s, v) => s + v, 0) || 1, seed = n * 1.7;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (!this.MK[i]) continue;
        const d = Math.hypot(x - cx, (y - cy) * 1.08) / r;
        if (d >= 1) continue;
        const h = Math.pow(1 - d * d, 0.55) * (1 + 0.16 * Math.sin(x * 0.62 + y * 0.21 + seed) + 0.07 * Math.sin(y * 1.25 - x * 0.37 + seed * 2));
        for (let k = 0; k < NP; k++) if (a[k]) { const v = (h * a[k]) / tot; this.F[k][i] += v; this.S[k] += v; }
      }
    }
    force(x, y, dx, dy) {
      const { W, H, VX, VY, MK } = this;
      const R = 13, s2 = 2 * 6.5 * 6.5;
      for (let yy = Math.max(1, Math.floor(y - R)); yy <= Math.min(H - 2, Math.ceil(y + R)); yy++)
        for (let xx = Math.max(1, Math.floor(x - R)); xx <= Math.min(W - 2, Math.ceil(x + R)); xx++) {
          const i = yy * W + xx;
          if (!MK[i]) continue;
          const d2 = (xx - x) ** 2 + (yy - y) ** 2;
          if (d2 > R * R) continue;
          const w = Math.exp(-d2 / s2) * 0.55;
          VX[i] += dx * w; VY[i] += dy * w;
          const m = Math.hypot(VX[i], VY[i]);
          if (m > 2.4) { VX[i] *= 2.4 / m; VY[i] *= 2.4 / m; }
        }
    }
    // the brush carries paint from one place to the next
    smear(x, y, mv) {
      const { W, H, F } = this;
      const R = 14, s2 = 2 * 7 * 7;
      const x0 = Math.max(1, Math.floor(x - R)), x1 = Math.min(W - 2, Math.ceil(x + R)), y0 = Math.max(1, Math.floor(y - R)), y1 = Math.min(H - 2, Math.ceil(y + R));
      const acc = new Float64Array(NP);
      let sw = 0;
      for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
        const i = yy * W + xx;
        let h = 0;
        for (let k = 0; k < NP; k++) h += F[k][i];
        if (h < 0.05) continue;
        const w = Math.exp(-((xx - x) ** 2 + (yy - y) ** 2) / s2);
        sw += w * h;
        for (let k = 0; k < NP; k++) acc[k] += w * F[k][i];
      }
      if (sw < 1e-3) return;
      if (!this.tB) this.tB = Array.from(acc, (v) => v / sw);
      else for (let k = 0; k < NP; k++) this.tB[k] += (acc[k] / sw - this.tB[k]) * 0.35;
      const g = Math.min(1, mv / 1.5) * 0.5;
      for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
        const i = yy * W + xx;
        let h = 0;
        for (let k = 0; k < NP; k++) h += F[k][i];
        if (h < 0.05) continue;
        const w = Math.exp(-((xx - x) ** 2 + (yy - y) ** 2) / s2) * g;
        for (let k = 0; k < NP; k++) { const f = F[k][i] / h; F[k][i] = h * (f + (this.tB[k] - f) * w); }
      }
    }
    // move the brush by (dx, dy) to (x, y) in palette cells
    brush(x, y, dx, dy) {
      this.force(x, y, dx, dy);
      const mv = Math.hypot(dx, dy);
      this.smear(x, y, mv);
      this.bx = x; this.by = y; this.bd = mv;
      this.stirred++;
    }
    samp(Fk, x, y) {
      const { W, H } = this;
      x = clamp(x, 0, W - 1.001); y = clamp(y, 0, H - 1.001);
      const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = y0 * W + x0;
      return (Fk[i] * (1 - fx) + Fk[i + 1] * fx) * (1 - fy) + (Fk[i + W] * (1 - fx) + Fk[i + W + 1] * fx) * fy;
    }
    step() {
      const { W, H, MK, F, G } = this;
      let { VX, VY, T1, T2 } = this;
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        if (!MK[i]) { T1[i] = T2[i] = 0; continue; }
        T1[i] = (VX[i] * 0.6 + (VX[i - 1] + VX[i + 1] + VX[i - W] + VX[i + W]) * 0.1) * 0.9;
        T2[i] = (VY[i] * 0.6 + (VY[i - 1] + VY[i + 1] + VY[i - W] + VY[i + W]) * 0.1) * 0.9;
      }
      [this.VX, this.T1] = [T1, VX];
      [this.VY, this.T2] = [T2, VY];
      VX = this.VX; VY = this.VY;
      let mv = 0;
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        if (!MK[i]) continue;
        const u = VX[i], v = VY[i], s = Math.abs(u) + Math.abs(v);
        if (s < 1e-3) { for (let k = 0; k < NP; k++) G[k][i] = F[k][i]; continue; }
        if (s > mv) mv = s;
        for (let k = 0; k < NP; k++) G[k][i] = this.S[k] ? this.samp(F[k], x - u, y - v) : 0;
      }
      const nb = new Float64Array(NP), a = new Float64Array(NP);
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        if (!MK[i]) continue;
        const s = Math.abs(VX[i]) + Math.abs(VY[i]);
        if (s < 1e-3) { for (let k = 0; k < NP; k++) F[k][i] = G[k][i]; continue; }
        const kb = Math.min(0.12, s * 0.05), kc = Math.min(0.7, s * 0.4);
        let h = 0, tot = 0;
        for (let k = 0; k < NP; k++) {
          const g = G[k];
          nb[k] = g[i - 1] + g[i + 1] + g[i - W] + g[i + W];
          a[k] = g[i] * (1 - kb) + (kb * nb[k]) / 4;
          h += a[k]; tot += nb[k] + g[i];
        }
        if (h < 1e-4 || tot < 1e-4) { for (let k = 0; k < NP; k++) F[k][i] = a[k]; continue; }
        for (let k = 0; k < NP; k++) {
          const f = a[k] / h, m = (nb[k] + G[k][i]) / tot;
          F[k][i] = h * (f + (m - f) * kc);
        }
      }
      for (let k = 0; k < NP; k++) {
        if (!this.S[k]) continue;
        let s = 0;
        const Fk = F[k];
        for (let i = 0; i < this.N; i++) s += Fk[i];
        if (s > 0) { const r = this.S[k] / s; for (let i = 0; i < this.N; i++) Fk[i] *= r; }
      }
      return mv;
    }
    // how evenly mixed: 0 = one color everywhere; this.left = share of spots still far from the mix
    unmixed() {
      const { F, N } = this;
      const tot = this.S.reduce((s, v) => s + v, 0);
      this.left = 0;
      if (!tot) return 0;
      const m = Array.from(this.S, (v) => v / tot);
      let n = 0, q = 0, far = 0;
      for (let i = 0; i < N; i++) {
        let h = 0;
        for (let k = 0; k < NP; k++) h += F[k][i];
        if (h < 0.3) continue;
        let tv = 0;
        for (let k = 0; k < NP; k++) tv += Math.abs(F[k][i] / h - m[k]);
        tv /= 2;
        n++; q += tv * tv;
        if (tv > 0.12) far++;
      }
      this.left = n ? far / n : 0;
      return n ? Math.sqrt(q / n) : 0;
    }
    render() {
      const { W, H, F } = this, px = this.img.data;
      const [F0, F1, F2, F3, F4] = F;
      const hh = (i) => F0[i] + F1[i] + F2[i] + F3[i] + F4[i];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x, o = i * 4, h = hh(i);
        if (h < 0.02 || x < 1 || y < 1 || x > W - 2 || y > H - 2) { px[o + 3] = 0; continue; }
        const c = rgb(F0[i], F1[i], F2[i], F3[i], F4[i]);
        const gx = hh(i + 1) - hh(i - 1), gy = hh(i + W) - hh(i - W);
        const d = (gx + gy * 1.2) * 0.8, sh = clamp(1 + d * 0.9, 0.72, 1.25), sp = d > 0.16 ? Math.min(150, (d - 0.16) * (d - 0.16) * 1400) : 0;
        px[o] = Math.min(255, c[0] * sh + sp); px[o + 1] = Math.min(255, c[1] * sh + sp); px[o + 2] = Math.min(255, c[2] * sh + sp);
        px[o + 3] = Math.min(255, (h / 0.16) * 255);
      }
      this.ctx.putImageData(this.img, 0, 0);
    }
  }

  // -------- paper: paint with a bristle brush --------
  class Paper {
    constructor(canvas, S = 420) {
      this.cv = canvas;
      canvas.width = canvas.height = S;
      this.ctx = canvas.getContext('2d');
      this.img = this.ctx.createImageData(S, S);
      this.S = S; this.N = S * S;
      const f = () => new Float32Array(this.N);
      this.F = KEYS.map(f);
      this.wet = f();
      this.prev = KEYS.map(f);
      this.undos = [];
      this.grain = new Float32Array(this.N);
      let seed = 7;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const coarse = new Float32Array(this.N);
      for (let i = 0; i < this.N; i++) coarse[i] = rnd();
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const i = y * S + x, j = Math.min(S - 1, y + 1) * S + Math.min(S - 1, x + 1);
        this.grain[i] = 0.965 + 0.035 * (coarse[i] + coarse[j]) + 0.012 * Math.sin(x * 0.9) * Math.sin(y * 1.1);
      }
      this.paperRgb = new Uint8ClampedArray(this.N * 3);
      this.setPaper(null);
      this.mask = null; this.bands = null;
      this.brushComp = [1, 0, 0, 0, 0];
      this.load = 0; this.radius = 16;
      this.bristle = new Float32Array(48);
      this.down = false; this.last = null;
      this.box = null; this.dirty = null; this.wetBox = null;
      this.onEmpty = null;
    }
    setPaper(colors) {
      const top = hexRgb(colors ? colors[0] : '#fbfaf7'), bot = hexRgb(colors ? colors[1] || colors[0] : '#fbfaf7');
      const { S } = this;
      for (let y = 0; y < S; y++) {
        const t = clamp((y / S - 0.55) / 0.12, 0, 1);
        for (let x = 0; x < S; x++) {
          const i = y * S + x, g = this.grain[i];
          for (let c = 0; c < 3; c++) this.paperRgb[i * 3 + c] = (top[c] + (bot[c] - top[c]) * t) * g;
        }
      }
    }
    setMask(mask, bands) { this.mask = mask; this.bands = bands; }
    clearAll() {
      for (let k = 0; k < NP; k++) { this.F[k].fill(0); this.prev[k].fill(0); }
      this.wet.fill(0);
      this.undos = []; this.wetBox = null;
      this.render(true);
    }
    dip(a) {
      const t = a.reduce((s, v) => s + v, 0) || 1;
      this.brushComp = a.map((v) => v / t);
      this.load = 1;
      let v = 0.7;
      for (let k = 0; k < this.bristle.length; k++) {
        v = 0.6 * v + 0.4 * (0.45 + Math.random() * 0.55);
        this.bristle[k] = v;
      }
    }
    start(x, y) { this.down = true; this.last = [x, y]; this.dirAng = null; this.box = [x, y, x, y]; this.stamp(x, y, 1, 0); }
    move(x, y) {
      if (!this.down) return;
      const [lx, ly] = this.last, dx = x - lx, dy = y - ly, d = Math.hypot(dx, dy), stepLen = Math.max(1.5, this.radius * 0.3);
      if (d < stepLen) return;
      const n = Math.floor(d / stepLen);
      for (let s = 1; s <= n; s++) this.stamp(lx + (dx * s) / n, ly + (dy * s) / n, dx / d, dy / d);
      this.last = [x, y];
    }
    end() {
      if (!this.down) return;
      this.down = false;
      this.saveUndo();
    }
    stamp(x, y, ux, uy) {
      const { S, F, wet, mask, radius: r } = this;
      if (this.load <= 0) { if (this.onEmpty) this.onEmpty(); return; }
      const px = -uy, py = ux;
      const x0 = Math.max(1, Math.floor(x - r)), x1 = Math.min(S - 2, Math.ceil(x + r)), y0 = Math.max(1, Math.floor(y - r)), y1 = Math.min(S - 2, Math.ceil(y + r));
      const lf = clamp(this.load * 4, 0, 1), bc = this.brushComp;
      // wet paint under the brush mixes into the brush
      let sw = 0;
      const acc = new Float64Array(NP);
      for (let yy = y0; yy <= y1; yy += 2) for (let xx = x0; xx <= x1; xx += 2) {
        const i = yy * S + xx, w = wet[i];
        if (w < 0.25) continue;
        let h = 0;
        for (let k = 0; k < NP; k++) h += F[k][i];
        if (h < 0.05) continue;
        sw += w * h;
        for (let k = 0; k < NP; k++) acc[k] += w * F[k][i];
      }
      if (sw > 0) {
        let t = 0;
        for (let k = 0; k < NP; k++) t += acc[k];
        const pick = Math.min(0.25, sw / 2500);
        for (let k = 0; k < NP; k++) bc[k] += (acc[k] / t - bc[k]) * pick;
      }
      let used = 0;
      for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
        const i = yy * S + xx;
        if (mask && !mask[i]) continue;
        const ox = xx - x, oy = yy - y, d = Math.hypot(ox, oy) / r;
        if (d >= 1) continue;
        const s = clamp((ox * px + oy * py) / r, -1, 0.999);
        const b = this.bristle[Math.floor(((s + 1) / 2) * this.bristle.length)];
        let dep = 0.2 * (1 - d ** 4) * b;
        if (lf < 1) dep = b > 1 - lf ? dep * lf : 0;
        if (dep <= 0) continue;
        let h = 0;
        for (let k = 0; k < NP; k++) h += F[k][i];
        if (h > 0.02) {
          if (wet[i] < 0.25) {
            const cover = Math.min(0.5, dep * 2);
            for (let k = 0; k < NP; k++) F[k][i] *= 1 - cover;
          } else {
            const g = 0.25 * wet[i] * (1 - d);
            for (let k = 0; k < NP; k++) { const f = F[k][i] / h; F[k][i] = h * (f + (bc[k] - f) * g); }
          }
        }
        h = 0;
        for (let k = 0; k < NP; k++) { F[k][i] += dep * bc[k]; h += F[k][i]; }
        if (h > 2.2) for (let k = 0; k < NP; k++) F[k][i] *= 2.2 / h;
        wet[i] = 1;
        used += dep;
      }
      this.load -= used / 26000;
      if (this.load <= 0) { this.load = 0; if (this.onEmpty) this.onEmpty(); }
      this.grow('box', x0, y0, x1, y1);
      this.grow('dirty', x0 - 1, y0 - 1, x1 + 1, y1 + 1);
      this.grow('wetBox', x0, y0, x1, y1);
    }
    grow(name, x0, y0, x1, y1) {
      const b = this[name];
      this[name] = b ? [Math.min(b[0], x0), Math.min(b[1], y0), Math.max(b[2], x1), Math.max(b[3], y1)] : [x0, y0, x1, y1];
    }
    // dry a little; returns true while anything is still wet
    dry(amount = 0.035) {
      const b = this.wetBox;
      if (!b) return false;
      const { S, wet } = this;
      let any = false;
      for (let y = b[1]; y <= b[3]; y++) for (let x = b[0]; x <= b[2]; x++) {
        const i = y * S + x;
        if (wet[i] > 0) { wet[i] = Math.max(0, wet[i] - amount); any = true; }
      }
      this.grow('dirty', b[0] - 1, b[1] - 1, b[2] + 1, b[3] + 1);
      if (!any) this.wetBox = null;
      return any;
    }
    render(full) {
      const { S, F, wet, paperRgb } = this, px = this.img.data;
      const b = full || !this.dirty ? [0, 0, S - 1, S - 1] : this.dirty.map((v) => clamp(v, 0, S - 1));
      if (!full && !this.dirty) return;
      this.dirty = null;
      const [F0, F1, F2, F3, F4] = F;
      const hh = (i) => F0[i] + F1[i] + F2[i] + F3[i] + F4[i];
      for (let y = b[1]; y <= b[3]; y++) for (let x = b[0]; x <= b[2]; x++) {
        const i = y * S + x, o = i * 4, h = hh(i), p = i * 3;
        let r = paperRgb[p], g = paperRgb[p + 1], bl = paperRgb[p + 2];
        if (h > 0.003) {
          const c = rgb(F0[i], F1[i], F2[i], F3[i], F4[i]);
          const a = 1 - Math.exp(-4.4 * h), gr = this.grain[i];
          let d = 0;
          if (x > 0 && y > 0 && x < S - 1 && y < S - 1) d = ((hh(i + 1) - hh(i - 1)) + (hh(i + S) - hh(i - S)) * 1.2) * 1.4;
          const sh = clamp(1 + d * 0.8, 0.78, 1.2) * (0.97 + 0.03 * gr);
          const sp = wet[i] > 0 && d > 0.05 ? Math.min(110, wet[i] * (d - 0.05) * (d - 0.05) * 2600) : 0;
          r = r * (1 - a) + (c[0] * sh + sp) * a;
          g = g * (1 - a) + (c[1] * sh + sp) * a;
          bl = bl * (1 - a) + (c[2] * sh + sp) * a;
        }
        px[o] = r; px[o + 1] = g; px[o + 2] = bl; px[o + 3] = 255;
      }
      this.ctx.putImageData(this.img, 0, 0, b[0], b[1], b[2] - b[0] + 1, b[3] - b[1] + 1);
    }
    // share of the mask (or of one band) that has paint
    coverage(band) {
      const { F, N, mask, bands } = this;
      let n = 0, c = 0;
      for (let i = 0; i < N; i++) {
        if (band ? bands[i] !== band : mask ? !mask[i] : false) continue;
        n++;
        if (F[0][i] + F[1][i] + F[2][i] + F[3][i] + F[4][i] > 0.12) c++;
      }
      return n ? c / n : 0;
    }
    saveUndo() {
      const b = this.box;
      if (!b) return;
      const { S } = this;
      const [x0, y0, x1, y1] = b, w = x1 - x0 + 1, hgt = y1 - y0 + 1;
      const take = (src) => { const out = new Float32Array(w * hgt); for (let y = 0; y < hgt; y++) out.set(src.subarray((y0 + y) * S + x0, (y0 + y) * S + x1 + 1), y * w); return out; };
      this.undos.push({ b, data: this.prev.map(take) });
      if (this.undos.length > 20) this.undos.shift();
      for (let y = y0; y <= y1; y++) {
        const s = y * S + x0, e = y * S + x1 + 1;
        for (let k = 0; k < NP; k++) this.prev[k].set(this.F[k].subarray(s, e), s);
      }
      this.box = null;
    }
    undo() {
      const u = this.undos.pop();
      if (!u) return false;
      const { S } = this;
      const [x0, y0, x1, y1] = u.b, w = x1 - x0 + 1;
      for (let y = y0; y <= y1; y++) {
        const s = (y - y0) * w;
        for (let k = 0; k < NP; k++) {
          const row = u.data[k].subarray(s, s + w);
          this.F[k].set(row, y * S + x0);
          this.prev[k].set(row, y * S + x0);
        }
        this.wet.fill(0, y * S + x0, y * S + x1 + 1);
      }
      this.grow('dirty', x0 - 1, y0 - 1, x1 + 1, y1 + 1);
      this.render();
      return true;
    }
    // everything on the page (for "clear"), as one undo step
    wipe() {
      this.box = [0, 0, this.S - 1, this.S - 1];
      for (let k = 0; k < NP; k++) this.F[k].fill(0);
      this.wet.fill(0);
      this.saveUndo();
      this.render(true);
    }
  }

  return { KEYS, arr, potArr, scoopsArr, hexOf, exact, rgb, nameOf, names, closeTo, Palette, Paper };
})();
