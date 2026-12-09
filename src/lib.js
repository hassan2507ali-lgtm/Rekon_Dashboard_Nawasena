import { buatXlsx } from './xlsx.js'
import { createClient } from '@supabase/supabase-js'
import demoModules from './demoModules.json'
import { buatDataDemo } from './demo.js'
import { isiKolomContoh } from './demoKolom.js'
import { normalNama, mkDari, kodeKeras, SERVER_REKON, cekToleransiOpen, uangDari, tambahUang } from './match.js'

// ---------------------------------------------------------------------
// KONFIGURASI (isi di file .env, lihat .env.example)
// ---------------------------------------------------------------------
const SB_URL = String(import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '')
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
// VITE_MODE_DEMO=1 memaksa mode demo (login offline, data contoh) walau Supabase sudah diisi
export const MODE_DEMO = import.meta.env.VITE_MODE_DEMO === '1' || !SB_URL || !KEY
export const supabase = MODE_DEMO ? null : createClient(SB_URL, KEY)
// Tabel status modul per server. Nama tabel -> nama server yang tampil.
export const TABEL_SERVER = (import.meta.env.VITE_TABEL_SERVER || 'ECO_H1,CTO_H1,ECO_H0')
  .split(',').map((t) => t.trim()).filter(Boolean)
  .filter((t) => SERVER_REKON.includes(t.replace(/_/g, ' '))) // hanya 3 server rekon
export const namaServer = (tabel) => tabel.replace(/_/g, ' ')
// Batas SLA unmatch (hari sejak tanggal transaksi)
export const SLA = { peringatan: 1, kritis: 2 }

// ---------------------------------------------------------------------
// FORMAT ANGKA (gaya Indonesia, seperti referensi)
// ---------------------------------------------------------------------
const nf = new Intl.NumberFormat('id-ID')
export const angka = (x) => nf.format(Math.round(x || 0))
export const persen = (x, d = 1) => (isFinite(x) ? x : 0).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d }) + '%'
/** Tulis nominal. x = angka dalam mata uang cur, atau total per mata uang dari jumlahUang().
 *  Total: lengkap = semua mata uang; ringkas = IDR dulu, sisanya hanya disebut jumlahnya. */
export function rupiah(x, ringkas = false, cur = 'IDR') {
  if (x && typeof x === 'object') {
    const isi = urutUang(Object.keys(x).filter((c) => Math.round(x[c] * 100)))
    if (!isi.length) return rupiah(0)
    if (!ringkas) return isi.map((c) => rupiah(x[c], false, c)).join(' · ')
    return rupiah(x[isi[0]], true, isi[0]) + (isi.length > 1 ? ` +${isi.length - 1} valas` : '')
  }
  const awal = cur === 'IDR' ? 'Rp ' : cur + ' '
  const v = Number(x) || 0
  if (!ringkas) return awal + v.toLocaleString('id-ID', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })
  const a = Math.abs(v)
  const f = (n, s) => awal + (v / n).toLocaleString('id-ID', { maximumFractionDigits: 2 }) + ' ' + s
  if (a >= 1e12) return f(1e12, 'T')
  if (a >= 1e9) return f(1e9, 'M')
  if (a >= 1e6) return f(1e6, 'jt')
  if (a >= 1e3) return f(1e3, 'rb')
  return awal + angka(v)
}
export const urutUang = (a) => [...a].sort((x, y) => (y === 'IDR') - (x === 'IDR') || x.localeCompare(y))
/** Jumlahkan per mata uang (tanpa kurs). trx(x) = baris transaksi yang menentukan mata uangnya. */
export const jumlahUang = (arr, nilai = (t) => t.nominal, trx = (t) => t) => arr.reduce((o, t) => tambahUang(o, uangDari(trx(t)), nilai(t)), {})
/** Bagian valas dari sebuah total, sebagai teks (untuk kolom Excel). */
export const teksValas = (x) => { const o = { ...x }; delete o.IDR; return Object.values(o).some(Boolean) ? rupiah(o) : '' }
/** Tanggal hari ini (WIB), acuan umur unmatch. */
export const hariIniWIB = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
export function tgl(iso, panjang = true) {
  if (!iso) return '-'
  const [y, m, d] = String(iso).slice(0, 10).split('-')
  return `${+d} ${BULAN[+m - 1]}${panjang ? ' ' + y : ''}`
}
export function waktu(iso) {
  if (!iso) return '-'
  const d = new Date(iso)
  return tgl(d.toISOString()) + ' ' + d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
}
export const tambahHari = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
export const selisihHari = (a, b) => Math.round((new Date(a + 'T00:00:00Z') - new Date(b + 'T00:00:00Z')) / 86400000)

