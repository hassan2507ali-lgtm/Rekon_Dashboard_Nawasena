// Uji mesin match MK dengan kasus benar & kasus jebakan. Jalankan: npm run uji
import { uraiMK, bandingMK, cariUsulanMK, statusGL, kodeKeras } from '../src/match.js'

let gagal = 0
const cek = (nama, kondisi, info = '') => { console.log((kondisi ? '  ok   ' : '  GAGAL ') + nama + (info ? '  -> ' + info : '')); if (!kondisi) gagal++ }

console.log('1. Urai MK (contoh dari definisi)')
const c1 = uraiMK('GNC ECO_PNPL_TRAPALYJAEBG_1230')
cek('GNC ECO_PNPL_TRAPALYJAEBG_1230', c1.grup === 'GNC ECO' && c1.produk.join() === 'PNPL' && c1.kode.join() === '1230' && c1.teks.join() === 'TRAPALYJAEBG', JSON.stringify(c1))
const c2 = uraiMK('GNC ECO BATCH 2_PNPL_TRAPPNPPHEBG_9910000003609')
cek('GNC ECO BATCH 2 dibaca sebagai grup sendiri', c2.grup === 'GNC ECO BATCH 2' && c2.gl.join() === '9910000003609', JSON.stringify(c2))
const c3 = uraiMK('FEE BILLER PLN PREPAID_FEE BILLER PLN PREPAID_POSTPAID')
cek('FEE BILLER PLN PREPAID_...', c3.produk.join() === 'FEE BILLER' && c3.teks.join(' ') === 'PLN PREPAID PLN PREPAID POSTPAID', JSON.stringify(c3))
const c4 = uraiMK('GL_ALL_SUSPEND_19511501_CABANG_99102_EUR')
cek('GL_ALL_SUSPEND_19511501_CABANG_99102_EUR', c4.gl.join() === '19511501' && c4.cabang.join() === '99102' && c4.uang.join() === 'EUR' && c4.produk.join() === 'SUSPEND', JSON.stringify(c4))

console.log('2. Harus PASTI (hanya beda cara tulis)')
const pasti = [
  ['GL_ALL_SUSPEND_19511501_CABANG_99102_EUR', 'gl all suspend 19511501 cabang 99102 eur'],
  ['GNC ECO_PNPL_TRAPALYJAEBG_1230', 'GNC_ECO_PNPL_TRAPALYJAEBG_1230'],
  ['FEE BILLER_FEE TARTUN ATMB H1', 'FEE BILLER_FEE TARIK TUNAI ATMB H1'],
  ['GL_ALL_SUSPEND_WHO_19511601_99102_EUR', 'GL_ALL_SUSPEND_WHO_99102_19511601_EUR'],
  ['GNC PPE_QRIS_SETTLE_TRANSK', 'GNC PPE_QRIS_SETTLE_TRX'],
]
for (const [a, b] of pasti) { const r = bandingMK(a, b); cek(`${a}  vs  ${b}`, r.tingkat === 'Pasti', r.tolak || r.tingkat) }

console.log('3. Harus DITOLAK (beda kode / grup / produk / jenis)')
const tolak = [
  ['GL_ALL_SUSPEND_19511501_CABANG_99102_EUR', 'GL_ALL_SUSPEND_19511501_CABANG_99106_EUR'], // cabang
  ['GL_ALL_SUSPEND_19511501_CABANG_99102_EUR', 'GL_ALL_SUSPEND_19511501_CABANG_99102_USD'], // uang
  ['GL_ALL_SUSPEND_19511501_CABANG_99102_EUR', 'GL_ALL_SUSPEND_19511601_CABANG_99102_EUR'], // GL
  ['GNC ECO_PNPL_TRAPALYJAEBG_1230', 'GNC ECO BATCH 2_PNPL_TRAPALYJAEBG_1230'], // grup
  ['GNC ECO_PNPL_TRAPALYJAEBG_1230', 'GNC PPE_PNPL_TRAPALYJAEBG_1230'], // grup
  ['GNC ECO_PNPL_TRAPALYJAEBG_1230', 'GNC ECO_QRIS_TRAPALYJAEBG_1230'], // produk
  ['GNC ECO_PNPL_TRAPALYJAEBG_1230', 'GNC ECO_PNPL_TRAPALYJAEBG_1231'], // kode
  ['FEE TARTUN ATMB H1', 'FEE TARTUN ATMB H2'], // H1/H2
  ['GNC YMHD_XL_DATA_SALDO', 'GNC YMHD_XL_DATA_TRX'], // jenis rekon
  ['AXIS DATA_AXIS DATA OBJ', 'AXIS DATA_AXIS DATA'], // OBJ vs tanpa jenis
  ['GNC ECO_VISA_SETTLEMENT', 'GNC ECO_VISA_REFUND'], // teks jauh
]
for (const [a, b] of tolak) { const r = bandingMK(a, b); cek(`${a}  vs  ${b}`, !!r.tolak, r.tolak || r.tingkat) }

