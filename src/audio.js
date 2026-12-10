// Audio: semua klip audio + suara asli klip video dicampur lewat Web Audio, terjadwal sampel-akurat.
import { state, clamp, getMedia, clipEnd, projectDuration, toast } from './core.js';
import { videoFor, srcTime, seekVideo, pruneVideos, pausedVideos } from './render.js';

let ac = null, master = null, exportDest = null, speakersOn = true;
export function getAC() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    ac = new AC(); master = ac.createGain(); master.connect(ac.destination);
  }
  return ac;
}
export async function resumeAC() { const a = getAC(); if (a && a.state !== 'running') { try { await a.resume(); } catch {} } return a; }
export function exportStream() {
  const a = getAC(); if (!a) return null;
  if (!exportDest) { exportDest = a.createMediaStreamDestination(); master.connect(exportDest); }
  return exportDest.stream;
}
export function setSpeakers(on) { if (!ac || on === speakersOn) return; speakersOn = on; try { if (on) master.connect(ac.destination); else master.disconnect(ac.destination); } catch {} }

export function getBuffer(media) {
  if (!media || media.missing || !media.file) return Promise.resolve(null);
  if (media._bufP) return media._bufP;
  const a = getAC(); if (!a) return Promise.resolve(null);
  if (media.file.size > 250 * 1048576) { media._bufP = Promise.resolve(null); return media._bufP; } // hindari kehabisan memori di HP
  media._bufP = media.file.arrayBuffer().then((ab) => a.decodeAudioData(ab)).then((b) => b, () => null);
  return media._bufP;
}

function audibleClips() {
  const out = [];
  for (const tr of state.tracks) {
    if (!tr.visible || tr.muted) continue;
    if (tr.kind === 'audio') tr.clips.forEach((c) => out.push(c));
    else if (tr.kind === 'visual') tr.clips.forEach((c) => { const m = getMedia(c.mediaId); if (m && m.type === 'video' && !c.muted) out.push(c); });
  }
  return out;
}
export function hasAudible() { return audibleClips().length > 0; }
// Decode semua buffer sebelum memutar agar tidak ada keterlambatan. Mengembalikan daftar media yang suaranya tidak terbaca.
export async function prepareAudio() {
  await resumeAC();
  const bad = new Set();
  await Promise.all(audibleClips().map(async (c) => { const m = getMedia(c.mediaId); const b = await getBuffer(m); if (!b && m && !m.missing) bad.add(m.name); }));
  return [...bad];
}

let sources = [];
export function stopAudio() { sources.forEach((s) => { try { s.src.stop(); } catch {} try { s.src.disconnect(); s.gain.disconnect(); } catch {} }); sources = []; }
export function gainAt(c, tl) {
  const local = tl - c.start, remain = clipEnd(c) - tl; let g = (c.volume ?? 100) / 100;
  if (c.fadeIn > 0) g *= clamp(local / c.fadeIn, 0, 1);
  if (c.fadeOut > 0) g *= clamp(remain / c.fadeOut, 0, 1);
  return g;
}
// Jadwalkan seluruh audio mulai dari waktu timeline `fromT`; `when0` = waktu AudioContext saat fromT diputar.
export function startAudio(fromT, when0) {
  stopAudio();
  const a = getAC(); if (!a) return;
  for (const c of audibleClips()) {
    const end = clipEnd(c); if (end <= fromT + 1e-3) continue;
    const m = getMedia(c.mediaId); const buf = m?._bufP ? m._buf : null;
    if (!buf) continue;
    const sp = c.speed || 1, s0 = Math.max(fromT, c.start);
    const when = when0 + (s0 - fromT), off = (c.in || 0) + (s0 - c.start) * sp;
    const dur = Math.min((end - s0) * sp, buf.duration - off); if (dur <= 0.001) continue;
    const src = a.createBufferSource(), gain = a.createGain();
    src.buffer = buf; src.playbackRate.value = sp;
    const pts = new Set([s0, end]); if (c.fadeIn > 0) pts.add(c.start + c.fadeIn); if (c.fadeOut > 0) pts.add(end - c.fadeOut);
    const list = [...pts].filter((p) => p >= s0 - 1e-6 && p <= end + 1e-6).sort((x, y) => x - y);
    gain.gain.setValueAtTime(gainAt(c, list[0]), when);
    for (let i = 1; i < list.length; i++) gain.gain.linearRampToValueAtTime(gainAt(c, list[i]), when0 + (list[i] - fromT));
    src.connect(gain); gain.connect(master); src.start(when, off, dur);
    sources.push({ src, gain });
  }
}
// Simpan buffer hasil decode sinkron agar startAudio tidak async.
const origGet = getBuffer;
export async function loadBuffers() {
  await Promise.all(audibleClips().map(async (c) => { const m = getMedia(c.mediaId); if (m && m._buf === undefined) m._buf = await origGet(m); }));
}

