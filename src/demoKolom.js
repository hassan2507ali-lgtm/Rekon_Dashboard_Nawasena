// Isi kolom cur, branch, intact, gl_name, sic, kategori_fitur untuk DATA CONTOH (semuanya karangan).
// Rumusnya sengaja sederhana supaya hasilnya sama di mode demo (JavaScript) dan di Supabase
// (supabase/data-contoh-kolom.sql, dibuat oleh scripts/buat-data-contoh.mjs dari aturan yang sama).
import { mkDari, MATA_UANG } from './match.js'

// [pola di MK, gl_name, sic, kategori_fitur], yang pertama cocok dipakai
export const ATURAN = [
  ['BPJS', 'SUSPEND TRANSAKSI BPJS', 'WRS', 'Bill Payment BPJS'],
  ['RTGS', 'SUSPEND APLIKASI RTGS', 'WRS', 'Suspend RTGS'],
  ['19511608', 'SUSPEND APLIKASI BUKU BESAR', 'CFP', 'Suspend Buku Besar'],
  ['SUSPEND', 'SUSPEND APLIKASI DEPOSIT', 'DPRS', 'Suspend Deposit'],
  ['GIRO', 'GIRO PADA BANK LAIN', 'DPRS', 'Settlement Jaringan Internasional'],
  ['VISA', 'TAGIHAN JARINGAN VISA', 'DTRS', 'Jaringan Internasional'],
  ['QRIS', 'SETTLEMENT QRIS', 'TR', 'QRIS'],
  ['FEE|TARTUN|TRF|ATM|EDC|LINK|PRIMA', 'SETTLEMENT JARINGAN LOKAL', 'DTRS', 'Jaringan Lokal'],
  ['TELKOMSEL|AXIS|XL', 'TITIPAN BILL PAYMENT TELCO', 'TR', 'Bill Payment Telco'],
  ['CC|CREDIT|CARD', 'SUSPEND KARTU KREDIT', 'CRS', 'Kartu Kredit'],
  ['BULLION', 'SUSPEND TRANSAKSI EMAS', 'CRS', 'Bullion'],
]
export const LAINNYA = ['GL TAGIHAN PIHAK KETIGA', 'DPRS', 'GL Tagihan Pihak Ketiga']
export const POLA_UANG = '(?:^|[^A-Z0-9])(' + MATA_UANG.join('|') + ')(?:[^A-Z0-9]|$)'
export const POLA_CABANG = '(?:^|[^0-9])(99[0-9]{3})(?:[^0-9]|$)'
export const POLA_GL = '(?:^|[^A-Z0-9])[0-9]{8,}(?:[^A-Z0-9]|$)'
export const AWAL_INTACT = { 'ECO H1': 300910000, 'CTO H1': 300920000, 'ECO H0': 300930000 }

export function isiKolomContoh(trx) {
  for (const t of trx) {
    const mk = mkDari(t).toUpperCase()
    const hari = Math.round(Date.parse(t.tanggal + 'T00:00:00Z') / 86400000)
    const a = ATURAN.find(([p]) => new RegExp(p).test(mk))
    ;[t.gl_name, t.sic, t.kategori_fitur] = a ? a.slice(1) : LAINNYA
    t.cur = mk.match(new RegExp(POLA_UANG))?.[1] || 'IDR'
    t.branch = mk.match(new RegExp(POLA_CABANG))?.[1] || String(99101 + (hari % 7))
    // MK yang punya nomor GL tidak punya nomor rekening internal (kosong)
    t.intact = new RegExp(POLA_GL).test(mk) ? null : String(AWAL_INTACT[t.server] + (hari % 28))
  }
  return trx
}