console.log('4. PERLU DICEK (kemungkinan salah ketik, bukan pasti)')
const r4 = bandingMK('GNC ECO_PNPL_TRAPALYJAEBG_1230', 'GNC ECO_PNPL_TRAPALYJAEGB_1230')
cek('salah ketik TRAPALYJAEBG/TRAPALYJAEGB', r4.tingkat === 'Perlu dicek', r4.tolak || r4.tingkat)

console.log('5. Kode keras sama dengan versi database')
cek('urutan & mata uang', kodeKeras('GL_ALL_SUSPEND_19511501_CABANG_99102_EUR') === '19511501|99102|EUR', kodeKeras('GL_ALL_SUSPEND_19511501_CABANG_99102_EUR'))
cek('TRANSK = TRX', kodeKeras('X_TRANSK') === kodeKeras('X TRX'))

console.log('6. Pencarian pasangan pada data')
let id = 1
const T = (o) => ({ id: id++, status: 'Unmatched', server: 'ECO H1', tanggal: '2026-12-01', nominal: 1000000, referensi: null, ...o })
const rows = [
  T({ sisi: 'INTERNAL', unit_kerja: 'GL_ALL_SUSPEND', modul: '19511501_CABANG_99102_EUR' }),
  T({ sisi: 'EKSTERNAL', unit_kerja: 'GL_ALL_SUSPEND_19511501', modul: 'cabang 99102 eur', }), // pasti
  T({ sisi: 'INTERNAL', unit_kerja: 'GNC ECO', modul: 'PNPL_TRAPALYJAEBG_1230', nominal: 500000 }),
  T({ sisi: 'EKSTERNAL', unit_kerja: 'GNC ECO', modul: 'PNPL_TRAPALYJAEBG_1230', nominal: 500001 }), // selisih nominal -> unit lain
  T({ sisi: 'INTERNAL', unit_kerja: 'GL_ALL_SUSPEND', modul: '19511501_CABANG_99102_EUR', nominal: 750000 }),
  T({ sisi: 'EKSTERNAL', unit_kerja: 'GL_ALL_SUSPEND', modul: '19511501_CABANG_99106_EUR', nominal: 750000 }), // jebakan cabang
  T({ sisi: 'INTERNAL', unit_kerja: 'GNC PPE', modul: 'QRIS_SETTLE', nominal: 300000, server: 'CTO H1' }),
  T({ sisi: 'EKSTERNAL', unit_kerja: 'GNC PPE', modul: 'qris settle', nominal: 300000, server: 'ECO H1' }), // jebakan beda server
  T({ sisi: 'INTERNAL', unit_kerja: 'GNC YMHD', modul: 'XL_DATA', nominal: 200000, server: 'CTO H0' }),
  T({ sisi: 'EKSTERNAL', unit_kerja: 'GNC YMHD', modul: 'xl data', nominal: 200000, server: 'CTO H0' }), // jebakan server di luar 3 server
  T({ sisi: 'INTERNAL', unit_kerja: 'GNC ECO', modul: 'VISA_FEE', nominal: 99000 }),
  T({ sisi: 'INTERNAL', unit_kerja: 'GNC ECO', modul: 'VISA_FEE', nominal: 99000 }),
  T({ sisi: 'EKSTERNAL', unit_kerja: 'GNC ECO', modul: 'visa fee', nominal: 99000 }), // 2 internal 1 eksternal -> ambigu
  T({ sisi: 'INTERNAL', unit_kerja: 'GNC ECO', modul: 'QRIS_MDR', nominal: 45000, tanggal: '2026-12-01', status_trx: 'OPEN' }),
  T({ sisi: 'EKSTERNAL', unit_kerja: 'GNC ECO', modul: 'QRIS MDR', nominal: 45000, tanggal: '2026-12-02', status_trx: 'OPEN' }), // beda tanggal
]
const h = cariUsulanMK(rows, { toleransiHari: 0 })
cek('1 usulan pasti (#1-#2)', h.unik.length === 1 && h.unik[0].id === '1:2' && h.unik[0].tingkat === 'Pasti', h.unik.map((x) => x.id + ' ' + x.tingkat).join(', '))
cek('selisih nominal hanya ditandai (#3-#4), tidak diusulkan', h.selisihNominal.length === 1 && h.selisihNominal[0].id === '3:4')
cek('cabang beda ditolak (#5-#6)', !h.unik.some((x) => x.id === '5:6') && h.ditolak.some((x) => x.id === '5:6'), h.ditolak.map((x) => x.id + ' ' + x.alasan).join(' | '))
cek('beda server tidak dipasangkan (#7-#8)', ![...h.unik, ...h.ambigu.flatMap((g) => g.edges)].some((x) => x.id === '7:8'))
cek('server di luar 3 server diabaikan (#9-#10)', ![...h.unik, ...h.ambigu.flatMap((g) => g.edges)].some((x) => x.id === '9:10'))
cek('2 calon -> pilih manual, bukan otomatis', h.ambigu.length === 1 && h.ambigu[0].edges.length === 2)
cek('beda tanggal tidak diusulkan tanpa toleransi', ![...h.unik].some((x) => x.id === '14:15'))
const h2 = cariUsulanMK(rows, { toleransiHari: Infinity })
const t15 = h2.unik.find((x) => x.id === '14:15')
cek('dengan toleransi transaksi OPEN -> Perlu dicek', t15 && t15.tingkat === 'Perlu dicek')
const mkReg = new Map([['ECO H1', new Set([uraiMK('GNC ECO_VISA FEE').kunci])]])
cek('MK terdaftar lain tetap boleh kalau kuncinya sama', cariUsulanMK(rows, { mkTerdaftar: mkReg }).ambigu.length === 1)

