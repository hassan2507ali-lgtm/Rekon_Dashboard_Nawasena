import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Bell, RefreshCw, Moon, Sun, LogOut, AlertTriangle, AlertOctagon, Info, X, ArrowRight, CheckCircle2, LayoutDashboard, Zap, Landmark, Users, Table2, List, Server, History, Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import './style.css'
import {
  supabase, SLA, sesiAktif, keluar, muatData, itemRekon, angka, rupiah, tgl, tambahHari, selisihHari, jumlahUang, hariIniWIB,
} from './lib.js'
import { cariUsulanMK, normalNama, uraiMK, mkDari } from './match.js'
import { TipLayer } from './tip.jsx'
import { Login } from './pages/Login.jsx'
import { Ringkasan } from './pages/Ringkasan.jsx'
import { MatchMK } from './pages/MatchMK.jsx'
import { StatusGL } from './pages/StatusGL.jsx'
import { UnitKerja } from './pages/UnitKerja.jsx'
import { DataTransaksi } from './pages/DataTransaksi.jsx'
import { DetailData } from './pages/DetailData.jsx'
import { StatusModul } from './pages/StatusModul.jsx'
import { Riwayat } from './pages/Riwayat.jsx'

const TABS = [
  ['ringkasan', 'Overview', LayoutDashboard],
  ['mk', 'Match Otomatis (MK)', Zap],
  ['gl', 'Status GL/GNC', Landmark],
  ['modul', 'Status Modul', Server],
  ['unit', 'Unit Kerja', Users],
  ['detail', 'Detail Data', Table2],
  ['data', 'Data Transaksi', List],
  ['riwayat', 'Riwayat Match', History],
]
const PERIODE = [['semua', 'Semua'], ['1', 'Hari terakhir'], ['7', '7 hari'], ['30', '30 hari'], ['rentang', 'Rentang']]

function App() {
  const [user, setUser] = useState(undefined)
  useEffect(() => { sesiAktif().then(setUser) }, [])
  const [tema, setTema] = useState(() => { try { return localStorage.getItem('rekon_tema') || 'light' } catch { return 'light' } })
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', tema)
    try { localStorage.setItem('rekon_tema', tema) } catch { /* abaikan */ }
  }, [tema])

  if (user === undefined) return <div className="empty" style={{ minHeight: '100vh' }}><div className="spin dk" /></div>
  if (!user) return <Login onMasuk={setUser} />
  return <Dashboard user={user} tema={tema} setTema={setTema} onKeluar={async () => { await keluar(); setUser(null) }} />
}

