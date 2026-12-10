import './style.css';
import { state, $, $$, fmt, toast, ui, commit, resetHistory, undo, redo, canUndo, canRedo, select, selectedClip, findClip, projectDuration, defaultTracks, setProp, propValue, getMedia } from './core.js';
import { renderFrame, handlePoints, selBox, view, clearVideos, seekVideo, setFrameReadyHandler } from './render.js';
import { renderTimeline, updatePlayhead, syncGeometry, setZoom, fitZoom, initTimelineScroll, splitAtPlayhead, duplicateSelected, deleteSelected } from './timeline.js';
import { playTimeline, stopTimeline, prepareFrame } from './audio.js';
import { importFiles, pickFiles } from './media.js';
import { showPanel, refreshPanel, openTracks, closeSheet, sheetOpen, currentPanel, CLIP_ONLY, runExport } from './panels.js';
import { scheduleAutosave, restoreSaved, hasSaved, saveProject, applyProject } from './storage.js';
import { previewSize, cancelExport, isExporting } from './exporter.js';

const app = $('#app');
app.innerHTML = `
<header class="topbar"><div class="brand"><div class="brand-mark">R</div><div><b>Ryy Motion</b><small>PHOTO & VIDEO STUDIO</small></div></div><div class="top-actions"><span id="saveState" class="save-state" aria-live="polite"></span><button id="homeBtn" class="ghost" title="Beranda" aria-label="Beranda">⌂</button><button id="fsBtn" class="ghost" title="Layar penuh + landscape" aria-label="Layar penuh">⛶</button><button id="undoBtn" class="ghost" title="Urungkan (Ctrl+Z)" aria-label="Urungkan">↶</button><button id="redoBtn" class="ghost" title="Ulangi (Ctrl+Y)" aria-label="Ulangi">↷</button><button id="exportBtn" class="primary">Ekspor ↗</button></div></header>
<section id="homeView" class="home-view">
  <div class="home-intro"><div class="wordmark" role="img" aria-label="Ryy Motion"><span class="wm-ryy">Ryy</span><span class="wm-motion">MOTION</span></div><div class="eyebrow"><span class="live-dot"></span> CREATIVE VIDEO & PHOTO STUDIO</div><h1>Ide hebatmu,<br><em>jadi karya bergerak.</em></h1><p>Ruang kreatif untuk menyusun video, menyempurnakan foto, dan menghidupkan setiap cerita.</p><div class="home-cta"><button class="primary hero-cta" id="startEditing">＋ Mulai proyek</button><button class="secondary hero-cta" id="homeImport">↑ Impor media</button><button class="secondary hero-cta" id="homeContinue" hidden>↺ Lanjutkan proyek</button></div><div class="home-stats"><div><b>01</b><span>Import media</span></div><div><b>02</b><span>Edit timeline</span></div><div><b>03</b><span>Ekspor karya</span></div></div></div>
  <div class="home-art" aria-hidden="true"><div class="art-orbit orbit-one"></div><div class="art-orbit orbit-two"></div><div class="art-glow"></div><div class="art-card card-back"><span>COLOR</span><b>MOOD<br/>YOUR WAY</b><i>✦</i></div><div class="art-card card-front"><div class="art-screen"><div class="art-sun"></div><div class="art-mountain mountain-a"></div><div class="art-mountain mountain-b"></div><div class="art-caption">CREATE<br/>WITHOUT LIMITS</div></div><div class="art-controls"><i></i><i></i><i></i><b>▶</b></div></div><div class="art-bubble bubble-a">✦</div><div class="art-bubble bubble-b">◌</div><div class="art-bubble bubble-c">＋</div></div>
  <div class="home-lower"><div class="section-heading"><div><span class="eyebrow">YOUR CREATIVE SPACE</span><h2>Mulai dari mana hari ini?</h2></div><span class="section-note">TOOLS FOR EVERY STORY</span></div><div class="feature-grid"><button class="feature-card" id="homeVideo"><span class="feature-icon purple">▶</span><b>Edit video</b><small>Potong klip, susun urutan, dan beri transisi.</small><span class="feature-arrow">↗</span></button><button class="feature-card" id="homePhoto"><span class="feature-icon teal">▧</span><b>Desain foto</b><small>Atur warna, rasio, teks, dan tampilan.</small><span class="feature-arrow">↗</span></button><button class="feature-card" id="homeLayers"><span class="feature-icon pink">✧</span><b>Motion & layers</b><small>Hidupkan teks dan stiker dengan animasi.</small><span class="feature-arrow">↗</span></button></div><div class="home-footer"><span>RYY MOTION STUDIO</span><span>CREATE · EDIT · INSPIRE</span></div></div>
</section>
<div id="editorView" hidden>
  <div id="rotateHint" class="rotate-hint" hidden><span>📱↻ Putar HP ke <b>landscape</b> agar area edit lebih luas.</span><button id="rotateClose" aria-label="Tutup">✕</button></div>
  <main class="studio">
    <section class="pane-preview">
      <div class="preview-wrap"><div class="stage" id="stage"><canvas id="preview" width="1280" height="720"></canvas><div id="emptyState" class="empty"><div class="upload-icon">＋</div><b>Mulai proyek</b><p>Tambahkan video, foto, atau audio.</p><button class="primary" id="addMediaBtn">＋ Tambah media</button></div></div></div>
      <div class="transport"><button id="toStart" class="ghost small" title="Ke awal" aria-label="Ke awal">⏮</button><button id="playBtn" class="play" aria-label="Putar/Jeda">▶</button><span id="timeReadout">00:00.00 / 00:00.00</span></div>
    </section>
    <section class="pane-work">
      <div class="timeline"><div class="timeline-head"><b>Timeline</b><span class="muted" id="tlInfo"></span><div class="tl-zoom"><button id="tlTracks" title="Atur track">☰ Track</button><button id="zOut" aria-label="Perkecil">－</button><button id="zIn" aria-label="Perbesar">＋</button><button id="zFit">Pas</button></div></div>
        <div class="tl-wrap"><div class="tl-scroll" id="tlScroll"><div class="tl-inner" id="tlInner"></div></div><div class="tl-playhead" id="tlPlayhead"></div></div></div>
      <div class="sheet" id="sheet" hidden><div class="sheet-head"><b id="panelTitle">Media</b><button id="sheetClose" class="primary small">✓ Selesai</button></div><section id="panelContent" class="panel-content"></section></div>
    </section>
    <nav class="toolbar" id="toolbar" aria-label="Alat penyuntingan"></nav>
  </main>
</div>
<input id="fileInput" type="file" accept="image/*,video/*,audio/*" multiple hidden />
<div id="toast" class="toast" role="status"></div>
`;

