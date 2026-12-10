// Impor media: metadata dibaca dulu agar durasi klip akurat sebelum masuk timeline.
import { state, toast, showNotice, uid, getTrack, select, commit, makeVisualClip, makeAudioClip, placeClip, clipEnd, findClip } from './core.js';

const EXT = { mp4: 'video', m4v: 'video', mov: 'video', webm: 'video', mkv: 'video', '3gp': 'video', jpg: 'image', jpeg: 'image', png: 'image', webp: 'image', gif: 'image', bmp: 'image', avif: 'image', mp3: 'audio', wav: 'audio', ogg: 'audio', oga: 'audio', m4a: 'audio', aac: 'audio', flac: 'audio', opus: 'audio' };
export function detectType(file) {
  const t = (file.type || '').split('/')[0]; if (['video', 'image', 'audio'].includes(t)) return t;
  return EXT[(file.name.split('.').pop() || '').toLowerCase()] || null;
}
function withTimeout(p, ms, msg) { return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]); }
const holderEl = (() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:-9999px;top:0;width:2px;height:2px;overflow:hidden;opacity:0;pointer-events:none'; document.body.append(d); return d; })();
const ERR_TXT = { 1: 'pembacaan dibatalkan', 2: 'kesalahan jaringan/baca file', 3: 'file rusak atau tidak dapat didekode', 4: 'format/codec tidak didukung browser ini' };
// Baca metadata video/audio. Video harus bisa didekode frame pertamanya (menangkap codec yang tidak didukung, mis. HEVC/H.265).
function probeAV(type, url, name) {
  return new Promise((resolve, reject) => {
    const el = document.createElement(type === 'video' ? 'video' : 'audio');
    el.preload = 'auto'; el.muted = true; el.playsInline = true; el.setAttribute('playsinline', ''); holderEl.append(el);
    let done = false, timer = 0;
    const end = (fn, v) => { if (done) return; done = true; clearTimeout(timer); el.onloadedmetadata = el.onloadeddata = el.onerror = el.ondurationchange = null; try { el.removeAttribute('src'); el.load(); } catch {} el.remove(); fn(v); };
    const finish = () => {
      let d = el.duration;
      if (type === 'video' && !el.videoWidth) return end(reject, new Error(`${name}: suara terbaca tetapi gambar video tidak dapat didekode (codec video tidak didukung, biasanya HEVC/H.265 atau 10-bit/HDR).`));
      end(resolve, { duration: Number.isFinite(d) ? d : 0, width: el.videoWidth || 0, height: el.videoHeight || 0 });
    };
    timer = setTimeout(() => end(reject, new Error(`${name}: terlalu lama dibaca (lebih dari 40 detik). File mungkin terlalu besar atau formatnya tidak didukung.`)), 40000);
    el.onerror = () => end(reject, new Error(`${name}: ${ERR_TXT[el.error?.code] || 'tidak dapat dibuka'}${el.error?.code === 4 ? ' (coba video H.264/MP4)' : ''}.`));
    const ready = () => {
      if (!Number.isFinite(el.duration) || el.duration === 0) { // beberapa MP4/WebM tidak melaporkan durasi di awal
        el.ondurationchange = () => { if (Number.isFinite(el.duration) && el.duration > 0) { el.currentTime = 0; finish(); } };
        try { el.currentTime = 1e7; } catch {}
        setTimeout(finish, 4000); return;
      }
      finish();
    };
    if (type === 'video') el.onloadeddata = ready; else el.onloadedmetadata = ready;
    el.src = url;
    try { el.load(); } catch {}
  });
}
export async function readMedia(file, forcedId) {
  const type = detectType(file);
  if (!type) throw new Error(`${file.name}: format file tidak didukung.`);
  const url = URL.createObjectURL(file);
  const media = { id: forcedId || uid('m'), name: file.name, type, file, url, duration: 0, width: 0, height: 0, missing: false, size: file.size, lastModified: file.lastModified };
  try {
    if (type === 'image') {
      const img = new Image(); img.src = url;
      await withTimeout(new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error(`${file.name}: gambar tidak dapat dibaca.`)); }), 20000, `${file.name}: gambar terlalu lama dibuka.`);
      media.image = img; media.width = img.naturalWidth; media.height = img.naturalHeight;
    } else Object.assign(media, await probeAV(type, url, file.name));
  } catch (e) { URL.revokeObjectURL(url); throw e; }
  return media;
}
export function defaultTrackFor(type) {
  const sel = getTrack(state.sel.trackId);
  if (type === 'audio') return (sel && sel.kind === 'audio' && !sel.locked && sel) || state.tracks.find((t) => t.kind === 'audio' && !t.locked) || null;
  if (sel && sel.kind === 'visual' && !sel.locked) return sel;
  const vis = state.tracks.filter((t) => t.kind === 'visual' && !t.locked); return vis[vis.length - 1] || null;
}
export function addClipFromMedia(media, track, atPlayhead = false) {
  track = track || defaultTrackFor(media.type === 'audio' ? 'audio' : 'visual');
  if (!track) { toast('Tidak ada track yang tersedia (semua terkunci).'); return null; }
  if (track.locked) { toast('Track terkunci.'); return null; }
  if ((media.type === 'audio') !== (track.kind === 'audio')) { toast(media.type === 'audio' ? 'File audio hanya bisa ditaruh di track audio.' : 'Video/foto hanya bisa ditaruh di track video.'); return null; }
  const end = track.clips.reduce((m, c) => Math.max(m, clipEnd(c)), 0);
  const clip = media.type === 'audio' ? makeAudioClip(media, 0) : makeVisualClip(media, 0);
  placeClip(track, clip, atPlayhead ? state.playhead : end);
  select(clip.id); return clip;
}
export async function importFiles(files, track = null, atPlayhead = false) {
  const list = [...files]; const added = []; const errors = [];
  for (const [i, f] of list.entries()) {
    toast(`Membaca ${i + 1}/${list.length}: ${f.name}…`, 60000);
    try {
      const media = await readMedia(f); state.media.push(media);
      const clip = addClipFromMedia(media, track && ((media.type === 'audio') === (track.kind === 'audio')) ? track : null, atPlayhead);
      if (clip) added.push(clip);
    } catch (e) { errors.push(e.message || String(e)); }
  }
  if (added.length) commit();
  if (errors.length) { toast(`${added.length} berhasil, ${errors.length} gagal.`, 3000); showNotice(`${errors.length} file tidak dapat diimpor`, [...errors, 'Tips: gunakan video MP4 (H.264). Video HEVC/H.265 dari kamera HP perlu dimatikan dari pengaturan kamera ("Efisiensi tinggi") atau dikonversi.']); }
  else if (added.length) toast(`${added.length} klip ditambahkan ke timeline.`);
  else toast('Tidak ada file yang dipilih.');
  return added;
}
export function usedBy(mediaId) { const out = []; for (const t of state.tracks) for (const c of t.clips) if (c.mediaId === mediaId) out.push(c); return out; }
export function removeMedia(mediaId) {
  state.media = state.media.filter((m) => { if (m.id !== mediaId) return true; try { URL.revokeObjectURL(m.url); } catch {} return false; });
  for (const t of state.tracks) t.clips = t.clips.filter((c) => c.mediaId !== mediaId);
  if (state.sel.clipId && !findClip(state.sel.clipId)) select(null);
}
// Tautkan ulang media yang hilang (setelah buka file proyek JSON) berdasarkan nama (+ukuran bila sama).
export async function relink(files) {
  const missing = state.media.filter((m) => m.missing); let n = 0;
  for (const f of files) {
    const m = missing.find((x) => x.name === f.name && (!x.size || x.size === f.size)) || missing.find((x) => x.name === f.name);
    if (!m) continue;
    try { const fresh = await readMedia(f, m.id); Object.assign(m, fresh, { missing: false }); n++; } catch (e) { toast(e.message); }
  }
  if (n) { for (const t of state.tracks) for (const c of t.clips) { const m = state.media.find((x) => x.id === c.mediaId); if (m && !m.missing && (m.type === 'video' || m.type === 'audio') && m.duration) c.duration = Math.min(c.duration, Math.max(0.1, (m.duration - (c.in || 0)) / (c.speed || 1))); } commit(); }
  return n;
}

// Pemilih file standar (dipakai tombol impor di mana pun).
export function pickFiles({ accept, track = null, atPlayhead = false, after } = {}) {
  const x = document.createElement('input'); x.type = 'file'; x.multiple = true; x.hidden = true;
  // Sebagian pemilih file Android hanya memakai jenis pertama dari accept, sehingga video tersembunyi.
  if (!(/Android/i.test(navigator.userAgent) && /video/.test(accept))) x.accept = accept;
  document.body.append(x); // input di luar DOM bisa kehilangan event change di WebView
  x.onchange = async () => { x.remove(); const files = [...x.files]; if (files.length) { await importFiles(files, track, atPlayhead); after?.(); } };
  x.click();
}