// ---------------------------------------------------------------------
// AUTENTIKASI
// Hanya user yang (1) dibuat admin di Supabase Auth, (2) emailnya terverifikasi,
// dan (3) punya baris aktif di tabel `profil` yang bisa masuk.
// ---------------------------------------------------------------------
const AKUN_DEMO = [
  { email: 'admin@demo.id', nama: 'Admin Demo', peran: 'admin' },
  { email: 'operator@demo.id', nama: 'Operator Demo', peran: 'operator' },
  { email: 'viewer@demo.id', nama: 'Viewer Demo', peran: 'viewer' },
]
export const SANDI_DEMO = 'Demo#2026'
export const daftarAkunDemo = AKUN_DEMO
// Kotak akun contoh di halaman masuk. Saat tersambung Supabase, hanya tampil kalau VITE_AKUN_CONTOH=1 (prototype).
export const TAMPIL_AKUN_CONTOH = MODE_DEMO || import.meta.env.VITE_AKUN_CONTOH === '1'

export async function masuk(email, sandi) {
  email = email.trim().toLowerCase()
  if (MODE_DEMO) {
    const a = AKUN_DEMO.find((x) => x.email === email)
    if (!a) throw new Error('Aplikasi sedang di MODE DEMO, jadi hanya akun demo yang bisa masuk. Untuk memakai Supabase, isi URL dan key di .env dan kosongkan VITE_MODE_DEMO.')
    if (sandi !== SANDI_DEMO) throw new Error('Email atau kata sandi salah.')
    sessionStorage.setItem('rekon_demo_user', JSON.stringify(a))
    return a
  }
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: sandi })
  if (error) {
    const m = error.message || ''
    if (/email not confirmed/i.test(m)) throw new Error('Email belum diverifikasi. Cek kotak masuk email Anda, atau minta admin mengonfirmasi akun.')
    if (/invalid login credentials/i.test(m)) throw new Error('Email atau kata sandi salah.')
    if (/invalid api key|no api key|jwt/i.test(m)) throw new Error('Kunci Supabase di file .env tidak valid. Cek VITE_SUPABASE_ANON_KEY.')
    if (/fetch|network/i.test(m)) throw new Error('Tidak bisa menghubungi Supabase. Cek VITE_SUPABASE_URL di .env dan koneksi internet.')
    throw new Error('Gagal masuk: ' + m)
  }
  return await muatProfil(data.user)
}
async function muatProfil(user) {
  if (!user) return null
  if (!user.email_confirmed_at) { await supabase.auth.signOut(); throw new Error('Email belum diverifikasi.') }
  const { data, error } = await supabase.from('profil').select('nama, peran, aktif').eq('id', user.id).maybeSingle()
  if (error) {
    await supabase.auth.signOut()
    throw new Error('Gagal membaca profil (' + (error.message || error.code) + '). Jalankan ulang supabase/setup.sql.')
  }
  if (!data || !data.aktif) {
    await supabase.auth.signOut()
    throw new Error('Akun belum diaktifkan admin. Hubungi admin rekon ECO.')
  }
  return { email: user.email, nama: data.nama || user.email, peran: data.peran }
}
export async function sesiAktif() {
  if (MODE_DEMO) { try { return JSON.parse(sessionStorage.getItem('rekon_demo_user')) } catch { return null } }
  const { data } = await supabase.auth.getSession()
  try { return data.session ? await muatProfil(data.session.user) : null } catch { return null }
}
export async function keluar() {
  if (MODE_DEMO) sessionStorage.removeItem('rekon_demo_user')
  else await supabase.auth.signOut()
}
export async function lupaSandi(email) {
  if (MODE_DEMO) return
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin })
  if (error) throw new Error(error.message)
}
export const bolehMatch = (u) => u && (u.peran === 'admin' || u.peran === 'operator')

