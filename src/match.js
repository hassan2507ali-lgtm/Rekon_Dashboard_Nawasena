// =====================================================================
// MESIN AUTO-MATCH MK
// ---------------------------------------------------------------------
// MK (BISNIS UNIT, OBJECTIVE NAME) = nama proses rekon:
//     MK = BISNIS UNIT + "_" + OBJECTIVE NAME
//     contoh: "GNC ECO_PNPL_TRAPALYJAEBG_1230"
//             BISNIS UNIT "GNC ECO", OBJECTIVE NAME "PNPL_TRAPALYJAEBG_1230"
//
// Kasus yang dibantu: transaksi INTERNAL dan EKSTERNAL sebenarnya sama, tetapi
// tidak ter-match di IRS karena MK-nya ditulis berbeda (spasi/underscore,
// huruf besar-kecil, singkatan TARTUN/TRF, urutan kode, pemisahan BISNIS UNIT vs
// OBJECTIVE NAME). Sistem HANYA mengusulkan; tidak ada yang berubah sebelum
// user operator/admin mengonfirmasi. Nominal TIDAK PERNAH di-match.
//
// Komponen yang dibaca dari MK:
//   grup   : GNC ECO, GNC ECO BATCH 2, GNC PPE, GNC YMHD
//   produk : PNPL, FEE BILLER, SUSPEND, QRIS, VISA, XL
//   gl     : nomor GL/GNC (angka >= 8 digit, mis. 19511501, 9910000003609)
//   cabang : kode cabang 5 digit 99xxx (99101, 99102, 99106)
//   uang   : IDR, USD, EUR, SGD, ...
//   jenis  : jenis rekon TRX (TRANSK/TRX/TRANSAKSI), SALDO, OBJ
//   kode   : kode lain yang mengandung angka (1230, H1, H2, G2, 808, ...)
//   teks   : kata sisanya, urutan tetap
//
// SYARAT WAJIB (semua harus terpenuhi, kalau satu saja gagal -> tidak diusulkan):
//   1. Satu baris INTERNAL + satu baris EKSTERNAL, keduanya Unmatched.
//   2. Server sama dan termasuk 3 server rekon: ECO H1, CTO H1, ECO H0.
//   3. Nominal SAMA PERSIS (dibandingkan dalam sen).
//   4. Tanggal sama (toleransi +-1/+-2 hari hanya kalau user memilihnya).
//   5. Kode keras SAMA PERSIS: nomor GL/GNC, kode cabang, mata uang, jenis rekon,
//      dan semua kode berangka lain. Juga dicek ulang di database.
//   6. Grup bisnis dan produk SAMA.
//   7. MK eksternal bukan MK lain yang terdaftar di server itu.
//   8. Hanya 1 calon di kedua arah (1-ke-1). Kalau >1 calon -> pilih manual.
//
// TINGKAT USULAN
//   PASTI       : semua komponen identik, bedanya hanya cara tulis; atau pasangan
//                 nama yang pernah dikonfirmasi (alias); dan tanggal sama, tidak
//                 ada nomor referensi / Objective ID yang bertentangan.
//   PERLU DICEK : syarat wajib terpenuhi, tetapi ada satu hal yang harus dilihat
//                 manusia: teks sedikit beda (kemungkinan salah ketik, kemiripan
//                 >= 85%), tanggal beda (toleransi), atau referensi / Objective ID
//                 berbeda. Tidak bisa dipilih massal, harus dicentang satu-satu.
//
// PASANGAN DITOLAK -> tombol "Generate" (lihat saranDitolak). Hasilnya salah satu dari:
//   pasangan : salah satu transaksi sudah punya calon pasangan lain yang kodenya benar
//   koreksi  : ada bukti MK satu sisi salah -> MK-nya bisa dikoreksi lalu di-match
//   tolak    : tidak ada bukti / memang transaksi lain -> tetap ditolak
// =====================================================================

export const SERVER_REKON = ['ECO H1', 'CTO H1', 'ECO H0']
export const AMBANG_MIRIP = 0.85

