// Panel properti di sisi kanan/bawah. Semua kontrol langsung mengubah model project (state.tracks).
import {
  state, $, $$, esc, fmt, clamp, toast, ui, commit, select, selectedClip, getMedia, findClip, getTrack, addTrack, removeTrack, moveTrack, FILTERS, EFFECTS, TRANSITIONS, EASES,
  setProp, keyAt, DEF, EASES as EASE_NAMES, addKeyframe, evalProps, makeTextClip, makeStickerClip, makeFxClip, placeClip, resolveStart, maxDurationFor, clipEnd, sourceLimit, projectDuration
} from './core.js';
import { importFiles, addClipFromMedia, removeMedia, usedBy, relink, pickFiles } from './media.js';
import { renderTimeline, splitAtPlayhead, duplicateSelected, deleteSelected } from './timeline.js';
import { analyzeBeats } from './audio.js';
import { supportedFormats, pickMime, outputSize, exportVideo, exportStill, cancelExport, isExporting } from './exporter.js';
import { saveProject, restoreSaved, exportProjectJson, importProjectJson, clearSaved, hasSaved, saveFile, shareFile } from './storage.js';

export let currentPanel = 'media';
export let sheetOpen = false;
const TITLES = { fine: 'Atur manual & keyframe', media: 'Tambah media', text: 'Teks', stickers: 'Stiker', filters: 'Filter', effects: 'Efek', adjust: 'Warna', canvas: 'Kanvas', audio: 'Suara & audio', motion: 'Gerak & keyframe', transition: 'Transisi', clip: 'Atur klip', tracks: 'Track', project: 'Proyek', export: 'Ekspor video' };
export const PANEL_NAMES = Object.keys(TITLES);
export const CLIP_ONLY = new Set(['fine', 'clip', 'motion', 'transition']);
let lookScope = 'clip', fxTarget = 'timeline', fxIntensity = 65, pendingText = 'Teks baru', textColor = '#ffffff', textSize = 64, hiTrack = null;
let exportInfo = '';

const slider = (id, label, min, max, step, val, unit = '') => `<label>${label} <b id="${id}Out">${(+val).toFixed(step < 1 ? (step < 0.1 ? 2 : 1) : 0).replace(/\.0+$/, '')}${unit}</b></label><input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${val}">`;
function bindSlider(id, apply, { unit = '', tl = false, audio = false } = {}) {
  const el = $('#' + id); if (!el) return; const out = $('#' + id + 'Out'), step = +el.step;
  const show = (v) => (out.textContent = ((step < 1 ? (+v).toFixed(step < 0.1 ? 2 : 1) : String(Math.round(+v))).replace(/\.0+$/, '')) + unit);
  el.addEventListener('input', () => { apply(+el.value); show(el.value); ui.requestRender(); ui.syncGeometry(); });
  el.addEventListener('change', () => { commit(); if (tl) renderTimeline(); if (audio) ui.restartAudio?.(); });
}
const seg = (name, opts, cur) => `<div class="seg" data-seg="${name}">${opts.map(([k, v]) => `<button class="${cur === k ? 'on' : ''}" data-v="${k}">${v}</button>`).join('')}</div>`;
function bindSeg(name, fn) { $$(`[data-seg="${name}"] button`).forEach((b) => b.addEventListener('click', () => fn(b.dataset.v))); }
const needClip = (msg = 'Pilih klip di timeline untuk mengatur bagian ini.') => `<div class="empty-note">${msg}</div>`;
const lockedWarn = (tr) => (tr?.locked ? '<div class="empty-note warn">Track ini terkunci. Buka kunci (🔒) untuk mengedit.</div>' : '');

// ---------- Sheet & render panel ----------
export function openSheet() { sheetOpen = true; $('#sheet').hidden = false; $('#editorView').classList.add('sheet-open'); }
export function closeSheet() { sheetOpen = false; $('#sheet').hidden = true; $('#editorView').classList.remove('sheet-open'); ui.renderToolbar(); ui.afterSheet?.(); }
export function showPanel(name = currentPanel, open = true) {
  if (!TITLES[name]) name = 'media';
  currentPanel = name; if (open) openSheet();
  const box = $('#panelContent'), top = box.scrollTop;
  $('#panelTitle').textContent = TITLES[name];
  box.innerHTML = RENDER[name]();
  (BIND[name] || (() => {}))();
  box.scrollTop = top; ui.renderToolbar(); ui.afterSheet?.();
}
export const refreshPanel = () => { if (sheetOpen && (!isExporting() || currentPanel === 'export')) showPanel(currentPanel, false); };
export const openTracks = (id) => { hiTrack = id; showPanel('tracks'); };