const canvas = $('#preview'), ctx = canvas.getContext('2d');
let rafPending = false;

// ---------- Render pratinjau ----------
function renderPreview() {
  rafPending = false;
  const has = state.tracks.some((t) => t.kind !== 'audio' && t.kind !== 'fx' && t.clips.length);
  $('#emptyState').style.display = has ? 'none' : 'flex';
  renderFrame(ctx, canvas.width, canvas.height, state.playhead, { live: !state.playing && !state.exporting });
}
ui.requestRender = () => { if (!rafPending) { rafPending = true; requestAnimationFrame(renderPreview); } };
setFrameReadyHandler(() => ui.requestRender());
function updateTime() { $('#timeReadout').textContent = `${fmt(state.playhead)} / ${fmt(projectDuration())}`; }
ui.updatePlayhead = () => { updatePlayhead(); updateTime(); if (!state.playing && sheetOpen && currentPanel === 'fine') refreshPanel(); };
ui.renderTimeline = renderTimeline; ui.syncGeometry = syncGeometry; ui.refreshPanel = refreshPanel; ui.openTracks = openTracks;

// ---------- Toolbar kontekstual ----------
const TB_NONE = [['media', '＋', 'Media'], ['text', 'T', 'Teks'], ['stickers', '✦', 'Stiker'], ['audio', '♫', 'Audio'], ['effects', '✧', 'Efek'], ['filters', '◐', 'Filter'], ['adjust', '☷', 'Warna'], ['canvas', '▧', 'Kanvas'], ['project', '▣', 'Proyek']];
const ACT = [['act:split', '✂', 'Potong'], ['act:dup', '⧉', 'Salin'], ['act:del', '🗑', 'Hapus']];
function toolbarItems() {
  const c = selectedClip();
  if (!c) return TB_NONE;
  const lead = [['act:none', '✕', 'Lepas'], ...(c.kind === 'audio' ? [] : [['fine', '◆', 'Keyframe']]), ...(c.kind === 'visual' ? [['act:crop', '⛶', 'Crop']] : [])];
  if (c.kind === 'visual') { const vid = getMedia(c.mediaId)?.type === 'video'; return [...lead, ...ACT, ['motion', '↗', 'Gerak'], ['transition', '⇄', 'Transisi'], ['effects', '✧', 'Efek'], ['filters', '◐', 'Filter'], ['adjust', '☷', 'Warna'], ...(vid ? [['audio', '♫', 'Suara']] : []), ['clip', '▤', 'Atur']]; }
  if (c.kind === 'audio') return [...lead, ...ACT, ['audio', '♫', 'Volume'], ['clip', '▤', 'Atur']];
  if (c.kind === 'fx') return [...lead, ['act:del', '🗑', 'Hapus'], ['effects', '✧', 'Efek'], ['clip', '▤', 'Atur']];
  return [...lead, ...ACT, ['clip', '✎', 'Edit'], ['motion', '↗', 'Gerak']];
}
function renderToolbar() {
  const tb = $('#toolbar'); if (!tb) return;
  const items = toolbarItems(), clip = !!selectedClip();
  const isLeft = ([k]) => (clip ? k.startsWith('act:') || k === 'fine' : ['media', 'text', 'stickers', 'audio'].includes(k));
  const btn = ([k, ic, label]) => `<button class="tool ${!k.startsWith('act:') && sheetOpen && currentPanel === k ? 'active' : ''}" data-k="${k}" ${k.startsWith('act:') ? '' : `data-panel="${k}"`}><i>${ic}</i><span>${label}</span></button>`;
  const pos = $$('#toolbar > div').map((d) => [d.scrollTop, d.scrollLeft]);
  tb.innerHTML = `<div class="tb-left">${items.filter(isLeft).map(btn).join('')}</div><div class="tb-right">${items.filter((i) => !isLeft(i)).map(btn).join('')}</div>`;
  $$('#toolbar > div').forEach((d, i) => { if (pos[i]) [d.scrollTop, d.scrollLeft] = pos[i]; });
}
ui.renderToolbar = renderToolbar;
$('#toolbar').addEventListener('click', (e) => {
  const b = e.target.closest('.tool'); if (!b) return; const k = b.dataset.k;
  if (k === 'act:crop') { view.crop = !view.crop; ui.requestRender(); toast(view.crop ? 'Mode crop: tarik titik di sisi gambar. Ketuk Crop lagi untuk selesai.' : 'Crop selesai.'); }
  else if (k === 'act:split') splitAtPlayhead(); else if (k === 'act:dup') duplicateSelected(); else if (k === 'act:del') deleteSelected();
  else if (k === 'act:none') { select(null); ui.onSelect(false); renderTimeline(); }
  else if (sheetOpen && currentPanel === k) closeSheet(); else showPanel(k);
});
$('#sheetClose').onclick = () => closeSheet();
ui.onSelect = () => {
  view.crop = false;
  if (sheetOpen && !selectedClip() && CLIP_ONLY.has(currentPanel)) closeSheet(); else refreshPanel();
  renderToolbar(); updateMediaLabel(); ui.requestRender();
};
function updateMediaLabel() {}
// Layout stage: sesuaikan ukuran kanvas dengan ruang yang tersedia (landscape/portrait).
function fitStage() {
  const st = $('#stage'), wrap = st.parentElement, W = canvas.width, H = canvas.height;
  const aw = wrap.clientWidth - 6, ah = wrap.clientHeight - 6; if (aw <= 0 || ah <= 0) return;
  const k = Math.min(aw / W, ah / H);
  st.style.aspectRatio = 'auto'; st.style.width = Math.floor(W * k) + 'px'; st.style.height = Math.floor(H * k) + 'px';
}
ui.setRatio = (r) => { state.ratio = r; const { W, H } = previewSize(); canvas.width = W; canvas.height = H; fitStage(); ui.requestRender(); };
ui.afterSheet = () => {};
new ResizeObserver(() => fitStage()).observe($('.preview-wrap'));
function syncButtons() { $('#undoBtn').disabled = !canUndo(); $('#redoBtn').disabled = !canRedo(); }
ui.onCommit = () => { scheduleAutosave(); syncButtons(); updateTime(); renderToolbar(); ui.requestRender(); };
ui.onRestore = () => { clearVideos(); ui.setRatio(state.ratio); renderTimeline(); refreshPanel(); renderToolbar(); syncButtons(); updateTime(); ui.requestRender(); };

