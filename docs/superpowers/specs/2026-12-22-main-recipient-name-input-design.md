# Desain Input Nama Penerima di Branch `main`

**Tanggal:** 2026-12-22  
**Branch:** `main` (sedangkan branch `buat-siapa` dikunci pada commit `c3cd1a6` tanpa input, khusus `"Selamat Natal, Ribak!"`)  
**Lingkup:** `D:\Projects\pohon\index.html`, `D:\Projects\pohon\style.css`, `D:\Projects\pohon\app.js`

## 1. Tujuan
Menjadikan versi `main` bersifat umum sehingga siapa pun bisa menuliskan nama panggilan penerima sebelum memulai, lalu di tahap finale (`Step 7`) kartu ucapan menampilkan:
- Jika nama diisi: `"Selamat Natal, {nama}!"`
- Jika kotak nama dikosongkan: `"Selamat Natal!"`

## 2. Batasan & Non-Goals
- Branch `buat-siapa` **tidak boleh disentuh** (tetap di `c3cd1a6`, terkunci tanpa input dan khusus `"Selamat Natal, Ribak!"`).
- Saat `story.step >= 1` (setelah kamera mulai), layar harus kembali bersih tanpa kotak input di atas kanvas pohon Natal.
- Mengetik huruf `m` atau `r` di kotak nama tidak boleh memicu shortcut musik (`M`) atau reset (`R`).

## 3. Pendekatan yang Dipilih
**Pendekatan A — Input Minimal di Tahap Awal (`Step 0`), Otomatis Hilang Saat Mulai**
- **Alternatif yang ditolak (Pendekatan B — Selalu Tampil):** Menambah elemen UI permanen di atas kanvas pohon Natal yang mengganggu tampilan sinematik minimalis.
- **Alasan dipilih:** Menjaga kanvas pohon Natal tetap bersih saat pengalaman berlangsung, sekaligus memberi ruang ketik yang nyaman di desktop maupun ponsel.

## 4. Rancangan Teknis
1. **Elemen Input (`index.html` & `style.css`):**
   - Menambahkan wrapper `.name-prompt#namePrompt` di dalam `.ascii-stage` berisi `<input id="recipientNameInput" type="text" maxlength="28" autocomplete="off" placeholder="Tulis nama panggilanmu" aria-label="Nama panggilan" />`.
   - Gaya kaca gelap tipis (`rgba(10, 14, 28, 0.72)`), border halus senada kartu ASCII, font monospace, lebar proporsional mengikuti kartu `Step 0`, serta transisi halus saat disembunyikan (`.is-hidden`).
   - Posisi vertikal dihitung tepat di bawah kartu `Step 0` (dari `computeStoryOverlayMetrics()`) agar tidak pernah bertabrakan dengan kartu pembuka maupun `.camera-panel` di mobile, landscape, maupun desktop.
2. **State & Teks Dinamis (`app.js`):**
   - `recipientName` (default `""`, boleh diisi awal via query `?nama=...` bila ada).
   - Helper `getFinaleTitle()`: mengembalikan `` `Selamat Natal, ${recipientName}!` `` jika tidak kosong, atau `"Selamat Natal!"` jika kosong.
   - `computeStoryOverlayMetrics()` memakai `getFinaleTitle()` saat `story.step === 7` dan memasukkan `recipientName` ke `cachedStoryMetricsKey` agar pembungkusan baris (`wrapStoryLines`) selalu akurat saat nama panjang/pendek.
   - `updateUI()` menampilkan `#namePrompt` hanya ketika `story.step === 0 && !cameraRunning && !cameraConnecting`.
   - Event `keydown` global mengabaikan shortcut `m`/`r` apabila fokus berada di elemen input (`e.target.tagName === "INPUT"`).
   - Menekan `Enter` pada `#recipientNameInput` memblur input agar fokus siap memakai pintasan keyboard.
