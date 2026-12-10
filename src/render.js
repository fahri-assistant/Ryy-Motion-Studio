// Satu fungsi renderFrame() dipakai oleh pratinjau DAN ekspor → hasil konsisten.
import { state, BASE, clamp, getMedia, evalProps, beatPulse } from './core.js';

// ---------- Pool elemen video (satu per klip) ----------
const pool = new Map();
const holder = document.createElement('div');
holder.setAttribute('aria-hidden', 'true');
holder.style.cssText = 'position:fixed;left:-9999px;top:0;width:2px;height:2px;overflow:hidden;opacity:0;pointer-events:none';
document.body.append(holder);
let onFrameReady = () => {};
export const setFrameReadyHandler = (fn) => { onFrameReady = fn; };

export const srcTime = (c, t) => (c.in || 0) + (t - c.start) * (c.speed || 1);
export function videoFor(c, create = true) {
  const m = getMedia(c.mediaId);
  let e = pool.get(c.id);
  if (e && (!m || e.url !== m.url)) { dropVideo(c.id); e = null; }
  if (!e && create && m && !m.missing && m.type === 'video') {
    const el = document.createElement('video');
    el.muted = true; el.playsInline = true; el.preload = 'auto'; el.src = m.url;
    el.addEventListener('seeked', () => onFrameReady());
    el.addEventListener('loadeddata', () => onFrameReady());
    holder.append(el); e = { el, url: m.url }; pool.set(c.id, e);
  }
  return e ? e.el : null;
}
export function dropVideo(id) {
  const e = pool.get(id); if (!e) return;
  try { e.el.pause(); e.el.removeAttribute('src'); e.el.load(); } catch {}
  e.el.remove(); pool.delete(id);
}
export function pruneVideos(keep) { for (const id of [...pool.keys()]) if (!keep.has(id)) dropVideo(id); }
export function clearVideos() { for (const id of [...pool.keys()]) dropVideo(id); }
export function pausedVideos() { pool.forEach((e) => { try { e.el.pause(); } catch {} }); }
export function seekVideo(el, target) {
  if (!Number.isFinite(target)) return;
  const d = el.duration; if (Number.isFinite(d)) target = clamp(target, 0, Math.max(0, d - 0.02)); else target = Math.max(0, target);
  if (Math.abs(el.currentTime - target) > 0.02) { try { el.currentTime = target; } catch {} }
}

// ---------- Kanvas sementara ----------
const tmps = {};
function tmp(name, W, H) {
  let o = tmps[name];
  if (!o) { const c = document.createElement('canvas'); o = tmps[name] = { c, x: c.getContext('2d') }; }
  if (o.c.width !== W || o.c.height !== H) { o.c.width = W; o.c.height = H; }
  return o;
}

export function filterCss(look, p, k = 1) {
  const l = look || state.global;
  const base = `brightness(${l.brightness}%) contrast(${l.contrast}%) saturate(${l.saturation}%)`;
  const a = p ? p.famt / 100 : 1, mix = (v) => 1 + (v - 1) * a;
  const preset = { mono: ` grayscale(${a})`, warm: ` sepia(${0.35 * a}) saturate(${mix(1.2)})`, cool: ` hue-rotate(${18 * a}deg) saturate(${mix(0.9)})`, faded: ` contrast(${mix(0.82)}) brightness(${mix(1.08)}) saturate(${mix(0.75)})`, vivid: ` saturate(${mix(1.45)}) contrast(${mix(1.08)})`, noir: ` grayscale(${a}) contrast(${mix(1.35)})`, dreamy: ` saturate(${mix(1.25)}) brightness(${mix(1.08)})` }[l.filter] || '';
  return base + preset + (p ? ` brightness(${p.br}%) contrast(${p.ct}%) saturate(${p.st}%) hue-rotate(${p.hue}deg) sepia(${p.sepia}%) grayscale(${p.gray}%) blur(${p.blur * k}px)` : '');
}

