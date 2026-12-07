import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Bell, RefreshCw, Moon, Sun, LogOut, Download, AlertTriangle, AlertOctagon, Info, X, ArrowRight, CheckCircle2 } from 'lucide-react'
import './style.css'
import {
  MODE_DEMO, supabase, SLA, sesiAktif, keluar, muatData, itemRekon, angka, rupiah, tgl, tambahHari, selisihHari, unduhCSV,
} from './lib.js'
import { cariUsulanMK, normalNama, uraiMK, mkDari } from './match.js'
import { TipLayer } from './tip.jsx'
import { Login, Ringkasan, MatchMK, StatusGL, UnitKerja, DataTransaksi, StatusModul, Riwayat } from './pages/MainDashboard.jsx'

const TABS = [
  ['ringkasan', 'Overview'],
  ['mk', 'Match Otomatis (MK)'],
  ['gl', 'Status GL/GNC'],
  ['unit', 'Unit Kerja'],
  ['data', 'Data Transaksi'],
  ['modul', 'Status Modul'],
  ['riwayat', 'Riwayat Match'],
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
    const kon = new Map(db.log.filter((l) => l.aksi === 'KONFIRMASI_NOMINAL' && !l.dibatalkan).map((l) => [l.internal_id + ':' + l.eksternal_id, l]))
    h.selisihNominal = h.selisihNominal.map((x) => ({ ...x, konfirmasi: kon.get(x.internal.id + ':' + x.eksternal.id) || null }))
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
  const alerts = useMemo(() => db ? hitungAlert(db, posisi, usulanSemua) : [], [db, posisi, usulanSemua])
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
  const buka = (tujuan, f = null) => { setTab(tujuan); setFokus(f); setPopup(false); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const tindakLanjut = (a) => {
    const n = { ...ack, [a.id]: a.sidik }
    setAck(n)
    try { localStorage.setItem(kunciAck, JSON.stringify(n)) } catch { /* abaikan */ }
    buka(a.tab, a.fokus || null)
  }

  const ctx = { db, user, items, trxF, posisi, rentang, filter, servers, usulan, kategori, toleransi, setToleransi, fokus, setFokus, buka, toast, muat, lolos, alerts: aktif }
  const nMK = usulan.unik.length + usulan.ambigu.length
  const nKritis = aktif.filter((a) => a.level === 'kritis').length
  const sumberGagal = db?.sumber.filter((s) => !s.ok) || []

  return (
    <>
      <header className="head">
        <div className="wrap">
          <div className="tt">
            <div className="eyebrow">E-Channel Operation · Rekonsiliasi IRS</div>
            <h1>Dashboard Monitoring Rekon</h1>
            <div className="head-meta">
              {MODE_DEMO && <span className="pill demo"><AlertTriangle className="ico" />Mode demo: data contoh, belum tersambung Supabase</span>}
              <span className={'pill ' + (sumberGagal.length ? 'err' : '')}><span className="dot" />
                {db ? <>{servers.length} server · <b>{angka(db.trx.length)}</b> baris transaksi · posisi data <b>{tgl(posisi)}</b></> : 'Memuat data…'}
              </span>
              {diperbarui && <span className="pill">Dimuat {diperbarui.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>}
              <span className="pill"><b>{user.nama}</b> · {user.peran}</span>
            </div>
            <div className="head-meta">
              <button className="btn" onClick={() => setPopup(true)} title="Alert & notifikasi">
                <Bell className="ico" /> Alert & notifikasi
                {aktif.length > 0 && <span className="cnt">{aktif.length}</span>}
              </button>
              <button className="btn" onClick={() => muat()} disabled={memuat}><RefreshCw className="ico" /> Muat ulang</button>
              <button className="btn" onClick={() => unduhItems(items)} disabled={!db}><Download className="ico" /> Unduh Excel</button>
              <button className="btn" onClick={() => setTema(tema === 'dark' ? 'light' : 'dark')}>{tema === 'dark' ? <Sun className="ico" /> : <Moon className="ico" />}{tema === 'dark' ? 'Light mode' : 'Night mode'}</button>
              <button className="btn" onClick={onKeluar}><LogOut className="ico" /> Keluar</button>
            </div>
          </div>
          <img className="logo" src="/mandiri-logo.png" alt="Bank Mandiri" />
        </div>
      </header>

      <div className="bar">
        <div className="wrap">
          <nav className="tabs" role="tablist">
            {TABS.map(([k, l]) => (
              <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => buka(k)}>
                {l}
                {k === 'mk' && nMK > 0 && <span className="n">{angka(nMK)}</span>}
                {k === 'ringkasan' && nKritis > 0 && <span className="n err">{nKritis} kritis</span>}
              </button>
            ))}
          </nav>
          <div className="row">
            <span className="lbl">Periode</span>
            <div className="chips">
              {PERIODE.map(([k, l]) => <button key={k} className="chip" aria-pressed={filter.periode === k} onClick={() => setFilter({ ...filter, periode: k, dari: filter.dari || tambahHari(posisi, -6), sampai: filter.sampai || posisi })}>{l}</button>)}
            </div>
            {filter.periode === 'rentang' && <>
              <input type="date" value={filter.dari} max={filter.sampai || undefined} onChange={(e) => setFilter({ ...filter, dari: e.target.value })} aria-label="Dari tanggal" />
              <span className="muted">s.d.</span>
              <input type="date" value={filter.sampai} min={filter.dari || undefined} onChange={(e) => setFilter({ ...filter, sampai: e.target.value })} aria-label="Sampai tanggal" />
            </>}
            <span className="plabel">{rentang[0] ? `${tgl(rentang[0], false)} – ${tgl(rentang[1])}` : 'Semua tanggal'}</span>
            <span className="lbl" style={{ marginLeft: 6 }}>Server</span>
            <div className="chips">
              {['Semua', ...servers].map((s) => <button key={s} className="chip" aria-pressed={filter.server === s} onClick={() => setFilter({ ...filter, server: s })}>{s}</button>)}
            </div>
            <span className="spacer" />
            {(filter.periode !== 'semua' || filter.server !== 'Semua') && <button className="btn sm" onClick={() => setFilter({ periode: 'semua', dari: '', sampai: '', server: 'Semua' })}>Reset filter</button>}
          </div>
        </div>
      </div>

      <main className="wrap">
        {galat && <div className="err-box"><b>Gagal memuat data:</b> {galat}. <button className="btn sm" onClick={() => muat()}>Coba lagi</button></div>}
        {!db && memuat && <div className="card empty"><div className="spin dk" /><div style={{ marginTop: 10 }}>Memuat data rekon…</div></div>}
        {db && <>
          {tab === 'ringkasan' && <Ringkasan {...ctx} />}
          {tab === 'mk' && <MatchMK {...ctx} />}
          {tab === 'gl' && <StatusGL {...ctx} />}
          {tab === 'unit' && <UnitKerja {...ctx} />}
          {tab === 'data' && <DataTransaksi {...ctx} />}
          {tab === 'modul' && <StatusModul {...ctx} />}
          {tab === 'riwayat' && <Riwayat {...ctx} />}
        </>}
      </main>

      {popup && <PopupAlert alerts={aktif} selesai={selesai} onTutup={() => setPopup(false)} onDibaca={tandaiDibaca} onTindak={tindakLanjut} buka={buka} />}
      <div className="toasts">{toasts.map((t) => <div key={t.id} className={'toast ' + (t.jenis === 'err' ? 'err' : '')}>{t.pesan}</div>)}</div>
      <TipLayer />
    </>
  )
}

function unduhItems(items) {
  unduhCSV('rekon_item.csv', [
    ['ID', (r) => r.id], ['Tanggal', (r) => r.tanggal], ['Server', (r) => r.server], ['Sisi', (r) => r.sisi], ['Modul', (r) => r.modul],
    ['Unit kerja', (r) => r.unit_kerja], ['Nominal', (r) => r.nominal], ['Referensi', (r) => r.referensi], ['Status', (r) => r.status],
    ['Alasan', (r) => r.alasan], ['Metode match', (r) => r.metode_match], ['Di-match oleh', (r) => r.matched_by],
  ], items)
}

// ---------------------------------------------------------------------
// ALERT. Setiap alert punya "sidik" (jumlah kejadian). Kalau jumlahnya
// naik dari yang terakhir dibaca, alert dianggap baru dan pop-up muncul lagi.
// ---------------------------------------------------------------------
function hitungAlert(db, posisi, usulan) {
  const out = []
  for (const s of db.sumber) if (!s.ok) out.push({ id: 'sumber-' + s.server, level: 'kritis', judul: `Data server ${s.server} gagal dimuat`, isi: s.pesan, tab: 'modul' })
  const un = itemRekon(db.trx).filter((t) => t.status === 'Unmatched')
  const kritis = un.filter((t) => selisihHari(posisi, t.tanggal) > SLA.kritis)
  const warn = un.filter((t) => { const u = selisihHari(posisi, t.tanggal); return u >= SLA.peringatan && u <= SLA.kritis })
  const perServer = (arr) => [...new Set(arr.map((t) => t.server))].map((s) => `${s} ${angka(arr.filter((t) => t.server === s).length)}`).join(' · ')
  const total = (arr) => arr.reduce((a, t) => a + t.nominal, 0)
  if (kritis.length) out.push({ id: 'sla-kritis', level: 'kritis', judul: `${angka(kritis.length)} unmatch lewat SLA T+${SLA.kritis}`, isi: `Senilai ${rupiah(total(kritis), true)}. ${perServer(kritis)}`, tab: 'data', fokus: { status: 'Unmatched', umur: 'kritis' }, sidik: kritis.length })
  if (warn.length) out.push({ id: 'sla-warn', level: 'peringatan', judul: `${angka(warn.length)} unmatch mendekati batas SLA (T+${SLA.peringatan} s.d. T+${SLA.kritis})`, isi: `Senilai ${rupiah(total(warn), true)}. ${perServer(warn)}`, tab: 'data', fokus: { status: 'Unmatched', umur: 'warn' }, sidik: warn.length })
  const nonaktif = db.modul.filter((m) => !m.aktif && /masih/i.test(m.statusTransaksi))
  if (nonaktif.length) out.push({ id: 'nonaktif-trx', level: 'kritis', judul: `${nonaktif.length} modul tidak aktif tetapi masih ada transaksi`, isi: nonaktif.slice(0, 4).map((m) => `${m.modul} (${m.server})`).join(', ') + (nonaktif.length > 4 ? ', …' : ''), tab: 'modul', fokus: { flag: 'nonaktif-trx' }, sidik: nonaktif.length })
  const mati = db.modul.filter((m) => m.aktif && /tidak jalan/i.test(m.statusRekon) && /masih/i.test(m.statusTransaksi))
  if (mati.length) out.push({ id: 'rekon-mati', level: 'peringatan', judul: `${mati.length} modul aktif tapi rekon sudah tidak jalan, padahal masih ada transaksi`, isi: mati.slice(0, 4).map((m) => `${m.modul} (${m.server})`).join(', ') + (mati.length > 4 ? ', …' : ''), tab: 'modul', fokus: { flag: 'rekon-mati' }, sidik: mati.length })
  const nomBelum = usulan.selisihNominal.filter((x) => !x.konfirmasi)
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
