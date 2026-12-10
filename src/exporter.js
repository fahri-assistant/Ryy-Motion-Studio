// Ekspor: memakai renderFrame() + transport yang sama dengan pratinjau, direkam via MediaRecorder.
import { state, clamp, projectDuration, toast, BASE } from './core.js';
import { renderFrame } from './render.js';
import { playTimeline, stopTimeline, prepareFrame, exportStream, setSpeakers, resumeAC, prepareAudio, loadBuffers, hasAudible, getAC } from './audio.js';
import { downloadBlob, saveFile } from './storage.js';

const CANDIDATES = {
  mp4: ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1.4D401E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4'],
  webm: ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
};
export function supportedFormats() {
  const ok = (k) => (window.MediaRecorder ? CANDIDATES[k].find((m) => MediaRecorder.isTypeSupported(m)) || null : null);
  return { mp4: ok('mp4'), webm: ok('webm') };
}
export function pickMime(choice) {
  const s = supportedFormats();
  if (choice === 'mp4') return s.mp4 ? { mime: s.mp4, ext: 'mp4' } : null;
  if (choice === 'webm') return s.webm ? { mime: s.webm, ext: 'webm' } : null;
  if (s.mp4) return { mime: s.mp4, ext: 'mp4' };
  if (s.webm) return { mime: s.webm, ext: 'webm' };
  return null;
}
export function outputSize(res = state.exportOpts.res) {
  const [w, h] = state.ratio.split(':').map(Number), r = Number(res);
  const even = (n) => Math.max(2, Math.round(n / 2) * 2);
  return w >= h ? { W: even(r * w / h), H: even(r) } : { W: even(r), H: even(r * h / w) };
}
export function previewSize() {
  const [w, h] = state.ratio.split(':').map(Number);
  return w >= h ? { W: BASE, H: Math.round(BASE * h / w) } : { W: Math.round(BASE * w / h), H: BASE };
}

// ---------- Perbaikan durasi WebM (MediaRecorder tidak menulis Duration) ----------
export async function fixWebmDuration(blob, durSec) {
  try {
    const head = new Uint8Array(await blob.slice(0, 16384).arrayBuffer());
    const rv = (i) => { let len = 1, m = 0x80; while (len <= 8 && !(head[i] & m)) { len++; m >>= 1; } if (len > 8) return null; let v = head[i] & (m - 1), unk = (head[i] & (m - 1)) === m - 1; for (let j = 1; j < len; j++) { v = v * 256 + head[i + j]; if (head[i + j] !== 0xff) unk = false; } return { len, val: v, unk }; };
    const rid = (i) => { let len = 1, m = 0x80; while (len <= 4 && !(head[i] & m)) { len++; m >>= 1; } let v = 0; for (let j = 0; j < len; j++) v = v * 256 + head[i + j]; return { len, val: v }; };
    const eh = rid(0); if (eh.val !== 0x1A45DFA3) return blob;
    const es = rv(eh.len); let p = eh.len + es.len + es.val;
    const sg = rid(p); if (sg.val !== 0x18538067) return blob;
    const ss = rv(p + sg.len), segData = p + sg.len + ss.len;
    let q = segData, info = null;
    while (q < head.length - 12) {
      const id = rid(q), sz = rv(q + id.len); if (!sz || sz.unk) break; const ds = q + id.len + sz.len;
      if (id.val === 0x1549A966) { info = { start: q, ds, size: sz.val, idLen: id.len, szLen: sz.len }; break; }
      q = ds + sz.val;
    }
    if (!info || info.ds + info.size > head.length) return blob;
    let scale = 1000000, c = info.ds;
    while (c < info.ds + info.size) {
      const id = rid(c), sz = rv(c + id.len), ds = c + id.len + sz.len;
      if (id.val === 0x4489) return blob; // sudah ada
      if (id.val === 0x2AD7B1) { let v = 0; for (let j = 0; j < sz.val; j++) v = v * 256 + head[ds + j]; scale = v; }
      c = ds + sz.val;
    }
    const dur = new Uint8Array(11); dur.set([0x44, 0x89, 0x88]); new DataView(dur.buffer).setFloat64(3, durSec * 1e9 / scale);
    const size8 = (n) => { const b = new Uint8Array(8); b[0] = 0x01; for (let i = 7; i >= 1; i--) { b[i] = n % 256; n = Math.floor(n / 256); } return b; };
    const oldInfoTotal = info.idLen + info.szLen + info.size, newSize = info.size + dur.length, newInfoTotal = info.idLen + 8 + newSize;
    const parts = [head.slice(0, p + sg.len)];
    parts.push(ss.unk ? head.slice(p + sg.len, segData) : size8(ss.val + (newInfoTotal - oldInfoTotal)));
    parts.push(head.slice(segData, info.start), head.slice(info.start, info.start + info.idLen), size8(newSize), head.slice(info.ds, info.ds + info.size), dur, blob.slice(info.ds + info.size));
    return new Blob(parts, { type: blob.type });
  } catch { return blob; }
}