// ---------- Transport ----------
function setPlayUi(on) { $('#playBtn').textContent = on ? 'Ⅱ' : '▶'; }
async function startPlay(from) {
  if (state.exporting) return;
  const ok = await playTimeline({ from, onTick: () => { renderPreview(); ui.updatePlayhead(); }, onFinish: () => { setPlayUi(false); ui.requestRender(); } });
  if (!ok) { toast('Tambahkan video, foto, atau audio terlebih dahulu.'); setPlayUi(false); return; }
  setPlayUi(true);
}
function pausePlay() { stopTimeline(); setPlayUi(false); ui.requestRender(); }
$('#playBtn').onclick = () => { if (state.exporting) return toast('Sedang mengekspor. Tunggu selesai atau batalkan ekspor.'); state.playing ? pausePlay() : startPlay(state.playhead); };
$('#toStart').onclick = () => ui.seek(0);
ui.pause = pausePlay;
initTimelineScroll();
ui.seek = (t) => {
  t = Math.max(0, t);
  if (state.exporting) return;
  if (state.playing) { stopTimeline(); state.playhead = t; startPlay(t); return; }
  state.playhead = t; ui.updatePlayhead(); ui.requestRender();
};
let restartTimer = 0;
ui.restartAudio = () => { if (!state.playing) return; clearTimeout(restartTimer); restartTimer = setTimeout(() => { if (state.playing) { const t = state.playhead; stopTimeline(); startPlay(t); } }, 120); };

