# Rusa Terbang Melompat Mengorbit (Gestur 5) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mengubah rusa Gestur 5 menjadi animasi rusa Rudolph 4-frame yang melompat mengorbit mengelilingi pohon secara mulus di depan/belakang pohon dengan jejak debu bintang.

**Architecture:** Mengganti `REINDEER_MASK` statis dan `populateReindeer` pada Z-buffer menjadi renderer sub-pixel berlapis (`drawReindeerOrbit("back" | "front")`) yang disinkronkan dengan `flushZBufferRange(-1.15, Infinity)`, lengkap dengan 4 pose lompat (`REINDEER_POSES`), flip arah kiri/kanan berdasarkan `sinA`, hidung merah + lonceng emas dengan bloom, serta pool partikel jejak bintang `reindeerTrail`.

**Tech Stack:** Vanilla JavaScript (ES Modules), HTML5 2D Canvas, Node/Chrome CDP headless verification scripts.

**Spec:** `D:\Projects\pohon\docs\superpowers\specs\2026-12-22-reindeer-orbit-design.md`

## Global Constraints

- Jangan mengubah kontrol Gestur 1–5, layout desktop/mobile (`390x844`), maupun lintasan orbit 5 kado di dasar pohon.
- Tetap gunakan Canvas 2D tanpa library tambahan dan jaga performa mendekati 60 FPS.
- Pertahankan seluruh putaran scene satu arah (positif).
- Sinkronkan file terubah (`app.js`, `style.css`, `index.html`) ke `C:\Users\ASUS\Downloads\ascii-christmas-tree-project\ascii-christmas-tree` dan naikkan versi query string di `index.html`.

## Review Focus

- **Spawn visibility:** Saat Gestur 5 diaktifkan dari kondisi mati/reset, `state.reindeerOrbit` mulai di busur depan (`sinA > 0`) agar rusa langsung tampak, bukan tersembunyi di belakang pohon.
- **Mobile viewport bounds (`390x844`):** Radius horizontal orbit `rxPx` dan skala sprite memastikan tanduk dan hidung rusa tidak terpotong di tepi kiri/kanan layar sempit saat `cosA = ±1`.
- **Clean toggle-off & reset:** Mematikan Gestur 5 atau menjalankan `resetScene()` mengosongkan `reindeerTrail`, mereset `reindeerOrbit`, dan tidak meninggalkan artefak bloom.
- **Front/back occlusion & flip:** Pada `sinA < 0`, rusa digambar sebelum `flushZBufferRange(-1.15, Infinity)` dan dicerminkan menghadap kanan; pada `sinA >= 0`, digambar sesudah pohon menghadap kiri.
- **60 FPS budget:** Jumlah partikel `reindeerTrail` dibatasi maksimal 48 dan memakai LUT/warna tetap tanpa alokasi berat per sel.

---

### Task 1: Data Pose 4-Frame, Warna Rudolph, & State Orbit (`D:\Projects\pohon\app.js`)

**Files:**
- Modify: `D:\Projects\pohon\app.js:34-60` (`REINDEER_POSES` menggantikan `REINDEER_MASK`)
- Modify: `D:\Projects\pohon\app.js:118-125` (`state.reindeerOrbit`, `state.reindeerStride`, `reindeerTrail`, `reindeerEmitAcc`)
- Modify: `D:\Projects\pohon\app.js:260-273` (`DEER_LUT` tambah warna syal merah, lonceng emas, hidung merah)
- Modify: `D:\Projects\pohon\app.js:345-393` (hapus `DEER_HALO` & `getDeerHaloMask` yang tidak lagi dipakai)
- Modify: `D:\Projects\pohon\app.js:608-618` (`resetScene` mereset `reindeerOrbit` dan `reindeerTrail`)
- Modify: `D:\Projects\pohon\app.js:2468-2485` (expose `getReindeerMetrics` pada `__pohonDebug`)

**Interfaces:**
- Consumes: `state`, `clamp`, `DEER_LUT` di `D:\Projects\pohon\app.js`
- Produces: `REINDEER_POSES` (array 4 frame pose menghadap kiri dengan token `*`, `R`, `o`, `S`, `B`, `#`, `+`, `=`), `state.reindeerOrbit`, `reindeerTrail`, dan helper `computeReindeerOrbitState(cxPx, groundYPx, treeHeightPx, maxRadiusPx)` yang mengembalikan `{ active, layer, gxPx, gyPx, persp, facingDir, poseIdx, tiltRad, sinA, cosA }`.

- [ ] **Step 1: Siapkan skrip uji orbit rusa di `%TEMP%\test_reindeer_orbit.cjs` (harus gagal sebelum implementasi)**

Skrip menavigasi `http://127.0.0.1:8765/index.html?debug`, mengaktifkan build + Gestur 5 (`[data-action="reindeer"]`), memeriksa `window.__pohonDebug.getReindeerMetrics()` tersedia dan menghasilkan:
- `sinA > 0` saat baru aktif (spawn depan),
- perubahan `layer` (`front` vs `back`) dan `facingDir` (`1` vs `-1`) seiring `state.time` / orbit berjalan,
- seluruh bounding box `xMin >= 0 && xMax <= viewW` pada viewport `390x844` dan `1366x768`,
- `trailCount === 0` sesudah `resetScene()`.

- [ ] **Step 2: Jalankan `node "$env:TEMP\test_reindeer_orbit.cjs"` untuk memastikan fail awal**

