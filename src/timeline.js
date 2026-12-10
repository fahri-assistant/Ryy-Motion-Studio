// Timeline multi-track: drag/trim berbasis Pointer Events (mouse + sentuh).
import { state, $, $$, clamp, esc, toast, ui, getMedia, findClip, getTrack, select, commit, clipEnd, projectDuration, compatible, maxDurationFor, splitClip, deepClone, uid, placeClip, EFFECTS, beatTimes, laneVisible } from './core.js';

export const LABEL_W = 52;
const COARSE = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
const HANDLE = COARSE ? 22 : 12, SNAP_PX = COARSE ? 14 : 9;

function clipLabel(c) {
  if (c.kind === 'visual') { const m = getMedia(c.mediaId); return (m?.type === 'video' ? '▶ ' : '▧ ') + (m?.name || 'Klip'); }
  if (c.kind === 'audio') return '♫ ' + (getMedia(c.mediaId)?.name || 'Audio');
  if (c.kind === 'text') return 'T ' + (c.text || '').replace(/\n/g, ' ');
  if (c.kind === 'sticker') return c.sticker || '✨';
  return '✦ ' + (EFFECTS[c.effect] || c.effect) + ' ' + c.intensity + '%';
}
const clipClass = (c) => ({ visual: '', audio: 'audio', text: 'overlay', sticker: 'overlay', fx: 'effect' }[c.kind] || '');

function snapTime(t, ignore) {
  const px = SNAP_PX / state.zoom; let best = t, bd = px;
  const cands = [0, state.playhead];
  for (const tr of state.tracks) for (const c of tr.clips) if (c !== ignore) { cands.push(c.start, clipEnd(c)); }
  for (const x of cands) { const d = Math.abs(x - t); if (d < bd) { bd = d; best = x; } }
  return best;
}
// Garis merah diam di tengah; timeline yang bergeser di bawahnya (scrollLeft = playhead * zoom).
let pad = 0, expected = 0, fromScroll = false;
const timeFromX = (clientX) => Math.max(0, (clientX - $('#tlInner').getBoundingClientRect().left - LABEL_W - pad) / state.zoom);
function applyPad() {
  const s = $('#tlScroll'), inner = $('#tlInner'); if (!s || !s.clientWidth) return;
  pad = Math.max(0, Math.floor((s.clientWidth - LABEL_W) / 2));
  inner.style.setProperty('--tlpad', pad + 'px');
  inner.style.width = LABEL_W + pad * 2 + Number(inner.dataset.width || 0) + 'px';
  $('#tlPlayhead').style.left = s.offsetLeft + s.clientLeft + LABEL_W + pad + 'px';
}
export function initTimelineScroll() {
  const s = $('#tlScroll');
  s.addEventListener('scroll', () => {
    if (Math.abs(s.scrollLeft - expected) < 1.5) return; // digeser oleh program atau hanya gulir vertikal
    expected = s.scrollLeft;
    if (state.exporting) return;
    if (state.playing) ui.pause();
    fromScroll = true; ui.seek(s.scrollLeft / state.zoom); fromScroll = false;
  });
  s.addEventListener('pointerdown', () => { if (state.playing && !state.exporting) ui.pause(); }, true);
  new ResizeObserver(() => { applyPad(); updatePlayhead(); }).observe(s);
}
// Ketuk = pindah ke waktu itu; seret dengan mouse = geser timeline (sentuhan memakai gulir bawaan).
function panOrTap(el, onTap) {
  let dragged = false;
  el.addEventListener('pointerdown', (e) => {
    dragged = false;
    if (e.target !== el || e.pointerType !== 'mouse' || e.button > 0) return;
    const s = $('#tlScroll'), x0 = e.clientX, left = s.scrollLeft;
    const mv = (ev) => { if (!dragged && Math.abs(ev.clientX - x0) < 4) return; dragged = true; s.scrollLeft = left - (ev.clientX - x0); };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  });
  el.addEventListener('click', (e) => { if (!dragged && (e.target === el || el.id === 'tlRuler')) onTap(e); });
}

