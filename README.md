# OMRENAME v0.2.0 — by Hadi Prayitno
Aplikasi desktop Windows x64 untuk mengganti nama file secara massal sesuai urutan. Pemrosesan lokal, tanpa upload ke internet.

## Preview aplikasi

![Preview OMRENAME v0.2.0 — simulasi proses rename](./omrename-preview.gif)

**Unduh untuk Windows x64:** [OMRENAME v0.2.0](https://github.com/obo5/omrename-desktop/releases/latest)

 
## Jalankan preview HTML
Buka PREVIEW_DESKTOP.html (Chrome/Edge) untuk mencoba simulasi. Ada 16 foto fiktif dan nama contoh. Preview browser tidak mengubah file asli. Tombol Buka folder hasil hanya berfungsi pada aplikasi desktop.

## Jalankan aplikasi Windows (source code)
1. Ekstrak ZIP ke folder baru (jangan timpa project lama). 
2. Klik JALANKAN_WINDOWS.bat untuk development (cargo tauri dev), atau BUAT_EXE_WINDOWS.bat untuk membuat EXE. 
3. Setelah build berhasil, jalankan JALANKAN_OMRENAME.bat atau release\OMRENAME.exe.
4. BUAT_INSTALLER_WINDOWS.bat membangun installer NSIS. 
5. Saat pertama kali build, Cargo mungkin perlu internet untuk mengunduh dependensi Rust.
 
Kebutuhan pengembangan: Rust stable MSVC x64, Visual Studio C++ Build Tools (MSVC dan Windows SDK), Tauri CLI 2, dan WebView2 Runtime. Aplikasi hasil build tidak membutuhkan Rust dan Node.js pada komputer pengguna, tetapi memerlukan WebView2 Runtime. Script SIAPKAN_BUILD.bat mempertahankan dukungan instalasi Rust standalone yang pernah digunakan pada komputer pengembang. Bila Rust ada di lokasi lain, sesuaikan PATH dan RUSTUP_TOOLCHAIN sesuai instalasi. Untuk CLI: cargo install tauri-cli --version "^2" --locked (jika belum terpasang).
 
## Cara penggunaan
- Pilih file atau Folder: pengambilan baru menggantikan daftar sebelumnya dan mengosongkan nama agar pasangan lama tidak diterapkan ke file lain. Urutan pemilihan mengikuti urutan yang dikembalikan oleh dialog Windows (tidak menjamin urutan klik); gunakan Urutkan A–Z untuk urutan nama natural: DSC_2 sebelum DSC_10. Pemilihan folder membaca file langsung di dalam folder, bukan subfolder.
- Tempel daftar: salin dari Excel, Google Sheets, Notepad, dan lain-lain. Satu baris menjadi satu nama. Pilihan:
  1. Nama lengkap: salin satu kolom.
  2. NISN - Nama lengkap: salin dua kolom (NISN lalu nama).
  3. No absen - Nama lengkap: salin dua kolom (nomor lalu nama).
  Kolom terpisah tab dari clipboard; format "0012345678 - Nama" juga diterima. Leading zero dipertahankan jika clipboard menyediakannya; format angka pada spreadsheet menjadi teks terlebih dahulu agar leading zero tidak hilang. Jangan ikutkan header; baris kosong di tengah dianggap masalah, bukan dilewati.
- Buat nama otomatis: nama dasar baru/asli, prefix, suffix, nomor awal, digit, posisi dan pemisah.
- Nama baru bisa dikoreksi langsung pada kolom kanan. Ekstensi file asli dipertahankan persis. Count mismatch, nama kosong, nama tujuan duplikat pada folder yang sama, karakter terlarang, atau konflik file tujuan menghalangi rename.
- Thumbnail: default OFF. ON memperlihatkan preview gambar; klik thumbnail untuk preview lebih besar. Gambar yang didukung: JPEG, PNG, WebP, GIF, BMP, TIFF (preview bergantung decoder dan batas ukuran). GIF animasi hanya frame yang didekode, thumbnail bukan hasil edit. File non-gambar tetap ditampilkan sebagai label ekstensi. Cache dan decode dibatasi; file asli tidak diubah.
- Scroll: satu area scroll bersama sehingga kedua panel selalu sejajar. Header dan footer tetap.
- Klik Ubah nama setelah memeriksa pasangan. Centang hijau menandakan validasi nama, bukan pencocokan wajah atau identitas.
- Konfirmasi, lihat progress aktual, dan dialog hasil. Buka folder hasil membuka folder asal hasil rename (maksimal 8 folder dalam satu aksi); Selesai menutup dialog. Nama file terbaru tampil.
- Undo terakhir: mengembalikan batch rename terakhir, termasuk setelah aplikasi ditutup. Riwayat disimpan di app data Windows sebagai undo-v020.json. Identitas file dicek melalui ukuran dan waktu modifikasi; ini pemeriksaan konservatif, bukan jaminan kriptografi. Jangan memindahkan/Mengedit file sebelum Undo. File tujuan yang sudah ada tidak ditimpa. Tidak ada Undo jika file berubah, hilang, terjadi konflik, riwayat kosong atau pemulihan membutuhkan penanganan manual.
- Tema dan preferensi thumbnail serta suara disimpan lokal. Tombol speaker aktif/nonaktif; suara selesai diputar sekali, peringatan ketika operasi gagal, dan Undo setelah berhasil.
 
## Keamanan rename
Backend memvalidasi ulang path absolut, karakter dan ekstensi, tujuan yang sudah terpakai, serta duplikat sebelum mengeksekusi. Setiap perubahan dipindahkan ke nama sementara terlebih dahulu sehingga pertukaran nama aman. Windows MoveFileW digunakan tanpa mengganti tujuan yang sudah ada. Bila gagal, backend mencoba rollback seluruh batch. Jika rollback gagal (misalnya ada proses lain mengunci file), pesan menyebut lokasi file yang perlu dipulihkan manual. Jangan menghapus file sementara. Riwayat lama dikosongkan sebelum operasi baru agar tidak disalahartikan sebagai batch terbaru setelah proses terputus. Pemutusan daya/force close di tengah rename tetap membutuhkan pemulihan manual; tidak ada klaim transaksi filesystem atomik. Uji dulu dengan salinan file penting.
 
## Contoh uji
CONTOH_UJI/GAMBAR berisi 16 foto sintetis dewasa fiktif, bukan data murid. Salin GAMBAR_NAMA.txt. Gunakan folder gambar sebagai bahan percobaan (salin folder jika ingin menyimpan nama asli).
 
## Status pengujian
Aturan JavaScript diuji dengan node tests/rename.test.cjs. Test UI Playwright disertakan (membutuhkan Node, Playwright, dan Chromium yang berfungsi). Untuk backend Windows jalankan UJI_BACKEND_WINDOWS.bat. Paket ini adalah source code; EXE Windows belum dikompilasi atau diuji di mesin ini karena Rust/MSVC/Chromium tidak tersedia.
 
## Lisensi sumber dan aset
Project mengikuti source yang sebelumnya pengguna miliki. Foto demo adalah gambar sintetis; logo adalah logo pilihan pengguna. Efek suara notifikasi asli dibuat khusus untuk aplikasi. Tidak memakai musik latar atau data pribadi.