// Analisis beat (heuristik energi) untuk media audio.
export async function analyzeBeats(media) {
  const a = getAC(); if (!a) throw new Error('Browser tidak mendukung analisis audio.');
  const buf = await getBuffer(media); if (!buf) throw new Error('Audio tidak dapat dibaca/didekode.');
  const ch = buf.getChannelData(0), hop = 512, win = 1024, energy = [];
  for (let i = 0; i + win < ch.length; i += hop) { let sum = 0; for (let j = 0; j < win; j += 4) { const v = ch[i + j]; sum += v * v; } energy.push(Math.sqrt(sum / (win / 4))); }
  const mean = energy.reduce((x, y) => x + y, 0) / (energy.length || 1), beats = []; let last = -1e9;
  for (let i = 2; i < energy.length - 2; i++) { const sec = i * hop / buf.sampleRate; if (energy[i] > energy[i - 1] && energy[i] >= energy[i + 1] && energy[i] > mean * 1.32 && sec - last > 0.22) { beats.push(+sec.toFixed(3)); last = sec; } }
  media.beats = beats.slice(0, 1500); return media.beats.length;
}

// ---------- Transport ----------
export const transport = { raf: 0, origin: 0, startAt: 0, tick: 0, end: 0, onFinish: null };
function clipsNear(t, ahead = 1.2) {
  const out = [];
  for (const tr of state.tracks) {
    if (tr.kind !== 'visual' || !tr.visible) continue;
    for (const c of tr.clips) { const m = getMedia(c.mediaId); if (m && m.type === 'video' && t > c.start - ahead && t < clipEnd(c)) out.push(c); }
  }
  return out;
}
// Sinkronkan elemen video dengan waktu timeline saat memutar.
export function syncVideosPlaying(t) {
  const keep = new Set();
  for (const c of clipsNear(t)) {
    keep.add(c.id);
    const v = videoFor(c); if (!v) continue;
    const active = t >= c.start && t < clipEnd(c), target = srcTime(c, t);
    if (active) {
      if (v.paused) { seekVideo(v, target); v.playbackRate = c.speed || 1; v.play().catch(() => {}); }
      else { v.playbackRate = c.speed || 1; if (Math.abs(v.currentTime - target) > 0.4 && !v.seeking) seekVideo(v, target); }
    } else { if (!v.paused) v.pause(); if (!v.seeking) seekVideo(v, c.in || 0); }
  }
  pruneVideos(keep); // lepas decoder yang jauh dari playhead (hemat memori di Android)
}
// Tunggu frame awal siap sebelum jam dimulai (mencegah video terlambat / frame hitam di awal).
export async function prepareFrame(t) {
  const waits = [];
  for (const c of clipsNear(t, 0.4)) {
    const v = videoFor(c); if (!v) continue;
    const target = t >= c.start ? srcTime(c, t) : (c.in || 0);
    seekVideo(v, target);
    waits.push(new Promise((res) => { const done = () => { v.removeEventListener('seeked', done); v.removeEventListener('loadeddata', done); res(); }; if (v.readyState >= 2 && !v.seeking) res(); else { v.addEventListener('seeked', done); v.addEventListener('loadeddata', done); setTimeout(res, 1500); } }));
  }
  await Promise.all(waits);
}

export async function playTimeline({ onTick, onFinish, from = state.playhead } = {}) {
  const end = projectDuration();
  if (!end) return false;
  if (from >= end - 0.02) from = 0;
  state.playhead = from;
  await prepareFrame(from);
  const a = await resumeAC(); const bad = await prepareAudio(); await loadBuffers();
  if (bad.length) toast(`Suara tidak terbaca dan dilewati: ${bad.join(', ')}`);
  transport.origin = from; transport.end = end; transport.onFinish = onFinish;
  const lead = 0.06;
  if (a) startAudio(from, a.currentTime + lead);
  transport.startAt = performance.now() + lead * 1000;
  state.playing = true;
  const step = () => {
    if (!state.playing) return;
    const t = Math.min(end, transport.origin + Math.max(0, performance.now() - transport.startAt) / 1000);
    state.playhead = t; syncVideosPlaying(t);
    onTick?.(t);
    if (t >= end) { stopTimeline(); onFinish?.(); return; }
    transport.raf = requestAnimationFrame(step);
  };
  transport.raf = requestAnimationFrame(step);
  return true;
}
export function stopTimeline() {
  state.playing = false; cancelAnimationFrame(transport.raf); stopAudio(); pausedVideos();
}
