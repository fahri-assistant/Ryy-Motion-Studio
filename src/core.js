// Ryy Motion Studio — core: satu model project (track → klip), utilitas, keyframe, riwayat.
export const BASE = 1280; // sisi terpanjang kanvas pratinjau
export const EPS = 1e-4;
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function fmt(s) {
  if (!Number.isFinite(s)) s = 0;
  const m = Math.floor(s / 60), sec = (s % 60).toFixed(2).padStart(5, '0');
  return `${String(m).padStart(2, '0')}:${sec}`;
}
let toastTimer = 0;
export function toast(msg, ms = 2800) {
  const t = $('#toast'); if (!t) return;
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

// Hook UI yang diisi oleh main.js (menghindari impor melingkar).
export const ui = {
  requestRender() {}, renderTimeline() {}, refreshPanel() {}, updatePlayhead() {}, onCommit() {}, onRestore() {}, syncGeometry() {}, renderToolbar() {}, onSelect() {}, openTracks() {}
};

export const FILTERS = { none: 'Normal', vivid: 'Vivid', mono: 'Hitam Putih', warm: 'Hangat', cool: 'Dingin', faded: 'Pudar', noir: 'Noir', dreamy: 'Dreamy' };
export const EFFECTS = { none: 'Tanpa efek', jedag: 'Jedag-Jedug', flash: 'Flash Beat', glitch: 'RGB Glitch', shake: 'Shake', zoom: 'Pulse Zoom', vintage: 'VHS Vintage', cinematic: 'Cinematic Glow' };
export const TRANSITIONS = { none: 'Tanpa transisi', fade: 'Fade / Crossfade', black: 'Dari hitam', zoom: 'Zoom', 'slide-left': 'Geser dari kiri', 'slide-right': 'Geser dari kanan', 'slide-up': 'Geser dari atas', 'slide-down': 'Geser dari bawah', wipe: 'Wipe (tirai)' };
export const DEF = { x: 50, y: 50, scale: 100, rotation: 0, opacity: 100, cropL: 0, cropT: 0, cropR: 0, cropB: 0, br: 100, ct: 100, st: 100, hue: 0, blur: 0, sepia: 0, gray: 0, famt: 100, fx: 65, sx: 100, sy: 100, skx: 0, sky: 0, wig: 0, wspd: 4, swing: 0, spin: 0, pulse: 0, radius: 0, border: 0, shadow: 0, sdist: 0, invert: 0, tint: 0, vig: 0, pix: 0, keyTol: 0 };
export const KEY_PROPS = Object.keys(DEF);
const baseVal = (c, p) => c[p] ?? (p === 'fx' ? c.intensity ?? c.effect?.intensity : undefined) ?? DEF[p];
export const EASES = { linear: 'Linear', smooth: 'Halus', in: 'Mulai pelan', out: 'Akhir pelan', hold: 'Tahan (loncat)' };

export const state = {
  ratio: '16:9',
  background: '#080a10',
  media: [],            // {id,name,type:'video'|'image'|'audio',file,url,duration,width,height,image,missing}
  tracks: [],
  nextId: 1,
  sel: { clipId: null, keyIndex: null, trackId: null },
  playhead: 0,
  zoom: 54,             // piksel per detik
  playing: false,
  exporting: false,
  imageDuration: 3,
  showAllTracks: false,
  global: { filter: 'none', brightness: 100, contrast: 100, saturation: 100 },
  exportOpts: { res: 720, fps: 30, quality: 'high', format: 'auto' },
  dirty: false
};

export const uid = (p = 'c') => p + (state.nextId++);

export function defaultTracks() {
  return [
    { id: 'fx', name: 'Efek', kind: 'fx', visible: true, locked: false, muted: false, clips: [] },
    { id: 'txt', name: 'Teks & stiker', kind: 'overlay', visible: true, locked: false, muted: false, clips: [] },
    { id: 'v2', name: 'Video 2 (depan)', kind: 'visual', visible: true, locked: false, muted: false, clips: [] },
    { id: 'v1', name: 'Video 1 (utama)', kind: 'visual', visible: true, locked: false, muted: false, clips: [] },
    { id: 'a1', name: 'Audio 1', kind: 'audio', visible: true, locked: false, muted: false, clips: [] }
  ];
}
state.tracks = defaultTracks();

// Lane yang ditampilkan: track berisi klip, track utama, track yang baru dibuat/dipilih (atau semua jika diminta).
export function laneVisible(tr) {
  if (state.showAllTracks || tr.clips.length || tr.pinned || state.sel.trackId === tr.id) return true;
  const same = state.tracks.filter((t) => t.kind === tr.kind);
  if (tr.kind === 'visual') return tr === same[same.length - 1];
  if (tr.kind === 'audio') return tr === same[0];
  return false;
}
// Dialog pemberitahuan yang tidak hilang sendiri (untuk kesalahan penting).
export function showNotice(title, lines = []) {
  document.getElementById('notice')?.remove();
  const d = document.createElement('div'); d.id = 'notice'; d.className = 'notice';
  d.innerHTML = `<div class="notice-box" role="alertdialog" aria-modal="true"><b>${esc(title)}</b>${lines.map((l) => `<p>${esc(l)}</p>`).join('')}<button class="primary">Mengerti</button></div>`;
  d.querySelector('button').onclick = () => d.remove(); document.body.append(d);
}
export const getMedia = (id) => state.media.find((m) => m.id === id) || null;
export function findClip(id) {
  for (const track of state.tracks) { const clip = track.clips.find((c) => c.id === id); if (clip) return { clip, track }; }
  return null;
}
export const getTrack = (id) => state.tracks.find((t) => t.id === id) || null;
export const selectedClip = () => (state.sel.clipId ? findClip(state.sel.clipId)?.clip || null : null);
export const selectedTrack = () => (state.sel.clipId ? findClip(state.sel.clipId)?.track || null : getTrack(state.sel.trackId));
export const clipEnd = (c) => c.start + c.duration;
export function projectDuration(visibleOnly = true) {
  let end = 0;
  for (const tr of state.tracks) { if (visibleOnly && !tr.visible) continue; for (const c of tr.clips) end = Math.max(end, clipEnd(c)); }
  return end;
}
export function select(clipId, keyIndex = null) {
  state.sel.clipId = clipId; state.sel.keyIndex = keyIndex;
  if (clipId) state.sel.trackId = findClip(clipId)?.track.id || state.sel.trackId;
}
export function sourceLimit(c) { // durasi maksimum klip (detik timeline) berdasarkan panjang sumber
  if (c.kind !== 'visual' && c.kind !== 'audio') return Infinity;
  const m = getMedia(c.mediaId); if (!m || m.type === 'image' || !m.duration) return Infinity;
  return Math.max(0.1, (m.duration - (c.in || 0)) / (c.speed || 1));
}

// ---------- Pabrik klip ----------
const base = () => ({ x: 50, y: 50, scale: 100, rotation: 0, opacity: 100, fadeIn: 0, fadeOut: 0, keys: [] });
export function makeVisualClip(media, start = 0) {
  const duration = media.type === 'image' ? state.imageDuration : Math.max(0.25, media.duration || 3);
  return { id: uid(), kind: 'visual', mediaId: media.id, start, duration, in: 0, speed: 1, ...base(), flipX: false, flipY: false, fit: 'contain', volume: 100, muted: false, look: null, effect: null, transIn: { type: 'none', dur: 0.5 }, transOut: { type: 'none', dur: 0.5 } };
}
export function makeAudioClip(media, start = 0) {
  return { id: uid(), kind: 'audio', mediaId: media.id, start, duration: Math.max(0.25, media.duration || 10), in: 0, speed: 1, volume: 100, fadeIn: 0, fadeOut: 0 };
}
export function makeTextClip(o = {}, start = 0) {
  return { id: uid(), kind: 'text', text: 'Teks baru', color: '#ffffff', size: 64, font: 'system-ui', align: 'center', outline: '#17131f', outlineWidth: 0, animation: 'none', start, duration: 3, ...base(), y: 75, fadeIn: 0.25, fadeOut: 0.25, ...o };
}
export function makeStickerClip(emoji, start = 0) {
  return { id: uid(), kind: 'sticker', sticker: emoji, size: 140, animation: 'pop', start, duration: 3, ...base(), y: 25, fadeIn: 0.2, fadeOut: 0.2 };
}
export function makeFxClip(effect, start = 0, duration = 3, intensity = 65) {
  return { id: uid(), kind: 'fx', effect, intensity, start, duration };
}

// ---------- Keyframe ----------
export function ease(kind, q) {
  q = clamp(q, 0, 1);
  switch (kind) { case 'smooth': return q * q * (3 - 2 * q); case 'in': return q * q; case 'out': return 1 - (1 - q) * (1 - q); case 'hold': return q >= 1 ? 1 : 0; default: return q; }
}
const lerp = (a, b, q) => a + (b - a) * q;
export function evalProps(c, local) {
  const ks = c.keys || [], out = {};
  let a = ks[0], b = a, q = 0;
  if (ks.length > 1 && local > ks[0].t) {
    let i = 0; while (i < ks.length - 2 && local >= ks[i + 1].t) i++;
    a = ks[i]; b = ks[i + 1]; q = ease(a.ease, (local - a.t) / Math.max(EPS, b.t - a.t));
  }
  for (const p of KEY_PROPS) out[p] = a ? lerp(a[p] ?? baseVal(c, p), b[p] ?? baseVal(c, p), q) : baseVal(c, p);
  return out;
}
export function keyAt(c, local, tol = 0.04) { return (c.keys || []).findIndex((k) => Math.abs(k.t - local) <= tol); }
export function addKeyframe(c, local) {
  c.keys = c.keys || [];
  const props = evalProps(c, local), at = keyAt(c, local);
  if (at >= 0) { Object.assign(c.keys[at], props); return at; }
  c.keys.push({ t: clamp(local, 0, c.duration), ...props, ease: 'smooth' });
  c.keys.sort((a, b) => a.t - b.t);
  return keyAt(c, local);
}
// Ubah satu properti: jika klip punya keyframe, tulis ke keyframe di playhead (auto-key), jika tidak ubah nilai dasar.
export function setProp(c, prop, value) {
  if (c.keys && c.keys.length) {
    const local = clamp(state.playhead - c.start, 0, c.duration);
    const idx = addKeyframe(c, local);
    c.keys[idx][prop] = value; state.sel.keyIndex = idx;
  } else c[prop] = value;
}
export const propValue = (c, prop) => evalProps(c, clamp(state.playhead - c.start, 0, c.duration))[prop];

// ---------- Penempatan klip (tanpa konflik) ----------
function allowedOverlap(track, later, earlier) {
  if (track.kind !== 'visual' || later.kind !== 'visual') return 0;
  if (!later.transIn || later.transIn.type === 'none') return 0;
  return Math.min(later.transIn.dur, later.duration * 0.5, earlier.duration * 0.5);
}
function conflicts(track, clip, s, others) {
  const e = s + clip.duration;
  for (const o of others) {
    const ov = Math.min(e, clipEnd(o)) - Math.max(s, o.start);
    if (ov <= EPS) continue;
    const later = s >= o.start ? { ...clip, start: s } : o, earlier = s >= o.start ? o : { ...clip, start: s };
    if (ov > allowedOverlap(track, later, earlier) + EPS) return true;
  }
  return false;
}
// Kembalikan posisi mulai bebas-konflik terdekat dari `want` pada track (track visual & audio tidak boleh tumpang tindih).
export function resolveStart(track, clip, want) {
  want = Math.max(0, want);
  if (track.kind === 'overlay' || track.kind === 'fx') return want;
  const others = track.clips.filter((c) => c !== clip);
  if (!conflicts(track, clip, want, others)) return want;
  const cands = [0];
  for (const o of others) { cands.push(clipEnd(o)); cands.push(o.start - clip.duration); }
  const ok = cands.filter((s) => s >= 0 && !conflicts(track, clip, s, others)).sort((a, b) => Math.abs(a - want) - Math.abs(b - want));
  return ok.length ? ok[0] : others.reduce((m, o) => Math.max(m, clipEnd(o)), 0);
}
export function compatible(track, clip) {
  if (clip.kind === 'visual') return track.kind === 'visual';
  if (clip.kind === 'audio') return track.kind === 'audio';
  if (clip.kind === 'fx') return track.kind === 'fx';
  return track.kind === 'overlay';
}
export function placeClip(track, clip, want) {
  clip.start = resolveStart(track, clip, want);
  if (!track.clips.includes(clip)) track.clips.push(clip);
  track.clips.sort((a, b) => a.start - b.start);
}
// Batas durasi terbesar agar tidak menabrak klip berikutnya pada track yang tidak membolehkan tumpang tindih.
export function maxDurationFor(track, clip) {
  let max = sourceLimit(clip);
  if (track.kind === 'visual' || track.kind === 'audio') {
    const next = track.clips.filter((c) => c !== clip && c.start >= clip.start + EPS).sort((a, b) => a.start - b.start)[0];
    if (next) max = Math.min(max, next.start - clip.start + allowedOverlap(track, next, clip));
  }
  return max;
}

export function deepClone(o) { return JSON.parse(JSON.stringify(o)); }
export function splitClip(track, clip, t) {
  const local = t - clip.start;
  if (local <= 0.1 || local >= clip.duration - 0.1) return null;
  const second = deepClone(clip); second.id = uid();
  second.start = t; second.duration = clip.duration - local;
  if (clip.kind === 'visual' || clip.kind === 'audio') second.in = (clip.in || 0) + local * (clip.speed || 1);
  if (clip.keys && clip.keys.length) {
    const boundary = evalProps(clip, local);
    const first = clip.keys.filter((k) => k.t < local - EPS), rest = clip.keys.filter((k) => k.t > local + EPS);
    clip.keys = [...first, { t: local, ...boundary, ease: 'smooth' }];
    second.keys = [{ t: 0, ...boundary, ease: 'smooth' }, ...rest.map((k) => ({ ...k, t: k.t - local }))];
  }
  clip.duration = local;
  if (clip.transOut) clip.transOut = { type: 'none', dur: clip.transOut.dur };
  if (second.transIn) second.transIn = { type: 'none', dur: second.transIn.dur };
  clip.fadeOut = clip.kind === 'audio' || clip.kind === 'visual' || clip.kind === 'text' || clip.kind === 'sticker' ? 0 : clip.fadeOut;
  second.fadeIn = 0;
  track.clips.push(second); track.clips.sort((a, b) => a.start - b.start);
  return second;
}

// ---------- Track ----------
export function addTrack(kind) {
  const same = state.tracks.filter((t) => t.kind === kind);
  const n = same.length + 1, id = uid('t');
  const names = { visual: `Video ${n}`, audio: `Audio ${n}`, overlay: `Teks ${n}` };
  const track = { id, name: names[kind] || kind, kind, visible: true, locked: false, muted: false, pinned: true, clips: [] };
  if (kind === 'visual') { const top = state.tracks.findIndex((t) => t.kind === 'visual'); state.tracks.splice(top < 0 ? 0 : top, 0, track); }
  else if (kind === 'audio') state.tracks.push(track);
  else { const top = state.tracks.findIndex((t) => t.kind === 'overlay'); state.tracks.splice(top < 0 ? 0 : top, 0, track); }
  return track;
}
export function removeTrack(id) {
  const t = getTrack(id); if (!t) return false;
  if (t.clips.length) return 'isi';
  if (state.tracks.filter((x) => x.kind === t.kind).length <= 1) return 'terakhir';
  state.tracks = state.tracks.filter((x) => x !== t); return true;
}
export function moveTrack(id, dir) {
  const i = state.tracks.findIndex((t) => t.id === id); if (i < 0) return;
  const kind = state.tracks[i].kind; let j = i + dir;
  while (j >= 0 && j < state.tracks.length && state.tracks[j].kind !== kind) j += dir;
  if (j < 0 || j >= state.tracks.length) return;
  [state.tracks[i], state.tracks[j]] = [state.tracks[j], state.tracks[i]];
}

// ---------- Beat ----------
let beatCache = null;
export function invalidateBeats() { beatCache = null; }
export function beatTimes() {
  if (beatCache) return beatCache;
  const out = [];
  for (const tr of state.tracks) {
    if (tr.kind !== 'audio') continue;
    for (const c of tr.clips) {
      const m = getMedia(c.mediaId); if (!m?.beats) continue;
      for (const b of m.beats) { const t = c.start + (b - (c.in || 0)) / (c.speed || 1); if (t >= c.start && t <= clipEnd(c)) out.push(t); }
    }
  }
  return (beatCache = out.sort((a, b) => a - b));
}
export function beatPulse(t) {
  const b = beatTimes();
  if (b.length) {
    let lo = 0, hi = b.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (b[mid] < t) lo = mid + 1; else hi = mid; }
    let d = Math.abs(b[lo] - t); if (lo > 0) d = Math.min(d, Math.abs(b[lo - 1] - t));
    return d < 0.22 ? 1 - d / 0.22 : 0;
  }
  return Math.max(0, Math.sin(t * Math.PI * 4)) ** 10;
}