const GRUP = ['GNC ECO BATCH 2', 'GNC ECO', 'GNC PPE', 'GNC YMHD'] // terpanjang dulu
const PRODUK = ['FEE BILLER', 'PNPL', 'SUSPEND', 'QRIS', 'VISA', 'XL']
export const MATA_UANG = ['IDR', 'USD', 'EUR', 'SGD', 'MYR', 'THB', 'CNY', 'GBP', 'JPY', 'CAD', 'NZD', 'AUD', 'HKD', 'CHF', 'SAR', 'KRW']
const UANG = new Set(MATA_UANG)
// Jenis rekon. Ejaan lain disamakan dulu.
const JENIS = { TRANSK: 'TRX', TRANSAKSI: 'TRX', TRX: 'TRX', SALDO: 'SALDO', OBJ: 'OBJ', OBJECTIVE: 'OBJ' }
// Singkatan pada teks yang dianggap sama.
const SINGKATAN = [[/\bTARTUN\b/g, 'TARIK TUNAI'], [/\bTRF\b/g, 'TRANSFER'], [/\bE MONEY\b/g, 'EMONEY']]

/** MK sebuah baris: BISNIS UNIT + "_" + OBJECTIVE NAME (atau kolom mk kalau sudah ada). */
export function mkDari(r) {
  if (r.mk) return r.mk
  const bu = String(r.unit_kerja ?? r.biz_unit ?? '').trim()
  const on = String(r.modul ?? r.objective_name ?? '').trim()
  return bu && on ? bu + '_' + on : (on || bu)
}

const cacheUang = new Map()
/** Mata uang sebuah baris: kolom cur, kalau kosong dibaca dari MK, kalau tidak ada dianggap IDR. */
export function uangDari(r) {
  const cur = String(r.cur || '').trim().toUpperCase()
  if (cur) return cur
  const mk = mkDari(r)
  if (!cacheUang.has(mk)) cacheUang.set(mk, uraiMK(mk).uang[0] || 'IDR')
  return cacheUang.get(mk)
}
/** Tambahkan nilai ke total per mata uang, mis. { IDR: 1000, USD: 5 }. Mata uang tidak pernah dicampur. */
export function tambahUang(total, cur, nilai) { total[cur] = (total[cur] || 0) + nilai; return total }

/** Huruf besar, semua pemisah jadi spasi, singkatan diseragamkan. */
export function normalNama(s) {
  let t = String(s || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim().replace(/\s+/g, ' ')
  for (const [re, ganti] of SINGKATAN) t = t.replace(re, ganti)
  return t
}

/** Urai MK menjadi komponen. */
export function uraiMK(mk) {
  let t = ' ' + normalNama(mk) + ' '
  let grup = ''
  for (const g of GRUP) if (t.includes(' ' + g + ' ')) { grup = g; t = t.replace(' ' + g + ' ', ' '); break }
  const produk = []
  for (const p of PRODUK) if (t.includes(' ' + p + ' ')) { produk.push(p); t = t.split(' ' + p + ' ').join(' ') }
  const gl = [], cabang = [], uang = [], jenis = [], kode = [], teks = []
  for (const w of t.trim().split(' ').filter(Boolean)) {
    if (/^\d+$/.test(w) && w.length >= 8) gl.push(w)
    else if (/^99\d{3}$/.test(w)) cabang.push(w)
    else if (/\d/.test(w)) kode.push(w)
    else if (UANG.has(w)) uang.push(w)
    else if (JENIS[w]) jenis.push(JENIS[w])
    else teks.push(w)
  }
  const s = (a) => [...a].sort()
  const k = { grup, produk: s(produk), gl: s(gl), cabang: s(cabang), uang: s(uang), jenis: s(jenis), kode: s(kode), teks }
  k.keras = kodeKeras(mk)
  k.kunci = [k.grup, k.produk.join('+'), k.keras, k.teks.join(' ')].join('#')
  return k
}

/**
 * Kode keras = semua kata berangka + mata uang + jenis rekon, diurutkan.
 * SAMA PERSIS dengan fungsi kode_mk() di supabase/setup.sql, supaya database
 * bisa menolak match yang kodenya beda walaupun ada yang mengakali browser.
 */
export function kodeKeras(mk) {
  const t = String(mk || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim().split(' ').filter(Boolean)
  const out = []
  for (const w of t) {
    if (/\d/.test(w) || UANG.has(w)) out.push(w)
    else if (JENIS[w]) out.push(JENIS[w])
  }
  return out.sort().join('|')
}

// Jarak edit (Damerau/OSA): tukar 2 huruf bersebelahan dihitung 1 kesalahan ketik.
function jarakEdit(a, b) {
  if (a === b) return 0
  const m = a.length, n = b.length
  if (!m) return n
  if (!n) return m
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)])
  for (let j = 1; j <= n; j++) d[0][j] = j
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  }
  return d[m][n]
}
const mirip = (a, b) => { const x = a.replace(/ /g, ''), y = b.replace(/ /g, ''); return x === y ? 1 : 1 - jarakEdit(x, y) / Math.max(x.length, y.length, 1) }

