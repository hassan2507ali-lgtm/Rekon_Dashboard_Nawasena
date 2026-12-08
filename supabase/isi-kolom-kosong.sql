-- Mengisi cur, branch, intact, no_gl, gl_name, sic, kategori_fitur yang masih NULL pada DATA CONTOH.
-- Nilainya karangan. Yang sudah terisi tidak ditimpa, jadi aman diulang. JANGAN dipakai untuk data asli.
do $$ begin
  if (select count(*) from public.transaksi_rekon where id <= 7792) <> 7765 or exists (select 1 from public.transaksi_rekon where id > 7792)
     or not exists (select 1 from public.transaksi_rekon where modul = 'DUMMY_MATCH_CTO_H1') then
    raise exception 'Isi transaksi_rekon bukan data contoh. Tidak ada yang diubah.';
  end if;
end $$;

with aturan(urut, pola, no_gl, gl_name, sic, fitur) as (values
  (1,  'KAS.IN.TRANSIT|CDM|EMAS',    '11011106', 'KAS IN TRANSIT-ATM',                      'CRS',  'Kas CIT ATM'),
  (2,  'GIRO',                       '12011101', 'GIRO PADA BANK LAIN',                     'DPRS', 'Settlement Jaringan internasional'),
  (3,  '19511608',                   '19511608', 'ALL AKUN SUSP APLIKASI BUKU BESAR',       'CFP',  'Suspend Buku Besar'),
  (4,  'RTGS',                       '19511609', 'ALL AKUN SUSPEND APLIKASI RTGS',          'WRS',  'Suspend RTGS'),
  (5,  '19511674',                   '19511674', 'ALL AKUN SUSPEND BPJS-INDIVIDU',          'WRS',  'Bill Payment BPJS'),
  (6,  'BPJS',                       '19511671', 'ALL REKENING SUSPEND TRANSAKSI BPJS',     'WRS',  'Bill Payment BPJS'),
  (7,  'SUSPEND',                    '19511601', 'ALL AKUN SUSPEND APLIKASI DEPOSIT',       'DPRS', 'Suspend Deposit'),
  (8,  'QRIS',                       '19511681', 'SETTLEMENT QRIS',                         'TR',   'QRIS'),
  (9,  'VISA',                       '19511682', 'TAGIHAN JARINGAN VISA',                   'DTRS', 'Jaringan Internasional'),
  (10, 'TELKOMSEL|AXIS|XL',          '19511683', 'TITIPAN BILL PAYMENT TELCO',              'TR',   'Bill Payment Telco'),
  (11, 'BILLER|BILL.PAYMENT|PLN',    '19511684', 'TITIPAN BILL PAYMENT',                    'TR',   'Bill Payment'),
  (12, 'BULLION',                    '19511685', 'SUSPEND TRANSAKSI EMAS',                  'CRS',  'Bullion'),
  (13, 'FEE|TARTUN|TRF|ATM|EDC|LINK|PRIMA', '19511686', 'SETTLEMENT JARINGAN LOKAL',        'DTRS', 'Jaringan Lokal'),
  (14, 'CC|CREDIT|CARD|PAYLATER|PNPL', '19511687', 'SUSPEND KARTU KREDIT DAN PAYLATER',     'CRS',  'Kartu Kredit'),
  (15, '',                           '19511690', 'GL TAGIHAN PIHAK KETIGA',                 'DPRS', 'GL Tagihan Pihak Ketiga')
), isi as (
  select t.id, a.no_gl, a.gl_name, a.sic, a.fitur, upper(t.mk) as mk,
    substring(' ' || upper(t.mk) || ' ' from '[^A-Z0-9]([0-9]{8,})[^A-Z0-9]') as gl_mk,
    -- angka acak yang tetap: sama untuk sisi internal dan eksternal supaya selisihnya tidak pecah
    (hashtext(t.server || substring(upper(t.mk) from '[A-Z0-9]+')) & 2147483647) as acak
  from public.transaksi_rekon t
  cross join lateral (select * from aturan where upper(t.mk) ~ pola order by urut limit 1) a
)
update public.transaksi_rekon t set
  cur = coalesce(t.cur, substring(' ' || i.mk || ' ' from '[^A-Z0-9](IDR|USD|EUR|SGD|MYR|THB|CNY|GBP|JPY|CAD|NZD|AUD|HKD|CHF|SAR|KRW)[^A-Z0-9]'), 'IDR'),
  branch = coalesce(t.branch, substring(' ' || i.mk || ' ' from '[^A-Z0-9](99[0-9]{3})[^A-Z0-9]'), (99101 + i.acak % 7)::text),
  -- MK yang punya nomor GL: intact 0, seperti contoh. Sisanya nomor rekening karangan.
  intact = coalesce(t.intact, case when i.gl_mk is not null then '0' else (300910000 + i.acak % 9000)::text end),
  no_gl = coalesce(t.no_gl, i.gl_mk, i.no_gl),
  gl_name = coalesce(t.gl_name, i.gl_name),
  sic = coalesce(t.sic, i.sic),
  kategori_fitur = coalesce(t.kategori_fitur, i.fitur)
from isi i where i.id = t.id;
