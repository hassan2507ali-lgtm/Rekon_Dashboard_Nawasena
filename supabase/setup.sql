-- =====================================================================
-- SETUP SUPABASE - Dashboard Monitoring Rekon ECO
-- Jalankan sekali di Supabase > SQL Editor. Aman dijalankan ulang.
-- =====================================================================

-- 1. PROFIL USER ---------------------------------------------------------
-- Setiap user Supabase Auth otomatis dapat baris profil dengan aktif = false.
-- Admin yang mengaktifkan dan memberi peran. Hanya user aktif yang bisa masuk.
create table if not exists public.profil (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  nama text,
  peran text not null default 'viewer' check (peran in ('admin','operator','viewer')),
  aktif boolean not null default false,
  dibuat timestamptz not null default now()
);

create or replace function public.buat_profil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profil (id, email, nama) values (new.id, new.email, split_part(new.email, '@', 1))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.buat_profil();

create or replace function public.peran_saya() returns text
language sql stable security definer set search_path = public as $$
  select peran from public.profil where id = auth.uid() and aktif
$$;

-- 2. TRANSAKSI REKON -----------------------------------------------------
-- Satu baris = satu transaksi dari satu sisi (INTERNAL = pembukuan bank,
-- EKSTERNAL = rekening koran / file switching / mitra).
create table if not exists public.transaksi_rekon (
  id bigint generated always as identity primary key,
  server text not null,                 -- 'ECO H1', 'CTO H1', 'ECO H0'
  sisi text not null check (sisi in ('INTERNAL','EKSTERNAL')),
  tanggal date not null,
  modul text not null,                  -- OBJECTIVE NAME
  unit_kerja text,                      -- BIZ UNIT (kolom NAME)
  objective_id text,                    -- OBJECTIVE ID (kunci unik modul, opsional)
  nominal numeric(20,2) not null,
  referensi text,
  status text not null default 'Unmatched' check (status in ('Matched','Unmatched')),
  alasan text,
  pasangan_id bigint references public.transaksi_rekon(id),
  metode_match text,                    -- 'SISTEM' (dari IRS) atau 'MK' (dikonfirmasi di dashboard)
  matched_by text,
  matched_at timestamptz,
  dibuat timestamptz not null default now()
);
-- Kolom baru untuk database yang dibuat dengan setup versi lama
alter table public.transaksi_rekon add column if not exists objective_id text;
-- Status transaksi dari IRS: OPEN / CLOSED. Dipakai untuk toleransi tanggal.
alter table public.transaksi_rekon add column if not exists status_trx text check (status_trx in ('OPEN','CLOSED'));
-- Rincian GL (tabel bawah di halaman Detail Data). Semua boleh kosong.
alter table public.transaksi_rekon
  add column if not exists cur text,             -- mata uang: IDR, USD, ...
  add column if not exists branch text,          -- kode cabang, mis. 99105
  add column if not exists intact text,          -- nomor rekening internal (kosong / 0 = tidak ada)
  add column if not exists no_gl text,           -- NO GL / NO GNC (kosong = dibaca dari MK)
  add column if not exists gl_name text,
  add column if not exists sic text,
  add column if not exists kategori_fitur text;
-- MK = BIZ UNIT + "_" + OBJECTIVE NAME (dihitung otomatis oleh database)
alter table public.transaksi_rekon add column if not exists mk text generated always as (
  case when coalesce(btrim(unit_kerja), '') = '' then btrim(modul) else btrim(unit_kerja) || '_' || btrim(modul) end
) stored;
create index if not exists trx_un_idx on public.transaksi_rekon (server, nominal) where status = 'Unmatched';
create index if not exists trx_tgl_idx on public.transaksi_rekon (tanggal);

-- 3. ALIAS NAMA MODUL (pasangan nama yang pernah dikonfirmasi sama) -------
create table if not exists public.modul_alias (
  id bigint generated always as identity primary key,
  server text not null,
  nama_internal text not null,
  nama_eksternal text not null,
  dibuat_oleh text,
  dibuat timestamptz not null default now(),
  unique (server, nama_internal, nama_eksternal)
);

