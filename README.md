# Ryy Motion Studio v3.0.0

Editor foto & video berbasis web (Android + desktop). Seluruh pemrosesan berjalan lokal di perangkat.

## Tanpa PC / tanpa npm (cukup HP Android)
File **`ryy-motion.html`** adalah aplikasi lengkap dalam satu file (sudah di-build, tidak perlu npm).
- **Cara 1 — buka langsung:** salin `ryy-motion.html` ke HP, buka lewat aplikasi File → pilih *Buka dengan Chrome*. (Jika autosave/unduhan tidak berfungsi pada mode ini, pakai Cara 2.)
- **Cara 2 — hosting gratis (disarankan, bisa di-install ke layar utama):** unggah isi folder `dist-simple/` (index.html, manifest.webmanifest, icon.svg, sw.js) ke layanan statis, mis. GitHub Pages: buat repositori di github.com lewat Chrome HP → *Add file → Upload files* → unggah 4 file → *Settings → Pages → Deploy from a branch (main)*. Buka alamat `https://NAMA.github.io/REPO/` di Chrome → menu ⋮ → *Tambahkan ke layar utama*.
- Membangun ulang `ryy-motion.html` dari source (butuh Node, opsional): `node scripts/build-single.mjs`.

## Menjalankan (pengembang, butuh Node.js)
```bash
npm install
npm run dev          # pengembangan, buka alamat yang tampil (Android: buka via IP LAN)
npm run build        # hasil produksi di dist/
npm run preview      # uji hasil build
npm run check        # cek sintaks semua modul (tanpa dependensi)
```
Android (Capacitor): `npm run android:add` (sekali), lalu `npm run android:build` dan `npm run android:open`.
Browser yang disarankan: Chrome/Edge terbaru (Android & desktop). Ekspor memakai MediaRecorder.

## Struktur kode (`src/`)
| File | Isi |
|---|---|
| `core.js` | Satu model project (track → klip), keyframe, penempatan klip tanpa konflik, undo/redo |
| `render.js` | `renderFrame()` — compositing multi-layer, transisi, efek piksel; dipakai pratinjau **dan** ekspor |
| `audio.js` | Mixer Web Audio (banyak klip + suara asli video, volume, fade), transport pemutaran |
| `timeline.js` | UI timeline berbasis Pointer Events (mouse + sentuh): pindah, trim, antar-track, kunci, sembunyi |
| `panels.js` | Panel pengaturan (sheet) dan Track (media, teks, stiker, filter, efek, klip, gerak, transisi, audio, proyek, ekspor) |
| `media.js` | Impor media, metadata, tautan ulang media hilang |
| `storage.js` | IndexedDB, autosave, file proyek `.json`, migrasi proyek lama (v4) |
| `exporter.js` | Ekspor MP4/WebM, perbaikan durasi WebM, ekspor PNG |

## Cara pakai singkat (dirancang untuk HP landscape)
1. Ketuk **＋ Media** di toolbar bawah → **Video / Foto** (masuk berurutan) atau **Sebagai lapisan di atas** (menumpuk di posisi playhead) atau **Audio**.
2. Ketuk sebuah klip di timeline → toolbar bawah berubah: **Potong, Salin, Hapus, Gerak, Transisi, Efek, Filter, Warna, Suara, Atur**. Ketuk **Lepas** untuk kembali.
3. Pengaturan muncul sebagai panel di sebelah preview (preview tetap terlihat). Ketuk **✓ Selesai** untuk menutup.
4. Seret klip untuk memindah, tarik tepi klip untuk memotong durasi. Ketuk ruler untuk memindah playhead (garis merah).
5. **☰ Track** mengatur track (tampil/sembunyi, kunci, bisukan, urutan). Hanya track yang dipakai yang tampil di timeline.
6. **Ekspor ↗** → pilih resolusi/FPS/format → **Ekspor video** → tunggu sampai selesai (jangan pindah aplikasi). Tombol **⛶** = layar penuh + kunci landscape.

## Pengujian otomatis
`tests/` berisi 10 skenario Playwright (Python) yang menjalankan aplikasi di Chromium sungguhan.
```bash
pip install playwright numpy pillow && playwright install chromium
cd tests && ./make-media.sh      # butuh ffmpeg
./run.sh t1.py                   # t1 … t10
```
Lihat `LAPORAN_PENGUJIAN.md`.