// ---------- Ekspor video ----------
let current = null;
export const isExporting = () => !!current;
export function cancelExport(reason = 'Ekspor dibatalkan.') { if (current) current.cancel(reason); }

export async function exportVideo({ onProgress } = {}) {
  if (current) throw new Error('Ekspor sedang berjalan.');
  const dur = projectDuration();
  if (!dur) throw new Error('Timeline masih kosong. Tambahkan video, foto, atau audio terlebih dahulu.');
  if (!window.MediaRecorder) throw new Error('Browser/WebView ini tidak mendukung perekaman video (MediaRecorder).');
  const fmt = pickMime(state.exportOpts.format);
  if (!fmt) throw new Error(state.exportOpts.format === 'mp4' ? 'Perangkat ini tidak mendukung MP4. Pilih format WebM.' : 'Perangkat ini tidak mendukung ekspor video.');
  const { W, H } = outputSize(), fps = clamp(+state.exportOpts.fps || 30, 12, 60);
  const bitrate = Math.round({ standard: 3e6, high: 6e6, ultra: 10e6 }[state.exportOpts.quality] * (W * H) / (1280 * 720));
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const octx = out.getContext('2d');
  const prevHead = state.playhead; let recorder = null, stream = null, wake = null, cancelled = null, ended = false, finish = () => {};
  const job = { cancel: (r) => { cancelled = r || 'Ekspor dibatalkan.'; stopTimeline(); if (recorder && recorder.state !== 'inactive') { try { recorder.stop(); } catch {} } finish(); } };
  current = job; state.exporting = true; stopTimeline();
  const warnings = [];
  try {
    await resumeAC();
    const bad = await prepareAudio(); await loadBuffers(); if (bad.length) warnings.push(`Suara dilewati (tidak terbaca): ${bad.join(', ')}`);
    stream = out.captureStream(fps);
    if (hasAudible() && getAC()) { const as = exportStream(); as?.getAudioTracks().forEach((t) => stream.addTrack(t)); setSpeakers(false); }
    try { wake = await navigator.wakeLock?.request('screen'); } catch {}
    const chunks = [];
    recorder = new MediaRecorder(stream, { mimeType: fmt.mime, videoBitsPerSecond: bitrate, audioBitsPerSecond: 160000 });
    recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const stopped = new Promise((res, rej) => { recorder.onstop = res; recorder.onerror = () => rej(new Error('Perekaman gagal.')); });
    await prepareFrame(0); renderFrame(octx, W, H, 0);
    const t0 = performance.now();
    const finished = new Promise((resolve) => {
      finish = resolve;
      playTimeline({
        from: 0,
        onTick: (t) => { renderFrame(octx, W, H, t); state.playhead = t; onProgress?.(t / dur); },
        onFinish: resolve
      }).then((ok) => { if (!ok) resolve(); });
    });
    recorder.start(250);
    await finished;
    if (!cancelled) {
      renderFrame(octx, W, H, Math.max(0, dur - 0.002)); onProgress?.(1);
      await new Promise((r) => setTimeout(r, 260)); ended = true;
      if (recorder.state !== 'inactive') recorder.stop();
    }
    await stopped;
    if (cancelled) throw new Error(cancelled);
    const wall = (performance.now() - t0) / 1000;
    if (wall > dur * 1.6) warnings.push('Perangkat lambat saat merender: hasil bisa terasa patah-patah. Coba resolusi/FPS lebih rendah.');
    let blob = new Blob(chunks, { type: fmt.mime.split(';')[0] });
    if (!blob.size) throw new Error('Hasil ekspor kosong. Coba lagi dengan resolusi lebih rendah.');
    if (fmt.ext === 'webm') blob = await fixWebmDuration(blob, dur);
    const name = `ryy-motion-${W}x${H}-${Math.round(dur)}s.${fmt.ext}`;
    let where = '';
    try { where = await saveFile(blob, name); } catch (e) { warnings.push(e.message); }
    return { where, blob, name, ext: fmt.ext, mime: fmt.mime, W, H, fps, dur, warnings };
  } finally {
    stopTimeline(); setSpeakers(true); stream?.getTracks().forEach((t) => t.stop());
    try { wake?.release(); } catch {}
    state.exporting = false; current = null; state.playhead = prevHead;
  }
}

export async function exportStill() {
  const { W, H } = outputSize();
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  await prepareFrame(state.playhead);
  renderFrame(c.getContext('2d'), W, H, state.playhead);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png', 1));
  downloadBlob(blob, `ryy-motion-foto-${W}x${H}.png`); return { W, H };
}