-- 4. JEJAK AUDIT --------------------------------------------------------
create table if not exists public.match_log (
  id bigint generated always as identity primary key,
  waktu timestamptz not null default now(),
  user_id uuid default auth.uid(),
  oleh text,
  aksi text not null check (aksi in ('MATCH_MK','BATAL')),
  internal_id bigint, eksternal_id bigint,
  server text, modul_internal text, modul_eksternal text,
  nominal numeric(20,2), tanggal date, skor numeric,
  catatan text,
  ref_log bigint,
  dibatalkan boolean not null default false
);
-- status OPEN/CLOSED sebelum di-match, supaya bisa dikembalikan saat dibatalkan
alter table public.match_log add column if not exists st_internal text;
alter table public.match_log add column if not exists st_eksternal text;
-- konfirmasi selisih nominal (dicatat saja, transaksi TETAP Unmatched)
alter table public.match_log add column if not exists selisih numeric(20,2);
-- koreksi MK sebelum match (isi lama & baru), supaya bisa dikembalikan saat dibatalkan
alter table public.match_log add column if not exists koreksi jsonb;
alter table public.match_log drop constraint if exists match_log_aksi_check;
-- pengajuan cek ulang selisih nominal ke tim lain (ASP / EDA). Transaksi TETAP Unmatched.
alter table public.match_log add column if not exists tujuan text;
alter table public.match_log add constraint match_log_aksi_check check (aksi in ('MATCH_MK','BATAL','KONFIRMASI_NOMINAL','PENGAJUAN_NOMINAL'));

-- 5. FUNGSI KONFIRMASI & BATAL (validasi final ada di sini, bukan di browser)

-- Kode keras MK: semua kata berangka (GL/GNC, cabang, H1/H2, ...), mata uang,
-- dan jenis rekon (TRX/SALDO/OBJ), diurutkan. Harus SAMA PERSIS dengan
-- fungsi kodeKeras() di src/match.js.
create or replace function public.kode_mk(t text) returns text
language sql immutable set search_path = public as $$
  select coalesce(string_agg(w, '|' order by w collate "C"), '')
  from (
    select case x when 'TRANSK' then 'TRX' when 'TRANSAKSI' then 'TRX' when 'OBJECTIVE' then 'OBJ' else x end as w
    from regexp_split_to_table(upper(coalesce(t, '')), '[^A-Z0-9]+') as x
    where x <> '' and (
      x ~ '[0-9]'
      or x in ('IDR','USD','EUR','SGD','MYR','THB','CNY','GBP','JPY','CAD','NZD','AUD','HKD','CHF','SAR','KRW')
      or x in ('TRANSK','TRANSAKSI','TRX','SALDO','OBJ','OBJECTIVE')
    )
  ) s
$$;

create or replace function public.konfirmasi_match(
  p_internal bigint, p_eksternal bigint, p_catatan text, p_skor numeric, p_simpan_alias boolean
) returns bigint
language plpgsql security definer set search_path = public as $$
declare i transaksi_rekon; e transaksi_rekon; v_nama text; v_log bigint;
begin
  if coalesce(peran_saya(), '') not in ('admin','operator') then
    raise exception 'Anda tidak punya hak untuk melakukan match';
  end if;
  -- kunci kedua baris supaya tidak di-match dua orang bersamaan
  select * into i from transaksi_rekon where id = p_internal for update;
  select * into e from transaksi_rekon where id = p_eksternal for update;
  if i.id is null or e.id is null then raise exception 'Transaksi tidak ditemukan'; end if;
  if i.sisi <> 'INTERNAL' or e.sisi <> 'EKSTERNAL' then raise exception 'Pasangan harus INTERNAL dengan EKSTERNAL'; end if;
  if i.status <> 'Unmatched' or e.status <> 'Unmatched' then raise exception 'Salah satu transaksi sudah di-match'; end if;
  if i.server <> e.server then raise exception 'Server berbeda'; end if;
  if i.nominal <> e.nominal then raise exception 'Nominal berbeda. Nominal tidak bisa di-match'; end if;
  if i.server not in ('ECO H1','CTO H1','ECO H0') then raise exception 'Server di luar 3 server rekon'; end if;
  -- Beda tanggal hanya untuk transaksi OPEN (rekon bulk, terbawa ke batch berikutnya):
  -- transaksi yang tanggalnya lebih awal wajib OPEN, pasangannya OPEN atau CLOSED. Jarak hari tidak dibatasi.
  if i.tanggal < e.tanggal and (coalesce(i.status_trx, '') <> 'OPEN' or coalesce(e.status_trx, '') not in ('OPEN','CLOSED')) then
    raise exception 'Beda tanggal: transaksi yang lebih awal (internal) harus OPEN dan pasangannya OPEN/CLOSED'; end if;
  if e.tanggal < i.tanggal and (coalesce(e.status_trx, '') <> 'OPEN' or coalesce(i.status_trx, '') not in ('OPEN','CLOSED')) then
    raise exception 'Beda tanggal: transaksi yang lebih awal (eksternal) harus OPEN dan pasangannya OPEN/CLOSED'; end if;
  if kode_mk(i.mk) <> kode_mk(e.mk) then raise exception 'Kode MK berbeda (GL/GNC, cabang, mata uang, atau jenis rekon)'; end if;
  select coalesce(nama, email) into v_nama from profil where id = auth.uid();

  -- setelah di-match, kedua transaksi selesai direkon -> CLOSED
  update transaksi_rekon set status = 'Matched', status_trx = 'CLOSED', pasangan_id = e.id, metode_match = 'MK', matched_by = v_nama, matched_at = now() where id = i.id;
  update transaksi_rekon set status = 'Matched', status_trx = 'CLOSED', pasangan_id = i.id, metode_match = 'MK', matched_by = v_nama, matched_at = now() where id = e.id;
  insert into match_log (oleh, aksi, internal_id, eksternal_id, server, modul_internal, modul_eksternal, nominal, tanggal, skor, catatan, st_internal, st_eksternal)
  values (v_nama, 'MATCH_MK', i.id, e.id, i.server, i.mk, e.mk, i.nominal, i.tanggal, p_skor, p_catatan, i.status_trx, e.status_trx)
  returning id into v_log;
  if p_simpan_alias and i.mk <> e.mk then
    insert into modul_alias (server, nama_internal, nama_eksternal, dibuat_oleh)
    values (i.server, i.mk, e.mk, v_nama) on conflict do nothing;
  end if;
  return v_log;