// ---------------------------------------------------------------------
// MEMUAT DATA
// ---------------------------------------------------------------------
async function ambilSemua(q) {
  // Supabase membatasi 1000 baris per permintaan, jadi diambil per halaman.
  const out = []
  for (let dari = 0; ; dari += 1000) {
    const { data, error } = await q().range(dari, dari + 999)
    if (error) throw error
    out.push(...data)
    if (data.length < 1000) return out
  }
}
const pilih = (o, ...k) => { for (const x of k) if (o[x] !== undefined && o[x] !== null && o[x] !== '') return o[x]; return null }
function bacaModul(r, server) {
  const st = String(pilih(r, 'Active/Inactive', 'status') || '').toLowerCase()
  return {
    server,
    modul: pilih(r, 'ObjectiveName', 'module', 'modul') || '-',
    nama: pilih(r, 'NAME', 'BIZ_UNIT', 'merchant', 'nama') || '-',
    objectiveId: pilih(r, 'ObjectiveID', 'OBJECTIVE_ID', 'objective_id'),
    aktif: st === 'active' || st === 'aktif',
    statusRekon: pilih(r, 'STATUS_REKON', 'statusRekon') || '-',
    statusTransaksi: pilih(r, 'STATUS_TRANSAKSI', 'statusTransaksi') || '-',
    terakhirJalan: pilih(r, 'Terakhir_Jalan', 'date') || null,
  }
}
const bacaTrx = (r) => ({ ...r, nominal: Number(r.nominal), tanggal: String(r.tanggal).slice(0, 10) })

export async function muatData() {
  if (MODE_DEMO) return dataDemo()
  const sumber = []
  const modul = []
  for (const t of TABEL_SERVER) {
    try {
      const rows = await ambilSemua(() => supabase.from(t).select('*'))
      rows.forEach((r) => modul.push(bacaModul(r, namaServer(t))))
      sumber.push({ server: namaServer(t), ok: true, baris: rows.length })
    } catch (e) {
      sumber.push({ server: namaServer(t), ok: false, pesan: e.message })
    }
  }
  const [trx, alias, log] = await Promise.all([
    ambilSemua(() => supabase.from('transaksi_rekon').select('*').order('id')),
    ambilSemua(() => supabase.from('modul_alias').select('*')).catch(() => []),
    ambilSemua(() => supabase.from('match_log').select('*').order('waktu', { ascending: false })).catch(() => []),
  ])
  return { modul, trx: trx.map(bacaTrx), alias, log, sumber }
}

/** Konfirmasi pasangan MK. Validasi akhir dilakukan di database (fungsi konfirmasi_match). */
export async function konfirmasiMatch(pasangan, catatan, simpanAlias, user, db) {
  const hasil = []
  for (const p of pasangan) {
    if (MODE_DEMO) { hasil.push(demoKonfirmasi(db, p, catatan, simpanAlias, user)); continue }
    const { data, error } = await supabase.rpc('konfirmasi_match', {
      p_internal: p.internal.id, p_eksternal: p.eksternal.id, p_catatan: catatan || null,
      p_skor: Number(p.skor.toFixed(4)), p_simpan_alias: !!simpanAlias,
    })
    hasil.push(error ? { ok: false, id: p.id, pesan: error.message } : { ok: true, id: p.id, log: data })
  }
  return hasil
}
/** Koreksi MK yang salah (mengikuti sisi acuan) lalu match. Validasi akhir di database (fungsi koreksi_match). */
export async function koreksiMatch(x, catatan, user, db) {
  if (MODE_DEMO) return demoKoreksi(db, x, catatan, user)
  const { error } = await supabase.rpc('koreksi_match', { p_internal: x.internal.id, p_eksternal: x.eksternal.id, p_acuan: x.saran.acuan, p_catatan: catatan })
  if (error) throw new Error(error.code === 'PGRST202' ? 'Fungsi koreksi_match belum ada di Supabase. Jalankan ulang supabase/setup.sql.' : error.message)
}
// Konfirmasi selisih nominal: hanya mencatat bahwa selisih sudah dicek. Transaksi TETAP Unmatched.
export async function konfirmasiSelisih(daftar, catatan, user, db) {
  const hasil = []
  for (const p of daftar) {
    if (MODE_DEMO) { hasil.push(demoKonfirmasiSelisih(db, p, catatan, user)); continue }
    const { data, error } = await supabase.rpc('konfirmasi_selisih', { p_internal: p.internal.id, p_eksternal: p.eksternal.id, p_catatan: catatan })
    hasil.push(error ? { ok: false, id: p.id, pesan: error.message } : { ok: true, id: p.id, log: data })
  }
  return hasil
}
// Ajukan selisih nominal untuk dicek ulang ke ASP / EDA. Hanya dicatat; transaksi TETAP Unmatched.
export const TUJUAN_PENGAJUAN = ['ASP', 'EDA']
export async function ajukanSelisih(daftar, tujuan, catatan, user, db) {
  const hasil = []
  for (const p of daftar) {
    if (MODE_DEMO) { hasil.push(demoAjukan(db, p, tujuan, catatan, user)); continue }
    const { data, error } = await supabase.rpc('ajukan_selisih', { p_internal: p.internal.id, p_eksternal: p.eksternal.id, p_tujuan: tujuan, p_catatan: catatan })
    hasil.push(error ? { ok: false, id: p.id, pesan: error.code === 'PGRST202' ? 'Fungsi ajukan_selisih belum ada di Supabase. Jalankan ulang supabase/setup.sql.' : error.message } : { ok: true, id: p.id, log: data })
  }
  return hasil
}
export async function batalkanMatch(logId, alasan, user, db) {
  if (MODE_DEMO) return demoBatal(db, logId, alasan, user)
  const { error } = await supabase.rpc('batalkan_match', { p_log: logId, p_alasan: alasan })
  if (error) throw new Error(error.message)
}

