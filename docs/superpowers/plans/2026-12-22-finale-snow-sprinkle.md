# Finale Snow Sprinkle Gesture Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menambahkan gestur bonus menabur salju di tahap finale (`story.step === 7`) yang memunculkan butiran salju ASCII dari tepi paling atas layar mengikuti posisi horizontal 1 atau 2 tangan, beserta petunjuk terpisah pada kartu ucapan akhir.

**Architecture:** Detektor `isSnowSprinkleHand` di `D:\Projects\pohon\app.js` mengecek tiap tangan di `handleDetectedLandmarks` hanya ketika `story.step === 7 && story.phase === "finale"`. Posisi horizontal cermin kamera (`1 - avgTipX`) dan kecepatan gerakan tangan dimasukkan ke `snowEmitters`, yang memancarkan partikel `sprinkleSnow` (maksimal 140) dari `y = 0` di `drawSprinkleSnow(dt)` dan tetap dipisahkan dari 6 gestur cerita utama.

**Tech Stack:** Vanilla ES Module JS, Canvas 2D ASCII, MediaPipe `HandLandmarker`.

**Spec:** `D:\Projects\pohon\docs\superpowers\specs\2026-12-22-finale-snow-sprinkle-design.md`

## Global Constraints
- Gestur menabur salju **hanya aktif** ketika `story.step === 7 && story.phase === "finale"`; pada Step 0–6 tidak boleh memicu efek apa pun.
- Koordinat horizontal layar mengikuti cermin kamera (`1 - avgTipX`), sehingga kedua tangan di kiri memancarkan salju dari tepi atas kiri layar, dan seterusnya.
- Salju jatuh dari tepi paling atas layar (`y <= 0`), mendukung 1 maupun 2 tangan bersamaan, dengan batas maksimal `140` partikel aktif agar desktop tetap ~60 FPS.
- Pada kartu `STORY_COPY[7]`, ucapan `body` (`"Semoga malam ini penuh damai, tawa hangat, dan keajaiban kecil yang tak terlupakan."`) tidak digabung dengan teks petunjuk `hint` (`"Taburkan salju: arahkan jari ke bawah · [M] Musik · [R] Ulang"`), dan baris `hint` dibungkus rapi oleh `wrapStoryLines`.
- Setiap selesai perubahan dan verifikasi, commit di `feat/finale-snow-sprinkle` dan sinkronkan ke `C:\Users\ASUS\Downloads\ascii-christmas-tree-project\ascii-christmas-tree` (SHA-256 `match=True`).

## Review Focus
1. **Pose jari ke bawah pada Step 1–6:** Mengirim pose jari mengarah ke bawah saat masih di Step 1–6 tidak boleh mengisi `snowEmitters` maupun memunculkan `sprinkleSnow`.
2. **Pemetaan cermin kiri/kanan & dua tangan:** Tangan di sisi kanan frame webcam (`x ≈ 0.85`, artinya kiri layar bagi pengguna karena `scaleX(-1)`) harus memancarkan salju di kiri layar (`normX ≈ 0.15`), dan 2 tangan berjarak harus menghasilkan emitter di dua titik berbeda.
3. **Tangan diturunkan / kamera dimatikan / `resetScene()`:** Ketika tidak ada landmark >220 ms, `stopCamera()`, atau tekan `R`, emitter berhenti memancarkan partikel baru dan `resetScene()` mengosongkan `sprinkleSnow`.
4. **Wrapping baris `hint` di viewport sempit:** Pada `360x800` dan `844x390`, `hint` yang terpisah dari `body` tidak boleh meluber keluar batas kartu (`m.x + m.w <= m.viewW + 1`) maupun bertabrakan dengan `.camera-panel`.
5. **Performa 60 FPS saat finale + tabur salju aktif:** Loop render saat 2 emitter aktif dan `sprinkleSnow` penuh (140 partikel) tetap menjaga median frame time <= 22 ms dan nol runtime error.

---

### Task 1: Detektor Pose Menabur Salju, Partikel `sprinkleSnow` & Kartu Finale Terpisah

**Files:**
- Modify: `D:\Projects\pohon\app.js`
- Test: `D:\Antigravity\tmp\test_finale_snow_sprinkle.cjs`

**Interfaces:**
- Consumes: `handleDetectedLandmarks(landmarks, now)`, `story`, `state`, `viewW`, `viewH`, `cellH`, `resetScene()`, `stopCamera()`, `computeStoryOverlayMetrics()`, `drawStoryOverlay()`, `window.__pohonDebug`.
- Produces: `isSnowSprinkleHand(lm, scale, aspect)`, `updateSnowSprinkleEmitters(hands, aspect, now)`, `drawSprinkleSnow(dt)`, `sprinkleSnow`, `snowEmitters`, serta `getSnowSprinkleDebug()` dan `setSnowEmittersForTest()` pada `window.__pohonDebug`.

