-- Aplikasi Keluarga KALAM: kolom foto profil
-- Jalankan SEKALI hanya bila kolom foto_url belum ada.
-- Skema awal aplikasi sudah memuat kolom ini, jadi biasanya tidak perlu.
-- Dashboard Supabase proyek aplikasi KALAM > SQL Editor > Run.

alter table public.profil
  add column if not exists foto_url text;

-- Kebijakan "ubah profil sendiri" yang sudah ada membatasi anggota
-- hanya mengubah baris profilnya sendiri dan tidak mengubah peran/status.