const daftar = (a) => (a.length ? a.join(', ') : 'tidak ada')
/**
 * Bandingkan dua MK. Hasil: { tolak: alasan } atau { tingkat, skor, alasan[] }.
 */
export function bandingMK(mkA, mkB, aliasSet) {
  const A = uraiMK(mkA), B = uraiMK(mkB)
  // kode keras: tidak ada pengecualian, alias pun tidak bisa melewati ini
  if (A.grup !== B.grup) return { tolak: `Grup bisnis beda: ${A.grup || 'tidak ada'} ≠ ${B.grup || 'tidak ada'}` }
  const cek = [['Nomor GL/GNC', 'gl'], ['Kode cabang', 'cabang'], ['Mata uang', 'uang'], ['Jenis rekon', 'jenis'], ['Kode angka lain', 'kode']]
  for (const [label, f] of cek) {
    if (A[f].join('|') !== B[f].join('|')) return { tolak: `${label} beda: ${daftar(A[f])} ≠ ${daftar(B[f])}` }
  }
  if (A.keras !== B.keras) return { tolak: 'Kode berangka berbeda' }
  if (A.produk.join('|') !== B.produk.join('|')) return { tolak: `Produk beda: ${daftar(A.produk)} ≠ ${daftar(B.produk)}` }
  const na = normalNama(mkA), nb = normalNama(mkB)
  const komp = ['Nomor GL/GNC, cabang, mata uang, jenis rekon sama']
  if (aliasSet && (aliasSet.has(na + '=>' + nb) || aliasSet.has(nb + '=>' + na))) {
    return { tingkat: 'Pasti', skor: 1, alias: true, alasan: ['Pasangan MK ini pernah dikonfirmasi (alias)', ...komp] }
  }
  if (A.kunci === B.kunci) {
    const alasan = []
    const ra = String(mkA).toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim(), rb = String(mkB).toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim()
    if (ra === rb) alasan.push('Hanya beda huruf besar-kecil / spasi / underscore')
    else if (na === nb) alasan.push('Hanya beda singkatan (TARTUN = TARIK TUNAI, TRF = TRANSFER)')
    else alasan.push('Komponen sama, hanya beda urutan/penulisan')
    return { tingkat: 'Pasti', skor: 1, alasan: [...alasan, ...komp] }
  }
  const s = mirip(A.teks.join(' '), B.teks.join(' '))
  if (s < AMBANG_MIRIP) return { tolak: `Teks MK terlalu beda (kemiripan ${(s * 100).toFixed(0)}%)` }
  return { tingkat: 'Perlu dicek', skor: s, alasan: [`Teks beda sedikit, kemungkinan salah ketik (mirip ${(s * 100).toFixed(0)}%)`, ...komp] }
}

// Toleransi tanggal hanya untuk transaksi OPEN. Rekon bisa bulk, jadi transaksi yang
// belum selesai (OPEN) terbawa ke batch berikutnya sampai ketemu pasangannya.
// Syarat pasangan beda tanggal: transaksi yang tanggalnya LEBIH AWAL masih OPEN,
// pasangannya (batch berikutnya) OPEN atau CLOSED. Status kosong -> tidak boleh.
// Berlaku untuk sisi internal maupun eksternal. Jarak hari tidak dibatasi.
const st = (r) => String(r?.status_trx || '').trim().toUpperCase()
export function cekToleransiOpen(i, e) {
  const [awal, akhir] = String(i.tanggal) <= String(e.tanggal) ? [i, e] : [e, i]
  const nm = (r) => `${r.sisi.toLowerCase()} ${r.tanggal}`
  if (st(awal) !== 'OPEN') return `Beda tanggal, tapi transaksi yang lebih awal (${nm(awal)}) ${st(awal) ? 'sudah ' + st(awal) : 'status OPEN/CLOSED-nya kosong'}, bukan OPEN`
  if (!['OPEN', 'CLOSED'].includes(st(akhir))) return `Beda tanggal, tapi status OPEN/CLOSED transaksi ${nm(akhir)} kosong`
  return null
}

