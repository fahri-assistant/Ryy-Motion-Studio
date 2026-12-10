// Penyimpanan proyek: IndexedDB (media + timeline), autosave, JSON, migrasi dari format v4.
import { state, toast, resetHistory, select, ui, defaultTracks, uid, makeTextClip, makeFxClip } from './core.js';
import { readMedia } from './media.js';
import { clearVideos } from './render.js';
import { stopTimeline } from './audio.js';

const DB = 'ryy-motion-projects', STORE = 'projects', KEY = 'latest';
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
  });
}
// Di APK (Capacitor), WebView mengabaikan unduhan blob: file harus ditulis lewat plugin Filesystem.
const isNative = () => !!window.Capacitor?.isNativePlatform?.();
const toBase64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
async function writeNative(blob, path, directory) {
  const fs = window.Capacitor.Plugins?.Filesystem;
  if (!fs) throw new Error('Plugin penyimpanan belum terpasang di APK. Build ulang APK dari source terbaru.');
  const CHUNK = 3 * 256 * 1024; // kelipatan 3 agar potongan base64 tetap valid
  await fs.writeFile({ path, directory, recursive: true, data: await toBase64(blob.slice(0, CHUNK)) });
  for (let i = CHUNK; i < blob.size; i += CHUNK) await fs.appendFile({ path, directory, data: await toBase64(blob.slice(i, i + CHUNK)) });
  return (await fs.getUri({ path, directory })).uri;
}
// Mengembalikan keterangan lokasi file untuk ditampilkan ke pengguna.
export async function saveFile(blob, name) {
  if (!isNative()) { downloadBlob(blob, name); return 'folder Download'; }
  const unique = name.replace(/(\.\w+)$/, `-${Date.now()}$1`);
  try { await window.Capacitor.Plugins?.Filesystem?.requestPermissions?.(); } catch {}
  try { await writeNative(blob, 'RyyMotion/' + unique, 'DOCUMENTS'); return 'Dokumen/RyyMotion/' + unique; }
  catch (e) { throw new Error(`Gagal menyimpan ke Dokumen (${e.message || e}). Tekan "Bagikan" untuk menyimpannya lewat aplikasi lain.`); }
}
export async function shareFile(blob, name) {
  if (isNative()) {
    const share = window.Capacitor.Plugins?.Share;
    if (!share) throw new Error('Plugin Bagikan belum terpasang di APK.');
    const uri = await writeNative(blob, name, 'CACHE');
    await share.share({ title: name, files: [uri] }); return;
  }
  const file = new File([blob], name, { type: blob.type });
  if (!navigator.canShare?.({ files: [file] })) throw new Error('Browser ini tidak mendukung Bagikan. Gunakan tombol Simpan.');
  await navigator.share({ files: [file] });
}
export function downloadBlob(blob, name) {
  if (!blob) throw new Error('Tidak dapat membuat file.');
  if (isNative()) { saveFile(blob, name).then((w) => toast('Tersimpan di ' + w, 6000)).catch((e) => toast(e.message, 6000)); return; }
  const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 8000);
}
export function serialize(withFiles) {
  return {
    format: 'ryy-motion', version: 5, savedAt: Date.now(),
    ratio: state.ratio, background: state.background, global: state.global, exportOpts: state.exportOpts, imageDuration: state.imageDuration, nextId: state.nextId,
    tracks: JSON.parse(JSON.stringify(state.tracks)),
    media: state.media.map((m) => ({ id: m.id, name: m.name, type: m.type, duration: m.duration, width: m.width, height: m.height, size: m.size, lastModified: m.lastModified, beats: m.beats || null, ...(withFiles ? { file: m.file } : {}) }))
  };
}
async function idb(mode, fn) {
  const db = await openDB();
  try { return await new Promise((resolve, reject) => { const tx = db.transaction(STORE, mode); const r = fn(tx.objectStore(STORE)); tx.oncomplete = () => resolve(r && r.result); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); }); }
  finally { db.close(); }
}
export async function saveProject(silent = false) {
  try {
    const payload = serialize(true);
    await idb('readwrite', (s) => s.put(payload, KEY));
    state.dirty = false; setSaveLabel('Tersimpan ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }));
    if (!silent) toast('Proyek dan media tersimpan di perangkat ini.');
    return true;
  } catch (e) {
    setSaveLabel('Gagal menyimpan');
    toast('Gagal menyimpan: ruang penyimpanan penuh atau diblokir. Gunakan "Ekspor file proyek (.json)" sebagai cadangan.', 6000);
    return false;
  }
}
export async function loadSaved() { try { return await idb('readonly', (s) => s.get(KEY)); } catch { return null; } }
export async function hasSaved() { const p = await loadSaved(); return !!(p && (p.tracks || p.multiTrack)); }
export async function clearSaved() { try { await idb('readwrite', (s) => s.delete(KEY)); } catch {} }
function setSaveLabel(t) { const el = document.getElementById('saveState'); if (el) el.textContent = t; }
let timer = 0;
export function scheduleAutosave() { setSaveLabel('Menyimpan…'); clearTimeout(timer); timer = setTimeout(() => saveProject(true), 1500); }

// Migrasi dari format v4 (editor lama berbasis mediaIndex).
function migrateV4(p) {
  const media = [], idxMap = [];
  (p.media || []).forEach((m, i) => { const id = 'm' + (i + 1); idxMap[i] = id; media.push({ id, name: m.name, type: m.type, file: m.file, duration: 0, size: m.file?.size, lastModified: m.file?.lastModified }); });
  const tracks = defaultTracks(); let n = media.length;
  const aud = tracks.find((t) => t.kind === 'audio'), txt = tracks.find((t) => t.kind === 'overlay'), fx = tracks.find((t) => t.kind === 'fx');
  const lanes = p.multiTrack?.lanes || [];
  const vis = lanes.filter((l) => l.kind === 'visual').reverse();
  const vtracks = tracks.filter((t) => t.kind === 'visual').slice().reverse(); // v1 dulu
  vis.forEach((l, i) => {
    let tr = vtracks[i]; if (!tr) { tr = { id: 'v' + (i + 1), name: 'Video ' + (i + 1), kind: 'visual', visible: l.visible !== false, locked: false, muted: false, clips: [] }; tracks.splice(tracks.findIndex((t) => t.kind === 'visual'), 0, tr); }
    tr.visible = l.visible !== false;
    (l.clips || []).forEach((c) => { const mid = idxMap[c.mediaIndex]; if (!mid) return; const m = media.find((x) => x.id === mid); tr.clips.push({ id: uid(), kind: 'visual', mediaId: mid, start: c.start, duration: c.duration, in: c.sourceOffset || 0, speed: 1, x: 50, y: 50, scale: 100, rotation: 0, opacity: c.opacity ?? 100, flipX: false, flipY: false, fit: p.settings?.fit || 'contain', fadeIn: c.fadeIn || 0, fadeOut: c.fadeOut || 0, volume: 100, muted: false, look: null, effect: null, transIn: { type: 'none', dur: 0.5 }, transOut: { type: 'none', dur: 0.5 }, keys: [] }); });
  });
  (lanes.find((l) => l.kind === 'audio')?.clips || []).forEach((c) => { if (!c.file) return; const id = 'm' + (++n); media.push({ id, name: c.file.name, type: 'audio', file: c.file, duration: 0, size: c.file.size, lastModified: c.file.lastModified }); aud.clips.push({ id: uid(), kind: 'audio', mediaId: id, start: c.start, duration: c.duration, in: c.sourceOffset || 0, speed: 1, volume: c.volume ?? 100, fadeIn: c.fadeIn || 0, fadeOut: c.fadeOut || 0 }); });
  (p.overlayLayers || []).forEach((l) => {
    const base = l.type === 'text' ? makeTextClip({ text: l.text, color: l.color, size: l.size, font: l.font, align: l.align, outline: l.outline, outlineWidth: l.outlineWidth || 0, animation: l.animation || 'none' }, l.start) : { id: uid(), kind: 'sticker', sticker: l.sticker, size: l.size, animation: l.animation || 'none', start: l.start, duration: 3, x: 50, y: 50, scale: 100, rotation: 0, opacity: 100, fadeIn: 0.2, fadeOut: 0.2, keys: [] };
    Object.assign(base, { x: l.x, y: l.y, opacity: l.opacity ?? 100, duration: Math.max(0.1, l.end - l.start), keys: (l.keyframes || []).map((k) => ({ t: Math.max(0, k.time - l.start), x: k.x, y: k.y, scale: (k.size / (l.size || 54)) * 100, rotation: 0, opacity: l.opacity ?? 100, ease: 'linear' })) });
    txt.clips.push(base);
  });
  const total = Math.max(5, ...tracks.flatMap((t) => t.clips.map((c) => c.start + c.duration)));
  if (p.settings?.text?.trim()) txt.clips.push(makeTextClip({ text: p.settings.text, color: p.settings.textColor, size: p.settings.fontSize, y: p.settings.textY }, 0));
  if (p.settings?.effect && p.settings.effect !== 'none') fx.clips.push(makeFxClip(p.settings.effect, 0, total, p.settings.effectIntensity ?? 65));
  const s = p.settings || {};
  return { ratio: p.ratio, background: s.background, global: { filter: s.filter || 'none', brightness: s.brightness ?? 100, contrast: s.contrast ?? 100, saturation: s.saturation ?? 100 }, exportOpts: { res: +p.exportResolution || 720, fps: p.exportFps || 30, quality: 'high', format: 'auto' }, imageDuration: 3, tracks, media, nextId: 1000 };
}

export async function applyProject(payload) {
  stopTimeline(); clearVideos();
  state.media.forEach((m) => { try { URL.revokeObjectURL(m.url); } catch {} });
  const d = payload.tracks ? payload : migrateV4(payload);
  const media = [];
  for (const m of d.media || []) {
    if (m.file) { try { const fresh = await readMedia(m.file, m.id); fresh.beats = m.beats || null; media.push(fresh); continue; } catch (e) { toast(e.message); } }
    media.push({ id: m.id, name: m.name, type: m.type, duration: m.duration || 0, width: m.width || 0, height: m.height || 0, size: m.size, lastModified: m.lastModified, beats: m.beats || null, url: '', file: null, missing: true });
  }
  state.media = media; state.tracks = d.tracks; state.ratio = d.ratio || '16:9'; state.background = d.background || '#080a10';
  state.global = d.global || state.global; state.exportOpts = { ...state.exportOpts, ...(d.exportOpts || {}) }; state.imageDuration = d.imageDuration || 3;
  state.nextId = Math.max(d.nextId || 1, ...state.tracks.flatMap((t) => t.clips.map((c) => parseInt(String(c.id).replace(/\D/g, ''), 10) || 0)), 1) + 1;
  state.playhead = 0; select(null); state.sel.trackId = null; state.dirty = false;
  resetHistory(); ui.onRestore(); ui.setRatio?.(state.ratio);
  return media.filter((m) => m.missing).length;
}
export async function restoreSaved() {
  const p = await loadSaved(); if (!p) { toast('Belum ada proyek tersimpan di perangkat ini.'); return false; }
  const missing = await applyProject(p);
  toast(missing ? `Proyek dipulihkan, ${missing} media hilang. Buka panel Proyek → Tautkan ulang media.` : 'Proyek berhasil dipulihkan.', missing ? 5000 : 2800);
  return true;
}
export function exportProjectJson() {
  downloadBlob(new Blob([JSON.stringify(serialize(false), null, 2)], { type: 'application/json' }), 'ryy-motion-project.json');
  toast('File proyek (.json) diunduh. Media tidak ikut tersimpan: tautkan ulang saat dibuka.');
}
export async function importProjectJson(file) {
  try {
    const d = JSON.parse(await file.text());
    if (d.format !== 'ryy-motion' && d.app !== 'Ryy Motion') throw new Error('x');
    if (d.app === 'Ryy Motion' && !d.tracks) throw new Error('File proyek versi lama (v4) tanpa timeline tidak dapat dimuat.');
    const missing = await applyProject(d);
    toast(missing ? `Proyek dimuat. ${missing} media perlu ditautkan ulang (panel Proyek).` : 'Proyek dimuat.', 5000);
  } catch (e) { toast(e.message && e.message !== 'x' ? e.message : 'File proyek tidak valid.'); }
}