console.log('6b. MK sama, pemisahan BISNIS UNIT / OBJECTIVE NAME beda')
const rowsB = [
  { id: 'b1', server: 'ECO H1', sisi: 'INTERNAL', status: 'Unmatched', unit_kerja: 'GL_ALL_SUSPEND', modul: '19511501_CABANG_99102_EUR', nominal: 750000, tanggal: '2026-12-01' },
  { id: 'b2', server: 'ECO H1', sisi: 'EKSTERNAL', status: 'Unmatched', unit_kerja: 'GL_ALL_SUSPEND_19511501', modul: 'CABANG_99102_EUR', nominal: 750000, tanggal: '2026-12-01' },
  { id: 'b3', server: 'CTO H1', sisi: 'INTERNAL', status: 'Unmatched', unit_kerja: 'GNC ECO', modul: 'PNPL_TRAPALYJAEBG_1230', nominal: 1200, tanggal: '2026-12-01' },
  { id: 'b4', server: 'CTO H1', sisi: 'EKSTERNAL', status: 'Unmatched', unit_kerja: 'GNC ECO', modul: 'PNPL_TRAPALYJAEBG_1230', nominal: 1200, tanggal: '2026-12-01' },
  { id: 'b5', server: 'ECO H0', sisi: 'INTERNAL', status: 'Unmatched', unit_kerja: 'GL_ALL_SUSPEND', modul: '19511501_CABANG_99102_EUR', nominal: 500, tanggal: '2026-12-01' },
  { id: 'b6', server: 'ECO H0', sisi: 'EKSTERNAL', status: 'Unmatched', unit_kerja: 'GL_ALL_SUSPEND_19511501', modul: 'CABANG_99102_EUR', nominal: 501, tanggal: '2026-12-01' },
]
const hb = cariUsulanMK(rowsB)
const eb = hb.unik.find((x) => x.id === 'b1:b2')
cek('batas BISNIS UNIT bergeser tapi MK sama -> Pasti', eb && eb.tingkat === 'Pasti' && eb.koreksi.length === 2, JSON.stringify(eb && eb.alasan))
const ec = hb.unik.find((x) => x.id === 'b3:b4')
cek('MK sama persis (unit & objective sama) -> Pasti', ec && ec.tingkat === 'Pasti' && ec.koreksi.length === 0)
cek('MK sama tapi nominal beda -> tetap hanya selisih nominal', !hb.unik.some((x) => x.id === 'b5:b6') && hb.selisihNominal.some((x) => x.id === 'b5:b6'))