const sen = (x) => Math.round(Number(x) * 100)
const hariAntara = (a, b) => Math.round(Math.abs(new Date(a) - new Date(b)) / 86400000)

/**
 * Cari usulan MK, daftar selisih nominal, dan calon yang ditolak.
 * @param rows  semua baris transaksi
 * @param opsi  { toleransiHari, aliasSet, mkTerdaftar: Map(server -> Set(kunci MK)) }
 * @returns { unik[], ambigu[], selisihNominal[], ditolak[] }
 */
export function cariUsulanMK(rows, opsi = {}) {
  const tol = opsi.toleransiHari ?? 0
  const aliasSet = opsi.aliasSet || new Set()
  const terdaftar = opsi.mkTerdaftar || new Map()
  const un = rows.filter((r) => r.status === 'Unmatched' && SERVER_REKON.includes(r.server))
  const intl = un.filter((r) => r.sisi === 'INTERNAL')
  const eks = un.filter((r) => r.sisi === 'EKSTERNAL')
  const urai = new Map()
  const U = (r) => { if (!urai.has(r.id)) urai.set(r.id, uraiMK(mkDari(r))); return urai.get(r.id) }

  const idx = new Map()
  for (const e of eks) {
    const k = e.server + '|' + sen(e.nominal)
    if (!idx.has(k)) idx.set(k, [])
    idx.get(k).push(e)
  }
  const edges = [], ditolak = []
  for (const i of intl) {
    const mi = mkDari(i)
    for (const e of idx.get(i.server + '|' + sen(i.nominal)) || []) {
      const selHari = hariAntara(i.tanggal, e.tanggal)
      if (selHari > tol) continue
      const me = mkDari(e)
      // MK = BISNIS UNIT + "_" + OBJECTIVE NAME. Kalau string MK-nya sama persis, MK-nya sama,
      // walaupun pemisahan BISNIS UNIT / OBJECTIVE NAME di kedua sisi berbeda.
      const sama = mi.trim() === me.trim()
      const b = sama
        ? { tingkat: 'Pasti', skor: 1, alasan: [String(i.unit_kerja || '').trim() === String(e.unit_kerja || '').trim()
          ? 'MK sama persis'
          : 'MK sama persis, hanya pemisahan BISNIS UNIT / OBJECTIVE NAME yang beda'] }
        : bandingMK(mi, me, aliasSet)
      if (b.tolak) {
        // simpan penolakan yang "nyaris" (teks mirip) supaya user bisa melihat sistem menolak apa
        if (mirip(U(i).teks.join(' '), U(e).teks.join(' ')) >= 0.7) ditolak.push({ id: i.id + ':' + e.id, internal: i, eksternal: e, alasan: b.tolak })
        continue
      }
      const reg = terdaftar.get(e.server)
      if (!b.alias && reg && reg.has(U(e).kunci) && U(e).kunci !== U(i).kunci) {
        ditolak.push({ id: i.id + ':' + e.id, internal: i, eksternal: e, alasan: 'MK eksternal adalah MK lain yang terdaftar di server ini' })
        continue
      }
      if (selHari > 0) {
        const t = cekToleransiOpen(i, e)
        if (t) { ditolak.push({ id: i.id + ':' + e.id, internal: i, eksternal: e, alasan: t }); continue }
      }
      let tingkat = b.tingkat
      const alasan = [...b.alasan, 'Nominal sama persis', 'Server sama']
      if (selHari === 0) alasan.push('Tanggal sama')
      else { alasan.push(`Beda tanggal ${selHari} hari`, `Transaksi ${i.tanggal < e.tanggal ? 'internal' : 'eksternal'} lebih awal dan masih OPEN (terbawa ke batch berikutnya)`); tingkat = 'Perlu dicek' }
      if (i.referensi && e.referensi) {
        if (i.referensi === e.referensi) alasan.push('Nomor referensi sama')
        else { alasan.push('Nomor referensi berbeda'); tingkat = 'Perlu dicek' }
      }
      if (i.objective_id && e.objective_id) {
        if (String(i.objective_id) === String(e.objective_id)) alasan.push('Objective ID sama')
        else { alasan.push('Objective ID berbeda'); tingkat = 'Perlu dicek' }
      }
      const skor = tingkat === 'Pasti' ? 1 : Math.min(b.skor, 0.99)
      edges.push({ id: i.id + ':' + e.id, internal: i, eksternal: e, mkInternal: mi, mkEksternal: me, skor, tingkat, alasan, alias: !!b.alias, koreksi: koreksiMK(i, e) })
    }
  }

  // 1-ke-1 vs ambigu
  const perI = new Map(), perE = new Map()
  for (const ed of edges) {
    if (!perI.has(ed.internal.id)) perI.set(ed.internal.id, [])
    perI.get(ed.internal.id).push(ed)
    if (!perE.has(ed.eksternal.id)) perE.set(ed.eksternal.id, [])
    perE.get(ed.eksternal.id).push(ed)
  }
  const unik = edges.filter((ed) => perI.get(ed.internal.id).length === 1 && perE.get(ed.eksternal.id).length === 1)
  const unikSet = new Set(unik)
  const ambigu = [], sudah = new Set()
  for (const ed of edges) {
    if (unikSet.has(ed) || sudah.has(ed.internal.id)) continue
    const qI = [ed.internal.id], iSet = new Set(), eSet = new Set(), komp = new Set()
    while (qI.length) {
      const iid = qI.pop()
      if (iSet.has(iid)) continue
      iSet.add(iid)
      for (const x of perI.get(iid)) {
        komp.add(x)
        if (!eSet.has(x.eksternal.id)) {
          eSet.add(x.eksternal.id)
          for (const y of perE.get(x.eksternal.id)) if (!iSet.has(y.internal.id)) qI.push(y.internal.id)
        }
      }
    }
    iSet.forEach((x) => sudah.add(x))
    ambigu.push({ id: 'G' + ed.internal.id, edges: [...komp].sort((a, b) => b.skor - a.skor) })
  }
  const urutT = { Pasti: 0, 'Perlu dicek': 1 }
  unik.sort((a, b) => urutT[a.tingkat] - urutT[b.tingkat] || String(a.internal.tanggal).localeCompare(String(b.internal.tanggal)))

  // Selisih nominal: MK sama / setara, server & tanggal sama, nominal beda.
  // TIDAK bisa di-match, hanya ditandai dan bisa diunduh.
  const dipakai = new Set(edges.flatMap((x) => [x.internal.id, x.eksternal.id]))
  const eksPerKey = new Map()
  for (const e of eks) {
    if (dipakai.has(e.id)) continue
    const k = e.server + '|' + e.tanggal + '|' + U(e).kunci
    if (!eksPerKey.has(k)) eksPerKey.set(k, [])
    eksPerKey.get(k).push(e)
  }
  const selisihNominal = [], ePakai = new Set()
  for (const i of intl) {
    if (dipakai.has(i.id)) continue
    let best = null
    for (const e of eksPerKey.get(i.server + '|' + i.tanggal + '|' + U(i).kunci) || []) {
      if (ePakai.has(e.id) || sen(e.nominal) === sen(i.nominal)) continue
      const d = Math.abs(sen(e.nominal) - sen(i.nominal))
      if (!best || d < best.d) best = { e, d }
    }
    if (best) {
      ePakai.add(best.e.id)
      selisihNominal.push({ id: i.id + ':' + best.e.id, internal: i, eksternal: best.e, mkInternal: mkDari(i), mkEksternal: mkDari(best.e), selisih: (sen(best.e.nominal) - sen(i.nominal)) / 100 })
    }
  }
  const reg = (r) => !!terdaftar.get(r.server)?.has(U(r).kunci)
  const saran = saranDitolak(ditolak, perI, perE, reg, U)
  return { unik, ambigu, selisihNominal, ditolak: ditolak.map((x) => ({ ...x, saran: saran.get(x.id) })) }
}

