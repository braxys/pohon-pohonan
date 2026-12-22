# Minimal Hook UI & Sequential ASCII Story Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mengubah website menjadi pengalaman sinematik tanpa bar kontrol bawah/HUD/FPS, memindahkan toggle kamera ON/OFF ke pojok kiri bawah panel kamera, mengunci 6 gestur secara bertahap dengan jeda antar tahap, dan menampilkan hook + instruksi + ucapan akhir `"Selamat Natal, Ribak!"` sebagai kartu ASCII berornamen Natal di Canvas 2D.

**Architecture:** `index.html` dan `style.css` disederhanakan agar hanya memiliki `.camera-panel` (video, skeleton, `#cameraPlaceholder`, `#startCamBtn` di pojok kiri bawah, dan garis `#holdTrack`/`#holdFill` tipis di tepi bawah) serta `.scene-panel` penuh berisi `#asciiCanvas`. Di `app.js`, mesin alur cerita `story` mengunci `applyGesture` sesuai tahap aktif `1..6`, mengelola transisi `"prompt"` → `"cooldown"` → `"finale"`, dan merender kartu ASCII mengambang beropasitas rendah (`drawStoryOverlay`) yang responsif di mobile portrait, landscape, dan desktop PiP.

**Tech Stack:** Vanilla ES Module JS, HTML5/CSS3, Canvas 2D ASCII Z-Buffer, Web Audio API, MediaPipe `HandLandmarker` (CPU Web Worker).

**Spec:** `D:\Projects\pohon\docs\superpowers\specs\2026-12-22-minimal-hook-ascii-story-design.md`

## Global Constraints
- Seluruh `#controlBar`, `#fpsBadge`, `#hudStatus`, `#gestureBadge`, `#gestureGuide`, serta fitur `Auto Demo` dihapus dari UI normal.
- `#startCamBtn` berada di pojok kiri bawah `.camera-panel` dan berfungsi sebagai toggle ON/OFF kamera.
- Ke-6 gestur terkunci berurutan (`1` `open_palm`, `2` `magic_build`, `3` `finger_heart`, `4` `spin_index`, `5` `two_open_palms`, `6` `heart`); gestur di luar tahap aktif harus diabaikan.
- Teks mengambang memakai background beropasitas rendah (`rgba(8, 12, 22, 0.34)`), ornamen Natal ASCII (`✦`, `❄`, `*`), serta berakhir pada `"Selamat Natal, Ribak!"` dengan hint keyboard `[M] Musik · [R] Ulang`.
- Pintasan keyboard `M` (toggle musik) dan `R` (reset scene & cerita) tetap aktif; pintasan `1–6`, `D`, `H` dihapus.
- Loop render kanvas harus tetap 60 FPS tanpa error konsol dan tersinkron ke `C:\Users\ASUS\Downloads\ascii-christmas-tree-project\ascii-christmas-tree`.

## Review Focus
1. **Toggle kamera OFF di tengah sesi:** Mematikan kamera harus menghentikan seluruh `MediaStreamTrack`, membersihkan `skeletonCanvas`, membatalkan frame worker yang tertunda, mengembalikan placeholder kamera, dan mempertahankan progres cerita atau mengizinkan lanjut saat dinyalakan lagi tanpa error.
2. **Gestur salah tahap / loncat tahap:** Mengirim gestur tahap 3/4/5/6 saat masih di tahap 1 atau 2 tidak boleh mengaktifkan fitur maupun mengisi `holdFill`.
3. **Jeda tunggu pertumbuhan pohon di Step 2:** Pada Step 2 (`magic_build`), cooldown menuju Step 3 baru boleh mulai hitung mundur setelah `state.treeProgress >= 1` selesai tumbuh penuh, bukan langsung saat gestur pertama kali memicu `triggerBuild()`.
4. **Reset (`R`) saat kamera aktif vs mati:** Menekan `R` harus mengembalikan seluruh visual + cerita ke Step 1 bila kamera masih menyala, atau ke Step 0 (hook awal) bila kamera mati, tanpa menghentikan BGM bila user tidak menekan `M`.
5. **Keterbacaan & tabrakan kartu ASCII di viewport sempit / desktop PiP:** Pada `360x800` / `390x844` / `844x390` / `1366x768`, teks kartu harus terbungkus rapi dalam batas `viewW`, tidak memotong karakter, dan di desktop Step 1–7 tidak tertimpa oleh `.camera-panel` PiP kiri atas.

