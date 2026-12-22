# Implementasi 6 Gestur & Bintang Puncak + SFX Sparkle

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-step. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Memperbarui skema interaksi menjadi 6 gestur (termasuk pelacakan telunjuk berputar dan finger-heart), memisahkan kemunculan Bintang puncak sebagai gestur ke-3 lengkap dengan sound effect singkat Web Audio, dan memperbarui kontrol UI `1–6` serta Auto Demo.

**Architecture:** Menambah `state.star` / `state.starProgress` dan `playStarSparkleSfx()` di `D:\Projects\pohon\app.js`, menambahkan tracker lintasan ujung telunjuk `spinTrackers` (time-window ~950 ms, perubahan sudut kumulatif >= 2.2 rad, radius minimal isotropis >= `0.14 * scale`), memperbarui `classifyGesture` dan `applyGesture`, serta memperbarui tombol `1–6` dan `#gestureGuide` di `D:\Projects\pohon\index.html`.

**Tech Stack:** Vanilla ES Module JS, Canvas 2D ASCII Z-Buffer, Web Audio API (`AudioContext`), MediaPipe `HandLandmarker` (CPU Web Worker).

---

### Task 1: Pisahkan Bintang Puncak ke `state.star` & Tambah `playStarSparkleSfx`

**Files:**
- Modify: `D:\Projects\pohon\app.js`

- [ ] **Step 1:** Tambah `star: false` dan `starProgress: 0` di objek `state`, serta reset keduanya di `resetScene()`.
- [ ] **Step 2:** Buat `playStarSparkleSfx()` menggunakan `ensureAudioCtx()` (4 nada kristalin naik `1046.5, 1318.5, 1568.0, 2093.0` Hz dengan `sine` + `triangle` shimmer overtone, durasi ~0.55 detik) dan set `lastSfxKey = "star"`, `lastSfxSrc = "synth:star-sparkle"`.
- [ ] **Step 3:** Tambah `setStar(on)` yang otomatis memicu `triggerBuild(true)` bila `state.treeProgress < 0.7`, memanggil `playStarSparkleSfx()` saat `next && !state.star`, memperbarui `state.star = next`, dan memanggil `updateUI()`.
- [ ] **Step 4:** Perbarui `animate(now)` untuk menganimasikan `state.starProgress` (`+dt * 2.2` saat aktif, `-dt * 3.0` saat nonaktif), dan perbarui `drawTopStar(cx, trunkTopY, treeHeight)` agar menggambar berdasarkan `state.starProgress` (pop animasi `easeOutBack`) pada ketinggian `trunkTopY - treeHeight * state.treeProgress - cellH * 1.2`.

### Task 2: Detektor Gerakan Telunjuk Berputar, Finger Heart & 6 Gestur

**Files:**
- Modify: `D:\Projects\pohon\app.js`

- [ ] **Step 1:** Tambah helper `isIndexOnly(lm, scale, aspect)`, tracker putaran `spinTrackers` (`updateSpinTracker`, `isIndexSpinning`, `resetSpinTrackers`), `isMagicBuild(h1, h2, aspect, now)`, dan `isFingerHeart(lm, scale, aspect)`.
- [ ] **Step 2:** Perbarui `classifyGesture(landmarksList, aspect, now)` menjadi 6 gestur saling eksklusif:
  - 2 tangan: `heart` (`isHeartGesture`), `two_open_palms` (`isTwoOpenPalms`), `magic_build` (`isMagicBuild`).
  - 1 tangan: `finger_heart` (`isFingerHeart`), `spin_index` (`isIndexOnly && isIndexSpinning`), `open_palm` (`countExtendedFingers >= 4`).
- [ ] **Step 3:** Perbarui `GESTURE_LABELS` dan `applyGesture(gesture, now)` untuk memetakan semua 6 gestur (`open_palm` -> `triggerGround`, `magic_build` -> `triggerBuild`, `finger_heart` -> `setStar(true)`, `spin_index` -> `setPartyLights(true)`, `two_open_palms` -> `setGifts(true)`, `heart` -> `setReindeer(true)`) dengan hold dinamis `120 ms` untuk gestur putar (`magic_build`, `spin_index`) dan `HOLD_MS` (`360 ms`) untuk gestur statis.
- [ ] **Step 4:** Perbarui `handleDetectedLandmarks`, `resetScene`, `updateUI`, `updateDemo`, `controlBar` click, `keydown` (`1–6`), status error fallback (`1–6`), dan `__pohonDebug`.

### Task 3: UI `1–6`, Panduan Gestur & Cache-Busting

**Files:**
- Modify: `D:\Projects\pohon\index.html`

- [ ] **Step 1:** Ubah petunjuk placeholder kamera menjadi `1–6`.
- [ ] **Step 2:** Perbarui `#gestureGuide` menjadi 6 pill: `ground` (`✋ 1 Buka`), `build` (`✋☝️ Sihir`), `star` (`🫰 Bintang`), `lights` (`☝️ Putar`), `gifts` (`🫶 2 Buka`), `reindeer` (`🦌 Hati`).
- [ ] **Step 3:** Perbarui tombol `#controlBar` menjadi `1` (`ground`), `2` (`build`), `3` (`star`), `4` (`lights`), `5` (`gifts`), `6` (`reindeer`).
- [ ] **Step 4:** Naikkan query cache-busting menjadi `?v=20261222q` pada `style.css` dan `app.js`.

### Task 4: Verifikasi Otomatis, FPS & Sinkronisasi Downloads

**Files:**
- Test via headless Chrome (`D:\Antigravity\tmp\test_gestures_6.cjs` + skrip verifikasi yang ada)
- Sync ke `C:\Users\ASUS\Downloads\ascii-christmas-tree-project\ascii-christmas-tree`

- [ ] **Step 1:** Jalankan server HTTP lokal di `D:\Projects\pohon` dan uji seluruh 6 gestur landmark (statis + sekuens lintasan melingkar ~18 Hz), pemisahan bintang puncak + `playStarSparkleSfx`, tombol/shortcut `1–6`, Auto Demo, layout multi-viewport, dan FPS.
- [ ] **Step 2:** Salin file yang berubah ke `C:\Users\ASUS\Downloads\ascii-christmas-tree-project\ascii-christmas-tree` dan verifikasi kesamaan hash SHA-256.
