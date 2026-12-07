// Data contoh (seed tetap, hasil selalu sama). Dipakai oleh mode demo di aplikasi
// dan oleh scripts/buat-data-contoh.mjs untuk membuat supabase/data-contoh.sql.
const tambahHari = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const selisihHari = (a, b) => Math.round((new Date(a + 'T00:00:00Z') - new Date(b + 'T00:00:00Z')) / 86400000)
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
// Variasi penulisan MK di sisi eksternal (kasus "MK tidak sesuai").
// Mengembalikan { unit_kerja, modul } baru. Sebagian besar hanya beda cara tulis
// (harus jadi "Pasti"), sebagian kecil salah ketik (harus jadi "Perlu dicek").
function varianMK(bu, on, r) {
  const ops = [
    () => ({ bu, on: on.includes('_') ? on.replace(/_/g, ' ') : on.replace(/ /g, '_') }),
    () => ({ bu: bu.toLowerCase(), on: on.toLowerCase() }),
    () => ({ bu: bu.includes(' ') ? bu.replace(/ /g, '_') : bu.replace(/_/g, ' '), on }),
    () => ({ bu, on: on.replace(/TARTUN/g, 'TARIK TUNAI').replace(/TRF/g, 'TRANSFER') }),
    () => { // tukar urutan dua kode berangka
      const t = on.split(/([_ ])/), ix = t.map((w, k) => (/\d/.test(w) ? k : -1)).filter((k) => k >= 0)
      if (ix.length < 2) return { bu, on }
      ;[t[ix[0]], t[ix[1]]] = [t[ix[1]], t[ix[0]]]
      return { bu, on: t.join('') }
    },
    () => { // salah ketik: tukar 2 huruf bersebelahan di kata yang tidak berangka
      const w = on.split(/[_ ]/).filter((x) => x.length >= 6 && /^[A-Z]+$/.test(x))
      if (!w.length) return { bu, on }
      const x = w[Math.floor(r() * w.length)], i = 2 + Math.floor(r() * (x.length - 4))
      return { bu, on: on.replace(x, x.slice(0, i) + x[i + 1] + x[i] + x.slice(i + 2)) }
    },
  ]
  const bobot = [0, 0, 1, 1, 2, 3, 4, 5, 0, 1] // salah ketik lebih jarang
  for (let k = 0; k < 6; k++) {
    const v = ops[bobot[Math.floor(r() * bobot.length)]]()
    if (v.bu + '_' + v.on !== bu + '_' + on) return v
  }
  return { bu, on: on.replace(/[_ ]/g, '-') }
}
export function buatDataDemo(demoModules) {
  const r = rng(20261204)
  const akhir = '2026-12-03', awal = '2026-11-01'
  const hari = selisihHari(akhir, awal) + 1
  const modul = demoModules.map(([server, m, nama, status, sr, stx, date], k) => ({
    server, modul: m, nama, aktif: status === 'Aktif', statusRekon: sr, statusTransaksi: stx,
    terakhirJalan: date, objectiveId: 'OBJ' + String(10001 + k),
  }))
  const trx = []
  let id = 1
  const ref = () => 'RF' + String(Math.floor(r() * 1e9)).padStart(9, '0')
  const nominal = (m) => /USD|SGD|EUR|CNY|JPY|GBP|CAD|NZD|THB|MYR/.test(m) ? Math.round(r() * 9000000 + 50000) + Math.round(r() * 99) / 100 : Math.round((r() * 49 + 0.05) * 1000) * 1000
  for (const md of modul) {
    if (md.statusTransaksi === 'Sudah Tidak Ada Transaksi' && !md.aktif) continue
    const vol = !md.aktif ? 0.3 : md.statusTransaksi === 'Sudah Tidak Ada Transaksi' ? 0 : 0.5 + r() * 2
    if (!vol) continue
    for (let h = 0; h < hari; h++) {
      const tanggal = tambahHari(awal, h)
      const n = Math.floor(r() * vol * 2)
      for (let k = 0; k < n; k++) {
        const base = { server: md.server, tanggal, unit_kerja: md.nama, nominal: nominal(md.modul), objective_id: md.objectiveId }
        const p = r()
        const umur = selisihHari(akhir, tanggal)
        const ri = ref()
        const I = { id: id++, ...base, sisi: 'INTERNAL', modul: md.modul, referensi: ri }
        if (p < 0.935 || (umur > 6 && p < 0.985)) {
          const E = { id: id++, ...base, sisi: 'EKSTERNAL', modul: md.modul, referensi: ri }
          I.status = E.status = 'Matched'; I.pasangan_id = E.id; E.pasangan_id = I.id; I.metode_match = E.metode_match = 'SISTEM'
          trx.push(I, E)
        } else if (p < 0.96) {
          I.status = 'Unmatched'; I.alasan = 'Data internal ada, tidak ditemukan di sumber eksternal'; trx.push(I)
        } else if (p < 0.985) { // kasus MK
          const v = varianMK(md.nama, md.modul, r)
          const E = { id: id++, ...base, sisi: 'EKSTERNAL', unit_kerja: v.bu, modul: v.on, objective_id: null, referensi: r() < 0.8 ? ri : null, status: 'Unmatched', alasan: 'MK tidak sesuai' }
          I.status = 'Unmatched'; I.alasan = 'MK tidak sesuai'; trx.push(I, E)
        } else if (p < 0.993) { // selisih nominal (tidak bisa di-match)
          const d = (r() < 0.5 ? -1 : 1) * Math.round(r() * 5 + 1) * 1000
          const E = { id: id++, ...base, sisi: 'EKSTERNAL', modul: md.modul, nominal: base.nominal + d, referensi: ri, status: 'Unmatched', alasan: 'Nominal berbeda' }
          I.status = 'Unmatched'; I.alasan = 'Nominal berbeda'; trx.push(I, E)
        } else {
          const E = { id: id++, ...base, sisi: 'EKSTERNAL', modul: md.modul, referensi: ri, status: 'Unmatched', alasan: 'Data eksternal ada, tidak ditemukan di internal' }
          trx.push(E)
        }
      }
    }
  }
  // Kasus ambigu: 2 transaksi internal nominal sama di hari yang sama, keduanya punya calon MK.
  const contoh = modul.filter((m) => m.aktif && m.server === 'ECO H1').slice(5, 8)
  for (const md of contoh) {
    const tanggal = tambahHari(akhir, -1)
    for (let k = 0; k < 2; k++) {
      trx.push({ id: id++, server: md.server, tanggal, unit_kerja: md.nama, nominal: 2500000, sisi: 'INTERNAL', modul: md.modul, objective_id: md.objectiveId, referensi: null, status: 'Unmatched', alasan: 'MK tidak sesuai' })
      trx.push({ id: id++, server: md.server, tanggal, unit_kerja: md.nama, nominal: 2500000, sisi: 'EKSTERNAL', modul: k ? md.modul.replace(/_/g, ' ') : md.modul.toLowerCase(), objective_id: null, referensi: null, status: 'Unmatched', alasan: 'MK tidak sesuai' })
    }
  }
  // Kasus jebakan: MK mirip & nominal sama, tetapi kode beda. Sistem WAJIB menolak.
  const jebakan = [
    ['ECO H1', 'GL_ALL_SUSPEND_19511501', 'CABANG_99102_EUR', 'CABANG_99106_EUR'], // cabang beda
    ['ECO H1', 'GL_ALL_SUSPEND', 'WHO_19511601_99102_SGD', 'WHO_19511601_99102_USD'], // mata uang beda
    ['ECO H1', 'FEE TARTUN ATMB', 'FEE TARTUN ATMB H1', 'FEE TARTUN ATMB H2'], // H1 vs H2
    ['ECO H1', 'GNC ECO', 'PNPL_TRAPALYJAEBG_1230', 'PNPL_TRAPALYJAEBG_1231'], // kode beda
    ['ECO H1', 'GNC YMHD', 'XL_DATA_9910000005501_SALDO', 'XL_DATA_9910000005501_TRX'], // jenis rekon beda
  ]
  jebakan.forEach(([server, bu, a, b], k) => {
    const md = modul.find((m) => m.server === server && m.nama === bu && m.modul === a)
    const tanggal = tambahHari(akhir, -k), nominal = 1750000 + k * 125000
    trx.push({ id: id++, server, tanggal, unit_kerja: bu, nominal, sisi: 'INTERNAL', modul: a, objective_id: md?.objectiveId || null, referensi: null, status: 'Unmatched', alasan: 'MK tidak sesuai' })
    trx.push({ id: id++, server, tanggal, unit_kerja: bu, nominal, sisi: 'EKSTERNAL', modul: b, objective_id: null, referensi: null, status: 'Unmatched', alasan: 'MK tidak sesuai' })
  })
  // Kasus MK per jenis kesalahan tulis, tersebar di 3 server, supaya semua jenis
  // usulan terlihat. Acuan benar = sisi internal.
  const JENIS_KASUS = [
    ['huruf', (bu, on) => ({ bu: bu.toLowerCase(), on: on.toLowerCase() })],
    ['pemisah', (bu, on) => ({ bu, on: on.includes('_') ? on.replace(/_/g, ' ') : on.replace(/ /g, '_') })],
    ['pemisah-bu', (bu, on) => ({ bu: bu.includes(' ') ? bu.replace(/ /g, '_') : bu.replace(/_/g, ' '), on })],
    ['urutan', (bu, on) => {
      const t = on.split(/([_ ])/), ix = t.map((w, k) => (/\d/.test(w) ? k : -1)).filter((k) => k >= 0)
      if (ix.length < 2) return null
      ;[t[ix[0]], t[ix[1]]] = [t[ix[1]], t[ix[0]]]
      return { bu, on: t.join('') }
    }],
    ['singkatan', (bu, on) => (/TARTUN|TRF/.test(on) ? { bu, on: on.replace(/TARTUN/g, 'TARIK TUNAI').replace(/TRF/g, 'TRANSFER') } : null)],
    // MK string sama persis, hanya batas BISNIS UNIT / OBJECTIVE NAME bergeser
    // contoh: GL_ALL_SUSPEND + 19511501_CABANG_99102_EUR  vs  GL_ALL_SUSPEND_19511501 + CABANG_99102_EUR
    ['geser-batas', (bu, on) => {
      const k = on.indexOf('_')
      if (k > 0 && k < on.length - 1) return { bu: bu + '_' + on.slice(0, k), on: on.slice(k + 1) }
      const j = bu.lastIndexOf('_')
      if (j > 0) return { bu: bu.slice(0, j), on: bu.slice(j + 1) + '_' + on }
      return null
    }],
    ['tanda-baca', (bu, on) => ({ bu, on: on.replace(/[_ ]/g, '-') })],
    ['salah-ketik', (bu, on) => {
      const w = on.split(/[_ ]/).filter((x) => x.length >= 6 && /^[A-Z]+$/.test(x))
      if (!w.length) return null
      const x = w[0], i = Math.floor(x.length / 2)
      return { bu, on: on.replace(x, x.slice(0, i) + x[i + 1] + x[i] + x.slice(i + 2)) }
    }],
  ]
  const aktif = modul.filter((m) => m.aktif).sort((a, b) => (a.server === 'ECO H1') - (b.server === 'ECO H1'))
  let nKasus = 0
  for (let k = 0; k < aktif.length && nKasus < 120; k++) {
    const md = aktif[k]
    for (let j = 0; j < JENIS_KASUS.length; j++) {
      if (md.server === 'ECO H1' && (k + j) % 4) continue // modul ECO H1 dapat 1-2 jenis kasus, server lain semua jenis
      const v = JENIS_KASUS[j][1](md.nama, md.modul)
      if (!v || (v.bu === md.nama && v.on === md.modul)) continue
      const tanggal = tambahHari(akhir, -((k + j) % 9)), nominal = Math.round((r() * 30 + 0.2) * 1000) * 1000
      const ri = ref(), geser = nKasus % 11 === 5 // sebagian beda tanggal 1 hari (muncul kalau toleransi dipilih)
      const sudahClosed = nKasus % 22 === 16 // jebakan: beda tanggal tapi transaksi yang lebih awal sudah CLOSED -> ditolak
      const jarak = nKasus % 33 === 27 ? 5 : 1 // rekon bulk: sebagian baru ketemu 5 hari kemudian
      trx.push({ id: id++, server: md.server, tanggal, unit_kerja: md.nama, nominal, sisi: 'INTERNAL', modul: md.modul, objective_id: md.objectiveId, referensi: ri, status: 'Unmatched', alasan: 'MK tidak sesuai', status_trx: sudahClosed ? 'CLOSED' : 'OPEN' })
      trx.push({ id: id++, server: md.server, tanggal: geser ? tambahHari(tanggal, jarak) : tanggal, unit_kerja: v.bu, nominal, sisi: 'EKSTERNAL', modul: v.on, objective_id: null, referensi: nKasus % 13 === 7 ? ref() : ri, status: 'Unmatched', alasan: 'MK tidak sesuai', status_trx: 'OPEN' })
      nKasus++
    }
  }
  // Jebakan tambahan: mirip tetapi kode beda, wajib ditolak.
  const jebakan2 = [
    ['ECO H1', 'GL_ALL_SUSPEND', '19511501_CABANG_99105_IDR', '19511601_CABANG_99105_IDR'], // GL beda
    ['ECO H1', 'GNC ECO', 'PNPL_TRAPALYJAEBG_1230', null, 'GNC ECO BATCH 2'], // grup beda
    ['CTO H1', 'GNC ECO', 'VISA_FEE_9910000006210_TRX', 'QRIS_FEE_9910000006210_TRX'], // produk beda
    ['ECO H0', 'GNC YMHD', 'QRIS_MDR_9910000007300_TRX', 'QRIS_MDR_9910000007300_SALDO'], // jenis rekon beda
    ['ECO H1', 'AXIS DATA', 'AXIS DATA OBJ', 'AXIS DATA'], // OBJ vs tanpa jenis
    ['ECO H1', 'GL_ALL_SUSPEND', 'WHO_19511601_99102_EUR', 'WHO_19511601_99102_GBP'], // mata uang
  ]
  jebakan2.forEach(([server, bu, a, b, buE], k) => {
    const md = modul.find((m) => m.server === server && m.nama === bu && m.modul === a)
    const tanggal = tambahHari(akhir, -(k + 1)), nominal = 3100000 + k * 215000
    trx.push({ id: id++, server, tanggal, unit_kerja: bu, nominal, sisi: 'INTERNAL', modul: a, objective_id: md?.objectiveId || null, referensi: null, status: 'Unmatched', alasan: 'MK tidak sesuai' })
    trx.push({ id: id++, server, tanggal, unit_kerja: buE || bu, nominal, sisi: 'EKSTERNAL', modul: b || a, objective_id: null, referensi: null, status: 'Unmatched', alasan: 'MK tidak sesuai' })
  })
  // status OPEN/CLOSED: yang sudah Matched selesai direkon (CLOSED), yang belum masih OPEN
  for (const t of trx) if (!t.status_trx) t.status_trx = t.status === 'Matched' ? 'CLOSED' : 'OPEN'
  const sumber = [...new Set(modul.map((m) => m.server))].map((s) => ({ server: s, ok: true, baris: modul.filter((m) => m.server === s).length }))
  return { modul, trx, alias: [], log: [], sumber }
}
