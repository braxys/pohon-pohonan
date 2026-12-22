# Desain: Rusa Terbang Melompat Mengorbit (Gestur 5)

## Tujuan
Mengubah rusa Gestur 5 dari siluet statis di tengah pohon menjadi rusa Rudolph yang hidup, melompat-lompat di udara mengelilingi pohon Natal searah putaran panggung sambil meninggalkan jejak debu bintang.

## Non-Tujuan & Batasan
- Jangan mengubah kontrol Gestur 1–5, layout desktop/mobile (`390x844`), maupun lintasan orbit 5 kado di dasar pohon.
- Tetap gunakan Canvas 2D tanpa library tambahan dan jaga performa mendekati 60 FPS.
- Pertahankan seluruh putaran scene satu arah (positif).

## Pendekatan yang Dipertimbangkan
1. **Rusa Rudolph hidup statis di tengah pohon:** Siluet tajam di layar sempit, namun posisi tetap diam.
2. **Rusa terbang melompat mengorbit mengelilingi pohon (Dipilih):** Rusa mengudara di ketinggian menengah pohon dengan lintasan elips mulus dan animasi langkah/lompatan sehingga jauh lebih dinamis sekaligus tidak menabrak kado di lantai.
3. **Rusa konstelasi statis:** Fokus efek bintang tanpa gerak tubuh, masih terasa kurang hidup.

## Rancangan
- **Lintasan Orbit Melompat:** Rusa mengorbit di ketinggian menengah-bawah pohon (`~36%` tinggi pohon di atas lantai) dengan radius elips cukup lebar (`rx` sekitar `62%` setengah lebar panggung pada desktop dan disesuaikan agar tetap aman di mobile `390x844`) serta gelombang lompatan vertikal sinusoidal yang disinkronkan dengan fase langkah dan `state.beat`.
- **Arah & Oklusi Depan/Belakang Pohon:** Karena sudut orbit bergerak searah positif (`sinA > 0` bergerak kanan ke kiri di depan, `sinA < 0` bergerak kiri ke kanan di belakang), sprite ASCII rusa menghadap kiri saat melintas di depan pohon dan dicerminkan menghadap kanan saat melintas di belakang pohon. Lapisan gambar dipisah menjadi lintasan belakang (sebelum flush Z-buffer pohon) dan lintasan depan (setelah flush Z-buffer pohon), sehingga rusa tampak benar-benar mengitari batang dan dahan pohon secara 3D.
- **Animasi Pose 4 Frame & Karakter Rudolph:** Ganti mask tunggal statis dengan 4 pose ASCII berlari/melompat (kaki depan terangkat, rentang udara penuh, mendarat, tolakan) ditambah syal/kalung lonceng emas di leher, tanduk putih-es berkilau, serta hidung merah menyala dengan kontribusi bloom lembut.
- **Gerak Sub-Pixel & Jejak Debu Bintang:** Gambar rusa dengan koordinat float sub-pixel + skala perspektif kedalaman (`0.78..1.08`) agar putaran di tikungan elips tetap mulus seperti kado, serta pancarkan partikel debu bintang emas/es dari kaki dan hidung sepanjang lintasan orbit.

## Verifikasi
Uji visual `node --check`, screenshot Gestur 5 saat melintas di depan dan di belakang pohon pada desktop `1366x768` serta mobile `390x844`, dan pengukuran FPS (`fps_full_desktop.cjs`, `verify_pohon.cjs`) tanpa error runtime.