// ---------------------------------------------------------------------
// DATA DEMO (dipakai hanya kalau .env belum diisi). Dibangkitkan dengan
// seed tetap sehingga hasilnya selalu sama. Nama modul dari mockData lama.
// ---------------------------------------------------------------------
let DEMO = null
function dataDemo() {
  if (!DEMO) { DEMO = buatDataDemo(demoModules); isiKolomContoh(DEMO.trx) }
  return structuredClone(DEMO)
}
function simpanDemo(db) { DEMO = structuredClone({ modul: db.modul, trx: db.trx, alias: db.alias, log: db.log, sumber: db.sumber }) }
function demoKonfirmasiSelisih(db, p, catatan, user) {
  const i = db.trx.find((x) => x.id === p.internal.id), e = db.trx.find((x) => x.id === p.eksternal.id)
  if (!i || !e) return { ok: false, id: p.id, pesan: 'Data tidak ditemukan' }
  if (!String(catatan || '').trim()) return { ok: false, id: p.id, pesan: 'Catatan wajib diisi' }
  if (i.status !== 'Unmatched' || e.status !== 'Unmatched') return { ok: false, id: p.id, pesan: 'Salah satu transaksi sudah tidak Unmatched' }
  if (i.server !== e.server || i.sisi !== 'INTERNAL' || e.sisi !== 'EKSTERNAL' || !SERVER_REKON.includes(i.server)) return { ok: false, id: p.id, pesan: 'Pasangan tidak valid' }
  if (Math.round(i.nominal * 100) === Math.round(e.nominal * 100)) return { ok: false, id: p.id, pesan: 'Nominal sama, ini bukan selisih nominal' }
  if (kodeKeras(mkDari(i)) !== kodeKeras(mkDari(e))) return { ok: false, id: p.id, pesan: 'Kode MK berbeda' }
  if (db.log.some((l) => l.aksi === 'KONFIRMASI_NOMINAL' && !l.dibatalkan && l.internal_id === i.id && l.eksternal_id === e.id)) return { ok: false, id: p.id, pesan: 'Selisih ini sudah dikonfirmasi' }
  const log = { id: (db.log[0]?.id || 0) + 1, waktu: new Date().toISOString(), oleh: user.nama, aksi: 'KONFIRMASI_NOMINAL', internal_id: i.id, eksternal_id: e.id, server: i.server, modul_internal: mkDari(i), modul_eksternal: mkDari(e), nominal: i.nominal, selisih: Math.round((e.nominal - i.nominal) * 100) / 100, tanggal: i.tanggal, catatan }
  db.log.unshift(log)
  simpanDemo(db)
  return { ok: true, id: p.id, log: log.id }
}
function demoAjukan(db, p, tujuan, catatan, user) {
  const i = db.trx.find((x) => x.id === p.internal.id), e = db.trx.find((x) => x.id === p.eksternal.id)
  if (!i || !e) return { ok: false, id: p.id, pesan: 'Data tidak ditemukan' }
  if (!TUJUAN_PENGAJUAN.includes(tujuan)) return { ok: false, id: p.id, pesan: 'Pilih tujuan pengajuan: ASP atau EDA' }
  if (!String(catatan || '').trim()) return { ok: false, id: p.id, pesan: 'Catatan pengajuan wajib diisi' }
  if (i.status !== 'Unmatched' || e.status !== 'Unmatched') return { ok: false, id: p.id, pesan: 'Salah satu transaksi sudah tidak Unmatched' }
  if (Math.round(i.nominal * 100) === Math.round(e.nominal * 100)) return { ok: false, id: p.id, pesan: 'Nominal sama, ini bukan selisih nominal' }
  if (db.log.some((l) => ['KONFIRMASI_NOMINAL', 'PENGAJUAN_NOMINAL'].includes(l.aksi) && !l.dibatalkan && l.internal_id === i.id && l.eksternal_id === e.id)) return { ok: false, id: p.id, pesan: 'Selisih ini sudah dikonfirmasi atau sedang dalam pengajuan' }
  const log = { id: (db.log[0]?.id || 0) + 1, waktu: new Date().toISOString(), oleh: user.nama, aksi: 'PENGAJUAN_NOMINAL', tujuan, internal_id: i.id, eksternal_id: e.id, server: i.server, modul_internal: mkDari(i), modul_eksternal: mkDari(e), nominal: i.nominal, selisih: Math.round((e.nominal - i.nominal) * 100) / 100, tanggal: i.tanggal, catatan }
  db.log.unshift(log)
  simpanDemo(db)
  return { ok: true, id: p.id, log: log.id }
}
function demoKonfirmasi(db, p, catatan, simpanAlias, user) {
  const i = db.trx.find((x) => x.id === p.internal.id), e = db.trx.find((x) => x.id === p.eksternal.id)
  // validasi yang sama dengan fungsi database
  if (!i || !e) return { ok: false, id: p.id, pesan: 'Data tidak ditemukan' }
  if (i.status !== 'Unmatched' || e.status !== 'Unmatched') return { ok: false, id: p.id, pesan: 'Salah satu transaksi sudah di-match' }
  if (Math.round(i.nominal * 100) !== Math.round(e.nominal * 100)) return { ok: false, id: p.id, pesan: 'Nominal berbeda, tidak boleh di-match' }
  if (i.server !== e.server || i.sisi !== 'INTERNAL' || e.sisi !== 'EKSTERNAL') return { ok: false, id: p.id, pesan: 'Pasangan tidak valid' }
  if (!SERVER_REKON.includes(i.server)) return { ok: false, id: p.id, pesan: 'Server di luar 3 server rekon' }
  if (i.tanggal !== e.tanggal) { const t = cekToleransiOpen(i, e); if (t) return { ok: false, id: p.id, pesan: t } }
  if (kodeKeras(mkDari(i)) !== kodeKeras(mkDari(e))) return { ok: false, id: p.id, pesan: 'Kode MK (GL/cabang/mata uang/jenis) berbeda' }
  const now = new Date().toISOString()
  const stLama = { st_internal: i.status_trx ?? null, st_eksternal: e.status_trx ?? null }
  // setelah di-match, kedua transaksi selesai direkon -> CLOSED
  for (const [a, b] of [[i, e], [e, i]]) Object.assign(a, { status: 'Matched', status_trx: 'CLOSED', pasangan_id: b.id, metode_match: 'MK', matched_by: user.nama, matched_at: now })
  const log = { id: (db.log[0]?.id || 0) + 1, waktu: now, oleh: user.nama, aksi: 'MATCH_MK', ...stLama, internal_id: i.id, eksternal_id: e.id, server: i.server, modul_internal: mkDari(i), modul_eksternal: mkDari(e), nominal: i.nominal, tanggal: i.tanggal, skor: p.skor, catatan: catatan || null }
  db.log.unshift(log)
  if (simpanAlias && normalNama(mkDari(i)) !== normalNama(mkDari(e))) db.alias.push({ server: i.server, nama_internal: mkDari(i), nama_eksternal: mkDari(e), dibuat_oleh: user.nama })
  simpanDemo(db)
  return { ok: true, id: p.id, log: log.id }
}
const KOLOM_KOREKSI = ['unit_kerja', 'modul', 'objective_id', 'cur', 'branch', 'intact', 'no_gl', 'gl_name', 'sic', 'kategori_fitur']
function demoKoreksi(db, x, catatan, user) {
  if (x.saran?.jenis !== 'koreksi') throw new Error('Pasangan ini tidak bisa dikoreksi')
  if (!String(catatan || '').trim()) throw new Error('Alasan koreksi wajib diisi')
  const i = db.trx.find((t) => t.id === x.internal.id), e = db.trx.find((t) => t.id === x.eksternal.id)
  const [b, s] = x.saran.acuan === 'INTERNAL' ? [i, e] : [e, i]
  const mk = { modul_internal: mkDari(i), modul_eksternal: mkDari(e) }
  const ambil = (r) => Object.fromEntries(KOLOM_KOREKSI.map((k) => [k, r[k] ?? null]))
  const koreksi = { id: s.id, sisi: s.sisi, sebelum: ambil(s), sesudah: ambil(b), mk_salah: mkDari(s), mk_benar: mkDari(b) }
  Object.assign(s, koreksi.sesudah)
  const h = demoKonfirmasi(db, { ...x, skor: null }, catatan, false, user)
  if (!h.ok) { Object.assign(s, koreksi.sebelum); throw new Error(h.pesan) }
  Object.assign(db.log.find((l) => l.id === h.log), mk, { koreksi })
  simpanDemo(db)
}
function demoBatal(db, logId, alasan, user) {
  const l = db.log.find((x) => x.id === logId)
  if (!l || !['MATCH_MK', 'KONFIRMASI_NOMINAL', 'PENGAJUAN_NOMINAL'].includes(l.aksi) || l.dibatalkan) throw new Error('Log tidak bisa dibatalkan')
  if (l.aksi === 'MATCH_MK') for (const [id, s] of [[l.internal_id, l.st_internal], [l.eksternal_id, l.st_eksternal]]) Object.assign(db.trx.find((x) => x.id === id), { status: 'Unmatched', status_trx: s ?? null, pasangan_id: null, metode_match: null, matched_by: null, matched_at: null })
  if (l.koreksi) Object.assign(db.trx.find((x) => x.id === l.koreksi.id), l.koreksi.sebelum)
  l.dibatalkan = true
  db.log.unshift({ id: db.log[0].id + 1, waktu: new Date().toISOString(), oleh: user.nama, aksi: 'BATAL', internal_id: l.internal_id, eksternal_id: l.eksternal_id, server: l.server, modul_internal: l.modul_internal, modul_eksternal: l.modul_eksternal, nominal: l.nominal, tanggal: l.tanggal, catatan: alasan, ref_log: l.id })
  simpanDemo(db)
}

