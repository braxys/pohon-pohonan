# Desain: Kedalaman 3D Pohon ASCII

## Tujuan
Membuat pohon terasa lebih tiga dimensi dengan siluet dan cabang yang berubah saat berputar, sambil mempertahankan karakter pohon Natal ASCII dan performa desktop fullscreen.

## Batasan
- Pertahankan Canvas 2D, Z-buffer ASCII, layout fullscreen desktop, dan PiP kamera.
- Jangan ubah layout atau kontrol gestur.
- Rotasi tidak boleh menghilangkan bentuk cemara atau membuat ornamen tampak menembus permukaan.
- Jaga performa sedekat mungkin dengan 60 FPS pada desktop dan mobile.

## Pendekatan
1. Rotasi geometri pohon, dengan shading tier, highlight siluet, dan occlusion depan-belakang. Dipilih karena langsung mengatasi siluet yang sekarang tetap datar.
2. Kedalaman tier statis dengan bayangan dan highlight. Lebih tenang dan ringan, tetapi siluet tidak berubah saat berputar.
3. Shading saja. Paling murah, tetapi tidak cukup mengubah kesan volume.

## Rancangan
Representasikan tiap tingkat sebagai permukaan kerucut bertingkat yang diputar mengelilingi sumbu vertikal. Proyeksikan kedalaman ke posisi layar dan Z-buffer; beri cabang depan highlight dan bagian belakang/interior bayangan. Pertahankan garland serta ornamen terikat pada sudut permukaan agar bergerak bersama bentuk pohon. Sesuaikan detail sel secara adaptif bila profiling menunjukkan beban berlebih.

## Verifikasi
Uji visual rotasi dan occlusion pada desktop fullscreen 1366×768, 1920×1080, serta mobile 390×844. Ukur FPS setelah scene penuh aktif dan pastikan layout kamera PiP/mobile tetap utuh.
