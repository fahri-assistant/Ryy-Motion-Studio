# Laporan Pengujian — Ryy Motion Studio 3.0.0

Lingkungan: Chromium 158 headless (Playwright), 1 core CPU, tanpa GPU, tanpa jaringan. Media uji dibuat dengan ffmpeg.
Hasil: **103 asersi, semuanya lulus** (versi 3.1.0) pada putaran akhir (t1–t8). Hasil ekspor diverifikasi dengan ffprobe/ffmpeg + analisis FFT audio.

| Skenario | Asersi | Bukti utama |
|---|---|---|
| t1 Impor & compositing | 9 | 3 media berurutan; foto di Video 2 menimpa Video 1 (piksel biru di tengah, merah di sisi) |
| t2 Editing timeline | 13 | drag H/V antar-track, anti-tabrakan, trim kiri/kanan, potong, gandakan, hapus (tidak muncul lagi), undo/redo, kunci menolak edit, sembunyi tidak dirender |
| t3 Audio & ekspor | 9 | Sinkron video↔playhead <0.25 dtk; hasil 960×540, durasi 6.0065 dtk; FFT: 440 Hz (audio video) 0–4 dtk, 220 Hz musik dengan fade, 660 Hz SFX hanya 2–4 dtk pada ±50% amplitudo |
| t4 Teks/keyframe/transisi/efek + MP4 | 13 | Keyframe dibuat via UI; posisi teks sesuai interpolasi; fade transisi terukur; efek glitch mengubah piksel; MP4 H.264; selisih frame pratinjau vs ekspor 0.3–3.2 (skala 255) |
| t5 Simpan/pulihkan | 13 | Muat ulang halaman → timeline identik (JSON sama persis), media pulih, pengaturan klip tetap; file .json; tautan ulang media hilang |
| t6 Android | 17 | 915×412: aplikasi pas layar tanpa scroll, preview kiri/timeline kanan/toolbar bawah; toolbar kontekstual; impor, drag, trim, potong via sentuh; panel Selesai/Lepas; portrait 412×915 pas layar |
| t10 Impor video | 7 | MP4 H.264+AAC, MP4 fragmented, WebM tanpa durasi, file rusak & HEVC → dialog pesan jelas, file bagus di batch yang sama tetap masuk |
| t7 Fitur lain | 9 | Error ekspor kosong; rasio 9:16 tidak terdistorsi; crossfade; kecepatan 2×; efek per klip; migrasi v4 |
| t9 Versi satu-file dari file:// | 7 | Impor, pratinjau, autosave, pulihkan setelah muat ulang, ekspor — tanpa server |
| t8 Perilaku ekspor | 6 | PNG 960×540; track dibisukan → tanpa audio; suara asli ikut; batal; pembatalan otomatis ke latar belakang |

## Bug yang ditemukan dan diperbaiki (selama pengujian)
- FileList dikosongkan sebelum dibaca → impor tidak masuk.
- `#editorView` beranimasi sehingga `position:fixed` bilah alat Android salah acuan.
- `.properties` offset 9px → scroll horizontal di 412px.
- Stage portrait terdistorsi (rasio 0.636 bukan 0.5625).
- Ekspor menggantung bila dibatalkan (promise tidak selesai).

## Keterbatasan yang jujur
0. Penyebab kegagalan impor video yang Anda alami di perangkat **belum bisa saya reproduksi** (tidak ada akses ke HP/file Anda). Pembacaan video sudah diperkuat dan kini menampilkan alasan kegagalan; jika masih gagal, pesan itu menunjukkan penyebab sebenarnya.
0. Versi `ryy-motion.html` (satu file) diuji di Chromium desktop dari `file://`; **belum diuji di Chrome Android** maupun di GitHub Pages sungguhan (langkah hosting di README belum saya jalankan sendiri).
1. **`npm run build` (Vite) tidak dijalankan**: sandbox tanpa jaringan sehingga `npm install` mustahil. Source diuji langsung sebagai ES module di Chromium; CSS dimuat lewat `<link>` pada harness. Jalankan `npm install && npm run build` di mesin Anda.
2. **Tidak diuji di perangkat Android fisik/WebView/Capacitor.** Emulasi layar+sentuh saja. Dukungan MP4 dan codec audio bergantung pada browser/WebView (di Chromium uji, MP4 berisi H.264 + Opus; Android lama bisa memilih AAC atau tidak mendukung MP4 — aplikasi mendeteksi dan menampilkan format yang tersedia).
3. **Ekspor real-time** (MediaRecorder): lama ekspor = durasi timeline, layar harus tetap terbuka. Di sandbox 1-core frame rate efektif hanya ±7–19 fps (durasi dan sinkron audio tetap benar); pada perangkat nyata diharapkan mendekati FPS pilihan, namun belum terverifikasi.
4. Audio video di-decode penuh ke memori (video panjang >10 menit berisiko di ponsel lama). Kecepatan klip mengubah nada audio.
5. Filter memakai `ctx.filter` (Chrome/Android WebView OK; Safari/iOS lama tidak).
6. File proyek `.json` tidak membawa media (hanya susunan); media disimpan di IndexedDB perangkat yang sama.
7. Tombol "Beranda → Foto/Layers" hanya jalan pintas ke panel; fitur lama "Urutan & Transisi" per-klip digantikan oleh timeline + panel Transisi; tombol reset-pengaturan lama diganti Undo/Redo.
