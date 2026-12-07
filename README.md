# Questlog

Asisten jadwal game untuk PC (Electron + React). Mencatat daily, event, dan harvest, lengkap dengan streak per game, achievement, riwayat, waktu bermain, dan notifikasi amplop di tray.

## Download

Ambil installer terbaru di halaman **[Releases](../../releases/latest)** (file `Questlog-Setup-….exe` di bagian *Assets*). Khusus Windows 10/11 64-bit.

- Windows mungkin menampilkan **"Windows protected your PC"** karena installer belum punya tanda tangan digital berbayar. Klik **More info → Run anyway**.
- Semua data tersimpan di komputer sendiri (`%APPDATA%\Questlog`). Questlog hanya mengambil info event dari sumber publik yang tercantum di bawah, tanpa akun dan tanpa mengirim data kamu.
- **Versi Electron ini tidak diperbarui rutin.** Update hanya dibuat kalau ada permintaan atau bug. Versi berikutnya direncanakan memakai Tauri.

Nama dan logo game milik pemiliknya masing-masing. Questlog adalah aplikasi fan yang tidak berafiliasi dengan developer game mana pun, dan semua maskot di aplikasi adalah gambar original.

## Jenis kegiatan

| Jenis | Cara kerja |
|---|---|
| **Daily / Reset** | Reset di jam tetap milik game (harian, mingguan, bulanan). Daily harian dihitung untuk streak. |
| **Event** | Punya deadline + checklist. Done → pindah ke riwayat. Lewat deadline → masuk riwayat sebagai "terlewat". |
| **Harvest** | Timer mulai ulang **hanya saat kamu tekan Done**, tidak otomatis. |

Setiap Done minta konfirmasi. Semua jadwal & game bisa dihilangkan, lalu dikembalikan dari **Riwayat → Disembunyikan**.

**Event otomatis** (Genshin, Honkai: Star Rail, Zenless Zone Zero, Petit Planet): diambil dari papan pengumuman resmi in-game HoYoverse tiap 3 jam, saat aplikasi dibuka, dan saat laptop bangun. Event yang sudah di-Done atau dihilangkan tidak diimpor ulang. Pilihan server (Asia/Amerika/Eropa/TW) dan "sertakan banner gacha" ada di Pengaturan.

**Detail event**: klik kartu event (atau ikon ⓘ) untuk melihat periode, sisa waktu, checklist, catatan, dan untuk event otomatis, penjelasan lengkap dari pengumuman resmi (banner, syarat, hadiah). Tombol "Game8" dan "Wiki Fandom" membuka pencarian Google (`site:game8.co` / `site:fandom.com`) di browser. Kedua situs itu tidak di-scrape: robots.txt Game8 melarang bot AI dan otomatis, sedangkan Fandom memasang tantangan bot Cloudflare dan ketentuannya melarang scraping.

**Event otomatis tambahan**:

| Game | Sumber | Catatan |
|---|---|---|
| Umamusume: Pretty Derby | berita resmi umamusume.com | server Global |
| Blue Archive | SchaleDB (database komunitas) | event, raid, banner server Global |
| 7DS Grand Cross | forum resmi Netmarble, papan [EN] News | event dari postingan "[Update] … Event Notice", banner dari "[Draw]"; event yang berakhir "sebelum maintenance" memakai jam perkiraan |
| Wuthering Waves | berita resmi Kuro Games | patch notes, convene, event preview; jam mengikuti server yang dipilih |
| Honkai Impact 3rd | daftar event HoYoLAB | event web/komunitas saja, HI3 tidak punya API pengumuman in-game publik |
| Pokémon TCG Pocket | Serebii (situs fan) | hanya tanggal, jam perkiraan 06:00–05:59 JST |
| Pokémon GO | ScrapedDuck (data LeekDuck) | event, Community Day, spotlight hour; rotasi raid & GO Battle League bisa dimatikan; event yang mulai dalam 24 jam ikut masuk |
| Fate/Grand Order (NA) | Atlas Academy (database komunitas) | event quest saja, campaign/login bonus tidak diimpor |

Growtopia (tidak ada sumber selain Discord/X/in-game), Naruto Blazing (sudah tutup), dan Arknights (data komunitas berhenti diperbarui sejak akhir 2025) diisi manual. Alasannya juga tertulis di Pengaturan → Event otomatis.

