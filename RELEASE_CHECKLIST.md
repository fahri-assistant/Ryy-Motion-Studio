# Ryy Motion — checklist sebelum rilis

## Yang tersedia di source v1.3.0
- Editor canvas, impor beberapa foto/video, rasio 9:16/16:9/1:1/4:5.
- Filter dan penyesuaian dasar.
- Satu teks/stiker dasar serta lapisan teks/stiker terpisah dengan rentang waktu, posisi, ukuran, fade/zoom/pop sederhana.
- Urutan klip, durasi foto, transisi crossfade/fade melalui hitam.
- Musik latar untuk ekspor urutan jika browser mendukung Web Audio + MediaRecorder.
- Ekspor PNG dan WebM (dukungan tergantung perangkat/browser).
- Penyimpanan lokal IndexedDB, project JSON, undo/redo pengaturan.
- PWA shell offline dan konfigurasi Capacitor 6.

## Belum tersedia / jangan dipasarkan sebagai fitur siap
- MP4/H.264 native, render hardware Android, dan ekspor audio-video source clip yang lengkap.
- Timeline multi-track penuh untuk video/audio independen dan drag/trim per-track.
- Keyframe editor bebas (saat ini animasi overlay preset sederhana).
- Chroma key, masking, motion tracking, stabilisasi, speed ramp, auto captions, AI cutout.
- Cloud sync, akun, kolaborasi, template store, katalog musik berlisensi.

## Sebelum rilis Android
1. Jalankan `npm ci` bila package-lock tersedia, atau `npm install`.
2. Jalankan `npm run check` dan `npm run build`.
3. Jalankan `npx cap add android` satu kali, lalu `npx cap sync android`.
4. Uji pada perangkat Android kelas rendah/menengah/tinggi: impor file besar, orientasi layar, memori, audio, ekspor, penyimpanan, dan pemulihan.
5. Uji izin dan perilaku file picker di Android versi target.
6. Siapkan privacy policy final, terms, lisensi aset/font/musik, ikon adaptif, splash screen, versionCode/versionName.
7. Buat signing key rilis dan simpan di secret manager; jangan commit ke Git.
8. Bangun AAB release, uji internal track Play Console, lengkapi Data Safety, rating konten, dan materi listing.

## Catatan performa
Ekspor berbasis canvas/MediaRecorder menggunakan memori dan baterai cukup besar. Batasi durasi/resolusi pada perangkat dengan RAM kecil. IndexedDB dapat dibersihkan oleh OS/browser; ekspor hasil final sebagai backup.