end $$;

-- Selisih nominal TIDAK bisa di-match. Fungsi ini hanya mencatat bahwa selisih sudah
-- dicek dan dikonfirmasi operator/admin. Status transaksi tidak diubah.
create or replace function public.konfirmasi_selisih(p_internal bigint, p_eksternal bigint, p_catatan text) returns bigint
language plpgsql security definer set search_path = public as $$
declare i transaksi_rekon; e transaksi_rekon; v_nama text; v_log bigint;
begin
  if coalesce(peran_saya(), '') not in ('admin','operator') then raise exception 'Anda tidak punya hak'; end if;
  if coalesce(btrim(p_catatan), '') = '' then raise exception 'Catatan wajib diisi'; end if;
  select * into i from transaksi_rekon where id = p_internal;
  select * into e from transaksi_rekon where id = p_eksternal;
  if i.id is null or e.id is null then raise exception 'Transaksi tidak ditemukan'; end if;
  if i.sisi <> 'INTERNAL' or e.sisi <> 'EKSTERNAL' then raise exception 'Pasangan harus INTERNAL dengan EKSTERNAL'; end if;
  if i.status <> 'Unmatched' or e.status <> 'Unmatched' then raise exception 'Salah satu transaksi sudah tidak Unmatched'; end if;
  if i.server <> e.server or i.server not in ('ECO H1','CTO H1','ECO H0') then raise exception 'Server tidak valid'; end if;
  if i.nominal = e.nominal then raise exception 'Nominal sama, ini bukan selisih nominal'; end if;
  if kode_mk(i.mk) <> kode_mk(e.mk) then raise exception 'Kode MK berbeda'; end if;
  if exists (select 1 from match_log where aksi = 'KONFIRMASI_NOMINAL' and not dibatalkan and internal_id = i.id and eksternal_id = e.id) then
    raise exception 'Selisih ini sudah dikonfirmasi'; end if;
  select coalesce(nama, email) into v_nama from profil where id = auth.uid();
  insert into match_log (oleh, aksi, internal_id, eksternal_id, server, modul_internal, modul_eksternal, nominal, selisih, tanggal, catatan)
  values (v_nama, 'KONFIRMASI_NOMINAL', i.id, e.id, i.server, i.mk, e.mk, i.nominal, e.nominal - i.nominal, i.tanggal, p_catatan)
  returning id into v_log;
  return v_log;
end $$;