Game populer yang dicek tapi **tidak** ditambahkan sebagai sumber: Warframe (robots.txt warframestat.us memblokir bot Claude), Final Fantasy XIV (berita Lodestone tidak punya tanggal selesai event).

**Waktu bermain** (v0.6): Questlog mengecek daftar proses Windows tiap 30 detik. Kalau file game (misal `GenshinImpact.exe`) sedang jalan, waktunya dihitung otomatis. Nama file bisa diatur di **Edit game → Deteksi waktu bermain**, termasuk memilih dari aplikasi yang sedang terbuka. Untuk game HP ada tombol **Mulai main / Berhenti** dan tambah/kurangi waktu manual. Halaman game menampilkan total, hari ini, sesi terlama, dan grafik 14 hari. Ada achievement jam main (1 jam sampai 1000 jam, maraton 3 jam, 30 hari berbeda), dan Laporan mingguan ikut menampilkan waktu main. Jeda lebih dari 3 menit (misal laptop tidur) tidak dihitung. Bisa dimatikan di Pengaturan.

**Edit cepat** (v0.6):
- jam reset game bisa diubah langsung dari tulisan "Reset 04:00" di halaman game
- tiap daily boleh punya jam reset sendiri, berbeda dari jam reset game
- di detail event, penjelasan/catatan dan checklist bisa ditulis, diganti nama, dipindah urutannya, dihapus, atau diisi Day 1…N tanpa membuka form

**Jam reset** (v0.5): bawaan 7DS diperbaiki jadi 14:00 WIB (23:00 PST) dan Petit Planet jadi 05:00 WIB. Data lama ikut diperbaiki otomatis hanya kalau jamnya masih nilai bawaan lama.

**Checklist otomatis**: event yang diimpor langsung punya Day 1…N mengikuti jam reset game (event lebih dari 16 hari dibagi per minggu).

**Widget mini**: jendela kecil yang selalu di atas (pojok layar) berisi tugas paling mendesak, dengan tombol Done (tetap pakai konfirmasi). Buka dari tombol di titlebar, menu tray, atau hotkey.

**Hotkey global**: Ctrl+Shift+Q buka/sembunyikan Questlog, Ctrl+Alt+W munculkan/tutup widget. Bisa diganti di Pengaturan.

**Laporan mingguan**: jumlah daily, event, dan harvest yang beres per minggu, grafik per hari, perbandingan dengan minggu lalu, dan rincian per game.

**Backup**: ekspor/impor semua data ke file JSON (untuk pindah laptop), plus backup otomatis harian (7 hari terakhir) di folder data aplikasi.

**Radio lo-fi**: musik generatif yang disintesis langsung dengan Web Audio (`src/renderer/src/lofi.ts`), jadi tidak memakai rekaman siapa pun dan jalan offline.

**Mode gelap**: Terang / Gelap / Ikuti Windows, di Pengaturan atau lewat tombol bulan di title bar.

**Streak** dihitung per game: naik 1 kalau semua daily harian di game itu beres sebelum jam reset. Kalau ada hari yang bolos, streak kembali ke 0.

## Menjalankan

```powershell
npm install
npm run dev        # mode pengembangan (hot reload)
npm run dist       # bikin installer Windows di folder release/
```

Data disimpan di `%APPDATA%\Questlog\questlog-data.json`, dengan cadangan `.bak` di sebelahnya.

Fitur "jalan otomatis saat login Windows" hanya aktif di versi yang sudah di-install (hasil `npm run dist`).

## Struktur

- `src/shared/`: tipe data, logika reset/streak/achievement (dipakai main & tampilan)
- `src/main/`: proses Electron (penyimpanan, tray, notifikasi, penjadwal)
- `src/preload/`: jembatan aman antara main dan tampilan
- `src/renderer/`: tampilan React (`icons.tsx` berisi maskot original tiap game)
- `scripts/make-icons.cjs`: render ulang `resources/icon.png` & `tray.png`

Rilis baru: naikkan `version` di `package.json`, perbarui `.github/release-notes.md`, lalu push tag `vX.Y.Z`. GitHub Actions akan membuat installer dan menaruhnya di Releases.

Jam reset bawaan diasumsikan waktu PC = WIB (Genshin/HSR/ZZZ 03:00, Petit Planet 05:00, Pokémon GO 00:00, FGO 11:00, dst). Semua bisa diubah lewat **Edit game**.

## Lisensi

MIT, lihat [LICENSE](LICENSE).
