# Desain UI Bersih, Hook Interaktif & Alur Cerita Bertahap ("Selamat Natal, Ribak!")

**Tanggal:** 2026-12-22  
**Branch aktif:** `feat/minimal-hook-ui` (snapshot sebelumnya tersimpan di `main` commit `f2f9b0a`)  
**Target berkas:** `D:\Projects\pohon\index.html`, `D:\Projects\pohon\style.css`, `D:\Projects\pohon\app.js`

---

## 1. Tujuan & Pengalaman Pengguna
Mengubah tampilan dari antarmuka tombol kontrol menjadi pengalaman interaktif yang bersih, misterius, dan personal:
1. Saat halaman dibuka, layar kanvas masih gelap sunyi dengan bintik bintang samar dan **teks mengambang bernuansa Natal** yang memancing rasa penasaran ("Wah, ada apa di balik gelap ini...?"), lalu mengarahkan pengguna menyalakan kamera lewat tombol **Kamera** di pojok kiri bawah panel kamera.
2. Seluruh elemen UI non-esensial (`1–6`, `Auto Demo`, `Musik`, `MP3`, `Reset`, `Hide`, `fpsBadge`, `hudStatus`, `gestureBadge`, `gestureGuide`) dihapus dari DOM.
3. Tombol **Kamera** tetap ada di pojok kiri bawah panel kamera sebagai **toggle ON/OFF** agar penerima merasa aman dan punya kendali penuh atas kameranya.
4. Ke-6 gestur **terkunci bertahap secara berurutan** (Stage 1 → 6). Setiap selesai satu pose, sistem memberi jeda beberapa detik agar pengunjung menikmati efek visualnya sebelum instruksi pose berikutnya muncul perlahan.
5. Setelah Stage 6 (Rusa Rudolph) selesai dan jeda singkat berlalu, muncul ucapan penutup bernuansa Natal: **"Selamat Natal, Ribak!"** beserta petunjuk keyboard halus (`[M] Musik · [R] Ulang`).

---

## 2. Dua Pendekatan Visual Teks Mengambang (Pendekatan B Dipilih Lebih Dulu; Pendekatan A Disimpan sebagai Alternatif)

### Pendekatan A — Overlay HTML/CSS Transparan Tipis + Ornamen Natal (Disimpan sebagai cadangan)
- Teks hook, instruksi tahap, dan ucapan akhir dirender sebagai elemen HTML/CSS di atas `.ascii-stage` dengan latar belakang transparan rendah (`rgba(8, 12, 22, 0.34)`), ornamen Natal SVG/Unicode, dan tipografi modern.
- **Kelebihan:** Word-wrapping otomatis di viewport sempit, nol biaya gambar per frame.
- **Kekurangan:** Estetika font UI modern terpisah dari dunia karakter ASCII kanvas.
- **Status:** Disimpan sebagai rencana cadangan; dapat diaktifkan/diimplementasikan pada branch terpisah apabila hasil Pendekatan B dirasa kurang cocok.

### Pendekatan B — Kartu & Ornamen ASCII Mengambang Langsung di Canvas 2D (Dipilih untuk dibangun lebih dulu)
- Seluruh teks hook, bingkai ornamen Natal (`╭─✦─❄─╮`, sudut berhias `✦`/`❄`/`*`), kotak latar beropasitas rendah (`rgba(8, 12, 22, 0.34)` + garis tipis emas redup), indikator progress tahan gestur tipis, dan ucapan akhir `"Selamat Natal, Ribak!"` digambar langsung di `#asciiCanvas` menggunakan font monospace yang sama dengan pohon.
- **Kelebihan:** Menyatu 100% dengan estetika ASCII 3D dari awal hingga ucapan penutup, terasa seperti kartu Natal digital hidup.
- **Trade-off & Mitigasi:** Harus memiliki fungsi word-wrap berbasis lebar kanvas aktual (`viewW`) dan penempatan zona aman (menghindari kotak PiP kamera di pojok kiri atas desktop serta tidak menutupi puncak pohon/bintang/kado di tengah).

---

## 3. Arsitektur & Alur Perubahan

### A. Layout Bersih & Toggle Kamera (`index.html`, `style.css`)
- Hapus `#controlBar`, `#fpsBadge`, `#hudStatus`, `#gestureBadge`, `#gestureGuide`.
- `.scene-panel` mengambil sisa penuh di bawah `.camera-panel` (mobile 34%/66%, landscape 34%/66% kiri-kanan, desktop penuh dengan kamera PiP di kiri atas).
- `#startCamBtn` dipindahkan ke dalam `.camera-panel` di **pojok kiri bawah** (`left: 10px; bottom: 10px; z-index: 6`) dengan gaya kaca gelap transparan tipis.
- Saat kamera aktif, klik `#startCamBtn` mematikan seluruh track `MediaStream`, mengosongkan `webcam.srcObject`, membersihkan `#skeletonCanvas`, dan mengembalikan tombol ke keadaan siap dinyalakan lagi.
- Progress bar penahanan gestur (`#holdTrack` / `#holdFill`) ditempatkan sebagai garis tipis 2.5px di tepi paling bawah `.camera-panel` (tanpa teks badge).

