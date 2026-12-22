# ASCII Hand-Gesture Christmas Tree

Aplikasi web interaktif yang menggabungkan pelacakan tangan *real-time* (MediaPipe Hand Landmarker) dengan seni **3D ASCII Pohon Natal**. Di mobile, tampilan *split-screen* 34% kamera / 66% kanvas; di desktop, kanvas pohon memenuhi seluruh layar (*fullscreen*) dengan kamera diringkas menjadi kotak kecil (PiP) di pojok kanan bawah layar ala Zoom *minimize*.

## Cara Menjalankan

Karena kamera (`getUserMedia`) dan ES Module membutuhkan *secure context*, jalankan melalui server lokal:

```bash
# Python 3
python3 -m http.server 8080

# Atau Node.js
npx serve .
```

Lalu buka `http://localhost:8080` di Chrome atau Edge.

## Kontrol Gestur Tangan

| Urutan | Gestur | Efek Visual |
| :--- | :--- | :--- |
| 1 | 1 telapak tangan terbuka | Berkas cahaya jatuh + cincin lantai emas berputar + batang pohon |
| 2 | 2 tangan diangkat | Pita spiral pelangi membangun pohon cemara 3D + ornamen + bintang puncak |
| 3 | 1 jari telunjuk ke atas | Lampu Natal pelangi 3D melilit badan pohon |
| 4 | 2 telapak tangan terbuka lebar | Kotak kado ASCII warna-warni muncul di sekitar dasar pohon |
| 5 | 2 tangan membentuk hati (🫶) | Siluet rusa kutub ASCII putih bercahaya muncul di depan pohon |

## Shortcut Keyboard & Audio

- `1` — Ground rings & batang
- `2` — Build tree + spiral pelangi + bintang puncak
- `3` — Toggle lampu pelangi 3D
- `4` — Toggle kotak kado
- `5` — Toggle rusa kutub putih
- `D` — Jalankan **Auto Demo** (alur ~20 detik otomatis)
- `M` — Toggle musik chime lembut (atau gunakan tombol **MP3** untuk memutar lagu lokal pilihan Anda)
- `H` — Sembunyikan / tampilkan HUD (cocok untuk rekam layar)
- `R` — Reset animasi ke awal

## Struktur Folder

- `index.html` — Struktur panel kamera + kanvas ASCII + kontrol minimal
- `style.css` — Tema gelap responsif (mobile split 34/66; desktop fullscreen + kamera PiP pojok kanan)
- `app.js` — Engine 3D ASCII Z-Buffer, MediaPipe HandLandmarker, Web Audio chime, & Auto Demo
- `AI_AGENT_CONTEXT.md` — Dokumen konteks lengkap untuk iterasi lanjutan bersama AI Agent
