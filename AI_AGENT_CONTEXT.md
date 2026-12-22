# AI Agent Context — Interactive ASCII Hand-Gesture Christmas Tree

Dokumen ini berisi konteks lengkap, analisis frame-by-frame dari video referensi, arsitektur teknis, spesifikasi visual, pemetaan gestur MediaPipe, serta instruksi pengembangan untuk AI Agent Anda agar dapat membangun dan menyempurnakan web app serupa.

---

## 1. Ringkasan Proyek & Referensi Video

- **Konsep Utama:** Aplikasi web interaktif *split-screen* yang menggabungkan deteksi gestur tangan *real-time* (MediaPipe Hand Landmarker) di bagian atas layar dengan visualisasi seni **ASCII Pohon Natal** bernuansa langit malam berbintang di bagian bawah layar (HTML5 Canvas 2D).
- **Gaya Referensi (berdasarkan video unggahan, 22,7 detik, `@LILIAN.CHIUUU`):**
  - Tata letak vertikal *split-screen*: **~40% atas** menampilkan feed webcam yang di-*mirror* lengkap dengan overlay skeleton tangan putih (21 landmark + garis penghubung); **~60% bawah** menampilkan kanvas gelap (`#05060b`) penuh efek partikel/bintang ASCII.
  - Tidak ada UI dashboard ramai—fokus penuh pada kontras antara feed kamera dan visual pohon ASCII bercahaya.
  - Seluruh elemen visual (tanah melingkar, batang pohon, daun cemara, lampu warna-warni, kado, bintang puncak, dan rusa kutub) dirender menggunakan karakter **monospace ASCII** berwarna di atas grid tetap agar terasa retro-digital namun tetap lembut dan meriah.

---

## 2. Timeline & Pemetaan Gestur ke Efek Visual

| Timestamp Video | Gestur Tangan di Kamera | Efek Visual pada Kanvas ASCII | State Internal |
| :--- | :--- | :--- | :--- |
| `00:00` | 1 telapak tangan terbuka (5 jari terentang) | Langit berbintang + berkas vertikal karakter putih jatuh dari tengah atas sebagai *seed* | `stage: 'seed'` |
| `00:01` | 1 telapak tangan terbuka dipertahankan | Cincin elips konsentris (perspektif lantai 3D) berwarna emas/krem (`=`, `-`, `:`, `.`) melebar di dasar, dengan batang kecil cokelat di tengah | `stage: 'ground'` |
| `00:02 – 00:06` | Tangan kedua diangkat (menggenggam / *pinch* / membuka) | Pita cahaya spiral pelangi menyapu dari bawah ke atas membangun lapisan pohon cemara ASCII hijau (`#`, `@`, `%`, `*`, `=`), ornamen bola merah kecil, lalu muncul bintang puncak emas/putih yang berkilau | `stage: 'build'` -> `treeProgress: 0 -> 1` |
| `00:08 – 00:11` | 1 jari telunjuk terangkat (*point up*) | Pita lampu Natal RGB/pelangi (cyan, magenta, ungu, biru, lime, kuning) beranimasi melingkar/diagonal melintasi badan pohon | `effects.partyLights = true` |
| `00:12 – 00:13` | 2 telapak tangan terbuka lebar (10 jari) | Kotak-kotak kado ASCII warna-warni (merah, biru, ungu, kuning, cyan lengkap dengan pita) muncul mengelilingi dasar pohon | `effects.gifts = true` |
| `00:14 – 00:16` | 2 tangan membentuk hati (*heart gesture*) di depan wajah | Siluet **rusa kutub ASCII putih bercahaya** (tanduk, kepala, badan, 4 kaki) muncul di tengah/depan pohon Natal | `effects.reindeer = true` |
| `00:17 – 00:18` | Tangan turun / rileks | Seluruh efek aktif (pohon + bintang + lampu pelangi + kado + rusa) tetap tampil dengan animasi salju/bintang dan *twinkle* | `idle sustain` |

> **Catatan Implementasi:** Gunakan mekanisme **debounce / hold timer** (`~300–450 ms`) sebelum mengaktifkan transisi gestur baru agar tidak berkedip akibat *false positive* per frame. Efek bersifat *cumulative* (setelah aktif, tetap bertahan sampai user menekan Reset / `R`).

