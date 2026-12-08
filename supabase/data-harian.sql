-- Menambah DATA CONTOH harian dari 4 Desember 2026 sampai HARI INI, supaya tren harian dan "Data baru hari ini" terisi.
-- Isinya karangan: meniru transaksi contoh 25 Nov - 3 Des dengan tanggal, nominal, dan referensi baru.
-- Aman diulang: tanggal yang sudah diisi dilewati. Jalankan lagi kapan pun untuk mengisi sampai hari itu.
-- JANGAN dipakai untuk data asli. Untuk menghapus hasilnya (batalkan dulu match yang sudah dikonfirmasi):
--   delete from public.transaksi_rekon where referensi like 'DH-%';
begin;
do $$ begin
  if (select count(*) from public.transaksi_rekon where id <= 7792) <> 7765
     or exists (select 1 from public.transaksi_rekon where id > 7792 and coalesce(referensi, '') not like 'DH-%')
     or not exists (select 1 from public.transaksi_rekon where modul = 'DUMMY_MATCH_CTO_H1') then
    raise exception 'Isi transaksi_rekon bukan data contoh. Tidak ada yang diubah.';
  end if;
end $$;

with hari as (
  select d::date as tanggal, (d::date - date '2026-12-04') as ke, date '2026-11-25' + (d::date - date '2026-12-04') % 9 as asal
  from generate_series(date '2026-12-04', (now() at time zone 'Asia/Jakarta')::date, interval '1 day') d
  where not exists (select 1 from public.transaksi_rekon t where t.referensi like 'DH-' || to_char(d, 'YYMMDD') || '-%')
), sumber as (
  select h.tanggal as tgl_baru, h.ke, t.*,
    (select max(id) from public.transaksi_rekon) + row_number() over (order by h.tanggal, t.id) as id_baru
  from hari h join public.transaksi_rekon t on t.tanggal = h.asal and t.id <= 7792
  -- baris Matched hanya ikut kalau pasangannya di tanggal yang sama
  where t.status = 'Unmatched' or exists (select 1 from public.transaksi_rekon p where p.id = t.pasangan_id and p.tanggal = t.tanggal)
)
insert into public.transaksi_rekon (id, server, sisi, tanggal, modul, unit_kerja, objective_id, nominal, referensi, status, alasan, pasangan_id,
  metode_match, status_trx, cur, branch, intact, no_gl, gl_name, sic, kategori_fitur) overriding system value
select s.id_baru, s.server, s.sisi, s.tgl_baru, s.modul, s.unit_kerja, s.objective_id,
  s.nominal + (s.ke + 1) * 137000, -- ditambah sama rata, jadi pasangan tetap sama dan selisih tetap selisih
  'DH-' || to_char(s.tgl_baru, 'YYMMDD') || '-' || coalesce(s.referensi, s.id::text),
  s.status, s.alasan, p.id_baru, case when s.status = 'Matched' then 'SISTEM' end,
  case when s.status = 'Unmatched' and s.alasan = 'Nominal berbeda' then 'CLOSED' else s.status_trx end,
  s.cur, s.branch, s.intact, s.no_gl, s.gl_name, s.sic, s.kategori_fitur
from sumber s left join sumber p on p.id = s.pasangan_id and p.tgl_baru = s.tgl_baru;

select setval(pg_get_serial_sequence('public.transaksi_rekon', 'id'), (select max(id) from public.transaksi_rekon));
commit;

-- Hasil: jumlah baris per tanggal
select tanggal, count(*) as baris, count(*) filter (where status = 'Unmatched') as unmatched
from public.transaksi_rekon where tanggal >= date '2026-12-01' group by tanggal order by tanggal;
