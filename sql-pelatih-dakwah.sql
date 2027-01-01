-- Batas pemakaian AI Pelatih Dakwah per anggota per hari.
-- Jalankan sekali di Supabase SQL Editor proyek aplikasi KALAM.
-- Tanpa tabel ini aplikasi tetap berjalan memakai hitungan cadangan
-- di memori server, tetapi batasnya lebih kokoh dengan tabel ini.

create table if not exists public.pemakaian_pelatih_dakwah (
  pengguna_id uuid not null references public.profil(id) on delete cascade,
  tanggal date not null default current_date,
  jumlah int not null default 0 check (jumlah >= 0),
  primary key (pengguna_id, tanggal)
);

alter table public.pemakaian_pelatih_dakwah enable row level security;

drop policy if exists "pemakaian pelatih terlihat sendiri"
  on public.pemakaian_pelatih_dakwah;
create policy "pemakaian pelatih terlihat sendiri"
  on public.pemakaian_pelatih_dakwah for select
  using (pengguna_id = auth.uid()
    or public.peran_saya() = 'admin_inti');

drop policy if exists "pemakaian pelatih catat sendiri"
  on public.pemakaian_pelatih_dakwah;
create policy "pemakaian pelatih catat sendiri"
  on public.pemakaian_pelatih_dakwah for insert
  with check (public.saya_disetujui() and pengguna_id = auth.uid());

drop policy if exists "pemakaian pelatih ubah sendiri"
  on public.pemakaian_pelatih_dakwah;
create policy "pemakaian pelatih ubah sendiri"
  on public.pemakaian_pelatih_dakwah for update
  using (public.saya_disetujui() and pengguna_id = auth.uid())
  with check (public.saya_disetujui() and pengguna_id = auth.uid());

grant select, insert, update
  on public.pemakaian_pelatih_dakwah
  to authenticated;
