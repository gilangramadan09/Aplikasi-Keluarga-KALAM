-- Aplikasi Keluarga KALAM: pilihan Rijal/Nisaa pada profil anggota
-- Jalankan SEKALI di Supabase proyek aplikasi KALAM:
-- Dashboard > SQL Editor > tempel seluruh isi berkas ini > Run
-- Aman dijalankan ulang. Anggota lama tidak diisi otomatis;
-- mereka melengkapinya sendiri di Profil.

alter table public.profil
  add column if not exists rijal_nisaa text;

alter table public.profil
  drop constraint if exists profil_rijal_nisaa_check;

alter table public.profil
  add constraint profil_rijal_nisaa_check
  check (rijal_nisaa is null or rijal_nisaa in ('Rijal', 'Nisaa'));
