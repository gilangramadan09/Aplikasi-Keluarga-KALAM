-- Aplikasi Keluarga KALAM: jobdesk harian + catatan pimpinan
-- Jalankan SEKALI di Supabase proyek aplikasi KALAM:
-- Dashboard > SQL Editor > tempel seluruh isi berkas ini > Run
-- Aman dijalankan ulang (idempotent). Aplikasi tetap jalan sebelum SQL ini
-- dijalankan: jobdesk tersimpan di HP anggota, catatan tampil contoh.

create table if not exists public.jobdesk_harian (
  id bigint generated always as identity primary key,
  pengguna_id uuid not null references public.profil(id) on delete cascade,
  tanggal date not null default current_date,
  teks text not null,
  asal text not null default 'Tugas harian',
  selesai boolean not null default false,
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.catatan_pimpinan (
  id bigint generated always as identity primary key,
  dibuat_oleh uuid not null references public.profil(id) on delete cascade,
  judul text not null,
  isi text not null,
  dibuat_pada timestamptz not null default now()
);

alter table public.jobdesk_harian enable row level security;
alter table public.catatan_pimpinan enable row level security;

-- Jobdesk: anggota mengelola miliknya; pengurus dan admin inti
-- (Ketum, BPH, Kadivan, Kadep) bisa memantau semua jobdesk.
drop policy if exists "jobdesk terlihat" on public.jobdesk_harian;
create policy "jobdesk terlihat" on public.jobdesk_harian for select
  using (public.saya_disetujui()
    and (pengguna_id = auth.uid()
      or public.peran_saya() in ('admin_inti','pengurus')));

drop policy if exists "jobdesk buat sendiri" on public.jobdesk_harian;
create policy "jobdesk buat sendiri" on public.jobdesk_harian for insert
  with check (public.saya_disetujui() and pengguna_id = auth.uid());

drop policy if exists "jobdesk ubah sendiri" on public.jobdesk_harian;
create policy "jobdesk ubah sendiri" on public.jobdesk_harian for update
  using (public.saya_disetujui() and pengguna_id = auth.uid())
  with check (public.saya_disetujui() and pengguna_id = auth.uid());

drop policy if exists "jobdesk hapus sendiri" on public.jobdesk_harian;
create policy "jobdesk hapus sendiri" on public.jobdesk_harian for delete
  using (public.saya_disetujui() and pengguna_id = auth.uid());

-- Catatan pimpinan: semua anggota yang disetujui bisa membaca;
-- yang menulis hanya pengurus dan admin inti atas namanya sendiri.
drop policy if exists "catatan terbaca" on public.catatan_pimpinan;
create policy "catatan terbaca" on public.catatan_pimpinan for select
  using (public.saya_disetujui());

drop policy if exists "pimpinan tulis catatan" on public.catatan_pimpinan;
create policy "pimpinan tulis catatan" on public.catatan_pimpinan for insert
  with check (public.peran_saya() in ('admin_inti','pengurus')
    and dibuat_oleh = auth.uid());

drop policy if exists "pimpinan ubah catatan" on public.catatan_pimpinan;
create policy "pimpinan ubah catatan" on public.catatan_pimpinan for update
  using (public.peran_saya() in ('admin_inti','pengurus')
    and dibuat_oleh = auth.uid())
  with check (public.peran_saya() in ('admin_inti','pengurus')
    and dibuat_oleh = auth.uid());

drop policy if exists "pimpinan hapus catatan" on public.catatan_pimpinan;
create policy "pimpinan hapus catatan" on public.catatan_pimpinan for delete
  using (public.peran_saya() in ('admin_inti','pengurus')
    and dibuat_oleh = auth.uid());

grant select, insert, update, delete
  on public.jobdesk_harian, public.catatan_pimpinan
  to authenticated;
grant usage, select on all sequences in schema public to authenticated;