const adaIsi = (v) => String(v ?? '').trim() !== ''
/**
 * Hasil "Generate" untuk pasangan yang ditolak. MK hanya boleh dikoreksi kalau ada BUKTI:
 * nomor referensi sama, atau MK satu sisi terdaftar di server dan MK sisi lain tidak terdaftar.
 * Aturan yang sama dicek ulang di database (fungsi koreksi_match).
 * @returns Map(id -> { jenis: 'pasangan', edges } | { jenis: 'koreksi', acuan, benar, salah, beda[], bukti[] } | { jenis: 'tolak', alasan })
 */
function saranDitolak(ditolak, perI, perE, reg, U) {
  const out = new Map(), pakai = new Map()
  for (const x of ditolak) {
    const { internal: i, eksternal: e } = x
    const tolak = (alasan) => out.set(x.id, { jenis: 'tolak', alasan })
    const edges = [...new Set([...(perI.get(i.id) || []), ...(perE.get(e.id) || [])])]
    if (edges.length) { out.set(x.id, { jenis: 'pasangan', edges }); continue }
    const t = i.tanggal !== e.tanggal && cekToleransiOpen(i, e)
    if (t) { tolak(t); continue }
    const [ui, ue] = [U(i).uang.join(), U(e).uang.join()]
    if (uangDari(i) !== uangDari(e) || (ui && ue && ui !== ue)) { tolak(`Mata uangnya beda (${uangDari(i)} dan ${uangDari(e)}), jadi uangnya memang bukan uang yang sama walaupun angkanya sama.`); continue }
    if (i.objective_id && e.objective_id && String(i.objective_id) !== String(e.objective_id)) { tolak(`Objective ID-nya beda (${i.objective_id} dan ${e.objective_id}), jadi ini dua modul yang berbeda.`); continue }
    const refSama = adaIsi(i.referensi) && i.referensi === e.referensi
    if (!refSama && adaIsi(i.referensi) && adaIsi(e.referensi)) { tolak(`Nomor referensinya beda (${i.referensi} dan ${e.referensi}), jadi ini dua transaksi yang berbeda.`); continue }
    const [ri, re] = [reg(i), reg(e)]
    if (!refSama && ri && re) { tolak('Kedua MK sama-sama terdaftar sebagai modul sendiri, dan tidak ada nomor referensi yang sama. Tidak ada bukti salah satunya salah tulis.'); continue }
    if (!refSama && !ri && !re) { tolak('Kedua MK tidak terdaftar di server ini, dan tidak ada nomor referensi yang sama. Tidak diketahui mana yang benar.'); continue }
    const acuan = ri || !re ? 'INTERNAL' : 'EKSTERNAL'
    const [b, s] = acuan === 'INTERNAL' ? [i, e] : [e, i]
    const beda = [['Grup bisnis', 'grup'], ['Produk', 'produk'], ['Nomor GL/GNC', 'gl'], ['Kode cabang', 'cabang'], ['Mata uang', 'uang'], ['Jenis rekon', 'jenis'], ['Kode lain', 'kode'], ['Teks', 'teks']]
      .map(([label, f]) => ({ label, salah: [].concat(U(s)[f]).join(f === 'teks' ? ' ' : ', '), benar: [].concat(U(b)[f]).join(f === 'teks' ? ' ' : ', ') })).filter((r) => r.salah !== r.benar)
    const bukti = ['Server dan nominal sama persis', i.tanggal === e.tanggal ? 'Tanggal sama' : 'Tanggal beda, tetapi transaksi yang lebih awal masih OPEN']
    if (refSama) bukti.push(`Nomor referensi sama (${i.referensi})`)
    if (reg(b)) bukti.push(`MK ${acuan.toLowerCase()} terdaftar di ${b.server}${reg(s) ? '' : `, MK ${s.sisi.toLowerCase()} tidak terdaftar`}`)
    out.set(x.id, { jenis: 'koreksi', acuan, benar: mkDari(b), salah: mkDari(s), beda, bukti, refSama })
    for (const id of [i.id, e.id]) pakai.set(id, (pakai.get(id) || []).concat(x.id))
  }
  // koreksi harus 1-ke-1; kalau satu transaksi punya beberapa kemungkinan, hanya yang referensinya sama yang dipercaya
  const koreksi = ditolak.filter((x) => out.get(x.id).jenis === 'koreksi')
  const ganda = koreksi.filter((x) => [x.internal.id, x.eksternal.id].some((id) => {
    const a = pakai.get(id).map((k) => out.get(k)), kuat = a.filter((r) => r.refSama).length
    return a.length > 1 && !(out.get(x.id).refSama && kuat === 1)
  }))
  for (const x of ganda) out.set(x.id, { jenis: 'tolak', alasan: 'Transaksi ini punya lebih dari satu kemungkinan koreksi, jadi sistem tidak bisa memastikan mana yang benar.' })
  return out
}

