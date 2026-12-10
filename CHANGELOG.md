## 2.7.1 — Multi-track usability and audio automation fixes
- Added direct media import into each visual track, so clips can be placed on a chosen layer without first importing into the primary track.
- The overlay-track visibility toggle now controls timed text/sticker rendering; the effects-track visibility toggle controls the creative effect layer.
- Fixed multi-track audio fade-in scheduling to use the clip duration rather than the selected base-media duration; fade-out is clamped to the clip.
- Multi-track transport and export duration now ignore hidden tracks.

# Changelog

## 3.2.0
- Ekspor di APK: file ditulis ke Dokumen/RyyMotion (WebView tidak mendukung unduhan blob); tombol Simpan lagi dan Bagikan setelah ekspor.
- Pemilih file Android menampilkan semua file agar video tidak tersembunyi.
- Garis merah menetap di tengah; timeline yang digeser. Di layar sentuh, ketuk klip dulu sebelum memindahkannya.

## 2.7.0 — Keyframe workflow & overlay render fix
- Added beginner-friendly animation presets for text/sticker layers: fade in, zoom in, and slide in.
- Keyframe list entries can now jump the playhead to the selected animation point; duplicate timestamps are updated instead of stacked.
- Keyframe list now shows position and size values for easier review.
- Fixed multi-track canvas rendering so independent text and sticker overlay layers are drawn in preview and included in canvas-based export.
- Runtime playback/export still needs browser and target-device validation; this release is syntax-checked, not device-certified.


## 2.5.0 — Multi-track audio & compositing fixes
- Fixed a legacy timeline renderer reference that could break media import.
- Multi-track preview now composites clips from visible video lanes without drawing the selected base clip twice.
- Audio tracks can now contain multiple independent audio files, placed sequentially and then moved on the timeline.
- Added per-audio-clip volume control, fade-in/fade-out automation, and scheduled audio mixing during WebM export.
- Added fade-in/fade-out controls to visual clips for smoother clip entrances and exits.
- Multi-track lane layout and clip file references are included in local project save data.
- Browser-level export and playback still require validation on target devices.


## 2.0.0 — Expanded Studio Controls
- Added canvas transform panel: contain/cover/stretch, rotation, horizontal/vertical flip, and background color.
- Added layer typography controls: font family, alignment, outline color/width, and opacity.
- Added animated layer presets: fade, zoom, pop, slide-left, slide-right, and bounce.
- Added interpolated position/size keyframes for text and sticker layers.
- Added export size presets (540p/720p/1080p), frame rate options (24/30/60 FPS), and bitrate presets.
- Extended local project save data to preserve export settings and expanded layer properties.

## 1.5.0
- Responsive creative dashboard and visual refresh.


## 2.1.0 — Landscape-first workspace
- Set the default project canvas, preview, and new-project ratio to 16:9 landscape.
- Make 16:9 the first canvas ratio and the default Fit action; portrait and square ratios remain available.
- Refresh the editing workspace with a wider preview stage, clearer timeline tracks, refined properties panel, and responsive desktop layout.
- On narrow portrait screens, preserve a horizontal editing workspace and show a prompt to rotate the device for the intended landscape experience.
- No new advanced rendering capabilities are claimed in this UI-focused release; existing browser export and media limitations remain.


## 2.2.0 - Creative Effects Update
- Added Jedag-Jedug, Flash Beat, RGB Glitch, Shake, Pulse Zoom, VHS Vintage, and Cinematic Glow visual treatments.
- Added adjustable effect intensity and time-responsive effects rendered into canvas preview/export.
- Added Noir and Dreamy filter presets and landscape 16:9 editing stage.


## 2.3.0 — Beat Sync & Motion Export
- Added local audio beat analysis using Web Audio decoding and transient-energy peaks.
- Jedag-Jedug, Flash Beat, and RGB Glitch can react to detected beat markers in preview.
- Sequence export now renders the selected creative effect.
- Sequence video clips honor the global speed setting and recalculate clip duration.
- Beat markers and analysis status are stored with local project data and JSON project files.
- Beat detection is heuristic and may need manual timing refinement for complex music.


## 2.4.0 — Multi-track editing beta
- Added independent timeline lanes for multiple visual tracks, text/overlay, audio and effects.
- Added clip placement, cross-lane drag-and-drop, duration/position/opacity controls, duplication, split-at-playhead and delete.
- Added composited preview for overlapping visual clips and a dedicated WebM multi-track capture export.
- Multi-track audio mixing, independent audio clip decoding, full transition/effect clip automation, and robust frame-accurate export remain in development.


## 2.6.0
- Beginner-friendly timeline guide and clearer Indonesian labels.
- Unified multi-track playback clock with scheduled independent audio clips.
- Tap empty timeline area to move the playhead; fit timeline scale to project duration.
- More explicit beta limitations and device-testing notes.

## 3.0.0 — Penyatuan multi-track (final)
- Arsitektur: model data tunggal track→klip menggantikan dua model paralel (klip tunggal lama + multi-track) dan rantai `draw()` hasil tambalan. Kode dipecah menjadi modul.
- Timeline: drag horizontal/vertikal antar-track (Pointer Events, jalan di layar sentuh), trim tepi klip, snap, potong/gandakan/hapus yang benar-benar bekerja, kunci/sembunyi/bisukan track, tambah/hapus/urutkan track, zoom.
- Perbaikan kritis: hapus klip tidak lagi muncul kembali; tombol Ekspor utama kini mengekspor seluruh timeline.
- Audio: banyak klip audio + suara asli video dicampur sampel-akurat, volume per klip, fade-in/out, ikut ke ekspor.
- Keyframe untuk posisi X/Y, skala, rotasi, opasitas pada video/foto/teks/stiker; easing; preset; auto-keyframe.
- Transisi per klip (fade, dari hitam, zoom, geser ×4, wipe) + crossfade antar klip; efek piksel nyata (bukan overlay warna) di track Efek atau per klip.
- Ekspor: resolusi = sisi pendek (720p = 1280×720), MP4 bila dukungan perangkat nyata (tanpa mengganti ekstensi WebM), durasi WebM diperbaiki, batal/pembatalan otomatis saat ke latar belakang.
- Simpan: autosave IndexedDB (timeline + media), pulihkan setelah muat ulang, file proyek `.json`, tautan ulang media hilang, migrasi proyek v4.
- Android: tata letak vertikal tanpa scroll horizontal (hapus paksaan lebar 1040px dan prompt putar layar); bilah alat bawah; rasio portrait tidak lagi terdistorsi.
- Service worker: jaringan-dulu agar pembaruan langsung terpakai.

## 3.1.0 — Antarmuka HP landscape-first
- Tata letak baru: preview kiri, timeline kanan, toolbar bawah **kontekstual** (berubah sesuai klip terpilih), pengaturan sebagai panel di samping preview. Tanpa sidebar/panel kanan desktop.
- Timeline disederhanakan: label track ringkas, hanya track terpakai yang tampil, pengaturan track di panel **☰ Track**; area sentuh trim/snap lebih besar.
- Impor media: panel Media sederhana (Video/Foto, Lapisan di atas, Audio). Pembacaan video diperkuat (cek dekode frame pertama, durasi Infinity, timeout 40 dtk) dan kegagalan tampil sebagai dialog jelas (nama file + penyebab, mis. HEVC), bukan toast singkat.
- Manifest PWA `orientation: landscape`, tombol layar penuh + kunci landscape, anjuran memutar HP saat portrait.