const sm = (q) => { q = clamp(q, 0, 1); return q * q * (3 - 2 * q); };
function fadeFactor(c, local) {
  const remain = c.duration - local; let f = 1;
  if (c.fadeIn > 0) f = Math.min(f, clamp(local / c.fadeIn, 0, 1));
  if (c.fadeOut > 0) f = Math.min(f, clamp(remain / c.fadeOut, 0, 1));
  return f;
}
// Keadaan transisi masuk/keluar sebuah klip visual.
function transitionState(c, local) {
  const s = { alpha: 1, dx: 0, dy: 0, scale: 1, wipe: 1, dark: 0 };
  const apply = (tr, p, sign) => {
    if (!tr || tr.type === 'none' || p >= 1) return;
    p = sm(p); const inv = 1 - p;
    switch (tr.type) {
      case 'fade': s.alpha *= p; break;
      case 'black': s.alpha *= p; s.dark = Math.max(s.dark, inv); break;
      case 'zoom': s.alpha *= p; s.scale *= 0.55 + 0.45 * p; break;
      case 'slide-left': s.dx += -inv * sign; break;
      case 'slide-right': s.dx += inv * sign; break;
      case 'slide-up': s.dy += -inv * sign; break;
      case 'slide-down': s.dy += inv * sign; break;
      case 'wipe': s.wipe = Math.min(s.wipe, p); break;
    }
  };
  if (c.transIn && c.transIn.type !== 'none') apply(c.transIn, local / Math.max(0.05, c.transIn.dur), 1);
  if (c.transOut && c.transOut.type !== 'none') apply(c.transOut, (c.duration - local) / Math.max(0.05, c.transOut.dur), 1);
  return s;
}

// ---------- Efek piksel ----------
const rndSeed = (n, seed) => { const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return x - Math.floor(x); };
export function applyEffect(ctx, W, H, kind, power, t) {
  if (!kind || kind === 'none') return;
  const s = tmp('fxsrc', W, H); s.x.setTransform(1, 0, 0, 1, 0, 0); s.x.globalCompositeOperation = 'source-over'; s.x.filter = 'none'; s.x.globalAlpha = 1;
  s.x.clearRect(0, 0, W, H); s.x.drawImage(ctx.canvas, 0, 0, W, H);
  const pulse = beatPulse(t);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none';
  const tint = (color, a) => { ctx.save(); ctx.globalCompositeOperation = 'source-atop'; ctx.globalAlpha = clamp(a, 0, 1); ctx.fillStyle = color; ctx.fillRect(0, 0, W, H); ctx.restore(); };
  const drawZoom = (z, rot = 0, ox = 0, oy = 0) => { ctx.clearRect(0, 0, W, H); ctx.save(); ctx.translate(W / 2 + ox, H / 2 + oy); ctx.rotate(rot); ctx.scale(z, z); ctx.drawImage(s.c, -W / 2, -H / 2); ctx.restore(); };
  switch (kind) {
    case 'jedag': drawZoom(1 + 0.07 * pulse * power, Math.sin(t * 40) * 0.012 * pulse * power); tint(`hsl(${(t * 300) % 360} 90% 55%)`, (0.08 + 0.35 * pulse) * power); break;
    case 'flash': ctx.drawImage(s.c, 0, 0); tint('#fff', pulse * 0.85 * power); break;
    case 'zoom': drawZoom(1 + 0.12 * power * (0.5 + 0.5 * pulse)); break;
    case 'shake': { const amp = Math.min(W, H) * (0.006 + 0.03 * pulse) * power; drawZoom(1.05, Math.sin(t * 31) * 0.006 * power, Math.sin(t * 47) * amp, Math.cos(t * 53) * amp); break; }
    case 'glitch': {
      const a = tmp('fxr', W, H), b = tmp('fxc', W, H);
      [[a, '#ff0000'], [b, '#00ffff']].forEach(([o, col]) => {
        o.x.globalCompositeOperation = 'source-over'; o.x.clearRect(0, 0, W, H); o.x.drawImage(s.c, 0, 0);
        o.x.globalCompositeOperation = 'multiply'; o.x.fillStyle = col; o.x.fillRect(0, 0, W, H);
        o.x.globalCompositeOperation = 'destination-in'; o.x.drawImage(s.c, 0, 0);
      });
      const shift = W * (0.004 + 0.02 * pulse) * power;
      ctx.clearRect(0, 0, W, H); ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(a.c, -shift, 0); ctx.drawImage(b.c, shift, 0);
      ctx.globalCompositeOperation = 'source-over';
      const seed = Math.floor(t * 14);
      for (let i = 0; i < 4; i++) { const y = rndSeed(i, seed) * H, h = H * (0.02 + 0.05 * rndSeed(i + 9, seed)), dx = (rndSeed(i + 17, seed) - 0.5) * W * 0.1 * power * (0.4 + pulse); ctx.drawImage(s.c, 0, y, W, h, dx, y, W, h); }
      break;
    }
    case 'vintage': {
      ctx.clearRect(0, 0, W, H); ctx.filter = `sepia(${0.6 * power}) contrast(${1 - 0.1 * power}) saturate(${1 - 0.15 * power}) brightness(1.03)`; ctx.drawImage(s.c, 0, 0); ctx.filter = 'none';
      ctx.save(); ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = `rgba(0,0,0,${0.12 * power})`; const step = Math.max(3, Math.round(H / 180)); for (let y = 0; y < H; y += step * 2) ctx.fillRect(0, y, W, step);
      ctx.fillStyle = `rgba(255,240,200,${0.05 * power * rndSeed(Math.floor(t * 24), 3)})`; ctx.fillRect(0, 0, W, H);
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${0.45 * power})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.restore(); break;
    }
    case 'cinematic': {
      ctx.clearRect(0, 0, W, H); ctx.filter = `contrast(${1 + 0.12 * power}) saturate(${1 + 0.12 * power})`; ctx.drawImage(s.c, 0, 0); ctx.filter = 'none';
      ctx.save(); ctx.globalCompositeOperation = 'source-atop';
      const glow = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.65); glow.addColorStop(0, `rgba(255,210,150,${0.16 * power})`); glow.addColorStop(1, 'rgba(255,210,150,0)'); ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#000'; const bar = H * 0.09 * power; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);
      ctx.restore(); break;
    }
  }
  ctx.restore();
}