console.log('6c. Toleransi tanggal hanya untuk transaksi OPEN (rekon bulk)')
const B = (id, sisi, tanggal, status_trx) => ({ id, server: 'ECO H1', sisi, status: 'Unmatched', unit_kerja: 'GNC ECO', modul: sisi === 'INTERNAL' ? 'XL_DATA_TRX' : 'XL DATA TRX', nominal: 8800, tanggal, status_trx })
const toc = (a, b) => cariUsulanMK([a, b], { toleransiHari: Infinity })
let r6 = toc(B('k1', 'INTERNAL', '2026-12-01', 'OPEN'), B('k2', 'EKSTERNAL', '2026-12-02', 'CLOSED'))
cek('internal lebih awal OPEN, eksternal CLOSED -> Perlu dicek', r6.unik.length === 1 && r6.unik[0].tingkat === 'Perlu dicek')
r6 = toc(B('k1', 'INTERNAL', '2026-12-09', 'OPEN'), B('k2', 'EKSTERNAL', '2026-11-20', 'OPEN'))
cek('eksternal lebih awal OPEN, beda 19 hari -> tetap diusulkan (tanpa batas)', r6.unik.length === 1 && r6.unik[0].tingkat === 'Perlu dicek')
r6 = toc(B('k1', 'INTERNAL', '2026-12-01', 'CLOSED'), B('k2', 'EKSTERNAL', '2026-12-02', 'OPEN'))
cek('yang lebih awal sudah CLOSED -> ditolak', r6.unik.length === 0 && r6.ditolak.length === 1, r6.ditolak[0]?.alasan)
r6 = toc(B('k1', 'INTERNAL', '2026-12-01', null), B('k2', 'EKSTERNAL', '2026-12-02', 'OPEN'))
cek('status yang lebih awal kosong -> ditolak', r6.unik.length === 0)
r6 = toc(B('k1', 'INTERNAL', '2026-12-01', 'OPEN'), B('k2', 'EKSTERNAL', '2026-12-02', null))
cek('status pasangan kosong -> ditolak', r6.unik.length === 0)
r6 = cariUsulanMK([B('k1', 'INTERNAL', '2026-12-01', 'OPEN'), B('k2', 'EKSTERNAL', '2026-12-05', 'OPEN')], { toleransiHari: 0 })
cek('toleransi tidak dipilih -> beda tanggal tidak diusulkan', r6.unik.length === 0)
r6 = toc(B('k1', 'INTERNAL', '2026-12-01', 'CLOSED'), B('k2', 'EKSTERNAL', '2026-12-01', 'CLOSED'))
cek('tanggal sama tidak terpengaruh status OPEN/CLOSED', r6.unik.length === 1 && r6.unik[0].tingkat === 'Pasti')

console.log('7. Status GL')
const gl = statusGL([
  { server: 'ECO H1', unit_kerja: 'GL_ALL_SUSPEND', modul: '19511501_CABANG_99102_EUR', status: 'Matched', nominal: 1, tanggal: '2026-12-01' },
  { server: 'ECO H1', unit_kerja: 'GL_ALL_SUSPEND', modul: '19511501_CABANG_99106_IDR', status: 'Unmatched', nominal: 5, tanggal: '2026-12-01' },
  { server: 'ECO H1', unit_kerja: 'GL_ALL_SUSPEND', modul: '19511601_CABANG_99102_EUR', status: 'Matched', nominal: 1, tanggal: '2026-12-01' },
])
const g1 = gl.find((g) => g.gl === '19511501'), g2 = gl.find((g) => g.gl === '19511601')
cek('GL 19511501 Tidak Match karena 1 dari 2 MK tidak match', g1.status === 'Tidak Match' && g1.mk.length === 2 && g1.mkTidak === 1)
cek('GL 19511601 Match (semua MK match)', g2.status === 'Match')

console.log(gagal ? `\n${gagal} UJI GAGAL` : '\nSemua uji lulus.')
process.exit(gagal ? 1 : 0)
