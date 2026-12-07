-- Mengisi kolom cur, branch, intact, gl_name, sic, kategori_fitur pada DATA CONTOH (isinya karangan).
-- Jalankan SETELAH setup.sql dan data-contoh-1..5.sql. Boleh diulang. JANGAN dipakai kalau tabel berisi data asli.
-- Dibuat otomatis oleh scripts/buat-data-contoh.mjs.
do $$ begin
  if (select count(*) from public.transaksi_rekon where id <= 7792) <> 7765 or exists (select 1 from public.transaksi_rekon where id > 7792)
     or not exists (select 1 from public.transaksi_rekon where modul = 'DUMMY_MATCH_CTO_H1') then
    raise exception 'Isi transaksi_rekon bukan data contoh. Tidak ada yang diubah.';
  end if;
end $$;
update public.transaksi_rekon set
  cur = coalesce(substring(upper(mk) from '(?:^|[^A-Z0-9])(IDR|USD|EUR|SGD|MYR|THB|CNY|GBP|JPY|CAD|NZD|AUD|HKD|CHF|SAR|KRW)(?:[^A-Z0-9]|$)'), 'IDR'),
  branch = coalesce(substring(upper(mk) from '(?:^|[^0-9])(99[0-9]{3})(?:[^0-9]|$)'), (99101 + (tanggal - date '1970-01-01') % 7)::text),
  intact = case when upper(mk) ~ '(?:^|[^A-Z0-9])[0-9]{8,}(?:[^A-Z0-9]|$)' then null else (case server when 'ECO H1' then 300910000 when 'CTO H1' then 300920000 when 'ECO H0' then 300930000 end + (tanggal - date '1970-01-01') % 28)::text end,
  gl_name = case when upper(mk) ~ 'BPJS' then 'SUSPEND TRANSAKSI BPJS' when upper(mk) ~ 'RTGS' then 'SUSPEND APLIKASI RTGS' when upper(mk) ~ '19511608' then 'SUSPEND APLIKASI BUKU BESAR' when upper(mk) ~ 'SUSPEND' then 'SUSPEND APLIKASI DEPOSIT' when upper(mk) ~ 'GIRO' then 'GIRO PADA BANK LAIN' when upper(mk) ~ 'VISA' then 'TAGIHAN JARINGAN VISA' when upper(mk) ~ 'QRIS' then 'SETTLEMENT QRIS' when upper(mk) ~ 'FEE|TARTUN|TRF|ATM|EDC|LINK|PRIMA' then 'SETTLEMENT JARINGAN LOKAL' when upper(mk) ~ 'TELKOMSEL|AXIS|XL' then 'TITIPAN BILL PAYMENT TELCO' when upper(mk) ~ 'CC|CREDIT|CARD' then 'SUSPEND KARTU KREDIT' when upper(mk) ~ 'BULLION' then 'SUSPEND TRANSAKSI EMAS' else 'GL TAGIHAN PIHAK KETIGA' end,
  sic = case when upper(mk) ~ 'BPJS' then 'WRS' when upper(mk) ~ 'RTGS' then 'WRS' when upper(mk) ~ '19511608' then 'CFP' when upper(mk) ~ 'SUSPEND' then 'DPRS' when upper(mk) ~ 'GIRO' then 'DPRS' when upper(mk) ~ 'VISA' then 'DTRS' when upper(mk) ~ 'QRIS' then 'TR' when upper(mk) ~ 'FEE|TARTUN|TRF|ATM|EDC|LINK|PRIMA' then 'DTRS' when upper(mk) ~ 'TELKOMSEL|AXIS|XL' then 'TR' when upper(mk) ~ 'CC|CREDIT|CARD' then 'CRS' when upper(mk) ~ 'BULLION' then 'CRS' else 'DPRS' end,
  kategori_fitur = case when upper(mk) ~ 'BPJS' then 'Bill Payment BPJS' when upper(mk) ~ 'RTGS' then 'Suspend RTGS' when upper(mk) ~ '19511608' then 'Suspend Buku Besar' when upper(mk) ~ 'SUSPEND' then 'Suspend Deposit' when upper(mk) ~ 'GIRO' then 'Settlement Jaringan Internasional' when upper(mk) ~ 'VISA' then 'Jaringan Internasional' when upper(mk) ~ 'QRIS' then 'QRIS' when upper(mk) ~ 'FEE|TARTUN|TRF|ATM|EDC|LINK|PRIMA' then 'Jaringan Lokal' when upper(mk) ~ 'TELKOMSEL|AXIS|XL' then 'Bill Payment Telco' when upper(mk) ~ 'CC|CREDIT|CARD' then 'Kartu Kredit' when upper(mk) ~ 'BULLION' then 'Bullion' else 'GL Tagihan Pihak Ketiga' end;