- [ ] **Step 1: Tulis skrip uji gagal awal (`D:\Antigravity\tmp\test_finale_snow_sprinkle.cjs`)**
  Verifikasi bahwa:
  1. `window.__pohonDebug.isSnowSprinkleHand` dan `getSnowSprinkleDebug` tersedia.
  2. Saat `story.step = 1`..`6`, pose jari mengarah ke bawah tidak mengaktifkan `snowEmitters` atau menambah `sprinkleSnow`.
  3. Saat `story.step = 7` (`finale`), pose jari ke bawah di `x = 0.85` (sisi kiri layar karena mirror `1 - x`) memunculkan emitter di `normX` kiri (`< 0.25`) dan partikel jatuh dari `y` atas (`< viewH * 0.25`) di area kiri layar; pose di `x = 0.15` memunculkan di kanan layar (`> 0.75`); 2 tangan sekaligus menghasilkan 2 emitter.
  4. Saat `story.step = 7`, `STORY_COPY[7].body` tidak mengandung kata `taburkan`/`salju`, sedangkan `hint` terpisah mengandung petunjuk tabur salju + `[M] Musik · [R] Ulang`, dan kartu tetap dalam batas pada viewport `360x800`, `844x390`, `1366x768`.
  5. `resetScene()` dan `stopCamera()` membersihkan emitter/partikel tanpa error, serta FPS penuh tetap lancar.

- [ ] **Step 2: Jalankan `node D:\Antigravity\tmp\test_finale_snow_sprinkle.cjs` dan pastikan GAGAL (API baru belum ada).**

- [ ] **Step 3: Implementasi detektor `isSnowSprinkleHand`, emitter `snowEmitters`, dan pool partikel `sprinkleSnow` di `D:\Projects\pohon\app.js`**
  - Tambah array `sprinkleSnow = []` (max 140), `snowEmitters = []`, `prevSprinkleHands = []`, `snowSprinkleLastSeen = 0`, dan LUT alpha putih-es `SPRINKLE_LUT` (tanpa alokasi string per partikel per frame).
  - Implementasi `isSnowSprinkleHand(lm, scale, aspect)`: cek minimal 2 jari (`[8,5]`, `[12,9]`, `[16,13]`, `[20,17]`) dengan `tip.y - mcp.y > 0.14 * scale` dan rata-rata ujung jari tersebut jelas di bawah pergelangan (`avgTipY > lm[0].y + 0.08 * scale`), mengembalikan `{ normX: clamp(1 - avgTipX, 0.02, 0.98), spread }` atau `null`.
  - Panggil `updateSnowSprinkleEmitters(hands, aspect, now)` di akhir `handleDetectedLandmarks`: hanya memproses bila `story.step === 7 && story.phase === "finale"`, menghitung bonus `motion` dari pergeseran `normX` antar frame; jika bukan finale atau tidak ada tangan cocok, kosongkan `snowEmitters`.
  - Implementasi `drawSprinkleSnow(dt)`: expire `snowEmitters` bila tidak ada update >220 ms (saat tangan lepas / kamera pause), spawn partikel baru di `y = -cellH * 0.4` pada `x = em.normX * viewW + jitter`, update fisika jatuh (`vy`, goyangan sinus `vx`), render glif `["*", "❄", "✦", "+", "·"]` di `ctx`, dan buang saat keluar layar/habis umur. Panggil `drawSprinkleSnow(dt)` di `animate()` setelah `drawTopStar` & `compositeBloom()` dan sebelum `drawStoryOverlay()`, serta kosongkan `sprinkleSnow`/`snowEmitters` pada `resetScene()` dan `snowEmitters` pada `stopCamera()`.

- [ ] **Step 4: Perbarui `STORY_COPY[7]`, `computeStoryOverlayMetrics()`, `drawStoryOverlay()`, dan `__pohonDebug` di `D:\Projects\pohon\app.js`**
  - Pisahkan `STORY_COPY[7]`:
    - `body`: `"Semoga malam ini penuh damai, tawa hangat, dan keajaiban kecil yang tak terlupakan."`
    - `hint`: `"Taburkan salju: arahkan jari ke bawah · [M] Musik · [R] Ulang"`
  - Pada `computeStoryOverlayMetrics()` dan `drawStoryOverlay()`, bungkus `copy.hint` dengan `wrapStoryLines(copy.hint, maxInnerChars)` menjadi `hintLines` agar selalu pas di lebar kartu pada semua ukuran layar tanpa menggabungnya dengan `bodyLines`.
  - Ekspor `isSnowSprinkleHand`, `getSnowSprinkleDebug`, dan `setSnowEmittersForTest` di `window.__pohonDebug`.

- [ ] **Step 5: Jalankan seluruh pengujian & inspeksi visual**
  - Jalankan `node D:\Antigravity\tmp\test_finale_snow_sprinkle.cjs`
  - Jalankan `node D:\Antigravity\tmp\test_minimal_story_ui.cjs`
  - Jalankan `node D:\Antigravity\tmp\test_story_perf_audio.cjs`
  - Jalankan `node D:\Antigravity\tmp\test_heart_repro.cjs`
  - Jalankan `node C:\Users\ASUS\AppData\Local\Temp\test_worker_fps.cjs`
  - Ambil screenshot finale dengan tabur salju di pojok kiri dan pastikan visual bersih.

- [ ] **Step 6: Commit di branch `feat/finale-snow-sprinkle` dan sinkronkan ke `C:\Users\ASUS\Downloads\ascii-christmas-tree-project\ascii-christmas-tree` (SHA-256 `match=True`).**
