# Recipient Name Input Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menambahkan input nama panggilan minimal di `Step 0` pada branch `main` yang otomatis menghilang saat kamera mulai dan menampilkan `"Selamat Natal, {nama}!"` (atau `"Selamat Natal!"` bila dikosongkan) di tahap finale, tanpa mengubah branch `buat-siapa`.

**Architecture:** Elemen `.name-prompt#namePrompt` dan `<input id="recipientNameInput">` diletakkan di dalam `.ascii-stage` dan diposisikan dinamis tepat di bawah kartu pembuka `Step 0` berdasarkan metrik `computeStoryOverlayMetrics()`. Nilai nama disimpan di `recipientName` (mendukung `?nama=...`), dibaca oleh `getFinaleTitle()`, dan disisipkan ke cache key kartu agar pembungkusan baris tetap akurat di semua ukuran layar.

**Tech Stack:** HTML5, CSS3, Vanilla ES Module JS, Canvas 2D ASCII.

**Spec:** `D:\Projects\pohon\docs\superpowers\specs\2026-12-22-main-recipient-name-input-design.md`

## Global Constraints
- Branch `buat-siapa` tetap di commit `c3cd1a6` tanpa perubahan apa pun.
- Placeholder input persis `"Tulis nama panggilanmu"` dengan `maxlength="28"`.
- Saat nama kosong (atau hanya spasi), judul finale persis `"Selamat Natal!"`; jika terisi, judul persis `` `Selamat Natal, ${nama}!` ``.
- Kotak input hanya tampil saat `story.step === 0 && !cameraRunning && !cameraConnecting`, dan hilang otomatis setelah mulai.
- Mengetik `m` atau `r` di dalam input tidak boleh memicu toggle musik atau reset.
- Setelah terverifikasi, commit di `main` dan sinkronkan ke `C:\Users\ASUS\Downloads\ascii-christmas-tree-project\ascii-christmas-tree` (SHA-256 `match=True`).

## Review Focus
1. **Shortcut `m` & `r` saat mengetik nama:** Mengetik nama yang mengandung huruf `m` dan `r` (misal `"Maria"`) di `#recipientNameInput` tidak boleh menyalakan/mematikan musik atau me-reset scene.
2. **Spasi-saja atau kosong:** Mengisi `"   "` lalu dikosongkan/trim harus menghasilkan `"Selamat Natal!"` tanpa koma menggantung.
3. **Nama panjang di layar sempit (`360x800` & `844x390`):** Nama hingga 28 karakter (misal `"Alexandria Putri Nusantara"`) harus terbungkus rapi di dalam kartu finale tanpa meluber (`m.x + m.w <= m.viewW + 1`) dan tanpa menabrak `.camera-panel`.
4. **Posisi `.name-prompt` terhadap kartu `Step 0` & `.camera-panel`:** Pada `360x800`, `844x390`, dan `1366x768`, kotak input di `Step 0` tidak boleh tumpang tindih dengan kartu `Step 0` maupun terpotong di bawah `.ascii-stage`.
5. **Query parameter `?nama=Budi` & pergantian branch:** Membuka `?nama=Budi` otomatis mengisi `recipientName` dan input; serta `git show buat-siapa:app.js` tetap memuat `"Selamat Natal, Ribak!"` tanpa input.

---

### Task 1: Tambah Input Nama di DOM/CSS & Logika Ucapan Dinamis di `main`

**Files:**
- Modify: `D:\Projects\pohon\index.html`
- Modify: `D:\Projects\pohon\style.css`
- Modify: `D:\Projects\pohon\app.js`
- Test: `D:\Antigravity\tmp\test_recipient_name_input.cjs`

**Interfaces:**
- Consumes: `story`, `cameraRunning`, `cameraConnecting`, `computeStoryOverlayMetrics()`, `invalidateStoryLayoutCache()`, `updateUI()`, `window.__pohonDebug`.
- Produces: `#namePrompt`, `#recipientNameInput`, `recipientName`, `getFinaleTitle()`, `setRecipientName(val)`, `getRecipientNameDebug()` di `window.__pohonDebug`.