---

## 3. Spesifikasi Visual & Palet Warna

### Kanvas & Tipografi
- **Background Kanvas:** `#05060b` dengan sedikit radial glow gelap `#0c1220` di tengah pohon.
- **Font:** Monospace (`'JetBrains Mono', 'Courier New', Consolas, monospace`).
- **Grid Karakter:** Ukuran sel responsif (sekitar `cellW: 7–9px`, `cellH: 9–11px` agar rasio tinggi-lebar pohon proporsional dan tampak rapat seperti di video).
- **Kepadatan ASCII (dari terang ke tipis):**
  - Pohon cemara: `' .:-=+*#%@'` (gunakan `#`, `@`, `%`, `*` di area tepi/cabang yang terkena cahaya, `:`, `-`, `=` di area bayangan dalam).
  - Lantai elips konsentris: `' .:-=~'` dalam pola putus-putus/segmen melingkar.
  - Bintang & salju langit: `'.'`, `'·'`, `'*'`, `'+'`.
  - Bintang puncak: `'|'`, `'-'`, `'+'`, `'*'`, `'/'`, `'\\'` dengan *additive glow* (`shadowBlur`).
  - Rusa kutub: Karakter padat putih (`@`, `#`, `%`, `*`, `+`) dengan *glow* lembut agar menonjol di atas daun hijau dan lampu pelangi.

### Palet Warna
- **Lantai Cincin Konsentris:** `#d6c89a`, `#b8a97e`, `#6e654d` (emas kusam / krem hangat).
- **Batang Pohon:** `#6b4423`, `#8c5830`.
- **Daun Cemara:** Gradasi hijau dari bayangan `#0b3d24` -> tengah `#1f8a4c` -> highlight tepi `#4be08a` / `#a8ffcf`.
- **Ornamen Bola:** `#ff3b5c` (merah) dan `#ffd166` (emas), berukuran kecil dan berkedip lembut.
- **Lampu Pelangi (Garland):** Cyan (`#00f5ff`), Biru (`#4d7cff`), Ungu (`#b84dff`), Magenta (`#ff4fd8`), Kuning (`#ffe45e`), Hijau Lime (`#5cff7d`).
- **Kado ASCII:** Kombinasi kotak merah/pita emas, biru/pita putih, ungu/pita cyan, emas/pita merah.
- **Rusa Kutub:** Putih berkilau `#ffffff` dengan sedikit tint biru muda `#dff6ff` dan `shadowColor: rgba(210, 240, 255, 0.9)`.
- **Skeleton Tangan (Overlay Webcam):** Garis putih semi-transparan `#ffffff` (`lineWidth: 2–2.5`), titik sendi lingkaran putih (`radius: 3.5–4.5`) dengan *subtle glow*.

---

## 4. Arsitektur & Struktur File Fondasi

```text
/
├── AI_AGENT_CONTEXT.md   # Konteks & panduan teknis untuk AI Agent
├── index.html            # Struktur split-screen (webcam + canvas ASCII + kontrol minimal)
├── style.css             # Styling gelap responsif, rasio 40%/60%, pill kontrol mengambang
└── app.js                # MediaPipe HandLandmarker + gesture state machine + renderer ASCII
```