// ---------- Impor media ----------
async function afterImport() { renderTimeline(); ui.requestRender(); ui.updatePlayhead(); renderToolbar(); }
const fileInput = $('#fileInput');
if (/Android/i.test(navigator.userAgent)) fileInput.removeAttribute('accept'); // tampilkan semua file, termasuk video
fileInput.onchange = async (e) => { const files = [...e.target.files]; e.target.value = ''; if (files.length) { await importFiles(files); await afterImport(); } };
$('#addMediaBtn').onclick = () => fileInput.click();
const stage = $('#stage');
stage.addEventListener('dragover', (e) => { e.preventDefault(); stage.classList.add('dragging'); });
stage.addEventListener('dragleave', () => stage.classList.remove('dragging'));
stage.addEventListener('drop', async (e) => { e.preventDefault(); stage.classList.remove('dragging'); if (e.dataTransfer.files.length) { await importFiles([...e.dataTransfer.files]); await afterImport(); } });

// ---------- Geser klip langsung di pratinjau ----------
canvas.addEventListener('pointerdown', (e) => {
  const c = selectedClip(); if (!c || state.playing || state.exporting || !['visual', 'text', 'sticker'].includes(c.kind)) return;
  if (findClip(c.id).track.locked) return toast('Track terkunci.');
  const r = canvas.getBoundingClientRect(), k = canvas.width / r.width;
  const at = (ev) => ({ x: (ev.clientX - r.left) * k, y: (ev.clientY - r.top) * k });
  const p0 = at(e), box = selBox?.id === c.id ? selBox : null;
  const hit = box && handlePoints().map((h) => ({ n: h.n, d: Math.hypot(h.x - p0.x, h.y - p0.y) })).filter((h) => h.d < 26 * k).sort((a, b) => a.d - b.d)[0];
  const x0 = propValue(c, 'x'), y0 = propValue(c, 'y'), s0 = propValue(c, 'scale'), r0 = propValue(c, 'rotation');
  const cx = canvas.width * x0 / 100, cy = canvas.height * y0 / 100;
  const dist = (p) => Math.hypot(p.x - cx, p.y - cy), ang = (p) => Math.atan2(p.y - cy, p.x - cx) * 180 / Math.PI;
  let moved = false;
  canvas.setPointerCapture(e.pointerId);
  const mv = (ev) => {
    const p = at(ev); if (!moved && Math.hypot(p.x - p0.x, p.y - p0.y) < 3 * k) return; moved = true;
    if (hit?.n.startsWith('crop')) {
      const l = box.m.inverse().transformPoint(p), u = (l.x + box.dw / 2) / box.dw * 100, v = (l.y + box.dh / 2) / box.dh * 100;
      const val = { cropL: u, cropR: 100 - u, cropT: v, cropB: 100 - v }[hit.n];
      const other = { cropL: 'cropR', cropR: 'cropL', cropT: 'cropB', cropB: 'cropT' }[hit.n];
      setProp(c, hit.n, Math.max(0, Math.min(95 - propValue(c, other), val)));
    } else if (hit?.n === 'rot') setProp(c, 'rotation', r0 + ang(p) - ang(p0));
    else if (hit) setProp(c, 'scale', Math.max(5, Math.min(800, s0 * dist(p) / Math.max(1, dist(p0)))));
    else if (!view.crop) { setProp(c, 'x', x0 + (p.x - p0.x) / canvas.width * 100); setProp(c, 'y', y0 + (p.y - p0.y) / canvas.height * 100); }
    ui.requestRender();
  };
  const up = () => { canvas.removeEventListener('pointermove', mv); canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up); if (moved) { commit(); renderTimeline(); refreshPanel(); } };
  canvas.addEventListener('pointermove', mv); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
});