function Dashboard({ user, tema, setTema, onKeluar }) {
  const [db, setDb] = useState(null)
  const [galat, setGalat] = useState(null)
  const [memuat, setMemuat] = useState(true)
  const [diperbarui, setDiperbarui] = useState(null)
  const [tab, setTab] = useState('ringkasan')
  const [filter, setFilter] = useState({ periode: 'semua', dari: '', sampai: '', server: 'Semua' })
  const [toleransi, setToleransi] = useState(0)
  const [fokus, setFokus] = useState(null) // filter tambahan saat pindah tab (mis. unit tertentu)
  const [toasts, setToasts] = useState([])
  const [popup, setPopup] = useState(false)
  const [menuHP, setMenuHP] = useState(false) // sidebar di layar kecil
  const [ciut, setCiut] = useState(() => { try { return localStorage.getItem('rekon_sidebar') === 'ciut' } catch { return false } })
  const ubahCiut = () => {
    setCiut(!ciut)
    try { localStorage.setItem('rekon_sidebar', ciut ? 'lebar' : 'ciut') } catch { /* abaikan */ }
  }
  useEffect(() => {
    if (!menuHP) return
    const f = (e) => e.key === 'Escape' && setMenuHP(false)
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [menuHP])

  const toast = useCallback((pesan, jenis = 'ok') => {
    const id = Math.random()
    setToasts((t) => [...t, { id, pesan, jenis }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5000)
  }, [])

  const muat = useCallback(async (diam = false) => {
    if (!diam) setMemuat(true)
    try {
      const d = await muatData()
      setDb(d); setGalat(null); setDiperbarui(new Date())
    } catch (e) {
      setGalat(e.message || String(e))
    } finally { setMemuat(false) }
  }, [])
  useEffect(() => { muat() }, [muat])
  // Perbarui otomatis: realtime Supabase bila ada, plus cadangan tiap 5 menit.
  useEffect(() => {
    const iv = setInterval(() => muat(true), 5 * 60 * 1000)
    let ch
    if (supabase) {
      let t
      ch = supabase.channel('rekon').on('postgres_changes', { event: '*', schema: 'public', table: 'transaksi_rekon' }, () => {
        clearTimeout(t); t = setTimeout(() => muat(true), 1500)
      }).subscribe()
    }
    return () => { clearInterval(iv); if (ch) supabase.removeChannel(ch) }
  }, [muat])

  // ---------- data turunan ----------
  const servers = useMemo(() => db ? [...new Set([...db.sumber.map((s) => s.server), ...db.trx.map((t) => t.server)])].sort() : [], [db])
  const posisi = useMemo(() => db?.trx.reduce((m, t) => (t.tanggal > m ? t.tanggal : m), '') || '', [db])
  const hariIni = hariIniWIB() // acuan umur/SLA; posisi = tanggal data terakhir (untuk filter periode)
  const rentang = useMemo(() => {
    if (!posisi) return [null, null]
    const p = filter.periode
    if (p === 'semua') return [null, null]
    if (p === 'rentang') return [filter.dari || null, filter.sampai || null]
    return [tambahHari(posisi, -(Number(p) - 1)), posisi]
  }, [filter, posisi])
  const lolos = useCallback((t) => (filter.server === 'Semua' || t.server === filter.server)
    && (!rentang[0] || t.tanggal >= rentang[0]) && (!rentang[1] || t.tanggal <= rentang[1]), [filter.server, rentang])
  const trxF = useMemo(() => db ? db.trx.filter(lolos) : [], [db, lolos])
  const items = useMemo(() => itemRekon(trxF), [trxF])

  const aliasSet = useMemo(() => new Set((db?.alias || []).map((a) => normalNama(a.nama_internal) + '=>' + normalNama(a.nama_eksternal))), [db])
  // MK yang terdaftar di tabel modul tiap server (BISNIS UNIT = NAME, OBJECTIVE NAME = ObjectiveName)
  const mkTerdaftar = useMemo(() => {
    const m = new Map()
    for (const x of db?.modul || []) { if (!m.has(x.server)) m.set(x.server, new Set()); m.get(x.server).add(uraiMK(mkDari({ unit_kerja: x.nama === '-' ? '' : x.nama, modul: x.modul })).kunci) }
    return m
  }, [db])
  const usulanSemua = useMemo(() => {
    if (!db) return { unik: [], ambigu: [], selisihNominal: [], ditolak: [] }
    const h = cariUsulanMK(db.trx, { toleransiHari: toleransi, aliasSet, mkTerdaftar })
    // selisih nominal tidak di-match, tapi wajib dikonfirmasi (sudah dicek) oleh operator/admin
    const log = (aksi) => new Map(db.log.filter((l) => l.aksi === aksi && !l.dibatalkan).map((l) => [l.internal_id + ':' + l.eksternal_id, l]))
    const kon = log('KONFIRMASI_NOMINAL'), aju = log('PENGAJUAN_NOMINAL') // pengajuan cek ulang ke ASP / EDA
    h.selisihNominal = h.selisihNominal.map((x) => ({ ...x, konfirmasi: kon.get(x.internal.id + ':' + x.eksternal.id) || null, pengajuan: aju.get(x.internal.id + ':' + x.eksternal.id) || null }))
    return h
  }, [db, toleransi, aliasSet, mkTerdaftar])
  const usulan = useMemo(() => ({
    unik: usulanSemua.unik.filter((x) => lolos(x.internal)),
    ambigu: usulanSemua.ambigu.filter((g) => g.edges.some((x) => lolos(x.internal))),
    selisihNominal: usulanSemua.selisihNominal.filter((x) => lolos(x.internal)),
    ditolak: usulanSemua.ditolak.filter((x) => lolos(x.internal)),
  }), [usulanSemua, lolos])

  // kategori unmatch per baris (dipakai di ringkasan & data)
  const kategori = useMemo(() => {
    const k = new Map()
    for (const x of usulanSemua.unik) { k.set(x.internal.id, 'mk'); k.set(x.eksternal.id, 'mk') }
    for (const g of usulanSemua.ambigu) for (const x of g.edges) { k.set(x.internal.id, 'mk'); k.set(x.eksternal.id, 'mk') }
    for (const x of usulanSemua.selisihNominal) { k.set(x.internal.id, 'nominal'); k.set(x.eksternal.id, 'nominal') }
    return k
  }, [usulanSemua])

  // ---------- alert (dihitung dari data, bukan teks tetap) ----------
  const alerts = useMemo(() => db ? hitungAlert(db, hariIni, usulanSemua) : [], [db, hariIni, usulanSemua])
  const kunciAck = 'rekon_ack_' + user.email
  const [ack, setAck] = useState(() => { try { return JSON.parse(localStorage.getItem(kunciAck)) || {} } catch { return {} } })
  // Alert dianggap baru kalau belum pernah dibaca atau jumlahnya NAIK sejak terakhir dibaca.
  // Alert aktif = belum ditindaklanjuti, atau jumlahnya naik sejak ditindaklanjuti.
  // Kalau masalahnya sudah beres (mis. sudah di-match), alert hilang sendiri karena dihitung dari data.
  const aktif = alerts.filter((a) => ack[a.id] === undefined || a.sidik > ack[a.id])
  const selesai = alerts.filter((a) => !aktif.includes(a))
  const belumDibaca = aktif.filter((a) => a.level !== 'info')
  useEffect(() => {
    // Kalau jumlah alert turun (mis. setelah match), turunkan juga batas "sudah dibaca"
    // supaya kenaikan berikutnya tetap memicu pop-up.
    const turun = alerts.filter((a) => ack[a.id] !== undefined && a.sidik < ack[a.id])
    if (!turun.length) return
    const n = { ...ack }; turun.forEach((a) => { n[a.id] = a.sidik })
    setAck(n)
    try { localStorage.setItem(kunciAck, JSON.stringify(n)) } catch { /* abaikan */ }
  }, [alerts]) // eslint-disable-line react-hooks/exhaustive-deps
  const sudahPopup = useRef(new Map()) // id -> jumlah tertinggi yang sudah pernah dimunculkan
  useEffect(() => {
    // Pop-up muncul otomatis hanya bila ada alert kritis/peringatan BARU atau jumlahnya NAIK.
    // Kalau jumlahnya turun (mis. sesudah match), pop-up tidak muncul lagi.
    const baru = belumDibaca.filter((a) => !sudahPopup.current.has(a.id) || a.sidik > sudahPopup.current.get(a.id))
    belumDibaca.forEach((a) => sudahPopup.current.set(a.id, Math.max(a.sidik, sudahPopup.current.get(a.id) ?? 0)))
    if (baru.length) setPopup(true)
  }, [belumDibaca])
  const tandaiDibaca = () => {
    const n = { ...ack }; alerts.forEach((a) => { n[a.id] = a.sidik })
    setAck(n)
    try { localStorage.setItem(kunciAck, JSON.stringify(n)) } catch { /* abaikan */ }
    setPopup(false)
  }
  const buka = (tujuan, f = null) => { setTab(tujuan); setFokus(f); setPopup(false); setMenuHP(false); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const tindakLanjut = (a) => {
    const n = { ...ack, [a.id]: a.sidik }
    setAck(n)
    try { localStorage.setItem(kunciAck, JSON.stringify(n)) } catch { /* abaikan */ }
    buka(a.tab, a.fokus || null)
  }

  const ctx = { db, user, items, trxF, posisi, hariIni, rentang, filter, servers, usulan, kategori, toleransi, setToleransi, fokus, setFokus, buka, toast, muat, lolos, alerts: aktif }
  const dimuat = diperbarui ? 'Terakhir dimuat ' + diperbarui.toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : undefined
  const nMK = usulan.unik.length + usulan.ambigu.length
  const nKritis = aktif.filter((a) => a.level === 'kritis').length

  return (
    <div className={'app' + (ciut ? ' ciut' : '') + (menuHP ? ' buka' : '')}>
      <aside className="side">
        <div className="side-h">
          <div className="side-t"><b>Monitoring Rekon</b><span>E-Channel Operation</span></div>
          <button className="side-x lebar" onClick={ubahCiut} aria-label={ciut ? 'Lebarkan sidebar' : 'Ciutkan sidebar'} title={ciut ? 'Lebarkan sidebar' : 'Ciutkan sidebar'}>{ciut ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}</button>
          <button className="side-x hp" onClick={() => setMenuHP(false)} aria-label="Tutup menu"><X size={18} /></button>
        </div>
        <nav className="side-nav" aria-label="Menu utama">
          {TABS.map(([k, l, Ikon]) => (
            <button key={k} className="side-i" aria-current={tab === k ? 'page' : undefined} aria-label={l} title={ciut ? l : undefined} onClick={() => buka(k)}>
              <Ikon className="ico" /><span className="side-l">{l}</span>
              {k === 'mk' && nMK > 0 && <span className="n">{angka(nMK)}</span>}
              {k === 'ringkasan' && nKritis > 0 && <span className="n err">{nKritis} kritis</span>}
            </button>
          ))}
        </nav>
        <div className="side-b">
          <button className="side-i" onClick={() => muat()} disabled={memuat} aria-label="Muat ulang data" title={dimuat}><RefreshCw className={'ico' + (memuat ? ' putar' : '')} /><span className="side-l">{memuat ? 'Memuat…' : 'Muat ulang'}{dimuat && <small>{dimuat}</small>}</span></button>
          <button className="side-i keluar" onClick={onKeluar} aria-label="Keluar" title={ciut ? 'Keluar' : undefined}><LogOut className="ico" /><span className="side-l">Keluar</span></button>
        </div>
      </aside>
      <div className="side-ovl" onClick={() => setMenuHP(false)} />
      <div className="isi">
      <header className="head">
        <div className="wrap">
          <button className="menu-hp" onClick={() => setMenuHP(true)} aria-label="Buka menu"><Menu size={26} /></button>
          <img className="logo-dn" src={tema === 'dark' ? '/danantara-logo-putih.png' : '/danantara-logo.png'} alt="Danantara Indonesia" />
          <div className="tt">
            <div className="eyebrow">E-Channel Operation · Rekonsiliasi IRS</div>
            <h1>Dashboard Monitoring Rekon</h1>
          </div>
          <div className="head-meta">
            <button className="btn" onClick={() => setPopup(true)} title="Alert & notifikasi">
              <Bell className="ico" /> Alert & notifikasi
              {aktif.length > 0 && <span className="cnt">{aktif.length}</span>}
            </button>
            <button className="btn" onClick={() => setTema(tema === 'dark' ? 'light' : 'dark')}>{tema === 'dark' ? <Sun className="ico" /> : <Moon className="ico" />}{tema === 'dark' ? 'Light mode' : 'Night mode'}</button>
          </div>
          <img className="logo" src="/mandiri-logo.png" alt="Bank Mandiri" />
        </div>
      </header>

      {/* Detail Data punya pilihan periode sendiri dan menampilkan semua server */}
      {tab !== 'detail' && <div className="bar">
        <div className="wrap">
          <div className="filter">
            <div className="filter-g">
            <span className="lbl">Periode</span>
            <div className="row">
            <div className="chips">
              {PERIODE.map(([k, l]) => <button key={k} className="chip" aria-pressed={filter.periode === k} onClick={() => setFilter({ ...filter, periode: k, dari: filter.dari || tambahHari(posisi, -6), sampai: filter.sampai || posisi })}>{l}</button>)}
            </div>
            {filter.periode === 'rentang' && <>
              <input type="date" value={filter.dari} max={filter.sampai || undefined} onChange={(e) => setFilter({ ...filter, dari: e.target.value })} aria-label="Dari tanggal" />
              <span className="muted">s.d.</span>
              <input type="date" value={filter.sampai} min={filter.dari || undefined} onChange={(e) => setFilter({ ...filter, sampai: e.target.value })} aria-label="Sampai tanggal" />
            </>}
            {filter.periode !== 'rentang' && rentang[0] && <span className="plabel">{rentang[0] === rentang[1] ? tgl(rentang[1]) : `${tgl(rentang[0], false)} – ${tgl(rentang[1])}`}</span>}
            </div>
            </div>
            <div className="filter-g">
            <div className="filter-l"><span className="lbl">Server</span>{(filter.periode !== 'semua' || filter.server !== 'Semua') && <button className="filter-r" onClick={() => setFilter({ periode: 'semua', dari: '', sampai: '', server: 'Semua' })}>Reset filter</button>}</div>
            <div className="chips">
              {['Semua', ...servers].map((s) => <button key={s} className="chip" aria-pressed={filter.server === s} onClick={() => setFilter({ ...filter, server: s })}>{s}</button>)}
            </div>
            </div>
          </div>
        </div>
      </div>}

      <main className="wrap">
        {galat && <div className="err-box"><b>Gagal memuat data:</b> {galat}. <button className="btn sm" onClick={() => muat()}>Coba lagi</button></div>}
        {!db && memuat && <div className="card empty"><div className="spin dk" /><div style={{ marginTop: 10 }}>Memuat data rekon…</div></div>}
        {db && <>
          {tab === 'ringkasan' && <Ringkasan {...ctx} />}
          {tab === 'detail' && <DetailData {...ctx} />}
          {tab === 'mk' && <MatchMK {...ctx} />}
          {tab === 'gl' && <StatusGL {...ctx} />}
          {tab === 'unit' && <UnitKerja {...ctx} />}
          {tab === 'data' && <DataTransaksi {...ctx} />}
          {tab === 'modul' && <StatusModul {...ctx} />}
          {tab === 'riwayat' && <Riwayat {...ctx} />}
        </>}
      </main>
      </div>

      {popup && <PopupAlert alerts={aktif} selesai={selesai} onTutup={() => setPopup(false)} onDibaca={tandaiDibaca} onTindak={tindakLanjut} buka={buka} />}
      <div className="toasts">{toasts.map((t) => <div key={t.id} className={'toast ' + (t.jenis === 'err' ? 'err' : '')}>{t.pesan}</div>)}</div>
      <TipLayer />
    </div>
  )
}

// ---------------------------------------------------------------------
// ALERT. Setiap alert punya "sidik" (jumlah kejadian). Kalau jumlahnya
// naik dari yang terakhir dibaca, alert dianggap baru dan pop-up muncul lagi.
// ---------------------------------------------------------------------
function hitungAlert(db, hariIni, usulan) {
  const out = []
  for (const s of db.sumber) if (!s.ok) out.push({ id: 'sumber-' + s.server, level: 'kritis', judul: `Data server ${s.server} gagal dimuat`, isi: s.pesan, tab: 'modul' })
  const un = itemRekon(db.trx).filter((t) => t.status === 'Unmatched')
  const kritis = un.filter((t) => selisihHari(hariIni, t.tanggal) > SLA.kritis)
  const warn = un.filter((t) => { const u = selisihHari(hariIni, t.tanggal); return u >= SLA.peringatan && u <= SLA.kritis })
  const perServer = (arr) => [...new Set(arr.map((t) => t.server))].map((s) => `${s} ${angka(arr.filter((t) => t.server === s).length)}`).join(' · ')
  const total = (arr) => jumlahUang(arr)
  if (kritis.length) out.push({ id: 'sla-kritis', level: 'kritis', judul: `${angka(kritis.length)} unmatch lewat SLA T+${SLA.kritis}`, isi: `Senilai ${rupiah(total(kritis), true)}. ${perServer(kritis)}`, tab: 'data', fokus: { status: 'Unmatched', umur: 'kritis' }, sidik: kritis.length })
  if (warn.length) out.push({ id: 'sla-warn', level: 'peringatan', judul: `${angka(warn.length)} unmatch mendekati batas SLA (T+${SLA.peringatan} s.d. T+${SLA.kritis})`, isi: `Senilai ${rupiah(total(warn), true)}. ${perServer(warn)}`, tab: 'data', fokus: { status: 'Unmatched', umur: 'warn' }, sidik: warn.length })
  const nonaktif = db.modul.filter((m) => !m.aktif && /masih/i.test(m.statusTransaksi))
  if (nonaktif.length) out.push({ id: 'nonaktif-trx', level: 'kritis', judul: `${nonaktif.length} modul tidak aktif tetapi masih ada transaksi`, isi: nonaktif.slice(0, 4).map((m) => `${m.modul} (${m.server})`).join(', ') + (nonaktif.length > 4 ? ', …' : ''), tab: 'modul', fokus: { flag: 'nonaktif-trx' }, sidik: nonaktif.length })
  const mati = db.modul.filter((m) => m.aktif && /tidak jalan/i.test(m.statusRekon) && /masih/i.test(m.statusTransaksi))
  if (mati.length) out.push({ id: 'rekon-mati', level: 'peringatan', judul: `${mati.length} modul aktif tapi rekon sudah tidak jalan, padahal masih ada transaksi`, isi: mati.slice(0, 4).map((m) => `${m.modul} (${m.server})`).join(', ') + (mati.length > 4 ? ', …' : ''), tab: 'modul', fokus: { flag: 'rekon-mati' }, sidik: mati.length })
  // yang sedang diajukan ke ASP / EDA tidak dihitung sebagai belum ditindaklanjuti
  const nomBelum = usulan.selisihNominal.filter((x) => !x.konfirmasi && !x.pengajuan)
  if (nomBelum.length) out.push({ id: 'nominal', level: 'peringatan', judul: `${angka(nomBelum.length)} selisih nominal belum dikonfirmasi`, isi: 'MK cocok tapi nominal berbeda. Nominal tidak bisa di-match, cek lalu konfirmasi selisihnya.', tab: 'mk', fokus: { sub: 'nominal' }, sidik: nomBelum.length })
  if (usulan.unik.length) out.push({ id: 'mk', level: 'info', judul: `${angka(usulan.unik.length)} usulan match MK siap dikonfirmasi`, isi: `${angka(usulan.unik.filter((x) => x.tingkat === 'Pasti').length)} pasti, ${angka(usulan.unik.filter((x) => x.tingkat !== 'Pasti').length)} perlu dicek. Nominal sudah dicek sama persis.`, tab: 'mk', sidik: usulan.unik.length })
  if (usulan.ambigu.length) out.push({ id: 'mk-ambigu', level: 'info', judul: `${usulan.ambigu.length} kelompok MK perlu dipilih manual`, isi: 'Ada lebih dari satu calon pasangan dengan nominal yang sama.', tab: 'mk', fokus: { sub: 'ambigu' }, sidik: usulan.ambigu.length })
  out.forEach((a) => { a.sidik = Number(a.sidik ?? 1) })
  const urut = { kritis: 0, peringatan: 1, info: 2 }
  return out.sort((a, b) => urut[a.level] - urut[b.level])
}

function PopupAlert({ alerts, selesai, onTutup, onDibaca, onTindak, buka }) {
  useEffect(() => { const f = (e) => e.key === 'Escape' && onTutup(); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [onTutup])
  const [lihatSelesai, setLihatSelesai] = useState(false)
  const n = { kritis: 0, peringatan: 0, info: 0 }
  alerts.forEach((a) => n[a.level]++)
  const Ic = { kritis: AlertOctagon, peringatan: AlertTriangle, info: Info }
  const warna = (l) => (l === 'kritis' ? 'var(--err)' : l === 'peringatan' ? 'var(--gold)' : 'var(--accent)')
  return (
    <div className="ovl" onClick={(e) => e.target === e.currentTarget && onTutup()}>
      <div className="modal lg" role="dialog" aria-modal="true" aria-labelledby="alert-judul">
        <div className="modal-h alert-h">
          <Bell style={{ width: 26, height: 26, marginTop: 2 }} />
          <div>
            <h3 id="alert-judul">Alert & notifikasi prioritas</h3>
            <div className="sub">{n.kritis} kritis · {n.peringatan} peringatan · {n.info} info belum ditindaklanjuti. Diurutkan dari yang paling mendesak.</div>
          </div>
          <button className="x" onClick={onTutup} aria-label="Tutup"><X /></button>
        </div>
        <div className="modal-b">
          {!alerts.length && <div className="empty"><b>Semua sudah ditindaklanjuti</b>Tidak ada alert yang perlu ditangani saat ini.</div>}
          {alerts.map((a) => {
            const I = Ic[a.level]
            return (
              <div key={a.id} className={'al ' + a.level}>
                <I style={{ width: 22, height: 22, flex: 'none', color: warna(a.level) }} />
                <div style={{ minWidth: 0 }}>
                  <div className="t">{a.judul}</div>
                  <div className="d">{a.isi}</div>
                </div>
                <button className="btn sm act" onClick={() => onTindak(a)}>Tindak lanjuti <ArrowRight size={13} /></button>
              </div>
            )
          })}
          {selesai.length > 0 && <>
            <button className="btn sm" style={{ marginTop: 6 }} onClick={() => setLihatSelesai(!lihatSelesai)}>{lihatSelesai ? 'Sembunyikan' : 'Lihat'} yang sudah ditindaklanjuti ({selesai.length})</button>
            {lihatSelesai && selesai.map((a) => (
              <div key={a.id} className="al done">
                <CheckCircle2 style={{ width: 20, height: 20, flex: 'none', color: 'var(--ok)' }} />
                <div style={{ minWidth: 0 }}><div className="t">{a.judul}</div><div className="d">Sudah ditindaklanjuti. Muncul lagi kalau jumlahnya bertambah.</div></div>
                <button className="btn sm act" onClick={() => buka(a.tab, a.fokus || null)}>Buka <ArrowRight size={13} /></button>
              </div>
            ))}
          </>}
        </div>
        <div className="modal-f">
          <span className="muted" style={{ fontSize: 12, marginRight: 'auto' }}>Alert hilang setelah ditindaklanjuti atau masalahnya selesai, dan muncul lagi kalau ada kejadian baru.</span>
          <button className="btn" onClick={onTutup}>Tutup</button>
          {alerts.length > 0 && <button className="btn pri" onClick={onDibaca}>Tandai semua sudah ditindaklanjuti</button>}
        </div>
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>)