-- KOREKSI MK LALU MATCH (tombol Generate di daftar "Ditolak sistem").
-- MK yang salah disamakan dengan MK sisi acuan, HANYA kalau ada bukti: nomor referensi sama, atau MK acuan
-- terdaftar di server sedangkan MK yang salah tidak. Mata uang dan nominal tidak pernah bisa dikoreksi.
create or replace function public.mk_terdaftar(p_server text, p_mk text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v boolean; t text := replace(p_server, ' ', '_');
begin
  if to_regclass(format('public.%I', t)) is null then return false; end if;
  execute format($q$ select exists (select 1 from public.%I m where
    btrim(regexp_replace(upper(coalesce(nullif(to_jsonb(m)->>'NAME', '-'), '') || ' ' || coalesce(to_jsonb(m)->>'ObjectiveName', '')), '[^A-Z0-9]+', ' ', 'g'))
    = btrim(regexp_replace(upper($1), '[^A-Z0-9]+', ' ', 'g'))) $q$, t) into v using p_mk;
  return v;
end $$;
revoke execute on function public.mk_terdaftar(text, text) from public, anon, authenticated;

create or replace function public.koreksi_match(p_internal bigint, p_eksternal bigint, p_acuan text, p_catatan text) returns bigint
language plpgsql security definer set search_path = public as $$
declare i transaksi_rekon; e transaksi_rekon; b transaksi_rekon; s transaksi_rekon; v_log bigint; v_ref boolean; ui text; ue text; v_sebelum jsonb; v_sesudah jsonb;
begin
  if coalesce(peran_saya(), '') not in ('admin','operator') then raise exception 'Anda tidak punya hak untuk melakukan match'; end if;
  if coalesce(btrim(p_catatan), '') = '' then raise exception 'Alasan koreksi wajib diisi'; end if;
  if p_acuan is null or p_acuan not in ('INTERNAL','EKSTERNAL') then raise exception 'Sisi acuan tidak valid'; end if;
  select * into i from transaksi_rekon where id = p_internal for update;
  select * into e from transaksi_rekon where id = p_eksternal for update;
  if i.id is null or e.id is null then raise exception 'Transaksi tidak ditemukan'; end if;
  if i.sisi <> 'INTERNAL' or e.sisi <> 'EKSTERNAL' then raise exception 'Pasangan harus INTERNAL dengan EKSTERNAL'; end if;
  if i.status <> 'Unmatched' or e.status <> 'Unmatched' then raise exception 'Salah satu transaksi sudah di-match'; end if;
  if i.server <> e.server then raise exception 'Server berbeda'; end if;
  if p_acuan = 'INTERNAL' then b := i; s := e; else b := e; s := i; end if;

  -- mata uang: dari kolom cur dan dari MK
  select string_agg(w, ',' order by w) into ui from unnest(string_to_array(kode_mk(i.mk), '|')) w where w in ('IDR','USD','EUR','SGD','MYR','THB','CNY','GBP','JPY','CAD','NZD','AUD','HKD','CHF','SAR','KRW');
  select string_agg(w, ',' order by w) into ue from unnest(string_to_array(kode_mk(e.mk), '|')) w where w in ('IDR','USD','EUR','SGD','MYR','THB','CNY','GBP','JPY','CAD','NZD','AUD','HKD','CHF','SAR','KRW');
  if ui <> ue or coalesce(nullif(upper(btrim(i.cur)), ''), ui, 'IDR') <> coalesce(nullif(upper(btrim(e.cur)), ''), ue, 'IDR') then
    raise exception 'Mata uang berbeda, tidak bisa dikoreksi'; end if;
  if i.objective_id <> e.objective_id then raise exception 'Objective ID berbeda, tidak bisa dikoreksi'; end if;
  v_ref := coalesce(btrim(i.referensi) <> '' and i.referensi = e.referensi, false);
  if not v_ref and coalesce(btrim(i.referensi), '') <> '' and coalesce(btrim(e.referensi), '') <> '' then
    raise exception 'Nomor referensi berbeda, tidak bisa dikoreksi'; end if;
  if mk_terdaftar(s.server, s.mk) and not (v_ref and mk_terdaftar(b.server, b.mk)) then
    raise exception 'MK yang akan dikoreksi terdaftar sebagai modul sendiri'; end if;
  if not v_ref and not mk_terdaftar(b.server, b.mk) then raise exception 'MK acuan tidak terdaftar di server ini'; end if;

  select jsonb_object_agg(key, value) into v_sebelum from jsonb_each(to_jsonb(s)) where key in ('unit_kerja','modul','objective_id','cur','branch','intact','no_gl','gl_name','sic','kategori_fitur');
  select jsonb_object_agg(key, value) into v_sesudah from jsonb_each(to_jsonb(b)) where key in ('unit_kerja','modul','objective_id','cur','branch','intact','no_gl','gl_name','sic','kategori_fitur');
  update transaksi_rekon set unit_kerja = b.unit_kerja, modul = b.modul, objective_id = b.objective_id, cur = b.cur, branch = b.branch, intact = b.intact,
         no_gl = b.no_gl, gl_name = b.gl_name, sic = b.sic, kategori_fitur = b.kategori_fitur where id = s.id;
  -- semua syarat match biasa (nominal, tanggal, kode MK) tetap dicek di sini; kalau gagal, koreksi ikut batal
  v_log := konfirmasi_match(p_internal, p_eksternal, p_catatan, null, false);
  update match_log set modul_internal = i.mk, modul_eksternal = e.mk,
         koreksi = jsonb_build_object('id', s.id, 'sisi', s.sisi, 'sebelum', v_sebelum, 'sesudah', v_sesudah, 'mk_salah', s.mk, 'mk_benar', b.mk)
   where id = v_log;
  return v_log;
end $$;

-- Ajukan selisih nominal untuk dicek ulang oleh ASP atau EDA. Hanya mencatat; status transaksi tidak diubah.
create or replace function public.ajukan_selisih(p_internal bigint, p_eksternal bigint, p_tujuan text, p_catatan text) returns bigint
language plpgsql security definer set search_path = public as $$
declare i transaksi_rekon; e transaksi_rekon; v_nama text; v_log bigint;
begin
  if coalesce(peran_saya(), '') not in ('admin','operator') then raise exception 'Anda tidak punya hak'; end if;
  if p_tujuan is null or p_tujuan not in ('ASP','EDA') then raise exception 'Pilih tujuan pengajuan: ASP atau EDA'; end if;
  if coalesce(btrim(p_catatan), '') = '' then raise exception 'Catatan pengajuan wajib diisi'; end if;
  select * into i from transaksi_rekon where id = p_internal;
  select * into e from transaksi_rekon where id = p_eksternal;
  if i.id is null or e.id is null then raise exception 'Transaksi tidak ditemukan'; end if;
  if i.sisi <> 'INTERNAL' or e.sisi <> 'EKSTERNAL' then raise exception 'Pasangan harus INTERNAL dengan EKSTERNAL'; end if;
  if i.status <> 'Unmatched' or e.status <> 'Unmatched' then raise exception 'Salah satu transaksi sudah tidak Unmatched'; end if;
  if i.server <> e.server or i.server not in ('ECO H1','CTO H1','ECO H0') then raise exception 'Server tidak valid'; end if;
  if i.nominal = e.nominal then raise exception 'Nominal sama, ini bukan selisih nominal'; end if;
  if kode_mk(i.mk) <> kode_mk(e.mk) then raise exception 'Kode MK berbeda'; end if;
  if exists (select 1 from match_log where aksi in ('KONFIRMASI_NOMINAL','PENGAJUAN_NOMINAL') and not dibatalkan and internal_id = i.id and eksternal_id = e.id) then
    raise exception 'Selisih ini sudah dikonfirmasi atau sedang dalam pengajuan'; end if;
  select coalesce(nama, email) into v_nama from profil where id = auth.uid();
  insert into match_log (oleh, aksi, internal_id, eksternal_id, server, modul_internal, modul_eksternal, nominal, selisih, tanggal, catatan, tujuan)
  values (v_nama, 'PENGAJUAN_NOMINAL', i.id, e.id, i.server, i.mk, e.mk, i.nominal, e.nominal - i.nominal, i.tanggal, p_catatan, p_tujuan)
  returning id into v_log;
  return v_log;
end $$;

create or replace function public.batalkan_match(p_log bigint, p_alasan text) returns void
language plpgsql security definer set search_path = public as $$
declare l match_log; v_nama text;
begin
  if coalesce(peran_saya(), '') not in ('admin','operator') then raise exception 'Anda tidak punya hak'; end if;
  select * into l from match_log where id = p_log for update;
  if l.id is null or l.aksi not in ('MATCH_MK','KONFIRMASI_NOMINAL','PENGAJUAN_NOMINAL') or l.dibatalkan then raise exception 'Log ini tidak bisa dibatalkan'; end if;
  select coalesce(nama, email) into v_nama from profil where id = auth.uid();
  update transaksi_rekon set status = 'Unmatched', pasangan_id = null, metode_match = null, matched_by = null, matched_at = null,
         status_trx = case when id = l.internal_id then l.st_internal else l.st_eksternal end
   where id in (l.internal_id, l.eksternal_id) and metode_match = 'MK' and l.aksi = 'MATCH_MK';
  -- kembalikan MK yang dikoreksi ke isi semula
  if l.koreksi is not null then
    update transaksi_rekon t set unit_kerja = k.unit_kerja, modul = k.modul, objective_id = k.objective_id, cur = k.cur, branch = k.branch, intact = k.intact,
           no_gl = k.no_gl, gl_name = k.gl_name, sic = k.sic, kategori_fitur = k.kategori_fitur
      from jsonb_populate_record(null::transaksi_rekon, l.koreksi->'sebelum') k where t.id = (l.koreksi->>'id')::bigint;
  end if;
  update match_log set dibatalkan = true where id = l.id;
  insert into match_log (oleh, aksi, internal_id, eksternal_id, server, modul_internal, modul_eksternal, nominal, tanggal, catatan, ref_log)
  values (v_nama, 'BATAL', l.internal_id, l.eksternal_id, l.server, l.modul_internal, l.modul_eksternal, l.nominal, l.tanggal, p_alasan, l.id);
end $$;

-- 6. ROW LEVEL SECURITY --------------------------------------------------
-- Tanpa login aktif, tidak ada data yang bisa dibaca. Perubahan transaksi
-- hanya lewat fungsi di atas.
alter table public.profil enable row level security;
alter table public.transaksi_rekon enable row level security;
alter table public.modul_alias enable row level security;
alter table public.match_log enable row level security;

drop policy if exists profil_baca on public.profil;
create policy profil_baca on public.profil for select to authenticated using (id = auth.uid() or peran_saya() = 'admin');
drop policy if exists profil_admin on public.profil;
create policy profil_admin on public.profil for update to authenticated using (peran_saya() = 'admin');

drop policy if exists trx_baca on public.transaksi_rekon;
create policy trx_baca on public.transaksi_rekon for select to authenticated using (peran_saya() is not null);
drop policy if exists alias_baca on public.modul_alias;
create policy alias_baca on public.modul_alias for select to authenticated using (peran_saya() is not null);
drop policy if exists log_baca on public.match_log;
create policy log_baca on public.match_log for select to authenticated using (peran_saya() is not null);

-- Tabel status modul per server (3 server rekon: ECO_H1, CTO_H1, ECO_H0).
-- Hapus baris yang tabelnya tidak ada.
do $$
declare t text;
begin
  foreach t in array array['ECO_H1','CTO_H1','ECO_H0'] loop
    if to_regclass(format('public.%I', t)) is not null then
      execute format('alter table public.%I enable row level security', t);
      execute format('drop policy if exists baca_login on public.%I', t);
      execute format('create policy baca_login on public.%I for select to authenticated using (peran_saya() is not null)', t);
    end if;
  end loop;
end $$;

-- Realtime: dashboard otomatis memuat ulang saat transaksi berubah.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'transaksi_rekon') then
    alter publication supabase_realtime add table public.transaksi_rekon;
  end if;