export function renderTimeline() {
  const inner = $('#tlInner'); if (!inner) return;
  const total = Math.max(20, projectDuration(false) + 8), width = Math.ceil(total * state.zoom);
  inner.dataset.width = width;
  let step = 1; for (const s of [0.5, 1, 2, 5, 10, 15, 30, 60]) { step = s; if (s * state.zoom >= 56) break; }
  let ticks = ''; for (let s = 0; s <= total; s += step) ticks += `<span style="left:${s * state.zoom}px">${s >= 60 ? Math.floor(s / 60) + 'm' + (s % 60 ? String(s % 60).padStart(2, '0') : '') : s + 's'}</span>`;
  inner.innerHTML = `<div class="tl-row tl-ruler-row"><div class="tl-label tl-corner"></div><div class="tl-ruler" id="tlRuler" style="width:${width}px">${ticks}</div></div>`;
  state.tracks.filter(laneVisible).forEach((tr) => inner.append(buildLane(tr, width)));
  if (!state.tracks.some((t) => t.clips.length)) { const h = document.createElement('div'); h.className = 'tl-hint'; h.textContent = 'Timeline masih kosong. Ketuk ＋ Media di bawah untuk menambah video, foto, atau audio.'; inner.append(h); }
  panOrTap($('#tlRuler'), (e) => ui.seek(timeFromX(e.clientX)));
  applyPad(); updatePlayhead();
  const n = state.tracks.reduce((a, t) => a + t.clips.length, 0);
  const info = $('#tlInfo'); if (info) info.textContent = `${n} klip · ${projectDuration().toFixed(1)} dtk`;
}

function buildLane(tr, width) {
  const row = document.createElement('div'); row.className = 'tl-row tl-lane ' + tr.kind + (tr.locked ? ' locked' : '') + (!tr.visible ? ' hidden-track' : '') + (state.sel.trackId === tr.id && !state.sel.clipId ? ' sel-track' : ''); row.dataset.track = tr.id;
  const label = document.createElement('div'); label.className = 'tl-label';
  const same = state.tracks.filter((t) => t.kind === tr.kind), ix = same.indexOf(tr);
  const num = same.length > 1 ? ' ' + (tr.kind === 'visual' ? same.length - ix : ix + 1) : '';
  const KIND = { visual: '🎞 Video', audio: '♫ Audio', overlay: 'T Teks', fx: '✦ Efek' };
  label.innerHTML = `<b>${KIND[tr.kind]}${num}</b><span class="tl-flags">${tr.locked ? '🔒' : ''}${!tr.visible ? '◌' : ''}${tr.muted ? '🔇' : ''}</span>`;
  label.title = `${tr.name} — ketuk untuk mengatur track`;
  label.addEventListener('click', () => { state.sel.trackId = tr.id; select(null); ui.openTracks(tr.id); renderTimeline(); ui.renderToolbar(); });
  const body = document.createElement('div'); body.className = 'tl-body'; body.style.width = width + 'px'; body.dataset.track = tr.id;
  panOrTap(body, (e) => { select(null); state.sel.trackId = tr.id; markSelection(); ui.onSelect(false); ui.seek(timeFromX(e.clientX)); });
  tr.clips.forEach((c) => body.append(buildClip(c, tr)));
  row.append(label, body); return row;
}

function buildClip(c, tr) {
  const el = document.createElement('div'); el.className = 'tl-clip ' + clipClass(c) + (state.sel.clipId === c.id ? ' selected' : ''); el.dataset.clip = c.id;
  const m = c.mediaId ? getMedia(c.mediaId) : null; if (m?.missing) el.classList.add('missing');
  el.style.left = c.start * state.zoom + 'px'; el.style.width = Math.max(26, c.duration * state.zoom - 2) + 'px';
  let html = `<i class="h hl"></i><span class="tl-name">${esc(clipLabel(c))}</span><i class="h hr"></i>`;
  if (c.fadeIn > 0) html += `<u class="fade fin" style="width:${Math.min(c.fadeIn, c.duration) * state.zoom}px"></u>`;
  if (c.fadeOut > 0) html += `<u class="fade fout" style="width:${Math.min(c.fadeOut, c.duration) * state.zoom}px"></u>`;
  if (c.transIn && c.transIn.type !== 'none') html += `<u class="trans tin" style="width:${Math.min(c.transIn.dur, c.duration) * state.zoom}px" title="Transisi masuk"></u>`;
  if (c.transOut && c.transOut.type !== 'none') html += `<u class="trans tout" style="width:${Math.min(c.transOut.dur, c.duration) * state.zoom}px" title="Transisi keluar"></u>`;
  (c.keys || []).forEach((k, i) => { html += `<b class="kf${state.sel.clipId === c.id && state.sel.keyIndex === i ? ' on' : ''}" data-k="${i}" style="left:${k.t * state.zoom}px" title="Keyframe ${k.t.toFixed(2)} dtk"></b>`; });
  if (c.kind === 'audio' && m?.beats) m.beats.forEach((b) => { const t = (b - (c.in || 0)) / (c.speed || 1); if (t >= 0 && t <= c.duration) html += `<s class="beat" style="left:${t * state.zoom}px"></s>`; });
  if (c.effect && c.effect.kind !== 'none') html += `<em class="fxbadge">✦</em>`;
  el.innerHTML = html;
  el.addEventListener('pointerdown', (e) => onClipDown(e, el, c, tr));
  el.addEventListener('click', () => { if (state.sel.clipId !== c.id) { select(c.id); markSelection(); ui.onSelect(false); } });
  return el;
}