### Stack & CDN (Tanpa Build Step)
- **HTML5 Canvas 2D** untuk rendering ASCII performa tinggi (60 FPS tanpa overhead DOM ribuan `<span>`).
- **MediaPipe Tasks Vision** (`@mediapipe/tasks-vision`) melalui ESM CDN:
  - Package & WASM: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3`
  - Model Hand Landmarker (`float16`): `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task`
  - Mode: `runningMode: 'VIDEO'`, `numHands: 2`, `delegate: 'GPU'`.
  - Pastikan versi import ESM dan path `/wasm` selalu identik agar tidak terjadi konflik runtime.

---

## 5. Logika Deteksi Gestur (MediaPipe 21 Landmarks)

Index landmark penting MediaPipe:
- Wrist: `0`
- Thumb: `1–4` (tip `4`)
- Index: `5–8` (pip `6`, tip `8`)
- Middle: `9–12` (pip `10`, tip `12`)
- Ring: `13–16` (pip `14`, tip `16`)
- Pinky: `17–20` (pip `18`, tip `20`)

Aturan klasifikasi heuristik di `app.js`:
1. **`isFingerExtended(lm, tip, pip)`:** Benar jika `lm[tip].y < lm[pip].y - margin` (untuk jari telunjuk–kelingking). Untuk jempol, bandingkan jarak `lm[4]` terhadap pangkal kelingking `lm[17]` dibanding `lm[3]` terhadap `lm[17]`.
2. **`open_palm` (1 tangan terbuka):** `hands.length === 1` dan `>= 4` jari terentang (termasuk jempol atau 4 jari utama). Memulai `ground` & `seed`.
3. **`build_trigger` (2 tangan terlihat, atau pinch di tangan ke-2):** `hands.length >= 2` saat pohon belum selesai dibangun -> menaikkan `treeProgress` secara mulus hingga `1.0` (memunculkan spiral pelangi + pohon + bintang).
4. **`point_up` (1 jari telunjuk):** `index` terentang, sedangkan `middle`, `ring`, dan `pinky` tertekuk -> mengaktifkan `partyLights`.
5. **`two_open_palms` (2 tangan terbuka lebar):** `hands.length === 2` dan kedua tangan memiliki `>= 4` jari terentang -> mengaktifkan `gifts`.
6. **`heart` (2 tangan membentuk hati):** `hands.length === 2`, jarak kedua ujung jempol (`lm[4]`) berdekatan (`< 0.14` normalisasi) **dan** jarak kedua ujung telunjuk (`lm[8]`) berdekatan (`< 0.16`), dengan posisi telunjuk di atas jempol -> mengaktifkan `reindeer`.

---

## 6. Kontrol Fallback Keyboard (Untuk Uji Coba & Rekam Video)

Agar mudah diuji tanpa webcam atau saat tuning visual:
- `1` — Aktifkan tahap *Seed + Ground Rings*
- `2` — Mulai/lanjutkan animasi *Build Christmas Tree + Star*
- `3` — Toggle *Rainbow Party Lights*
- `4` — Toggle *Gift Boxes*
- `5` — Toggle *ASCII Reindeer*
- `H` — Sembunyikan/tampilkan kontrol HUD (untuk rekam layar bersih)
- `R` — Reset animasi ke kondisi awal (hanya langit berbintang)

---

## 7. Prompt Siap Pakai untuk AI Agent Anda

Salin prompt di bawah ini saat melanjutkan iterasi bersama AI Agent Anda:

```text
Kamu adalah Senior Creative Frontend Engineer. Gunakan file AI_AGENT_CONTEXT.md, index.html, style.css, dan app.js yang ada di proyek ini sebagai fondasi.

Target visual: Membuat web interaktif ASCII Christmas Tree yang dikendalikan gestur tangan semirip mungkin dengan video referensi (@LILIAN.CHIUUU):
1. Pertahankan arsitektur HTML5 Canvas 2D + @mediapipe/tasks-vision (HandLandmarker, numHands: 2) tanpa framework berat kecuali saya minta.
2. Jaga performa tetap 60 FPS pada resolusi mobile vertikal (9:16) maupun desktop.
3. Prioritas penyempurnaan:
   - Haluskan kepadatan dan variasi karakter ASCII pada pohon cemara agar lekukan ranting bertingkatnya terlihat lebih organik.
   - Tingkatkan efek spiral rainbow sweep saat fase pembangunan pohon (`build`).
   - Pastikan transisi gestur memiliki hold-timer/debounce agar tidak berkedip saat tangan bergerak.
   - Jika diminta audio, integrasikan Web Audio API atau file musik MP3 opsional dengan tombol mute/unmute di HUD.
```

---

## 8. Cara Menjalankan Fondasi Lokal

Karena kamera (`getUserMedia`) dan ES Module membutuhkan *secure context*, jalankan melalui local server (bukan `file://`):

```bash
# Python 3
python3 -m http.server 8080

# Atau Node.js
npx serve .
```

Lalu buka `http://localhost:8080` di Chrome/Edge, klik **Aktifkan Kamera**, dan coba gestur secara berurutan (atau tekan tombol `1`–`5`).
