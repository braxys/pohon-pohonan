# Desain Pembaruan 6 Gestur & Bintang Puncak

**Tanggal:** 2026-12-22
**Target:** `D:\Projects\pohon\app.js`, `D:\Projects\pohon\index.html`, `D:\Projects\pohon\style.css`

## Tujuan
Memperbarui seluruh alur interaksi menjadi 6 gestur yang lebih ekspresif, memisahkan kemunculan Bintang puncak sebagai gestur ke-3 tersendiri lengkap dengan sound effect singkat, serta mendeteksi gerakan telunjuk berputar secara halus tanpa mengorbankan 60 FPS.

## Pemetaan 6 Gestur
1. **Salju & Lantai (`open_palm` -> `ground`)**: 1 telapak tangan terbuka (`>= 4` jari lurus).
2. **Pohon Tumbuh (`magic_build` -> `build`)**: 2 tangan aktif — 1 tangan telapak terbuka (`>= 4` jari lurus) + 1 tangan hanya telunjuk lurus (`isIndexOnly`) sambil ujung telunjuk (`lm[8]`) bergerak melingkar (perubahan sudut kumulatif >= ~2.4 rad dalam 0.9 detik).
3. **Bintang Puncak (`finger_heart` -> `star`)**: alternatif dari menjentikkan jari (yang terlalu cepat untuk 18 Hz kamera) — **menyilang/menemukan jempol & telunjuk** (`lm[4]` & `lm[8]`, jari tengah–kelingking menekuk) memunculkan bintang puncak (`state.star` -> `state.starProgress`) disertai SFX sparkle Web Audio singkat (~0.55 detik).
4. **Lampu Pelangi (`spin_index` -> `lights`)**: 1 tangan saja dengan hanya telunjuk lurus (`isIndexOnly`) sambil memutar ujung telunjuk (`lm[8]`) melingkar.
5. **Kado Orbit (`two_open_palms` -> `gifts`)**: 2 telapak tangan terbuka lebar.
6. **Rusa Melompat (`heart` -> `reindeer`)**: pose love 2 tangan (`isHeartGesture`).

## Kontrol UI, Auto Demo & Audio
- Tombol bar kontrol & pintasan keyboard diperbarui menjadi `1–6` (`1` Salju, `2` Pohon, `3` Bintang, `4` Lampu, `5` Kado, `6` Rusa).
- Panduan gestur (`#gestureGuide`) dan `Auto Demo` (`updateDemo`) disesuaikan menjadi 6 tahap berurutan.
- **SFX Bintang (`playStarSparkleSfx`)**: arpeggio/kilau kristal 2–3 nada tinggi Web Audio (`sine` + `triangle` harmonic sparkle, durasi ~0.55 detik) saat `setStar(true)` dipicu; bersih tanpa butuh file MP3 tambahan.