function markSelection() {
  $$('.tl-clip').forEach((el) => el.classList.toggle('selected', el.dataset.clip === state.sel.clipId));
  $$('.tl-lane').forEach((el) => el.classList.toggle('sel-track', !state.sel.clipId && el.dataset.track === state.sel.trackId));
}

function laneAt(clientY, clip) {
  for (const body of $$('.tl-body')) {
    const r = body.getBoundingClientRect();
    if (clientY >= r.top && clientY <= r.bottom) { const t = getTrack(body.dataset.track); return t && compatible(t, clip) && !t.locked ? { track: t, body } : null; }
  }
  return null;
}

function onClipDown(e, el, c, tr) {
  if (e.button > 0) return;
  e.stopPropagation();
  // Sentuhan pada klip yang belum dipilih dipakai untuk menggeser timeline; ketuk dulu untuk memilih.
  if (e.pointerType === 'touch' && state.sel.clipId !== c.id && !e.target.closest('.kf')) return;
  const kfEl = e.target.closest('.kf');
  if (kfEl) { select(c.id, +kfEl.dataset.k); state.playhead = c.start + c.keys[+kfEl.dataset.k].t; markSelection(); ui.updatePlayhead(); ui.requestRender(); ui.refreshPanel(); renderTimeline(); return; }
  const wasSel = state.sel.clipId === c.id;
  select(c.id); markSelection(); ui.onSelect(wasSel);
  if (tr.locked) { toast('Track terkunci. Buka kunci untuk mengedit klip.'); return; }
  const rect = el.getBoundingClientRect(), x = e.clientX - rect.left;
  const mode = rect.width > HANDLE * 3 && x <= HANDLE ? 'l' : rect.width > HANDLE * 3 && rect.width - x <= HANDLE ? 'r' : 'move';
  const d = { mode, x0: e.clientX, y0: e.clientY, start: c.start, dur: c.duration, inP: c.in || 0, moved: false, ns: c.start, nd: c.duration, nin: c.in || 0, target: null };
  try { el.setPointerCapture(e.pointerId); } catch {}
  el.classList.add('dragging');
  const move = (ev) => {
    const dx = ev.clientX - d.x0, dy = ev.clientY - d.y0;
    if (!d.moved && Math.hypot(dx, dy) < 4) return; d.moved = true;
    const dt = dx / state.zoom, sp = c.speed || 1;
    if (d.mode === 'move') {
      d.ns = Math.max(0, snapTime(d.start + dt, c)); const endSnap = snapTime(d.ns + d.dur, c) - d.dur; if (Math.abs(endSnap - d.ns) * state.zoom < SNAP_PX && endSnap >= 0) d.ns = endSnap;
      el.style.left = d.ns * state.zoom + 'px';
      const hit = laneAt(ev.clientY, c); $$('.tl-lane').forEach((r) => r.classList.remove('drop-ok'));
      d.target = hit ? hit.track : tr; if (hit) hit.body.parentElement.classList.add('drop-ok');
      const home = el.parentElement.getBoundingClientRect().top, tgt = hit ? hit.body.getBoundingClientRect().top : home;
      el.style.transform = `translateY(${tgt - home}px)`;
    } else if (d.mode === 'l') {
      let ns = snapTime(d.start + dt, c); const minNs = (c.kind === 'visual' || c.kind === 'audio') && getMedia(c.mediaId)?.type !== 'image' ? d.start - d.inP / sp : 0;
      ns = clamp(ns, Math.max(0, minNs), d.start + d.dur - 0.1);
      d.ns = ns; d.nd = d.start + d.dur - ns; d.nin = d.inP + (ns - d.start) * sp;
      el.style.left = ns * state.zoom + 'px'; el.style.width = Math.max(26, d.nd * state.zoom - 2) + 'px';
    } else {
      let ne = snapTime(d.start + d.dur + dt, c); let nd = clamp(ne - d.start, 0.1, Math.max(0.1, maxDurationFor(tr, c)));
      d.nd = nd; el.style.width = Math.max(26, nd * state.zoom - 2) + 'px';
    }
  };
  const up = () => {
    el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
    $$('.tl-lane').forEach((r) => r.classList.remove('drop-ok'));
    if (!d.moved) { el.classList.remove('dragging'); return; }
    if (d.mode === 'move') {
      const dest = d.target || tr;
      if (dest !== tr) { tr.clips = tr.clips.filter((x) => x !== c); }
      placeClip(dest, c, d.ns);
    } else if (d.mode === 'l') { c.start = d.ns; c.duration = d.nd; if (c.kind === 'visual' || c.kind === 'audio') c.in = Math.max(0, d.nin); tr.clips.sort((a, b) => a.start - b.start); }
    else c.duration = d.nd;
    commit(); renderTimeline(); ui.refreshPanel(); ui.requestRender(); ui.restartAudio?.();
  };
  el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
}

