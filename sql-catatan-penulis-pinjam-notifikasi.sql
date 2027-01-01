-- Aplikasi Keluarga KALAM: nama penulis catatan pimpinan,
-- peminjaman buku, dan langganan notifikasi
-- Jalankan SEKALI di Supabase proyek aplikasi KALAM:
-- Dashboard > SQL Editor > tempel seluruh isi berkas ini > Run
-- Aman dijalankan ulang (idempotent). Aplikasi tetap jalan sebelum SQL
-- ini dijalankan: catatan memakai nama dari profil bila terbaca, dan
-- penulisan catatan otomatis kembali ke kolom lama bila kolom penulis
-- belum ada. Berkas ini TIDAK dijalankan otomatis oleh aplikasi.
--
-- Catatan perasaan (cek_perasaan) sengaja tidak disentuh: tetap hanya
-- pemiliknya yang bisa membaca, tidak tampil di Dashboard.

-- 1) Nama dan jabatan penulis catatan pimpinan -------------------------
-- Disimpan saat catatan diterbitkan supaya anggota bisa melihat siapa
-- penulisnya tanpa harus membuka profil (profil memang tidak terbuka
-- untuk semua anggota).
alter table public.catatan_pimpinan
  add column if not exists nama_penulis text;
alter table public.catatan_pimpinan
  add column if not exists jabatan_penulis text;

-- Isi nama penulis untuk catatan lama dari profil penulisnya.
update public.catatan_pimpinan c
set nama_penulis = coalesce(c.nama_penulis, p.nama),
    jabatan_penulis = coalesce(c.jabatan_penulis, p.jabatan)
from public.profil p
where p.id = c.dibuat_oleh
  and (c.nama_penulis is null or c.jabatan_penulis is null);

-- 2) Peminjaman buku ---------------------------------------------------
create table if not exists public.peminjaman_buku (
  id bigint generated always as identity primary key,
  pengguna_id uuid not null references public.profil(id) on delete cascade,
  judul_buku text not null,
  penulis text,
  tanggal_pinjam date not null default current_date,
  tanggal_kembali date,
  status text not null default 'dipinjam'
    check (status in ('dipinjam', 'kembali')),
  dibuat_pada timestamptz not null default now(),
  check (tanggal_kembali is null or tanggal_kembali >= tanggal_pinjam)
);

-- Satu anggota tidak bisa tercatat meminjam judul yang sama dua kali
-- selagi pinjaman pertamanya belum kembali.
create unique index if not exists peminjaman_buku_aktif_unik
  on public.peminjaman_buku (pengguna_id, lower(judul_buku))
  where status = 'dipinjam';

alter table public.peminjaman_buku enable row level security;

drop policy if exists "pinjaman terlihat" on public.peminjaman_buku;
create policy "pinjaman terlihat" on public.peminjaman_buku for select
  using (public.saya_disetujui()
    and (pengguna_id = auth.uid()
      or public.peran_saya() in ('admin_inti', 'pengurus')));

drop policy if exists "pinjam buku sendiri" on public.peminjaman_buku;
create policy "pinjam buku sendiri" on public.peminjaman_buku for insert
  with check (public.saya_disetujui()
    and pengguna_id = auth.uid()
    and status = 'dipinjam');

drop policy if exists "kembalikan buku" on public.peminjaman_buku;
create policy "kembalikan buku" on public.peminjaman_buku for update
  using (public.saya_disetujui()
    and (pengguna_id = auth.uid()
      or public.peran_saya() = 'admin_inti'))
  with check (public.saya_disetujui()
    and (pengguna_id = auth.uid()
      or public.peran_saya() = 'admin_inti'));

drop policy if exists "admin hapus pinjaman" on public.peminjaman_buku;
create policy "admin hapus pinjaman" on public.peminjaman_buku for delete
  using (public.peran_saya() = 'admin_inti');

-- 3) Langganan notifikasi push -----------------------------------------
create table if not exists public.langganan_notifikasi (
  pengguna_id uuid primary key references public.profil(id) on delete cascade,
  langganan jsonb not null,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now()
);

alter table public.langganan_notifikasi enable row level security;

drop policy if exists "langganan terlihat" on public.langganan_notifikasi;
create policy "langganan terlihat" on public.langganan_notifikasi for select
  using (pengguna_id = auth.uid()
    or public.peran_saya() = 'admin_inti');

drop policy if exists "langganan buat sendiri" on public.langganan_notifikasi;
create policy "langganan buat sendiri" on public.langganan_notifikasi for insert
  with check (public.saya_disetujui() and pengguna_id = auth.uid());

drop policy if exists "langganan ubah sendiri" on public.langganan_notifikasi;
create policy "langganan ubah sendiri" on public.langganan_notifikasi for update
  using (public.saya_disetujui() and pengguna_id = auth.uid())
  with check (public.saya_disetujui() and pengguna_id = auth.uid());

drop policy if exists "langganan hapus sendiri" on public.langganan_notifikasi;
create policy "langganan hapus sendiri" on public.langganan_notifikasi for delete
  using (pengguna_id = auth.uid());

grant select, insert, update, delete
  on public.peminjaman_buku, public.langganan_notifikasi
  to authenticated;
grant usage, select on all sequences in schema public to authenticated;