### B. State Alur Cerita Bertahap (`app.js`)
Menambah objek `story`:
- `step`: `0` (hook tunggu kamera) → `1` (Salju) → `2` (Pohon) → `3` (Bintang) → `4` (Lampu) → `5` (Kado) → `6` (Rusa) → `7` (Ucapan `"Selamat Natal, Ribak!"`).
- `phase`: `"prompt"` (menunggu gestur tahap aktif), `"cooldown"` (jeda menikmati animasi setelah pose berhasil sebelum prompt berikutnya muncul), `"finale"` (ucapan akhir).
- `alpha`: `0..1` untuk transisi fade-in/fade-out halus kartu teks ASCII.
- **Penguncian berurutan:** `applyGesture(gesture, now)` hanya menerima gestur yang cocok dengan `story.step` saat `story.phase === "prompt"`:
  1. Step 1 → `open_palm` (`triggerGround()`, delay ~2.4 dtk)
  2. Step 2 → `magic_build` (`triggerBuild()`, tunggu `treeProgress >= 1` + delay ~1.8 dtk)
  3. Step 3 → `finger_heart` (`setStar(true)`, delay ~2.2 dtk)
  4. Step 4 → `spin_index` (`setPartyLights(true)`, delay ~2.4 dtk)
  5. Step 5 → `two_open_palms` (`setGifts(true)`, delay ~2.4 dtk)
  6. Step 6 → `heart` (`setReindeer(true)`, delay ~3.0 dtk agar rusa sempat melompat melintas depan pohon)
  7. Step 7 → Ucapan `"Selamat Natal, Ribak!"` tampil permanen lembut dengan kilau bintang & hint keyboard `[M] Musik · [R] Ulang`.
- **Keyboard shortcut tersembunyi:** `M` (toggle musik) dan `R` (reset scene + ulang cerita dari awal/step kamera aktif). Pintasan `1–6`, `D`, `H` dinonaktifkan agar tidak merusak urutan kejutan (hook `?debug` tetap dipertahankan khusus untuk pengujian otomatis).

### C. Desain Visual Kartu Teks ASCII (`drawStoryOverlay`)
- **Ornamen Natal ASCII:** Bingkai sudut melengkung dengan bintang berkelip bergantian (`✦` / `*`) dan keping salju (`❄`), garis batas tipis warna emas lembut (`rgba(255, 217, 125, 0.28)`), serta isian kotak beropasitas rendah (`rgba(8, 12, 22, 0.34)`) sehingga efek salju/pohon di belakang tetap terlihat tembus pandang.
- **Teks Hook & Instruksi (ringkas, hangat, bikin penasaran):**
  - Step 0 (sebelum kamera nyala): `"✦ Ada sesuatu tersembunyi di malam sunyi..."` / `"Wah, apa ini? Nyalakan Kamera di kiri bawah untuk membukanya."`
  - Step 1: `"❄ Malamnya masih kosong..."` / `"Buka 1 telapak tangan ke kamera dan lihat apa yang turun."`
  - Step 2: `"✦ Ada keajaiban menunggu tumbuh..."` / `"Buka 1 tangan, lalu putar telunjuk tangan lain seperti menyihir."`
  - Step 3: `"★ Puncaknya terasa ada yang kurang..."` / `"Silangkan jempol & telunjuk (finger-heart) untuk menyalakan bintang."`
  - Step 4: `"✺ Waktunya menghidupkan warnanya..."` / `"Putar 1 jari telunjuk melingkar di depan kamera."`
  - Step 5: `"🎁 Kejutan belum lengkap tanpa bingkisan..."` / `"Buka kedua telapak tanganmu lebar-lebar."`
  - Step 6: `"🦌 Satu tamu spesial terakhir..."` / `"Bentuk pose hati dengan kedua tanganmu."`
  - Step 7 (Finale): Kartu perayaan bergaya lebih meriah (aksen emas & shimmer `✦ ❄ ★`): **"Selamat Natal, Ribak!"**, subteks hangat singkat, dan hint kecil `[M] Musik · [R] Ulang`.
- **Penempatan Responsif:**
  - Step 0: di tengah kanvas.
  - Step 1–7: di zona aman atas kanvas (pada desktop digeser sedikit ke kanan/tengah-atas agar tidak tertimpa kotak PiP kamera kiri atas; pada mobile berada di atas puncak pohon dengan padding aman sehingga pohon, bintang, kado, dan rusa tetap leluasa terlihat).