export function updatePlayhead() {
  const s = $('#tlScroll'); if (!s || fromScroll) return;
  s.scrollLeft = state.playhead * state.zoom; expected = s.scrollLeft;
}
export function syncGeometry() {
  const c = state.sel.clipId && findClip(state.sel.clipId); if (!c) return;
  const el = $(`.tl-clip[data-clip="${c.clip.id}"]`); if (!el) return;
  el.style.left = c.clip.start * state.zoom + 'px'; el.style.width = Math.max(26, c.clip.duration * state.zoom - 2) + 'px';
}
export function setZoom(z) { state.zoom = clamp(z, 8, 240); renderTimeline(); }
export function fitZoom() {
  const w = (($('#tlScroll')?.clientWidth || 700) - LABEL_W) / 2 - 12;
  ui.seek(0); setZoom(w / Math.max(6, projectDuration(false) + 1));
}

// ---------- Aksi klip ----------
export function splitAtPlayhead() {
  let found = state.sel.clipId ? findClip(state.sel.clipId) : null;
  const t = state.playhead;
  if (found && !(t > found.clip.start && t < clipEnd(found.clip))) found = null;
  if (!found) { // pilih klip teratas di bawah playhead yang tidak terkunci
    for (const tr of state.tracks) { if (tr.locked || !tr.visible) continue; const c = tr.clips.find((x) => t > x.start + 0.1 && t < clipEnd(x) - 0.1); if (c) { found = { clip: c, track: tr }; break; } }
  }
  if (!found) { toast('Letakkan playhead di dalam klip, lalu tekan Potong.'); return; }
  if (found.track.locked) { toast('Track terkunci.'); return; }
  const second = splitClip(found.track, found.clip, t);
  if (!second) { toast('Posisi terlalu dekat dengan tepi klip. Geser playhead ke tengah klip.'); return; }
  select(second.id); commit(); renderTimeline(); ui.refreshPanel(); ui.requestRender(); ui.restartAudio?.(); toast('Klip dipotong di playhead.');
}
export function duplicateSelected() {
  const f = state.sel.clipId && findClip(state.sel.clipId); if (!f) { toast('Pilih klip terlebih dahulu.'); return; }
  if (f.track.locked) { toast('Track terkunci.'); return; }
  const d = deepClone(f.clip); d.id = uid(); placeClip(f.track, d, clipEnd(f.clip));
  select(d.id); commit(); renderTimeline(); ui.refreshPanel(); ui.requestRender(); ui.restartAudio?.(); toast('Klip digandakan.');
}
export function deleteSelected() {
  const f = state.sel.clipId && findClip(state.sel.clipId); if (!f) { toast('Pilih klip yang ingin dihapus.'); return; }
  if (f.track.locked) { toast('Track terkunci.'); return; }
  f.track.clips = f.track.clips.filter((c) => c !== f.clip); select(null);
  commit(); renderTimeline(); ui.refreshPanel(); ui.requestRender(); ui.restartAudio?.(); toast('Klip dihapus.');
}