Expected: FAIL karena `getReindeerMetrics` belum ada.

- [ ] **Step 3: Definisikan `REINDEER_POSES` (4 frame), perluas `DEER_LUT`, hapus `DEER_HALO`/`getDeerHaloMask`, dan tambahkan state + `computeReindeerOrbitState` di `D:\Projects\pohon\app.js`**

- Token sprite: `*` tanduk/ekor/kuku, `R` hidung Rudolph merah menyala, `o` mata gelap, `S` syal merah, `B` lonceng emas, `#` outline/kepala putih cerah, `+`/`=` badan putih-es berbayang.
- `state.reindeerOrbit` mulai di `0.55` rad (busur depan kanan, melompat ke kiri), bertambah `dt * 0.58` saat `state.reindeerAlpha > 0.01`, dan direset ke `0.55` pada `resetScene()` serta saat `state.reindeer` baru dinyalakan dari `reindeerAlpha <= 0.02`.
- `computeReindeerOrbitState` menghitung `rxPx = Math.min(viewW * (gridCols < 95 ? 0.37 : 0.41), maxRadiusPx * (gridCols < 95 ? 1.38 : 1.58))`, `ryPx = treeHeightPx * 0.095`, `baseY = groundYPx - treeHeightPx * 0.35`, lompatan sinusoidal `leapY`, `persp = 0.78 + 0.30 * ((sinA + 1) * 0.5)`, `facingDir = sinA >= 0 ? 1 : -1`, dan `layer = sinA < 0 ? "back" : "front"`.

- [ ] **Step 4: Jalankan `node --check 'D:\Projects\pohon\app.js'` untuk verifikasi sintaks awal**

Expected: exit code `0`.

---

### Task 2: Renderer Sub-Pixel Rusa Melompat, Bloom Rudolph, & Jejak Debu Bintang (`D:\Projects\pohon\app.js`, `D:\Projects\pohon\index.html`)

**Files:**
- Modify: `D:\Projects\pohon\app.js:1930-1982` (ganti `populateReindeer` dengan `updateReindeerTrail(dt, orbitState)` dan `drawReindeerOrbit(layer, orbitState)`)
- Modify: `D:\Projects\pohon\app.js:2235-2315` (update `state.reindeerOrbit`, panggil `drawReindeerOrbit("back", ...)` sebelum `flushZBufferRange(-1.15, Infinity)` dan `drawReindeerOrbit("front", ...)` sesudahnya)
- Modify: `D:\Projects\pohon\index.html:10,275` (naikkan versi cache-busting `?v=20261222k`)

**Interfaces:**
- Consumes: `REINDEER_POSES`, `DEER_LUT`, `computeReindeerOrbitState`, `reindeerTrail`, `bloomCtx`, `ctx`
- Produces: `updateReindeerTrail(dt, orbitState)` dan `drawReindeerOrbit(layer, orbitState)`

- [ ] **Step 1: Implementasikan `updateReindeerTrail(dt, orbitState)` dan `drawReindeerOrbit(layer, orbitState)` di `D:\Projects\pohon\app.js`**

- `updateReindeerTrail` memancarkan partikel emas/es dari posisi belakang kaki/ekor rusa setiap `0.045s` (maksimal `48` partikel, menyimpan `layer` saat terpancar, melayang sedikit mundur & turun lalu memudar).
- `drawReindeerOrbit(layer, orbitState)` menggambar partikel `reindeerTrail` yang cocok dengan `layer`, lalu jika `orbitState.layer === layer`, menggambar pose `REINDEER_POSES[poseIdx]` dengan transform `ctx.translate(gxPx, gyPx)`, `ctx.scale(facingDir * totalScale, totalScale)`, `ctx.rotate(tiltRad * facingDir)` serta mask gelap tipis `#12131a` di balik badan agar sel lantai/pohon tidak menembus teks rusa saat di depan, plus titik bloom lembut untuk hidung `R`, lonceng `B`, dan tanduk `*`.
- Hapus panggilan lama `populateReindeer(cxCol, groundRow)` di `animate()` dan gantikan dengan alur `back -> tree/reindeer(zbuf) -> front`.

- [ ] **Step 2: Naikkan cache-busting ke `?v=20261222k` di `D:\Projects\pohon\index.html`**

- [ ] **Step 3: Jalankan semua pengujian & tangkap screenshot verifikasi**

Run:
- `node --check 'D:\Projects\pohon\app.js'`
- `node "$env:TEMP\test_reindeer_orbit.cjs"` (verifikasi spawn depan, flip front/back, batas layar mobile/desktop, reset)
- `node "$env:TEMP\test_tree_rotation.cjs"`
- `node "$env:TEMP\test_g1_lights.cjs"`
- `node "$env:TEMP\verify_pohon.cjs"`
- `node "$env:TEMP\fps_full_desktop.cjs"`
Inspect screenshots (`reindeer_front.png`, `reindeer_back.png`, `vp_1366x768.png`, `vp_390x844.png`) via `read`.

- [ ] **Step 4: Sinkronkan `app.js`, `style.css`, `index.html` ke `C:\Users\ASUS\Downloads\ascii-christmas-tree-project\ascii-christmas-tree` dan cek SHA-256**

Expected: semua hash `match=True`, FPS desktop ~50-60 FPS, mobile ~45+ FPS, 0 error JS/runtime.