- [ ] **Step 1: Tulis skrip uji gagal awal (`D:\Antigravity\tmp\test_recipient_name_input.cjs`)**
  Uji bahwa:
  1. `#namePrompt` dan `#recipientNameInput` ada di DOM dengan `placeholder === "Tulis nama panggilanmu"`, dan terlihat saat `Step 0`.
  2. Mengetik `"Maria"` (memuat `m` dan `r`) ke `#recipientNameInput` tidak memicu toggle audio (`bgmPlaying` tetap sama) maupun reset scene.
  3. Saat `story.step = 7`: dengan nama `"Maria"` -> `m.titleLines.join(" ") === "Selamat Natal, Maria!"`; dengan `"   "` atau `""` -> `m.titleLines.join(" ") === "Selamat Natal!"`; dengan nama 28 karakter `"Alexandria Putri Nusantara"` -> kartu tetap dalam batas pada `360x800`, `844x390`, `1366x768` tanpa bertabrakan dengan `.camera-panel`.
  4. Di `Step 0`, bounding rect `#namePrompt` tidak tumpang tindih dengan kartu `Step 0` dan tetap berada di dalam `.ascii-stage` pada `360x800`, `844x390`, `1366x768`.
  5. Saat `story.step = 1..7`, `#namePrompt` tersembunyi (`is-hidden` / `opacity === "0"` / `pointerEvents === "none"`).
  6. Membuka `index.html?debug&nama=Budi` mengisi input & menghasilkan `"Selamat Natal, Budi!"`.

- [ ] **Step 2: Jalankan `node D:\Antigravity\tmp\test_recipient_name_input.cjs` dan pastikan GAGAL.**

- [ ] **Step 3: Tambah `#namePrompt` & `#recipientNameInput` di `D:\Projects\pohon\index.html` dan styling kaca minimal di `D:\Projects\pohon\style.css`**
  - Di `index.html`, tambahkan di dalam `.ascii-stage` setelah `#asciiCanvas`:
    ```html
    <div id="namePrompt" class="name-prompt">
      <input
        id="recipientNameInput"
        class="name-input"
        type="text"
        maxlength="28"
        autocomplete="off"
        spellcheck="false"
        placeholder="Tulis nama panggilanmu"
        aria-label="Tulis nama panggilanmu"
      />
    </div>
    ```
  - Naikkan cache-busting `?v=20261222y`.
  - Di `style.css`, tambah aturan `.name-prompt`, `.name-prompt.is-hidden`, dan `.name-input` (menggunakan variabel CSS `--name-top` dan `--name-w` agar sejajar sempurna tepat di bawah kartu `Step 0`, `max-width: calc(100% - 20px)`).

- [ ] **Step 4: Implementasi `recipientName`, `getFinaleTitle()`, sinkron posisi input, guard `keydown`, dan debug hook di `D:\Projects\pohon\app.js`**
  - Baca `?nama=...` saat inisialisasi ke `recipientName` (di-trim & potong maks 28 char) dan isi `recipientNameInput.value`.
  - Tambah `setRecipientName(raw)` dan `getFinaleTitle()`: jika `recipientName` tidak kosong -> `` `Selamat Natal, ${recipientName}!` ``, jika kosong -> `"Selamat Natal!"`.
  - Di `computeStoryOverlayMetrics()`: pakai `story.step === 7 ? getFinaleTitle() : copy.title`, dan masukkan `recipientName` ke `cachedStoryMetricsKey` serta kembalikan `title: titleText`.
  - Tambah `syncNamePromptLayout(metrics)`: saat `story.step === 0 && !cameraRunning && !cameraConnecting`, hapus `.is-hidden` pada `#namePrompt` dan posisikan `--name-top` tepat di bawah kartu `Step 0` (clamp agar tidak keluar bawah `.ascii-stage`) dan `--name-w` sejajar lebar kartu (maks 300px); selain itu tambahkan `.is-hidden`. Panggil di `updateUI()` dan `computeStoryOverlayMetrics()` / `resizeCanvases()`.
  - Di `window.addEventListener("keydown", ...)`: jika `e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.isContentEditable)`, `return`.
  - Pada `recipientNameInput`: dengarkan `input` untuk `setRecipientName(e.target.value)`, dan `keydown` `Enter` untuk `blur()`.
  - Ekspor `setRecipientName` dan `getFinaleTitle` pada `window.__pohonDebug`.

- [ ] **Step 5: Jalankan seluruh suite pengujian & inspeksi visual**
  - `node D:\Antigravity\tmp\test_recipient_name_input.cjs`
  - `node D:\Antigravity\tmp\test_finale_snow_sprinkle.cjs`
  - `node D:\Antigravity\tmp\test_minimal_story_ui.cjs`
  - `node D:\Antigravity\tmp\test_story_perf_audio.cjs`
  - `node D:\Antigravity\tmp\test_heart_repro.cjs`
  - `node C:\Users\ASUS\AppData\Local\Temp\test_worker_fps.cjs`
  - Ambil screenshot `Step 0` dan `Step 7` untuk memastikan posisi input & ucapan finale bersih.

- [ ] **Step 6: Verifikasi `buat-siapa` tetap utuh (`c3cd1a6`), commit di `main`, dan sinkronkan ke `C:\Users\ASUS\Downloads\ascii-christmas-tree-project\ascii-christmas-tree` (SHA-256 `match=True`).**