/**
 * Status per GL/GNC. Aturan: GL dianggap TIDAK MATCH jika salah satu MK di
 * dalamnya Tidak Match (masih punya transaksi Unmatched).
 * @param items  item rekon (lihat itemRekon di lib.js)
 */
export function statusGL(items) {
  const perMK = new Map()
  for (const t of items) {
    const mk = mkDari(t)
    const k = t.server + '|' + mk
    if (!perMK.has(k)) perMK.set(k, { server: t.server, mk, total: 0, unmatched: 0, nominalUnmatched: {}, tertua: null })
    const m = perMK.get(k)
    m.total++
    if (t.status === 'Unmatched') { m.unmatched++; tambahUang(m.nominalUnmatched, uangDari(t), t.nominal); if (!m.tertua || t.tanggal < m.tertua) m.tertua = t.tanggal }
  }
  const perGL = new Map()
  for (const m of perMK.values()) {
    const u = uraiMK(m.mk)
    const gl = u.gl.length ? u.gl.join(' / ') : null
    const k = gl ? 'GL ' + gl : 'Tanpa nomor GL/GNC'
    if (!perGL.has(k)) perGL.set(k, { id: k, gl, mk: [], server: new Set(), total: 0, unmatched: 0, nominalUnmatched: {}, tertua: null })
    const g = perGL.get(k)
    g.mk.push({ ...m, status: m.unmatched ? 'Tidak Match' : 'Match' })
    g.server.add(m.server)
    g.total += m.total; g.unmatched += m.unmatched; for (const [c, n] of Object.entries(m.nominalUnmatched)) tambahUang(g.nominalUnmatched, c, n)
    if (m.tertua && (!g.tertua || m.tertua < g.tertua)) g.tertua = m.tertua
  }
  return [...perGL.values()].map((g) => {
    const mkTidak = g.mk.filter((m) => m.status === 'Tidak Match').length
    return { ...g, server: [...g.server].sort(), mkTidak, status: mkTidak ? 'Tidak Match' : 'Match', mk: g.mk.sort((a, b) => b.unmatched - a.unmatched || a.mk.localeCompare(b.mk)) }
  }).sort((a, b) => (a.gl ? 0 : 1) - (b.gl ? 0 : 1) || b.mkTidak - a.mkTidak || (b.nominalUnmatched.IDR || 0) - (a.nominalUnmatched.IDR || 0) || b.unmatched - a.unmatched)
}