// ---------- Riwayat (undo/redo) ----------
const H = { list: [], i: -1 };
const snap = () => JSON.stringify({ tracks: state.tracks, ratio: state.ratio, background: state.background, global: state.global, exportOpts: state.exportOpts, imageDuration: state.imageDuration });
export function resetHistory() { H.list = [snap()]; H.i = 0; }
export function commit() {
  const s = snap();
  if (H.list[H.i] !== s) { H.list.splice(H.i + 1); H.list.push(s); if (H.list.length > 100) H.list.shift(); H.i = H.list.length - 1; }
  state.dirty = true; invalidateBeats(); ui.onCommit();
}
function restore(s) {
  const d = JSON.parse(s);
  Object.assign(state, { tracks: d.tracks, ratio: d.ratio, background: d.background, global: d.global, exportOpts: d.exportOpts, imageDuration: d.imageDuration });
  if (state.sel.clipId && !findClip(state.sel.clipId)) select(null);
  state.dirty = true; invalidateBeats(); ui.onRestore();
}
export function undo() { if (H.i > 0) { H.i--; restore(H.list[H.i]); return true; } return false; }
export function redo() { if (H.i < H.list.length - 1) { H.i++; restore(H.list[H.i]); return true; } return false; }
export const canUndo = () => H.i > 0;
export const canRedo = () => H.i < H.list.length - 1;
