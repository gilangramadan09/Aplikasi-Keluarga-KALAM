-- Aplikasi Keluarga KALAM: presensi mandiri anggota
-- Jalankan SEKALI di Supabase proyek aplikasi KALAM:
-- Dashboard > SQL Editor > tempel seluruh isi berkas ini > Run
-- Aman dijalankan ulang. Sebelum SQL ini dijalankan aplikasi tetap
-- jalan; tombol Presensi anggota biasa akan ditolak database dan
-- aplikasi menyampaikannya apa adanya, tidak berpura-pura tercatat.
--
-- Aturan lama hanya mengizinkan pengurus dan admin inti mencatat
-- presensi. Aturan baru ini menambah izin sempit: anggota yang sudah
-- disetujui boleh mencatat kehadirannya sendiri, tidak bisa mencatat
-- atas nama orang lain, dan tidak bisa mengubah presensi orang lain.

drop policy if exists "anggota catat presensi sendiri" on public.presensi;
create policy "anggota catat presensi sendiri" on public.presensi for insert
  with check (public.saya_disetujui()
    and pengguna_id = auth.uid()
    and dicatat_oleh = auth.uid());

drop policy if exists "anggota ubah presensi sendiri" on public.presensi;
create policy "anggota ubah presensi sendiri" on public.presensi for update
  using (public.saya_disetujui() and pengguna_id = auth.uid())
  with check (public.saya_disetujui()
    and pengguna_id = auth.uid()
    and dicatat_oleh = auth.uid());
