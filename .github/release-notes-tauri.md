## Versi Tauri (beta)

Versi baru Questlog yang jauh lebih ringan: installer sekitar **3,5 MB** (versi Electron ±117 MB) dan lebih hemat RAM saat berada di tray. Tampilan dan fiturnya sama dengan versi Electron 0.6.0.

Ini **beta**. Kalau mau yang sudah teruji lama, pakai versi Electron di rilis terbaru biasa.

## Download

Unduh **Questlog_…_x64-setup.exe** di bagian *Assets* di bawah, lalu jalankan. Khusus Windows 10/11 (64-bit). Komponen WebView2 sudah ada di Windows 11; di Windows 10 lama, installer akan mengunduhnya otomatis kalau belum ada.

Windows bisa memunculkan layar biru **"Windows protected your PC"** karena installer belum punya tanda tangan digital berbayar. Klik **More info → Run anyway**.

## Pindah dari versi Electron

- Saat pertama kali dibuka, data versi Electron **disalin** otomatis. Data lama tidak diubah, dan setelah itu data kedua versi terpisah.
- Jangan jalankan dua versi bersamaan (notifikasi & hotkey jadi dobel). Matikan "Jalan otomatis saat login" di salah satunya.

Data tersimpan di komputer sendiri (`%APPDATA%\com.questlog.tauri`), tidak dikirim ke mana pun.