end $$;

-- Hak akses tabel untuk user login (project Supabase baru tidak selalu memberi otomatis)
grant usage on schema public to authenticated;
grant select, update on public.profil to authenticated;
grant select on public.transaksi_rekon, public.modul_alias, public.match_log to authenticated;
grant execute on function public.peran_saya() to authenticated;
grant execute on function public.kode_mk(text) to authenticated;
do $$
declare t text;
begin
  foreach t in array array['ECO_H1','CTO_H1','ECO_H0'] loop
    if to_regclass(format('public.%I', t)) is not null then
      execute format('grant select on public.%I to authenticated', t);
    end if;
  end loop;
end $$;

grant execute on function public.konfirmasi_match(bigint, bigint, text, numeric, boolean) to authenticated;
grant execute on function public.koreksi_match(bigint, bigint, text, text) to authenticated;
grant execute on function public.batalkan_match(bigint, text) to authenticated;
grant execute on function public.konfirmasi_selisih(bigint, bigint, text) to authenticated;
grant execute on function public.ajukan_selisih(bigint, bigint, text, text) to authenticated;

-- 7. MENGAKTIFKAN USER --------------------------------------------------
-- Setelah membuat user di Authentication > Users > Add user (centang Auto Confirm),
-- jalankan (ganti email & peran):
-- update public.profil set aktif = true, peran = 'admin', nama = 'Nama Lengkap' where email = 'nama@bankmandiri.co.id';

-- 8. MUAT ULANG DAFTAR FUNGSI API ----------------------------------------
-- Supaya fungsi baru (mis. ajukan_selisih, koreksi_match) langsung bisa dipanggil dari dashboard.
notify pgrst, 'reload schema';