// ---------------------------------------------------------------------
// HITUNGAN
// Satu "item rekon" = satu pasangan Matched (dihitung 1) atau satu baris
// Unmatched. Matching rate = item Matched / semua item.
// ---------------------------------------------------------------------
export function itemRekon(trx) {
  return trx.filter((t) => t.status === 'Unmatched' || t.sisi === 'INTERNAL' || !t.pasangan_id)
}
export function ringkas(items) {
  let m = 0, u = 0
  const nm = {}, nu = {}
  for (const t of items) { if (t.status === 'Matched') { m++; tambahUang(nm, uangDari(t), t.nominal) } else { u++; tambahUang(nu, uangDari(t), t.nominal) } }
  return { total: m + u, matched: m, unmatched: u, nominalMatched: nm, nominalUnmatched: nu, rate: m + u ? (m / (m + u)) * 100 : 0 }
}
export function kelompok(items, kunci) {
  const map = new Map()
  for (const t of items) {
    const k = typeof kunci === 'function' ? kunci(t) : t[kunci]
    if (!map.has(k)) map.set(k, [])
    map.get(k).push(t)
  }
  return map
}
// Semua unduhan berupa file Excel (.xlsx) dengan kolom terpisah dan header rapi.
// Nama fungsi tetap unduhCSV supaya pemanggil tidak berubah.
export function unduhCSV(nama, kolom, rows) {
  const namaFile = String(nama).replace(/\.csv$/i, '') + '.xlsx'
  const sheet = String(nama).replace(/\.csv$/i, '').replace(/[_-]+/g, ' ').replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'Data'
  const a = document.createElement('a')
  a.href = window.URL.createObjectURL(buatXlsx(kolom, rows, sheet))
  a.download = namaFile
  a.click()
  setTimeout(() => window.URL.revokeObjectURL(a.href), 5000)
}