const RENDER = {
  media() {
    const lib = state.media.map((m) => {
      const n = usedBy(m.id).length;
      return `<div class="lib-item ${m.missing ? 'missing' : ''}" data-m="${m.id}"><div class="lib-top"><span class="lib-ic">${m.type === 'video' ? '▶' : m.type === 'audio' ? '♫' : '▧'}</span><span class="lib-name" title="${esc(m.name)}">${esc(m.name)}</span><span class="lib-dur">${m.type === 'image' ? 'FOTO' : fmt(m.duration).slice(0, 5)}</span></div>${m.missing ? '<div class="lib-warn">Media hilang — tautkan ulang di panel Proyek.</div>' : `<div class="lib-row"><button class="secondary lib-add">＋ Pakai lagi di akhir</button><button class="ghost lib-del" title="Hapus dari pustaka">🗑</button></div>`}<small class="muted">${n ? `Dipakai ${n}× di timeline` : 'Belum dipakai'}</small></div>`;
    }).join('');
    return `<div class="big-actions"><button class="primary" id="addMain">＋ Video / Foto</button><button class="secondary" id="addLayer">▣ Sebagai lapisan di atas (PIP)</button><button class="secondary" id="addAud">♫ Audio / musik</button></div><p class="hint">Video dan foto ditaruh berurutan di track utama. “Lapisan di atas” menaruh media di track depan pada posisi playhead (untuk tumpuk video/foto).</p>${lib ? `<label>Pustaka media</label><div class="lib-list">${lib}</div>` : ''}`;
  },
  tracks() {
    const rows = state.tracks.map((t) => {
      const kindIc = { visual: '🎞', audio: '♫', overlay: 'T', fx: '✦' }[t.kind], canMove = t.kind !== 'fx';
      return `<div class="trk ${hiTrack === t.id || state.sel.trackId === t.id ? 'on' : ''}" data-t="${t.id}"><span class="trk-name">${kindIc} ${esc(t.name)} <small class="muted">${t.clips.length} klip</small></span><span class="trk-btns"><button data-do="vis" title="${t.visible ? 'Sembunyikan' : 'Tampilkan'}">${t.visible ? '◉' : '○'}</button><button data-do="lock" title="Kunci">${t.locked ? '🔒' : '🔓'}</button>${t.kind === 'visual' || t.kind === 'audio' ? `<button data-do="mute" title="Suara">${t.muted ? '🔇' : '🔊'}</button>` : ''}${canMove ? '<button data-do="up" title="Naik">↑</button><button data-do="down" title="Turun">↓</button>' : ''}<button data-do="del" title="Hapus track kosong">🗑</button></span></div>`;
    }).join('');
    return `<div class="big-actions"><button class="secondary" id="trV">＋ Track video</button><button class="secondary" id="trA">＋ Track audio</button><button class="secondary" id="trT">＋ Track teks</button></div><label class="chk"><input type="checkbox" id="showAll" ${state.showAllTracks ? 'checked' : ''}> Tampilkan semua track (termasuk yang kosong)</label><div class="trk-list">${rows}</div><div class="hint">Track paling atas tampil paling depan. ◉ tampil/sembunyi · 🔒 kunci (klip tidak bisa diubah) · 🔊 bisukan suara track.</div>`;
  },
  text() {
    return `<label>Isi teks</label><textarea id="textValue" rows="3" placeholder="Tulis sesuatu...">${esc(pendingText)}</textarea><div class="mini-actions"><button class="secondary" data-preset="title">Judul</button><button class="secondary" data-preset="sub">Subjudul</button><button class="secondary" data-preset="cap">Caption</button></div><label>Warna teks</label><input id="textColor" type="color" value="${textColor}">${slider('textSize', 'Ukuran teks', 20, 160, 1, textSize)}<button class="primary wide" id="addText">＋ Tambah teks di playhead</button><div class="hint">Teks ditaruh sebagai klip di track “Teks &amp; stiker”. Pilih klipnya di timeline untuk mengubah isi, waktu, gerak, dan animasi.</div>`;
  },
  stickers() {
    return `<label>Pilih stiker</label><div class="sticker-grid">${['✨', '❤️', '⭐', '🔥', '🌈', '☁️', '🌸', '🎬', '⚡', '🎧', '🌙', '💫'].map((x) => `<button data-sticker="${x}">${x}</button>`).join('')}</div><div class="mini-actions"><button class="secondary" id="delSticker">Hapus stiker terpilih</button></div><div class="hint">Mengetuk stiker menambahkan klip stiker di posisi playhead. Atur posisi/ukuran/animasi di panel Gerak.</div>`;
  },
  filters() {
    const c = selectedClip(), canClip = c && c.kind === 'visual', scope = canClip && lookScope === 'clip' ? 'clip' : 'all', look = scope === 'clip' ? c.look || state.global : state.global;
    return `${canClip ? seg('scope', [['clip', 'Klip terpilih'], ['all', 'Semua klip']], scope) : '<div class="empty-note">Tidak ada klip video/foto terpilih: filter berlaku untuk semua klip.</div>'}<label>Preset filter</label><div class="filter-grid">${Object.entries(FILTERS).map(([k, v]) => `<button class="filter-btn ${look.filter === k ? 'chosen' : ''}" data-filter="${k}"><span class="filter-swatch ${k}"></span>${v}</button>`).join('')}</div><div class="hint">Filter memengaruhi pratinjau dan hasil ekspor.</div>`;
  },
  adjust() {
    const c = selectedClip(), canClip = c && c.kind === 'visual', scope = canClip && lookScope === 'clip' ? 'clip' : 'all', look = scope === 'clip' ? c.look || state.global : state.global;
    return `${canClip ? seg('scope', [['clip', 'Klip terpilih'], ['all', 'Semua klip']], scope) : ''}${slider('brightness', 'Kecerahan', 0, 200, 1, look.brightness, '%')}${slider('contrast', 'Kontras', 0, 200, 1, look.contrast, '%')}${slider('saturation', 'Saturasi', 0, 200, 1, look.saturation, '%')}<button class="secondary wide" id="resetAdjust">Reset penyesuaian</button>${scope === 'clip' && c.look ? '<button class="ghost wide" id="inheritLook">Ikuti pengaturan global</button>' : ''}`;
  },
  effects() {
    const c = selectedClip(), isFx = c && c.kind === 'fx', isVis = c && c.kind === 'visual';
    const cur = isFx ? c.effect : fxTarget === 'clip' && isVis ? c.effect?.kind || 'none' : 'none';
    const inten = isFx ? c.intensity : fxTarget === 'clip' && isVis ? c.effect?.intensity ?? fxIntensity : fxIntensity;
    const icons = { none: '◌', jedag: '✦', flash: '⚡', glitch: '▥', shake: '〰', zoom: '◎', vintage: '▤', cinematic: '◉' }, desc = { none: 'Hapus efek', jedag: 'Pulse visual ritmis', flash: 'Kilatan beat', glitch: 'Pecah RGB', shake: 'Getaran layar', zoom: 'Zoom ritmis', vintage: 'Analog + garis', cinematic: 'Bar & cahaya' };
    return `${seg('fxTarget', [['timeline', 'Track efek (rentang waktu)'], ['clip', 'Klip terpilih saja']], fxTarget)}<label>Preset efek</label><div class="effect-grid">${Object.entries(EFFECTS).map(([k, v]) => `<button class="effect-btn ${cur === k ? 'chosen' : ''}" data-effect="${k}"><span>${icons[k]}</span><b>${v}</b><small>${desc[k]}</small></button>`).join('')}</div>${slider('fxIntensity', 'Intensitas', 0, 100, 1, inten, '%')}${isFx ? `<label>Mulai (dtk)</label><input id="fxStart" type="number" min="0" step="0.1" value="${c.start.toFixed(2)}"><label>Durasi (dtk)</label><input id="fxDur" type="number" min="0.1" step="0.1" value="${c.duration.toFixed(2)}"><button class="secondary wide" id="fxAll">Terapkan ke seluruh proyek</button>` : ''}<div class="hint">${fxTarget === 'timeline' ? 'Memilih efek menambahkan klip efek di playhead (3 dtk). Geser/tarik tepinya di timeline untuk mengatur durasi.' : 'Efek hanya memengaruhi klip video/foto yang sedang dipilih.'} Jedag-Jedug, Flash Beat, dan RGB Glitch mengikuti penanda beat jika audio sudah dianalisis.</div>`;
  },
  canvas() {
    return `<label>Rasio kanvas</label><div class="ratio-grid">${['16:9', '9:16', '1:1', '4:5'].map((r) => `<button class="ratio-btn ${state.ratio === r ? 'chosen' : ''}" data-ratio="${r}">${r}</button>`).join('')}</div><label>Warna latar</label><input id="bgColor" type="color" value="${state.background}">${slider('imgDur', 'Durasi foto baru', 1, 12, 0.5, state.imageDuration, ' dtk')}<div class="hint">Rasio mengubah bidang kerja pratinjau dan ekspor. Posisi klip memakai persentase sehingga tetap proporsional.</div>`;
  },
  audio() {
    const c = selectedClip(), isA = c && c.kind === 'audio', isV = c && c.kind === 'visual' && getMedia(c.mediaId)?.type === 'video';
    const ctl = isA || isV ? `${lockedWarn(findClip(c.id)?.track)}<b>${esc(getMedia(c.mediaId)?.name || '')}</b>${slider('aVol', isA ? 'Volume klip' : 'Volume suara video', 0, 150, 1, c.volume ?? 100, '%')}${slider('aFi', 'Fade-in suara', 0, 5, 0.1, c.fadeIn || 0, ' dtk')}${slider('aFo', 'Fade-out suara', 0, 5, 0.1, c.fadeOut || 0, ' dtk')}${isV ? `<label class="chk"><input type="checkbox" id="aMute" ${c.muted ? 'checked' : ''}> Bisukan suara asli video ini</label>` : `<button class="primary wide" id="analyzeBeats">✦ Analisis ketukan otomatis</button><div class="hint" id="beatStatus">${getMedia(c.mediaId)?.beats ? getMedia(c.mediaId).beats.length + ' penanda beat tersimpan.' : 'Belum dianalisis.'}</div>`}` : needClip('Pilih klip audio (atau klip video) di timeline untuk mengatur volume, fade, dan beat.');
    return `<div class="dropzone"><div class="upload-icon">♫</div><b>Tambahkan audio</b><p>Bisa banyak file; tiap file jadi klip sendiri.</p><button class="primary" id="audioPick">Pilih audio</button></div>${ctl}<div class="hint">Suara asli klip video ikut terdengar dan terekspor. Gunakan ikon 🔊 pada track untuk membisukan seluruh track.</div>`;
  },
  clip() {
    const f = state.sel.clipId && findClip(state.sel.clipId);
    if (!f) return needClip('Ketuk sebuah klip di timeline untuk mengatur waktu, durasi, fade, dan propertinya. Ketuk area kosong timeline untuk memindahkan playhead.');
    const c = f.clip, tr = f.track, m = c.mediaId ? getMedia(c.mediaId) : null, real = m && m.type !== 'image';
    let h = `${lockedWarn(tr)}<b>${esc(c.kind === 'text' ? 'Teks' : c.kind === 'sticker' ? 'Stiker' : c.kind === 'fx' ? 'Efek ' + (EFFECTS[c.effect] || '') : m?.name || 'Klip')}</b> <small class="muted">· ${esc(tr.name)}</small>`;
    h += `<div class="two"><div><label>Mulai (dtk)</label><input id="cStart" type="number" min="0" step="0.1" value="${c.start.toFixed(2)}"></div><div><label>Durasi (dtk)</label><input id="cDur" type="number" min="0.1" step="0.1" value="${c.duration.toFixed(2)}"></div></div>`;
    if (real) h += `<label>Titik awal sumber (dtk) <small class="muted">/ ${fmt(m.duration).slice(0, 5)}</small></label><input id="cIn" type="number" min="0" step="0.1" value="${(c.in || 0).toFixed(2)}">`;
    if (c.kind !== 'fx') h += slider('cFi', c.kind === 'audio' ? 'Fade-in' : 'Fade-in (muncul)', 0, 5, 0.1, c.fadeIn || 0, ' dtk') + slider('cFo', c.kind === 'audio' ? 'Fade-out' : 'Fade-out (menghilang)', 0, 5, 0.1, c.fadeOut || 0, ' dtk');
    if (c.kind === 'text') h += `<label>Isi teks</label><textarea id="cText" rows="3">${esc(c.text)}</textarea><label>Warna</label><input id="cColor" type="color" value="${c.color}">${slider('cSize', 'Ukuran', 20, 220, 1, c.size)}<label>Font</label><select id="cFont" class="select-control">${[['system-ui', 'Modern'], ['Arial', 'Arial'], ['Georgia', 'Serif'], ['monospace', 'Mono']].map(([v, n]) => `<option value="${v}" ${c.font === v ? 'selected' : ''}>${n}</option>`).join('')}</select><label>Perataan</label><select id="cAlign" class="select-control">${[['center', 'Tengah'], ['left', 'Kiri'], ['right', 'Kanan']].map(([v, n]) => `<option value="${v}" ${c.align === v ? 'selected' : ''}>${n}</option>`).join('')}</select><label>Warna garis tepi</label><input id="cOutline" type="color" value="${c.outline || '#17131f'}">${slider('cOutW', 'Ketebalan garis tepi', 0, 12, 1, c.outlineWidth || 0)}`;
    if (c.kind === 'sticker') h += `<label>Emoji</label><input id="cSticker" value="${esc(c.sticker)}" maxlength="8">${slider('cSize', 'Ukuran', 24, 300, 1, c.size)}`;
    if (c.kind === 'text' || c.kind === 'sticker') h += `<label>Animasi masuk</label><select id="cAnim" class="select-control">${[['none', 'Tanpa (fade saja)'], ['zoom', 'Zoom'], ['pop', 'Pop'], ['slide-left', 'Geser dari kiri'], ['slide-right', 'Geser dari kanan'], ['bounce', 'Bounce']].map(([v, n]) => `<option value="${v}" ${c.animation === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
    if (c.kind === 'fx') h += `<label>Efek</label><select id="cFx" class="select-control">${Object.entries(EFFECTS).filter(([k]) => k !== 'none').map(([k, v]) => `<option value="${k}" ${c.effect === k ? 'selected' : ''}>${v}</option>`).join('')}</select>${slider('cInt', 'Intensitas', 0, 100, 1, c.intensity, '%')}`;
    h += `<div class="mini-actions"><button class="secondary" id="cSplit">✂ Potong</button><button class="secondary" id="cDup">Gandakan</button><button class="secondary" id="cDel">Hapus</button></div><div class="hint">Gerak, keyframe, dan transisi ada di panel <b>Gerak</b> dan <b>Transisi</b>.</div>`;
    return h;
  },
  motion() {
    const c = selectedClip();
    if (!c || !['visual', 'text', 'sticker'].includes(c.kind)) return needClip('Pilih klip video, foto, teks, atau stiker di timeline untuk mengatur posisi, ukuran, rotasi, opasitas, dan keyframe.');
    const tr = findClip(c.id).track, local = clamp(state.playhead - c.start, 0, c.duration), has = c.keys && c.keys.length, v = evalProps(c, local), inside = state.playhead >= c.start && state.playhead <= clipEnd(c);
    let h = `${lockedWarn(tr)}${has ? '<div class="empty-note ok">Mode keyframe aktif: perubahan di bawah ditulis ke keyframe pada posisi playhead.</div>' : ''}${slider('mX', 'Posisi X', -50, 150, 1, v.x, '%')}${slider('mY', 'Posisi Y', -50, 150, 1, v.y, '%')}${slider('mS', 'Skala', 5, 400, 1, v.scale, '%')}${slider('mR', 'Rotasi', -360, 360, 1, v.rotation, '°')}${slider('mO', 'Opasitas', 0, 100, 1, v.opacity, '%')}`;
    if (c.kind === 'visual') {
      const m = getMedia(c.mediaId);
      h += `<label>Mode gambar</label><select id="mFit" class="select-control">${[['contain', 'Muat seluruh gambar'], ['cover', 'Penuhi kanvas / crop'], ['stretch', 'Regangkan']].map(([k, n]) => `<option value="${k}" ${c.fit === k ? 'selected' : ''}>${n}</option>`).join('')}</select><div class="mini-actions"><button class="secondary" id="mFx">Cermin horizontal</button><button class="secondary" id="mFy">Cermin vertikal</button></div>`;
      if (m?.type === 'video') h += slider('mSpeed', 'Kecepatan video', 0.25, 4, 0.05, c.speed || 1, '×');
    }
    h += `<div class="keyframe-box"><b>Keyframe animasi</b><p class="hint">Keyframe = titik perubahan. 1) Geser playhead ke awal klip, ketuk “Tambah keyframe”. 2) Geser playhead ke titik lain, ubah posisi/ukuran/rotasi/opasitas — keyframe baru otomatis dibuat. Nilai di antaranya bergerak mulus.</p><div class="keyframe-presets"><button class="secondary" data-kp="fade">Fade masuk</button><button class="secondary" data-kp="zoom">Zoom masuk</button><button class="secondary" data-kp="slide">Geser masuk</button><button class="secondary" data-kp="kenburns">Zoom pelan</button></div><button class="secondary wide" id="addKey" ${inside ? '' : 'disabled'}>◆ Tambah keyframe di ${fmt(state.playhead).slice(0, 8)}</button>${inside ? '' : '<small class="muted">Playhead harus berada di dalam klip.</small>'}<div class="keyframe-list">${(c.keys || []).map((k, i) => `<div class="keyframe-row ${state.sel.keyIndex === i ? 'on' : ''}"><button class="keyframe-jump" data-jump="${i}">◆ ${k.t.toFixed(2)}s · X${Math.round(k.x)} Y${Math.round(k.y)} · ${Math.round(k.scale)}% · ${Math.round(k.rotation)}° · ${Math.round(k.opacity)}%</button><select data-ease="${i}" class="ease-sel">${Object.entries(EASES).map(([e, n]) => `<option value="${e}" ${k.ease === e ? 'selected' : ''}>${n}</option>`).join('')}</select><button data-kf="${i}" aria-label="Hapus keyframe">×</button></div>`).join('') || '<span class="hint">Belum ada keyframe.</span>'}</div>${has ? '<button class="ghost wide" id="clearKeys">Hapus semua keyframe</button>' : ''}</div>`;
    return h;
  },
  transition() {
    const c = selectedClip();
    if (!c || c.kind !== 'visual') return needClip('Pilih klip video/foto di timeline untuk memberi transisi masuk/keluar.');
    const opt = (cur) => Object.entries(TRANSITIONS).map(([k, n]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${n}</option>`).join('');
    return `${lockedWarn(findClip(c.id).track)}<label>Transisi masuk</label><select id="tIn" class="select-control">${opt(c.transIn.type)}</select>${slider('tInD', 'Durasi masuk', 0.1, 3, 0.05, c.transIn.dur, ' dtk')}<label>Transisi keluar</label><select id="tOut" class="select-control">${opt(c.transOut.type)}</select>${slider('tOutD', 'Durasi keluar', 0.1, 3, 0.05, c.transOut.dur, ' dtk')}<button class="primary wide" id="tCross">Crossfade dengan klip sebelumnya</button><button class="secondary wide" id="tAll">Terapkan transisi masuk ke semua klip di track</button><div class="hint">Crossfade menumpangkan awal klip ini ke akhir klip sebelumnya selama durasi masuk. Transisi dihitung sama di pratinjau dan ekspor.</div>`;
  },
  project() {
    const miss = state.media.filter((m) => m.missing);
    return `<b>Kelola proyek</b><p class="hint">Proyek dan media tersimpan otomatis di perangkat ini (IndexedDB). Simpan manual untuk memastikan.</p><div class="mini-actions"><button class="primary" id="saveProject">Simpan sekarang</button><button class="secondary" id="loadProject">Pulihkan tersimpan</button></div><div class="mini-actions"><button class="secondary" id="newProject">Proyek baru</button></div><label>Cadangan</label><div class="mini-actions"><button class="secondary" id="exportJson">Ekspor file proyek (.json)</button><button class="secondary" id="importJson">Buka file proyek</button></div><input id="projectInput" type="file" accept="application/json,.json" hidden>${miss.length ? `<div class="empty-note warn"><b>${miss.length} media hilang:</b><br>${miss.map((m) => esc(m.name)).join('<br>')}<button class="primary wide" id="relinkBtn" style="margin-top:8px">Tautkan ulang media…</button></div><input id="relinkInput" type="file" multiple hidden>` : ''}<label>Ringkasan</label><div class="hint">${state.media.length} media · ${state.tracks.reduce((a, t) => a + t.clips.length, 0)} klip · ${projectDuration().toFixed(1)} dtk · rasio ${state.ratio}</div><div class="hint">File .json hanya berisi susunan timeline; media tidak ikut. Saat dibuka di perangkat lain, tautkan ulang media dengan nama sama.</div>`;
  },
  export() {
    const s = supportedFormats(), { W, H } = outputSize(), dur = projectDuration(), o = state.exportOpts, fm = pickMime(o.format);
    const fmtNote = fm ? `Hasil: <b>${fm.ext.toUpperCase()}</b> (${esc(fm.mime.split(';')[1] || fm.mime)})` : '<b>Perangkat ini tidak mendukung perekaman video.</b>';
    return `<label>Resolusi</label><select id="eRes" class="select-control">${[[540, 'Hemat · 540p'], [720, 'HD · 720p'], [1080, 'Full HD · 1080p']].map(([v, n]) => `<option value="${v}" ${+o.res === v ? 'selected' : ''}>${n}</option>`).join('')}</select><label>Frame rate</label><select id="eFps" class="select-control">${[[24, '24 FPS · Sinematik'], [30, '30 FPS · Standar'], [60, '60 FPS · Halus']].map(([v, n]) => `<option value="${v}" ${+o.fps === v ? 'selected' : ''}>${n}</option>`).join('')}</select><label>Kualitas</label><select id="eQ" class="select-control">${[['standard', 'Standar · 3 Mbps'], ['high', 'Tinggi · 6 Mbps'], ['ultra', 'Sangat tinggi · 10 Mbps']].map(([v, n]) => `<option value="${v}" ${o.quality === v ? 'selected' : ''}>${n}</option>`).join('')}</select><label>Format</label><select id="eFmt" class="select-control"><option value="auto" ${o.format === 'auto' ? 'selected' : ''}>Otomatis (MP4 bila didukung)</option><option value="mp4" ${o.format === 'mp4' ? 'selected' : ''} ${s.mp4 ? '' : 'disabled'}>MP4 / H.264 ${s.mp4 ? '' : '(tidak didukung perangkat ini)'}</option><option value="webm" ${o.format === 'webm' ? 'selected' : ''} ${s.webm ? '' : 'disabled'}>WebM ${s.webm ? '' : '(tidak didukung)'}</option></select><div class="hint">${fmtNote}<br>Ukuran: ${W}×${H} · ${o.fps} FPS · durasi ${dur.toFixed(1)} dtk</div><div id="exportBox"><button class="primary wide" id="doExport" ${isExporting() ? 'disabled' : ''}>Ekspor video</button><button class="ghost wide" id="cancelExport" ${isExporting() ? '' : 'hidden'}>Batalkan</button><div class="progress" id="expProg" ${isExporting() ? '' : 'hidden'}><i style="width:0%"></i></div><div class="hint" id="expInfo">${esc(exportInfo)}</div></div><button class="secondary wide" id="doStill">Simpan frame saat ini (PNG)</button><div class="hint">Ekspor direkam real-time sesuai durasi timeline. <b>Jangan pindah aplikasi atau matikan layar</b> selama proses. Pratinjau dan ekspor memakai mesin render yang sama.</div>`;
  }
};

// ---------- Binding ----------
const lookTarget = () => { const c = selectedClip(); if (c && c.kind === 'visual' && lookScope === 'clip') { c.look = c.look || { ...state.global }; return c.look; } return state.global; };
const selOk = () => { const f = state.sel.clipId && findClip(state.sel.clipId); if (!f) return null; if (f.track.locked) { toast('Track terkunci.'); return null; } return f; };
const addAtPlayhead = (track, clip) => { placeClip(track, clip, state.playhead); select(clip.id); commit(); renderTimeline(); ui.requestRender(); showPanel('clip'); };
function overlayTrack() { return state.tracks.find((t) => t.kind === 'overlay' && !t.locked); }

const BIND = {
  media() {
    const done = () => { renderTimeline(); ui.requestRender(); ui.updatePlayhead(); ui.renderToolbar(); closeSheet(); };
    $('#addMain').onclick = () => pickFiles({ accept: 'image/*,video/*', after: done });
    $('#addLayer').onclick = () => { const tr = state.tracks.find((t) => t.kind === 'visual' && !t.locked); pickFiles({ accept: 'image/*,video/*', track: tr, atPlayhead: true, after: done }); };
    $('#addAud').onclick = () => pickFiles({ accept: 'audio/*', after: () => { done(); ui.restartAudio?.(); } });
    $$('.lib-item').forEach((row) => {
      const m = getMedia(row.dataset.m); if (!m) return;
      row.querySelector('.lib-add')?.addEventListener('click', () => { const c = addClipFromMedia(m, null, false); if (c) { commit(); done(); } });
      row.querySelector('.lib-del')?.addEventListener('click', () => { const n = usedBy(m.id).length; if (n && !confirm(`Media dipakai ${n}× di timeline. Hapus media dan semua kliknya?`)) return; removeMedia(m.id); commit(); renderTimeline(); ui.requestRender(); showPanel('media', false); });
    });
  },
  tracks() {
    const redo = (restartAudio) => { commit(); renderTimeline(); showPanel('tracks', false); ui.requestRender(); if (restartAudio) ui.restartAudio?.(); };
    $('#trV').onclick = () => { const t = addTrack('visual'); state.sel.trackId = t.id; hiTrack = t.id; redo(); toast('Track video baru (tampil di depan).'); };
    $('#trA').onclick = () => { const t = addTrack('audio'); state.sel.trackId = t.id; hiTrack = t.id; redo(); toast('Track audio baru.'); };
    $('#trT').onclick = () => { const t = addTrack('overlay'); state.sel.trackId = t.id; hiTrack = t.id; redo(); toast('Track teks/stiker baru.'); };
    $('#showAll').onchange = (e) => { state.showAllTracks = e.target.checked; renderTimeline(); };
    $$('.trk').forEach((row) => row.querySelectorAll('[data-do]').forEach((b) => b.onclick = () => {
      const t = getTrack(row.dataset.t), d = b.dataset.do; hiTrack = t.id; state.sel.trackId = t.id;
      if (d === 'vis') { t.visible = !t.visible; redo(true); }
      else if (d === 'lock') { t.locked = !t.locked; redo(); }
      else if (d === 'mute') { t.muted = !t.muted; redo(true); }
      else if (d === 'up') { moveTrack(t.id, -1); redo(); }
      else if (d === 'down') { moveTrack(t.id, 1); redo(); }
      else if (d === 'del') { const r = removeTrack(t.id); if (r === 'isi') return toast('Track masih berisi klip. Hapus klipnya dahulu.'); if (r === 'terakhir') return toast('Minimal satu track tiap jenis harus ada.'); state.sel.trackId = null; redo(); }
    }));
  },
  text() {
    $('#textValue').addEventListener('input', (e) => { pendingText = e.target.value; });
    $('#textColor').addEventListener('input', (e) => { textColor = e.target.value; });
    bindSlider('textSize', (v) => { textSize = v; });
    $$('[data-preset]').forEach((b) => b.onclick = () => { const p = { title: [96, 'Judul', 45], sub: [56, 'Subjudul', 60], cap: [40, 'Caption', 86] }[b.dataset.preset]; textSize = p[0]; if (!pendingText.trim() || pendingText === 'Teks baru') pendingText = p[1]; showPanel('text'); });
    $('#addText').onclick = () => { const tr = overlayTrack(); if (!tr) return toast('Tidak ada track teks yang bisa dipakai (terkunci).'); addAtPlayhead(tr, makeTextClip({ text: pendingText.trim() || 'Teks baru', color: textColor, size: textSize }, 0)); toast('Teks ditambahkan.'); };
  },
  stickers() {
    $$('[data-sticker]').forEach((b) => b.onclick = () => { const tr = overlayTrack(); if (!tr) return toast('Track teks & stiker terkunci.'); addAtPlayhead(tr, makeStickerClip(b.dataset.sticker, 0)); toast('Stiker ditambahkan.'); });
    $('#delSticker').onclick = () => { const c = selectedClip(); if (!c || c.kind !== 'sticker') return toast('Pilih klip stiker di timeline.'); deleteSelected(); };
  },
  filters() {
    bindSeg('scope', (v) => { lookScope = v; showPanel(currentPanel); });
    $$('[data-filter]').forEach((b) => b.onclick = () => { if (selectedClip()?.kind === 'visual' && lookScope === 'clip' && !selOk()) return; lookTarget().filter = b.dataset.filter; commit(); ui.requestRender(); showPanel('filters'); });
  },
  adjust() {
    bindSeg('scope', (v) => { lookScope = v; showPanel('adjust'); });
    ['brightness', 'contrast', 'saturation'].forEach((k) => bindSlider(k, (v) => { lookTarget()[k] = v; }, { unit: '%' }));
    $('#resetAdjust').onclick = () => { const l = lookTarget(); l.brightness = l.contrast = l.saturation = 100; commit(); ui.requestRender(); showPanel('adjust'); };
    $('#inheritLook')?.addEventListener('click', () => { const c = selectedClip(); if (c) c.look = null; commit(); ui.requestRender(); showPanel('adjust'); });
  },
  effects() {
    bindSeg('fxTarget', (v) => { fxTarget = v; showPanel('effects'); });
    const c0 = () => selectedClip();
    bindSlider('fxIntensity', (v) => { fxIntensity = v; const c = c0(); if (c?.kind === 'fx') c.intensity = v; else if (fxTarget === 'clip' && c?.kind === 'visual' && c.effect) c.effect.intensity = v; }, { unit: '%' });
    $$('[data-effect]').forEach((b) => b.onclick = () => {
      const kind = b.dataset.effect, c = c0();
      if (fxTarget === 'clip') {
        if (!c || c.kind !== 'visual') return toast('Pilih klip video/foto di timeline terlebih dahulu.');
        if (!selOk()) return; c.effect = kind === 'none' ? null : { kind, intensity: fxIntensity };
      } else if (c?.kind === 'fx') { if (!selOk()) return; if (kind === 'none') { deleteSelected(); return; } c.effect = kind; }
      else { if (kind === 'none') return toast('Pilih klip efek di timeline untuk menghapusnya.'); const tr = state.tracks.find((t) => t.kind === 'fx' && !t.locked); if (!tr) return toast('Track efek terkunci.'); const fx = makeFxClip(kind, 0, Math.min(3, Math.max(1, projectDuration() || 3)), fxIntensity); placeClip(tr, fx, state.playhead); select(fx.id); }
      commit(); renderTimeline(); ui.requestRender(); showPanel('effects');
    });
    $('#fxStart')?.addEventListener('change', (e) => { const f = selOk(); if (!f) return; f.clip.start = Math.max(0, +e.target.value || 0); commit(); renderTimeline(); ui.requestRender(); });
    $('#fxDur')?.addEventListener('change', (e) => { const f = selOk(); if (!f) return; f.clip.duration = Math.max(0.1, +e.target.value || 0.1); commit(); renderTimeline(); ui.requestRender(); });
    $('#fxAll')?.addEventListener('click', () => { const f = selOk(); if (!f) return; f.clip.start = 0; f.clip.duration = Math.max(0.5, projectDuration()); commit(); renderTimeline(); ui.requestRender(); showPanel('effects'); });
  },
  canvas() {
    $$('[data-ratio]').forEach((b) => b.onclick = () => { ui.setRatio(b.dataset.ratio); commit(); showPanel('canvas'); });
    $('#bgColor').addEventListener('input', (e) => { state.background = e.target.value; ui.requestRender(); }); $('#bgColor').addEventListener('change', () => commit());
    bindSlider('imgDur', (v) => { state.imageDuration = v; });
  },
  audio() {
    $('#audioPick').onclick = () => pickFiles({ accept: 'audio/*', track: state.tracks.find((t) => t.kind === 'audio' && !t.locked), after: () => { renderTimeline(); ui.restartAudio?.(); showPanel('audio'); } });
    const c = selectedClip(); if (!c) return;
    bindSlider('aVol', (v) => { c.volume = v; }, { unit: '%', audio: true }); bindSlider('aFi', (v) => { c.fadeIn = v; }, { unit: ' dtk', tl: true, audio: true }); bindSlider('aFo', (v) => { c.fadeOut = v; }, { unit: ' dtk', tl: true, audio: true });
    $('#aMute')?.addEventListener('change', (e) => { c.muted = e.target.checked; commit(); ui.restartAudio?.(); });
    $('#analyzeBeats')?.addEventListener('click', async () => { const b = $('#analyzeBeats'); b.disabled = true; b.textContent = 'Menganalisis…'; try { const n = await analyzeBeats(getMedia(c.mediaId)); commit(); renderTimeline(); ui.requestRender(); toast(`Ditemukan ${n} penanda beat.`); showPanel('audio'); } catch (e) { toast(e.message || 'Analisis beat gagal.'); b.disabled = false; b.textContent = '✦ Analisis ketukan otomatis'; } });
  },
  clip() {
    const c = selectedClip(); if (!c) return; const f = findClip(c.id), tr = f.track;
    const redo = () => { commit(); renderTimeline(); ui.requestRender(); ui.restartAudio?.(); };
    $('#cStart').addEventListener('change', (e) => { if (tr.locked) return; c.start = resolveStart(tr, c, +e.target.value || 0); tr.clips.sort((a, b) => a.start - b.start); redo(); showPanel('clip'); });
    $('#cDur').addEventListener('change', (e) => { if (tr.locked) return; c.duration = clamp(+e.target.value || 0.1, 0.1, Math.max(0.1, maxDurationFor(tr, c))); redo(); showPanel('clip'); });
    $('#cIn')?.addEventListener('change', (e) => { if (tr.locked) return; const m = getMedia(c.mediaId); c.in = clamp(+e.target.value || 0, 0, Math.max(0, (m.duration || 0) - 0.1)); c.duration = Math.min(c.duration, sourceLimit(c)); redo(); showPanel('clip'); });
    bindSlider('cFi', (v) => { c.fadeIn = v; }, { unit: ' dtk', tl: true, audio: true }); bindSlider('cFo', (v) => { c.fadeOut = v; }, { unit: ' dtk', tl: true, audio: true });
    const live = (id, ev, fn) => $('#' + id)?.addEventListener(ev, (e) => { fn(e.target.value); ui.requestRender(); if (ev === 'change') { commit(); renderTimeline(); } });
    $('#cText')?.addEventListener('input', (e) => { c.text = e.target.value; ui.requestRender(); }); $('#cText')?.addEventListener('change', () => { commit(); renderTimeline(); });
    live('cColor', 'input', (v) => { c.color = v; }); $('#cColor')?.addEventListener('change', () => commit());
    live('cFont', 'change', (v) => { c.font = v; }); live('cAlign', 'change', (v) => { c.align = v; }); live('cAnim', 'change', (v) => { c.animation = v; });
    live('cOutline', 'input', (v) => { c.outline = v; }); $('#cOutline')?.addEventListener('change', () => commit());
    live('cSticker', 'change', (v) => { c.sticker = v || '✨'; });
    bindSlider('cSize', (v) => { c.size = v; }); bindSlider('cOutW', (v) => { c.outlineWidth = v; });
    live('cFx', 'change', (v) => { c.effect = v; }); bindSlider('cInt', (v) => { c.intensity = v; }, { unit: '%' });
    $('#cSplit').onclick = splitAtPlayhead; $('#cDup').onclick = duplicateSelected; $('#cDel').onclick = deleteSelected;
  },
  motion() {
    const c = selectedClip(); if (!c || !['visual', 'text', 'sticker'].includes(c.kind)) return; const f = findClip(c.id), tr = f.track;
    const guard = () => !tr.locked;
    const after = () => { renderTimeline(); };
    [['mX', 'x', '%'], ['mY', 'y', '%'], ['mS', 'scale', '%'], ['mR', 'rotation', '°'], ['mO', 'opacity', '%']].forEach(([id, p, u]) => {
      const el = $('#' + id); if (!el) return;
      bindSlider(id, (v) => { if (guard()) setProp(c, p, v); }, { unit: u, tl: !!(c.keys && c.keys.length) || true });
    });
    $('#mFit')?.addEventListener('change', (e) => { if (!guard()) return; c.fit = e.target.value; commit(); ui.requestRender(); });
    $('#mFx')?.addEventListener('click', () => { if (!guard()) return; c.flipX = !c.flipX; commit(); ui.requestRender(); }); $('#mFy')?.addEventListener('click', () => { if (!guard()) return; c.flipY = !c.flipY; commit(); ui.requestRender(); });
    bindSlider('mSpeed', (v) => { if (guard()) { const end = c.duration * (c.speed || 1); c.speed = v; c.duration = Math.min(Math.max(0.1, end / v), maxDurationFor(tr, c)); } }, { unit: '×', tl: true, audio: true });
    $('#addKey')?.addEventListener('click', () => { if (!guard()) return toast('Track terkunci.'); const idx = addKeyframe(c, clamp(state.playhead - c.start, 0, c.duration)); state.sel.keyIndex = idx; commit(); renderTimeline(); showPanel('motion'); toast('Keyframe ditambahkan.'); });
    $$('[data-jump]').forEach((b) => b.onclick = () => { const i = +b.dataset.jump; state.sel.keyIndex = i; ui.seek(c.start + c.keys[i].t); showPanel('motion'); renderTimeline(); });
    $$('[data-ease]').forEach((s) => s.onchange = () => { if (!guard()) return; c.keys[+s.dataset.ease].ease = s.value; commit(); ui.requestRender(); });
    $$('[data-kf]').forEach((b) => b.onclick = () => { if (!guard()) return; c.keys.splice(+b.dataset.kf, 1); state.sel.keyIndex = null; commit(); renderTimeline(); ui.requestRender(); showPanel('motion'); });
    $('#clearKeys')?.addEventListener('click', () => { if (!guard()) return; const v = evalProps(c, clamp(state.playhead - c.start, 0, c.duration)); Object.assign(c, v); c.keys = []; commit(); renderTimeline(); ui.requestRender(); showPanel('motion'); });
    $$('[data-kp]').forEach((b) => b.onclick = () => {
      if (!guard()) return toast('Track terkunci.');
      const kind = b.dataset.kp, base = evalProps(c, 0), d = c.duration, a = Math.min(0.7, d / 2), end = { ...base };
      const mk = (t, o, ease = 'out') => ({ t, ...base, ...o, ease });
      if (kind === 'fade') c.keys = [mk(0, { opacity: 0 }), mk(a, { opacity: base.opacity }, 'linear')];
      if (kind === 'zoom') c.keys = [mk(0, { scale: base.scale * 0.6, opacity: 0 }), mk(a, { scale: base.scale, opacity: base.opacity }, 'linear')];
      if (kind === 'slide') c.keys = [mk(0, { x: base.x - 35, opacity: 0 }), mk(a, { x: base.x, opacity: base.opacity }, 'linear')];
      if (kind === 'kenburns') c.keys = [mk(0, { scale: base.scale }, 'smooth'), mk(d, { scale: base.scale * 1.18 }, 'linear')];
      state.sel.keyIndex = null; commit(); renderTimeline(); ui.requestRender(); showPanel('motion'); toast('Preset animasi diterapkan sebagai keyframe.');
    });
  },
  transition() {
    const c = selectedClip(); if (!c || c.kind !== 'visual') return; const f = findClip(c.id), tr = f.track;
    const done = () => { commit(); renderTimeline(); ui.requestRender(); };
    $('#tIn').onchange = (e) => { if (tr.locked) return; c.transIn.type = e.target.value; done(); showPanel('transition'); };
    $('#tOut').onchange = (e) => { if (tr.locked) return; c.transOut.type = e.target.value; done(); showPanel('transition'); };
    bindSlider('tInD', (v) => { c.transIn.dur = v; }, { unit: ' dtk', tl: true }); bindSlider('tOutD', (v) => { c.transOut.dur = v; }, { unit: ' dtk', tl: true });
    $('#tCross').onclick = () => {
      if (tr.locked) return toast('Track terkunci.');
      const prev = tr.clips.filter((x) => x !== c && clipEnd(x) <= clipEnd(c) && x.start < c.start).sort((a, b) => clipEnd(b) - clipEnd(a))[0];
      if (!prev) return toast('Tidak ada klip sebelumnya di track ini.');
      if (c.transIn.type === 'none') c.transIn.type = 'fade';
      const d = Math.min(c.transIn.dur, prev.duration / 2, c.duration / 2); c.transIn.dur = d; c.start = clipEnd(prev) - d;
      done(); showPanel('transition'); toast('Crossfade diterapkan: klip ditumpangkan selama ' + d.toFixed(2) + ' dtk.');
    };
    $('#tAll').onclick = () => { if (tr.locked) return; tr.clips.forEach((x) => { x.transIn = { ...c.transIn }; }); done(); toast('Transisi diterapkan ke semua klip di track.'); };
  },
  project() {
    $('#saveProject').onclick = async () => { await saveProject(false); };
    $('#loadProject').onclick = async () => { if (state.dirty && !confirm('Perubahan yang belum tersimpan akan hilang. Lanjutkan?')) return; await restoreSaved(); };
    $('#newProject').onclick = async () => { if (!confirm('Mulai proyek baru? Proyek yang sedang dibuka akan dikosongkan (proyek tersimpan tidak dihapus sampai disimpan ulang).')) return; ui.newProject(); };
    $('#exportJson').onclick = exportProjectJson;
    $('#importJson').onclick = () => $('#projectInput').click();
    $('#projectInput').onchange = async (e) => { const f = e.target.files[0]; if (f) await importProjectJson(f); e.target.value = ''; };
    $('#relinkBtn')?.addEventListener('click', () => $('#relinkInput').click());
    $('#relinkInput')?.addEventListener('change', async (e) => { const n = await relink([...e.target.files]); e.target.value = ''; toast(n ? `${n} media berhasil ditautkan.` : 'Tidak ada nama file yang cocok.'); renderTimeline(); ui.requestRender(); showPanel('project'); });
  },
  export() {
    const set = (k, parse = (v) => v) => (e) => { state.exportOpts[k] = parse(e.target.value); commit(); showPanel('export'); };
    $('#eRes').onchange = set('res', Number); $('#eFps').onchange = set('fps', Number); $('#eQ').onchange = set('quality'); $('#eFmt').onchange = set('format');
    $('#cancelExport').onclick = () => cancelExport('Ekspor dibatalkan oleh pengguna.');
    $('#doStill').onclick = async () => { try { const r = await exportStill(); toast(`Frame disimpan (${r.W}×${r.H}).`); } catch (e) { toast(e.message || 'Gagal menyimpan frame.'); } };
    $('#doExport').onclick = runExport;
  }
};

let lastExport = null;
function showResultActions() {
  const info = $('#expInfo'); if (!info || !lastExport) return;
  $('#expActions')?.remove();
  const box = document.createElement('div'); box.id = 'expActions'; box.className = 'mini-actions';
  box.innerHTML = '<button class="primary" id="expSave">⬇ Simpan lagi</button><button class="secondary" id="expShare">↗ Bagikan</button>';
  info.after(box);
  const { blob, name } = lastExport;
  $('#expSave').onclick = async () => { try { toast('Tersimpan di ' + await saveFile(blob, name), 6000); } catch (e) { toast(e.message, 6000); } };
  $('#expShare').onclick = async () => { try { await shareFile(blob, name); } catch (e) { if (e.name !== 'AbortError' && !/cancel/i.test(e.message)) toast(e.message, 6000); } };
}

export async function runExport() {
  if (isExporting()) return;
  lastExport = null;
  showPanel('export');
  const btn = $('#exportBtn'), setUi = (busy) => { $('#doExport') && ($('#doExport').disabled = busy); $('#cancelExport') && ($('#cancelExport').hidden = !busy); $('#expProg') && ($('#expProg').hidden = !busy); if (btn) { btn.disabled = busy && false; } };
  exportInfo = 'Merender… jangan tutup atau pindah dari layar ini.'; $('#expInfo') && ($('#expInfo').textContent = exportInfo);
  btn.textContent = 'Merender…'; setUi(true);
  try {
    const r = await exportVideo({ onProgress: (p) => { const i = $('#expProg i'); if (i) i.style.width = Math.round(p * 100) + '%'; btn.textContent = `Merender ${Math.round(p * 100)}%`; } });
    lastExport = r;
    exportInfo = `Selesai${r.where ? ', tersimpan di ' + r.where : ''}: ${r.name} (${(r.blob.size / 1048576).toFixed(1)} MB, ${r.ext.toUpperCase()}).` + (r.warnings.length ? ' ' + r.warnings.join(' ') : '');
    toast(r.where ? 'Video berhasil diekspor.' : 'Video jadi, tetapi belum tersimpan. Tekan Bagikan.', 4000);
  } catch (e) { exportInfo = e.message || 'Ekspor gagal.'; toast(exportInfo, 5000); }
  finally { btn.textContent = 'Ekspor ↗'; if (currentPanel === 'export') { showPanel('export'); showResultActions(); } ui.requestRender(); ui.updatePlayhead(); }
}

// ---------- Panel manual: semua properti bisa diberi keyframe ----------
const MOVE = [['x', 'Posisi X', -50, 150], ['y', 'Posisi Y', -50, 150], ['scale', 'Zoom', 5, 800], ['rotation', 'Rotasi', -360, 360], ['opacity', 'Opasitas', 0, 100]];
const LOOK = [['cropL', 'Crop kiri', 0, 95], ['cropR', 'Crop kanan', 0, 95], ['cropT', 'Crop atas', 0, 95], ['cropB', 'Crop bawah', 0, 95], ['famt', 'Kekuatan filter', 0, 100], ['br', 'Kecerahan', 0, 200], ['ct', 'Kontras', 0, 200], ['st', 'Saturasi', 0, 300], ['hue', 'Warna (hue)', -180, 180], ['blur', 'Blur', 0, 40], ['sepia', 'Sepia', 0, 100], ['gray', 'Abu-abu', 0, 100]];
const FXP = ['fx', 'Kekuatan efek', 0, 100];
const BLEND = [['source-over', 'Normal'], ...'multiply screen overlay darken lighten color-dodge color-burn hard-light soft-light difference exclusion hue saturation color luminosity lighter'.split(' ').map((m) => [m, m === 'lighter' ? 'add' : m])];
const pick = (...ids) => ids.map((id) => [...MOVE, ...LOOK].find((r) => r[0] === id));
const GROUPS = {
  'Move & Transform': [...pick('x', 'y', 'scale', 'rotation'), ['sx', 'Lebar', 1, 300], ['sy', 'Tinggi', 1, 300], ['skx', 'Miring X', -60, 60], ['sky', 'Miring Y', -60, 60]],
  'Gerak otomatis': [['wig', 'Getar (wiggle)', 0, 20], ['swing', 'Ayun', 0, 90], ['pulse', 'Denyut', 0, 60], ['wspd', 'Kecepatan', 0, 15], ['spin', 'Putar terus (°/dtk)', -720, 720]],
  'Blending & Opacity': pick('opacity'),
  'Crop': pick('cropL', 'cropR', 'cropT', 'cropB'),
  'Warna': [...pick('famt', 'br', 'ct', 'st', 'hue', 'sepia', 'gray'), ['invert', 'Negatif', 0, 100], ['tint', 'Tint', 0, 100]],
  'Blur & Distorsi': [...pick('blur'), ['pix', 'Piksel', 0, 80], ['vig', 'Vinyet', 0, 100]],
  'Bingkai & Bayangan': [['radius', 'Sudut bulat', 0, 100], ['border', 'Tebal bingkai', 0, 60], ['shadow', 'Blur bayangan', 0, 80], ['sdist', 'Jarak bayangan', -60, 60]],
  'Chroma Key': [['keyTol', 'Toleransi (0 = mati)', 0, 100]],
  'Efek': [FXP]
};
const COLORS = { 'Warna': ['tintColor', 'Warna tint', '#8b5cf6'], 'Bingkai & Bayangan': ['borderColor', 'Warna bingkai', '#ffffff'], 'Chroma Key': ['keyColor', 'Warna yang dihapus', '#00ff00'] };
const opened = new Set(['Move & Transform']);
const groupsFor = (c) => Object.keys(GROUPS).filter((g) => (c.kind === 'fx' ? g === 'Efek' : g === 'Efek' ? c.kind === 'visual' && c.effect && c.effect.kind !== 'none' : c.kind === 'visual' || ['Move & Transform', 'Gerak otomatis', 'Blending & Opacity'].includes(g)));
const fineList = (c) => groupsFor(c).flatMap((g) => GROUPS[g]);
const localT = (c) => clamp(state.playhead - c.start, 0, c.duration);
RENDER.fine = () => {
  const c = selectedClip(); if (!c || c.kind === 'audio') return needClip();
  const v = evalProps(c, localT(c)), at = keyAt(c, localT(c)), n = (c.keys || []).length;
  return `<div class="mini-actions"><button class="secondary" id="kPrev">◀</button><button class="primary" id="kToggle">${at >= 0 ? '◆ Hapus keyframe' : '◇ Tambah keyframe'}</button><button class="secondary" id="kNext">▶</button></div><div class="hint">${n} keyframe. Setelah ada keyframe, geser waktu lalu ubah nilai: keyframe baru dibuat otomatis.</div>`
    + (at >= 0 ? `<label>Gerakan menuju keyframe berikutnya</label><select id="kEase" class="select-control">${Object.entries(EASE_NAMES).map(([k, t]) => `<option value="${k}" ${c.keys[at].ease === k ? 'selected' : ''}>${t}</option>`).join('')}</select>` : '')
    + groupsFor(c).map((g) => {
      const col = c.kind === 'visual' && COLORS[g];
      return `<details class="fx-group" data-g="${g}" ${opened.has(g) || c.kind === 'fx' ? 'open' : ''}><summary>${g}</summary>`
        + (g === 'Blending & Opacity' ? `<label>Mode campur</label><select id="kBlend" class="select-control">${BLEND.map(([k, t]) => `<option value="${k}" ${(c.blend || 'source-over') === k ? 'selected' : ''}>${t}</option>`).join('')}</select>` : '')
        + (col ? `<label>${col[1]}</label><input type="color" data-color="${col[0]}" value="${c[col[0]] || col[2]}">` : '')
        + GROUPS[g].map(([p, t, a, b]) => slider('k_' + p, t, a, b, 1, v[p])).join('') + '</details>';
    }).join('') + '<button class="secondary wide" id="kReset">Reset semua efek</button>';
};
BIND.fine = () => {
  const c = selectedClip(); if (!c || c.kind === 'audio') return;
  const locked = findClip(c.id).track.locked; if (locked) { $$('#panelContent button, #panelContent input, #panelContent select').forEach((el) => (el.disabled = true)); return; }
  const done = () => { commit(); renderTimeline(); ui.requestRender(); showPanel('fine'); };
  fineList(c).forEach(([p]) => bindSlider('k_' + p, (val) => setProp(c, p, val), { tl: true }));
  $('#kToggle').onclick = () => { const i = keyAt(c, localT(c)); if (i >= 0) { if (c.keys.length === 1) Object.assign(c, evalProps(c, localT(c))); c.keys.splice(i, 1); } else addKeyframe(c, localT(c)); done(); };
  const jump = (k) => { if (k) { ui.seek(c.start + k.t); showPanel('fine'); } };
  $('#kPrev').onclick = () => jump([...(c.keys || [])].reverse().find((k) => k.t < localT(c) - 0.05));
  $('#kNext').onclick = () => jump((c.keys || []).find((k) => k.t > localT(c) + 0.05));
  $('#kEase')?.addEventListener('change', (e) => { c.keys[keyAt(c, localT(c))].ease = e.target.value; done(); });
  $('#kBlend')?.addEventListener('change', (e) => { c.blend = e.target.value; done(); });
  $$('.fx-group').forEach((d) => d.addEventListener('toggle', () => opened[d.open ? 'add' : 'delete'](d.dataset.g)));
  $$('[data-color]').forEach((el) => { el.oninput = () => { c[el.dataset.color] = el.value; ui.requestRender(); }; el.onchange = () => commit(); });
  $('#kReset').onclick = () => { delete c.blend; for (const [p] of fineList(c).filter((r) => !['x', 'y', 'scale'].includes(r[0]))) { delete c[p]; (c.keys || []).forEach((k) => delete k[p]); } done(); };
};
