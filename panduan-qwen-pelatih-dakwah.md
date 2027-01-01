# Panduan Mengaktifkan AI Pelatih Dakwah (Qwen Gratis 90 Hari)

Catatan utama: tidak ada tagihan otomatis kalau kuota atau masa gratis
habis. Sakelar stop kuota gratis di QwenCloud wajib dinyalakan sebelum
AI dipakai anggota. Bila kuota habis, AI berhenti menjawab dan aplikasi
lain tetap normal.

Model utama `qwen3.8-flash`, cadangan `qwen3.7-plus`. Keduanya kuota
gratis satu juta token per model selama 90 hari di region Singapura.
Batas anggota: 10 pertanyaan per hari.

## 1. Buat akun QwenCloud region Singapura

1. Buka https://www.alibabacloud.com/product/modelstudio lalu masuk atau
   daftar. Halaman harga yang tadi dibuka adalah QwenCloud, cakupan
   International.
2. Pilih region Singapura (Singapore / International), bukan Beijing.
   Kuota gratis hanya berlaku di region Singapura.
3. Aktifkan Model Studio bila diminta. Bila pendaftaran meminta kartu
   dan tidak ada, berhenti dulu dan sampaikan ke asisten, jangan memakai
   kartu orang lain.

## 2. Nyalakan stop kuota gratis

1. Di konsol Model Studio, buka halaman kuota gratis (Free Quota).
2. Cari `qwen3.8-flash` dan `qwen3.7-plus`. Pastikan kuota gratis satu
   juta token 90 hari terlihat untuk keduanya.
3. Nyalakan sakelar stop saat kuota gratis habis (stop when free quota
   is exhausted / free tier only) untuk kedua model itu.
4. Dengan sakelar ini, sesudah kuota habis permintaan ditolak dan tidak
   ada biaya yang dipotong.

## 3. Buat kunci API

1. Di Model Studio, buka API Keys lalu buat kunci baru.
2. Kunci hanya ditampilkan sekali. Jangan kirim kunci lewat chat,
   WhatsApp, atau tangkapan layar.

## 4. Pasang kunci lewat jalur aman di Vercel

1. Buka https://vercel.com lalu proyek `aplikasi-keluarga-kalam-app`.
2. Settings, lalu Environment Variables.
3. Tambah variabel:
   - Nama: `QWEN_API_KEY`
   - Nilai: kunci API dari langkah 3
   - Lingkungan: Production
4. Simpan, lalu Deployments, pilih deployment terakhir, Redeploy.
   Variabel lingkungan baru hanya terbaca sesudah redeploy.
5. Bila nanti model diganti, variabel pilihan `QWEN_MODEL` dan
   `QWEN_MODEL_CADANGAN` bisa ditambah dengan cara yang sama. Batas
   harian bisa diganti lewat `PELATIH_DAKWAH_BATAS_HARIAN`.

## 5. Jalankan SQL batas pemakaian

1. Buka https://supabase.com/dashboard/project/mtwwxtocybqvlogrnopv/sql/new
2. Salin isi `sql-pelatih-dakwah.sql`, tempel, lalu Run.
3. Hasil yang diharapkan: Success. Tanpa SQL ini AI tetap berjalan
   memakai hitungan cadangan di server.

## 6. Uji

1. Buka aplikasi, masuk sebagai anggota yang sudah disetujui.
2. Profil dan Lainnya, lalu Pelatih Dakwah. Penanda status harus
   berbunyi aktif.
3. Coba pertanyaan contoh, misalnya soal qadla dan qadar. Jawaban harus
   menyebut kitab dan halaman, ringkas, dan ada latihan di akhir.
4. Pantau sisa kuota gratis di halaman Free Quota QwenCloud.