// ---------- Navigasi ----------
function showEditor(panel = null) {
  $('#homeView').hidden = true; $('#editorView').hidden = false; $('#exportBtn').hidden = false; $('#saveState').hidden = false;
  document.body.classList.add('in-editor'); renderTimeline(); renderToolbar(); ui.setRatio(state.ratio); checkRotate();
  if (panel) showPanel(panel); else closeSheet();
}
function showHome() { if (state.playing) pausePlay(); $('#homeView').hidden = false; $('#editorView').hidden = true; $('#exportBtn').hidden = true; $('#saveState').hidden = true; document.body.classList.remove('in-editor'); refreshContinue(); window.scrollTo({ top: 0 }); }
async function refreshContinue() { $('#homeContinue').hidden = !(await hasSaved()); }
$('#homeBtn').onclick = showHome;
$('#startEditing').onclick = () => showEditor();
$('#homeImport').onclick = () => { showEditor(); setTimeout(() => fileInput.click(), 80); };
$('#homeContinue').onclick = async () => { showEditor(); await restoreSaved(); };
$('#homeVideo').onclick = () => showEditor('media');
$('#homePhoto').onclick = () => showEditor('filters');
$('#homeLayers').onclick = () => showEditor('text');
$('#exportBtn').onclick = () => { if (sheetOpen && currentPanel === 'export' && !isExporting()) closeSheet(); else showPanel('export'); };
$('#undoBtn').onclick = () => { if (!undo()) toast('Tidak ada yang dapat diurungkan.'); };
$('#redoBtn').onclick = () => { if (!redo()) toast('Tidak ada yang dapat diulangi.'); };
$('#tlTracks').onclick = () => openTracks(state.sel.trackId);
$('#zIn').onclick = () => setZoom(state.zoom * 1.4); $('#zOut').onclick = () => setZoom(state.zoom / 1.4); $('#zFit').onclick = fitZoom;