---

### Task 1: Bersihkan HTML/CSS & Pindahkan Toggle Kamera ke Pojok Kiri Bawah

**Files:**
- Modify: `D:\Projects\pohon\index.html`
- Modify: `D:\Projects\pohon\style.css`
- Test: `D:\Antigravity\tmp\test_minimal_story_ui.cjs`

**Interfaces:**
- Produces DOM elements: `#webcam`, `#skeletonCanvas`, `#cameraPlaceholder`, `#startCamBtn` (pojok kiri bawah `.camera-panel`), `#holdFill`, `#asciiCanvas`.
- Removes DOM elements: `#controlBar`, `#fpsBadge`, `#hudStatus`, `#gestureBadge`, `#gestureGuide`, `#demoBtn`, `#audioBtn`, `#mp3Input`, `#hideHudBtn`, `#statusDot`, `#statusText`, `#gestureLabel`.

- [ ] **Step 1: Tulis skrip uji gagal awal (`D:\Antigravity\tmp\test_minimal_story_ui.cjs`) untuk memverifikasi ketiadaan UI kontrol/FPS/HUD, posisi `#startCamBtn` di pojok kiri bawah `.camera-panel`, penguncian berurutan Step 0–7, dan toggle kamera.**
- [ ] **Step 2: Jalankan `node D:\Antigravity\tmp\test_minimal_story_ui.cjs` dan pastikan GAGAL (elemen lama masih ada).**
- [ ] **Step 3: Perbarui `D:\Projects\pohon\index.html`** — hapus `#hudStatus`, `#gestureBadge`, `#gestureGuide`, `#fpsBadge`, `#controlBar`; pindahkan `#startCamBtn` ke dalam `.camera-panel`; tambahkan `.hold-track > #holdFill` tipis di tepi bawah `.camera-panel`; naikkan cache-busting `?v=20261222v`.
- [ ] **Step 4: Perbarui `D:\Projects\pohon\style.css`** — hapus style `#controlBar`, `.fps-badge`, `.hud-status`, `.gesture-badge`, `.gesture-guide`, `.hud-hidden`; beri style `#startCamBtn.cam-toggle-btn` di `left: 10px; bottom: 10px; z-index: 6;` serta `.hold-track` tipis `height: 2.5px` di tepi bawah `.camera-panel`; rapikan `.camera-placeholder` agar tidak bertabrakan dengan tombol kiri bawah pada mobile, landscape, maupun desktop PiP.
- [ ] **Step 5: Verifikasi layout awal dengan `node D:\Antigravity\tmp\test_minimal_story_ui.cjs` (bagian DOM lolos, bagian logika `app.js` belum lengkap).**

### Task 2: Mesin Alur Cerita Bertahap, Toggle Kamera ON/OFF & Pintasan `M`/`R`

**Files:**
- Modify: `D:\Projects\pohon\app.js`
- Test: `D:\Antigravity\tmp\test_minimal_story_ui.cjs`

**Interfaces:**
- Consumes: DOM dari Task 1 (`#startCamBtn`, `#holdFill`, `#cameraPlaceholder`, `#asciiCanvas`).
- Produces: `story` state (`step`, `phase`, `cooldown`, `alpha`, `camEnabled`, `startedAt`), `stopCamera()`, `toggleCamera()`, `STORY_PROMPTS`, dan hook `__pohonDebug.story` / `__pohonDebug.advanceStory`.

