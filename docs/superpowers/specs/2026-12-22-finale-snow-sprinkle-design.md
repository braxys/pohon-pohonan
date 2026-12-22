# Desain Gestur Bonus Menabur Salju di Finale

**Tanggal:** 2026-12-22
**Branch:** `feat/finale-snow-sprinkle`
**Lingkup:** Perubahan terfokus di `D:\Projects\pohon\app.js` (dan verifikasi di `D:\Antigravity\tmp\`)

## 1. Tujuan & Alasan
Menutup rangkaian ucapan `"Selamat Natal, Ribak!"` dengan interaksi bebas yang menyenangkan: pengguna dapat menabur salju dari tepi paling atas layar mengikuti posisi horizontal satu atau dua tangan di kamera.

## 2. Batasan & Non-Goals
- **Hanya aktif di Finale:** Deteksi menabur salju hanya aktif ketika `story.step === 7` (`story.phase === "finale"`). Pada Tahap 0–6 gestur ini tidak boleh memicu atau mengganggu progres bertahap.
- **Tidak mengubah 6 gestur utama:** Gestur Tahap 1–6 (`open_palm`, `magic_build`, `finger_heart`, `spin_index`, `two_open_palms`, `heart`) tetap terkunci seperti sebelumnya.
- **Performa tetap 60 FPS:** Pool partikel salju dibatasi (maksimal ~140 partikel aktif, tanpa alokasi string kompleks per partikel atau `shadowBlur` berat).

## 3. Pendekatan yang Dipilih
**Pendekatan A — Pose Jari Menghadap ke Bawah (Selalu Aktif + Bonus Saat Digerakkan)**
- **Alternatif yang ditolak (Pendekatan B — Motion-Gated):** Menghentikan salju begitu tangan diam menahan posisi di sisi kiri/kanan layar, dan lebih rentan putus-putus pada kamera 18 Hz.
- **Mengapa Pendekatan A dipilih:** Langsung merespons begitu jari diarahkan ke bawah di kiri, tengah, atau kanan frame, dan tetap menambah intensitas/sebaran taburan ketika tangan ikut digerakkan.

## 4. Rancangan Teknis
1. **Deteksi Pose `isSnowSprinkleHand(lm, scale, aspect)`:**
   - Berlaku per tangan (mendukung 1 maupun 2 tangan sekaligus).
   - Minimal 2 jari (telunjuk, tengah, manis, atau kelingking) ujungnya berada jelas di bawah pangkal MCP (`tip.y - mcp.y > 0.14 * scale`), dengan ujung-ujung jari lebih rendah dari pergelangan tangan (`tip.y > wrist.y + 0.08 * scale`), sehingga tangan yang menunjuk ke atas, menyamping, atau membuka normal tidak salah memicu.
   - Posisi horizontal layar tiap tangan dipetakan dengan cermin kamera: `screenNormX = clamp(1 - avgTipX, 0.02, 0.98)`.
   - Besar gerakan antar-frame tangan (`motionDelta`) menambah kecepatan pancaran salju dan variasi sebaran horizontal ringan.
2. **Pool & Fisika Partikel `sprinkleSnow`:**
   - Hanya diperbarui dan dirender saat `story.step === 7` (dikosongkan pada `resetScene()`).
   - Emitter menumbuhkan partikel di tepi paling atas kanvas (`y = -cellH * 0.4`) pada posisi `x = emitter.normX * viewW + jitter` sesuai letak tangan.
   - Tiap butir salju (`*`, `❄`, `✦`, `+`, `·`) jatuh ke bawah dengan kecepatan bervariasi (`vy`), goyangan angin sinus lembut (`vx` + drift), memudar halus mendekati bawah kanvas, dan memakai `ctx.fillStyle` putih-biru es dengan lut alpha diskret.
3. **Kartu Ucapan Akhir (`STORY_COPY[7]`):**
   - Memisahkan ucapan dan petunjuk (tidak digabung dalam paragraf `body`):
     - `body`: `"Semoga malam ini penuh damai, tawa hangat, dan keajaiban kecil yang tak terlupakan."`
     - `hint`: `"Coba taburkan salju: arahkan jari ke bawah · [M] Musik · [R] Ulang"` (dibungkus rapi oleh `wrapStoryLines` agar muat di desktop maupun mobile tanpa memotong ucapan).