// Layar penuh + kunci landscape (didukung Chrome Android; gagal diam-diam jika tidak).
$('#fsBtn').onclick = async () => {
  try { if (!document.fullscreenElement) { await document.documentElement.requestFullscreen(); try { await screen.orientation.lock('landscape'); } catch {} } else { try { screen.orientation.unlock(); } catch {} await document.exitFullscreen(); } } catch { toast('Perangkat tidak mengizinkan layar penuh. Putar HP secara manual ke landscape.'); }
};
let rotateDismissed = false;
function checkRotate() { $('#rotateHint').hidden = rotateDismissed || !(innerHeight > innerWidth && innerWidth < 760) || $('#editorView').hidden; }
$('#rotateClose').onclick = () => { rotateDismissed = true; checkRotate(); };

// ---------- Papan ketik (desktop) ----------
document.addEventListener('keydown', (e) => {
  if ($('#editorView').hidden) return;
  const tag = (e.target.tagName || '').toLowerCase(); if (['input', 'textarea', 'select'].includes(tag) && e.target.type !== 'range') return;
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
  else if (e.key === ' ') { e.preventDefault(); $('#playBtn').click(); }
  else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); }
  else if (e.key.toLowerCase() === 's' && !mod) splitAtPlayhead();
  else if (e.key === 'ArrowLeft') ui.seek(state.playhead - (e.shiftKey ? 1 : 0.1));
  else if (e.key === 'ArrowRight') ui.seek(state.playhead + (e.shiftKey ? 1 : 0.1));
});

// ---------- Proyek baru ----------
ui.newProject = () => {
  stopTimeline(); setPlayUi(false); clearVideos(); state.media.forEach((m) => { try { URL.revokeObjectURL(m.url); } catch {} });
  state.media = []; state.tracks = defaultTracks(); state.playhead = 0; state.background = '#080a10'; state.global = { filter: 'none', brightness: 100, contrast: 100, saturation: 100 }; select(null); state.sel.trackId = null;
  resetHistory(); state.dirty = true; ui.onRestore(); scheduleAutosave(); closeSheet(); toast('Proyek baru dibuat.');
};

// ---------- Siklus hidup ----------
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  if (state.exporting) cancelExport('Ekspor dibatalkan karena aplikasi pindah ke latar belakang. Biarkan layar tetap terbuka selama ekspor.');
  else if (state.playing) pausePlay();
});
window.addEventListener('pagehide', () => { if (state.dirty) saveProject(true); });
window.addEventListener('resize', () => { fitStage(); checkRotate(); ui.requestRender(); });
window.addEventListener('orientationchange', () => setTimeout(() => { fitStage(); checkRotate(); }, 250));
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));

ui.setRatio('16:9'); resetHistory(); syncButtons(); updateTime(); refreshContinue(); renderTimeline(); renderToolbar(); ui.requestRender();
window.__ryy = { applyProject, state, ui, seek: (t) => ui.seek(t), renderPreview, commit, showPanel, closeSheet, renderToolbar, importFiles, pickFiles, prepareFrame, seekVideo };