// ---------- Gerak otomatis & transformasi (semua jenis klip visual) ----------
function xform(ctx, p, local, W, H) {
  const w = local * p.wspd * Math.PI * 2;
  if (p.wig) ctx.translate(Math.sin(w * 1.3) * p.wig / 100 * W, Math.cos(w * 1.7) * p.wig / 100 * H);
  ctx.rotate((Math.sin(w) * p.swing + p.spin * local) * Math.PI / 180);
  const z = 1 + Math.abs(Math.sin(w / 2)) * p.pulse / 100;
  ctx.transform(1, Math.tan(p.sky * Math.PI / 180), Math.tan(p.skx * Math.PI / 180), 1, 0, 0);
  ctx.scale(z * p.sx / 100, z * p.sy / 100);
}
// Chroma key, piksel, tint, vinyet, sudut bulat, dan bingkai diproses di kanvas klip.
function prep(src, rx, ry, rw, rh, c, p) {
  if (!(p.keyTol || p.pix || p.tint || p.vig || p.radius || p.border)) return null;
  const s = Math.min(1, 1280 / Math.max(rw, rh)), w = Math.max(2, Math.round(rw * s)), h = Math.max(2, Math.round(rh * s));
  const o = tmp('prep', w, h), x = o.x;
  x.clearRect(0, 0, w, h); x.save();
  x.beginPath(); x.roundRect(0, 0, w, h, Math.min(w, h) * p.radius / 200); x.clip();
  if (p.pix) {
    const n = 1 + p.pix / 2, q = tmp('pix', Math.max(2, Math.round(w / n)), Math.max(2, Math.round(h / n)));
    q.x.clearRect(0, 0, q.c.width, q.c.height); q.x.drawImage(src, rx, ry, rw, rh, 0, 0, q.c.width, q.c.height);
    x.imageSmoothingEnabled = false; x.drawImage(q.c, 0, 0, w, h); x.imageSmoothingEnabled = true;
  } else x.drawImage(src, rx, ry, rw, rh, 0, 0, w, h);
  if (p.keyTol) {
    const img = x.getImageData(0, 0, w, h), d = img.data, n = parseInt((c.keyColor || '#00ff00').slice(1), 16), tol = p.keyTol * 3;
    for (let i = 0; i < d.length; i += 4) if (Math.hypot(d[i] - (n >> 16), d[i + 1] - ((n >> 8) & 255), d[i + 2] - (n & 255)) < tol) d[i + 3] = 0;
    x.putImageData(img, 0, 0);
  }
  x.globalCompositeOperation = 'source-atop';
  if (p.tint) { x.globalAlpha = p.tint / 100; x.fillStyle = c.tintColor || '#8b5cf6'; x.fillRect(0, 0, w, h); x.globalAlpha = 1; }
  if (p.vig) { const g = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.hypot(w, h) / 2); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${p.vig / 100})`); x.fillStyle = g; x.fillRect(0, 0, w, h); }
  x.globalCompositeOperation = 'source-over';
  if (p.border) { x.lineWidth = p.border * 2 * s; x.strokeStyle = c.borderColor || '#ffffff'; x.beginPath(); x.roundRect(0, 0, w, h, Math.min(w, h) * p.radius / 200); x.stroke(); }
  x.restore(); return o.c;
}

// ---------- Menggambar klip ----------
export let selBox = null; // kotak klip terpilih (hanya pratinjau)
export const view = { crop: false };
// Titik pegangan dalam piksel kanvas.
export function handlePoints() {
  if (!selBox) return [];
  const { m, x0, y0, w, h } = selBox, P = (n, x, y) => { const q = m.transformPoint({ x, y }); return { n, x: q.x, y: q.y }; };
  const list = [P('tl', x0, y0), P('tr', x0 + w, y0), P('br', x0 + w, y0 + h), P('bl', x0, y0 + h)];
  if (view.crop) list.push(P('cropT', x0 + w / 2, y0), P('cropR', x0 + w, y0 + h / 2), P('cropB', x0 + w / 2, y0 + h), P('cropL', x0, y0 + h / 2));
  else { const a = P('', x0 + w / 2, y0), b = P('', x0 + w / 2, y0 + h / 2), d = Math.hypot(a.x - b.x, a.y - b.y) || 1; list.push({ n: 'rot', x: a.x + (a.x - b.x) / d * 44, y: a.y + (a.y - b.y) / d * 44 }); }
  return list;
}
function drawHandles(ctx, k) {
  const pts = handlePoints(); if (!pts.length) return;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.filter = 'none'; ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = view.crop ? '#fbbf24' : '#9b82ff'; ctx.lineWidth = 3 * k;
  ctx.beginPath(); pts.slice(0, 4).forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p.x, p.y)); ctx.closePath(); ctx.stroke();
  for (const p of pts) { ctx.beginPath(); ctx.arc(p.x, p.y, 11 * k, 0, 7); ctx.fillStyle = p.n === 'rot' ? '#5eead4' : '#fff'; ctx.fill(); ctx.stroke(); }
  ctx.restore();
}
function placeholder(ctx, W, H, text) {
  ctx.save(); ctx.fillStyle = 'rgba(120,40,60,.55)'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `${Math.round(H * 0.05)}px system-ui`; ctx.fillText(text, W / 2, H / 2); ctx.restore();
}
function drawVisualInto(ctx, W, H, k, c, t, opts) {
  const m = getMedia(c.mediaId);
  if (!m) return;
  if (m.missing) { placeholder(ctx, W, H, `Media hilang: ${m.name}`); return; }
  let src = null, sw = 0, sh = 0;
  if (m.type === 'image') { src = m.image; if (!src || !src.complete) return; sw = src.naturalWidth; sh = src.naturalHeight; }
  else {
    src = videoFor(c); if (!src) return;
    if (!state.playing && !state.exporting && !opts.noSeek) seekVideo(src, srcTime(c, t));
    sw = src.videoWidth; sh = src.videoHeight;
  }
  if (!sw || !sh) return;
  const local = t - c.start, p = evalProps(c, local), tr = transitionState(c, local);
  const sc = c.fit === 'cover' ? Math.max(W / sw, H / sh) : Math.min(W / sw, H / sh);
  const dw = c.fit === 'stretch' ? W : sw * sc, dh = c.fit === 'stretch' ? H : sh * sc;
  ctx.save();
  if (tr.wipe < 1) { ctx.beginPath(); ctx.rect(0, 0, W * tr.wipe, H); ctx.clip(); }
  if (tr.dark > 0) { ctx.save(); ctx.globalAlpha = tr.dark; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  ctx.translate(W * p.x / 100 + tr.dx * W, H * p.y / 100 + tr.dy * H);
  ctx.rotate(p.rotation * Math.PI / 180);
  xform(ctx, p, local, W, H);
  ctx.scale((c.flipX ? -1 : 1) * (p.scale / 100) * tr.scale, (c.flipY ? -1 : 1) * (p.scale / 100) * tr.scale);
  ctx.globalAlpha = clamp(p.opacity / 100 * fadeFactor(c, local) * tr.alpha, 0, 1);
  ctx.filter = filterCss(c.look, p, k);
  ctx.globalCompositeOperation = c.blend || 'source-over';
  const L = p.cropL / 100, T = p.cropT / 100, cw = Math.max(0.02, 1 - L - p.cropR / 100), ch = Math.max(0.02, 1 - T - p.cropB / 100);
  const x0 = -dw / 2 + dw * L, y0 = -dh / 2 + dh * T;
  if (p.invert) ctx.filter += ` invert(${p.invert}%)`;
  if (p.shadow || p.sdist) { ctx.shadowColor = c.shadowColor || '#000000'; ctx.shadowBlur = p.shadow * k; ctx.shadowOffsetX = ctx.shadowOffsetY = p.sdist * k; }
  try {
    const made = prep(src, sw * L, sh * T, sw * cw, sh * ch, c, p);
    if (made) ctx.drawImage(made, x0, y0, dw * cw, dh * ch); else ctx.drawImage(src, sw * L, sh * T, sw * cw, sh * ch, x0, y0, dw * cw, dh * ch);
  } catch {}
  ctx.filter = 'none';
  if (opts.live && state.sel.clipId === c.id) selBox = { id: c.id, m: ctx.getTransform(), x0, y0, w: dw * cw, h: dh * ch, dw, dh };
  ctx.restore();
}
function drawVisual(ctx, W, H, k, c, t, opts) {
  if (c.effect && c.effect.kind && c.effect.kind !== 'none') {
    const l = tmp('layer', W, H); l.x.setTransform(1, 0, 0, 1, 0, 0); l.x.globalAlpha = 1; l.x.clearRect(0, 0, W, H);
    drawVisualInto(l.x, W, H, k, c, t, opts);
    applyEffect(l.x, W, H, c.effect.kind, evalProps(c, t - c.start).fx / 100, t);
    ctx.drawImage(l.c, 0, 0);
  } else drawVisualInto(ctx, W, H, k, c, t, opts);
}
function wrapLines(ctx, text, max) {
  const lines = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const w of para.split(' ')) { const test = line ? line + ' ' + w : w; if (ctx.measureText(test).width > max && line) { lines.push(line); line = w; } else line = test; }
    lines.push(line);
  }
  return lines;
}
function drawOverlay(ctx, W, H, k, c, t, opts) {
  const local = t - c.start, p = evalProps(c, local);
  let scale = p.scale / 100, dx = 0;
  const u = (d) => clamp(local / d, 0, 1);
  switch (c.animation) {
    case 'zoom': scale *= 0.7 + 0.3 * sm(u(0.45)); break;
    case 'pop': { const q = u(0.3); scale *= q < 1 ? 0.6 + 0.5 * Math.sin(q * Math.PI * 0.5) - 0.1 * q : 1; break; }
    case 'slide-left': dx = -(1 - sm(u(0.5))) * W * 0.3; break;
    case 'slide-right': dx = (1 - sm(u(0.5))) * W * 0.3; break;
    case 'bounce': { const q = u(0.9); scale *= 1 + Math.sin(q * Math.PI * 3) * (1 - q) * 0.15; break; }
  }
  ctx.save();
  ctx.globalAlpha = clamp(p.opacity / 100 * fadeFactor(c, local), 0, 1);
  ctx.translate(W * p.x / 100 + dx, H * p.y / 100); ctx.rotate(p.rotation * Math.PI / 180); xform(ctx, p, local, W, H); ctx.scale(scale * k, scale * k);
  ctx.globalCompositeOperation = c.blend || 'source-over';
  ctx.textBaseline = 'middle'; ctx.shadowColor = 'rgba(0,0,0,.65)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 3;
  let bw = 0, bh = 0;
  if (c.kind === 'text') {
    ctx.textAlign = c.align || 'center'; ctx.font = `800 ${c.size}px ${c.font || 'system-ui'}, system-ui, sans-serif`; ctx.lineJoin = 'round';
    const lines = wrapLines(ctx, c.text || '', (W / k) * 0.86), lh = c.size * 1.2, y0 = -((lines.length - 1) * lh) / 2;
    lines.forEach((ln, i) => {
      if (c.outlineWidth > 0) { ctx.lineWidth = c.outlineWidth * 2; ctx.strokeStyle = c.outline || '#17131f'; ctx.strokeText(ln, 0, y0 + i * lh); }
      ctx.fillStyle = c.color || '#fff'; ctx.fillText(ln, 0, y0 + i * lh); bw = Math.max(bw, ctx.measureText(ln).width);
    });
    bh = lines.length * lh;
  } else {
    ctx.textAlign = 'center'; ctx.font = `${c.size}px system-ui, "Apple Color Emoji", "Noto Color Emoji", sans-serif`; ctx.fillText(c.sticker || '✨', 0, 0); bw = c.size * 1.1; bh = c.size * 1.1;
  }
  if (opts.live && state.sel.clipId === c.id) { const off = c.kind === 'text' && c.align === 'left' ? bw / 2 : c.kind === 'text' && c.align === 'right' ? -bw / 2 : 0; selBox = { id: c.id, m: ctx.getTransform(), x0: -bw / 2 + off, y0: -bh / 2, w: bw, h: bh }; }
  ctx.restore();
}

// Render satu frame pada waktu t ke ctx berukuran WxH.
export function renderFrame(ctx, W, H, t, opts = {}) {
  const k = Math.max(W, H) / BASE;
  if (opts.live !== undefined) selBox = null;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.filter = 'none'; ctx.globalCompositeOperation = 'source-over'; ctx.shadowColor = 'transparent'; ctx.setLineDash([]);
  ctx.fillStyle = state.background || '#080a10'; ctx.fillRect(0, 0, W, H);
  const tr = state.tracks;
  const eps = 1e-6;
  for (let i = tr.length - 1; i >= 0; i--) {
    if (tr[i].kind !== 'visual' || !tr[i].visible) continue;
    for (const c of tr[i].clips) if (t >= c.start - eps && t < c.start + c.duration - eps) drawVisual(ctx, W, H, k, c, t, opts);
  }
  for (let i = tr.length - 1; i >= 0; i--) {
    if (tr[i].kind !== 'overlay' || !tr[i].visible) continue;
    for (const c of tr[i].clips) if (t >= c.start - eps && t < c.start + c.duration - eps) drawOverlay(ctx, W, H, k, c, t, opts);
  }
  for (let i = tr.length - 1; i >= 0; i--) {
    if (tr[i].kind !== 'fx' || !tr[i].visible) continue;
    for (const c of tr[i].clips) if (t >= c.start - eps && t < c.start + c.duration - eps) applyEffect(ctx, W, H, c.effect, evalProps(c, t - c.start).fx / 100, t);
  }
  if (opts.live) drawHandles(ctx, k);
}