- [ ] **Step 1: Hapus referensi DOM & fungsi yang sudah dibuang** (`demoBtn`, `audioBtn`, `mp3Input`, `hideHudBtn`, `statusDot`, `statusText`, `gestureLabel`, `fpsBadge`, `controlBar`, `guidePills`, `updateDemo`, `toggleHud`, tombol `1–6`/`D`/`H`). Pastikan `setStatus` / `updateUI` tidak mengakses elemen yang dihapus.
- [ ] **Step 2: Tambah state `story` & `STORY_STEPS` serta `stopCamera()` / toggle pada `#startCamBtn`** (`"Kamera"` saat OFF, `"Kamera ON"` saat ON; mematikan seluruh track `MediaStream`, mengosongkan `webcam.srcObject`, membersihkan `skeletonCanvas`, memunculkan `#cameraPlaceholder`, serta mengatur `story.step = 1` saat kamera menyala pertama kali dari Step 0).
- [ ] **Step 3: Ubah `applyGesture(gesture, now)` agar mengunci gestur sesuai tahap `story.step` ketika `story.phase === "prompt"`** (`1: open_palm`, `2: magic_build`, `3: finger_heart`, `4: spin_index`, `5: two_open_palms`, `6: heart`), mengabaikan gestur tahap lain, lalu memindahkan `story.phase` ke `"cooldown"` (dengan catatan Step 2 menunggu `state.treeProgress >= 1` terlebih dahulu sebelum menghitung cooldown `1.8` detik).
- [ ] **Step 4: Perbarui `resetScene()` dan keyboard listener** (`m` toggle BGM/chime, `r` memanggil `resetScene()` yang mereset ke `story.step = cameraRunning ? 1 : 0`).
- [ ] **Step 5: Jalankan `node D:\Antigravity\tmp\test_minimal_story_ui.cjs` dan pastikan seluruh test alur cerita + penguncian berurutan + toggle kamera LULUS.**

### Task 3: Render Kartu Teks Mengambang & Ornamen Natal ASCII di Canvas 2D

**Files:**
- Modify: `D:\Projects\pohon\app.js`
- Test: `D:\Antigravity\tmp\test_minimal_story_ui.cjs`

**Interfaces:**
- Consumes: `story` state dan metrik layout (`viewW`, `viewH`, `cellW`, `cellH`, `state.time`) dari `animate()`.
- Produces: `wrapStoryLines(text, maxChars)`, `getStoryRect()`, `drawStoryOverlay()` dipanggil pada akhir `animate()` setelah `compositeBloom()`.

- [ ] **Step 1: Implementasi `wrapStoryLines(text, maxChars)` dan `STORY_COPY`** (Step 0 hook penasaran `"Wah, ada apa di balik malam sunyi ini...?"`, Step 1–6 arahan pose bertahap dengan nuansa Natal, Step 7 ucapan akhir `"Selamat Natal, Ribak!"` + pesan hangat + hint `[M] Musik · [R] Ulang`).
- [ ] **Step 2: Implementasi `drawStoryOverlay()`** dengan animasi melayang halus (`Math.sin(state.time * 1.7) * 3`), fade `story.alpha`, kotak latar beropasitas rendah (`rgba(8, 12, 22, 0.34)` — `0.42` untuk finale), garis tepi emas tipis (`rgba(255, 217, 125, 0.28)`), ornamen Natal ASCII (`✦`, `❄`, `*`) di sudut dan pembatas judul, serta penempatan aman (tengah saat Step 0; zona aman atas saat Step 1–7 yang menghindari kotak PiP kiri atas di desktop dan tidak menabrak bintang puncak).
- [ ] **Step 3: Tambah verifikasi di `test_minimal_story_ui.cjs`** untuk memeriksa Step 0–7, batas koordinat kartu pada viewport `360x800`, `390x844`, `844x390`, `1366x768`, `1920x1080`, nol error JS, serta FPS penuh.

### Task 4: Verifikasi Akhir, Commit Git & Sinkronisasi Downloads

**Files:**
- Test: `D:\Antigravity\tmp\test_minimal_story_ui.cjs`, `C:\Users\ASUS\AppData\Local\Temp\test_worker_fps.cjs`, `C:\Users\ASUS\AppData\Local\Temp\test_reindeer_orbit.cjs`, `C:\Users\ASUS\AppData\Local\Temp\fps_full_desktop.cjs`
- Sync: `C:\Users\ASUS\Downloads\ascii-christmas-tree-project\ascii-christmas-tree`

- [ ] **Step 1: Jalankan seluruh suite pengujian** (alur cerita minimal UI, worker FPS, reindeer orbit, full desktop FPS, 0 console/runtime errors) dan inspeksi screenshot multi-viewport.
- [ ] **Step 2: Commit perubahan rapi di branch `feat/minimal-hook-ui`**.
- [ ] **Step 3: Sinkronkan file ke `C:\Users\ASUS\Downloads\ascii-christmas-tree-project\ascii-christmas-tree` dan verifikasi SHA-256 `match=True`.**