/**
 * Apa yang salah tulis di sisi eksternal dan perbaikannya. Acuan = MK internal
 * (pembukuan bank). Dipakai untuk menampilkan "yang salah" sebelum konfirmasi
 * dan untuk daftar perbaikan yang bisa diunduh.
 * @returns [{ bagian, salah, benar, jenis }]
 */
export function koreksiMK(internal, eksternal) {
  const out = []
  const bagian = [['BISNIS UNIT', internal.unit_kerja || '', eksternal.unit_kerja || ''], ['OBJECTIVE NAME', internal.modul || '', eksternal.modul || '']]
  const mkSama = mkDari(internal).trim() === mkDari(eksternal).trim()
  for (const [nama, benar, salah] of bagian) if (benar !== salah) out.push({ bagian: nama, salah, benar, jenis: mkSama ? 'Batas BISNIS UNIT dan OBJECTIVE NAME bergeser (MK tetap sama)' : jenisBeda(salah, benar) })
  return out
}
const pisah = (s) => String(s).toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim()
function jenisBeda(a, b) {
  const jenis = []
  if (a.toUpperCase() === b.toUpperCase()) return 'Huruf besar-kecil beda'
  if (pisah(a) === pisah(b)) {
    jenis.push('Pemisah beda (spasi / underscore / tanda baca)')
    if (a.replace(/[^A-Za-z0-9]/g, '') !== b.replace(/[^A-Za-z0-9]/g, '')) jenis.push('huruf besar-kecil beda')
    return jenis.join(', ')
  }
  if (normalNama(a) === normalNama(b)) return 'Singkatan beda (TARTUN = TARIK TUNAI, TRF = TRANSFER)'
  const ta = pisah(a).split(' '), tb = pisah(b).split(' ')
  if ([...ta].sort().join(' ') === [...tb].sort().join(' ')) return 'Urutan kode tertukar'
  if (ta.length === tb.length) {
    const beda = ta.map((w, k) => [w, tb[k]]).filter(([x, y]) => x !== y)
    if (beda.length && beda.length <= 2) return 'Salah ketik: ' + beda.map(([x, y]) => `${x} seharusnya ${y}`).join(', ')
  }
  return 'Penulisan beda'
}
