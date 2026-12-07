import { Fragment, useEffect, useMemo, useState } from 'react'
import {
  Lock, Mail, Eye, EyeOff, ShieldCheck, Zap, Bell, CheckCircle2, AlertTriangle, AlertOctagon, Server, Users, Clock,
  ArrowRight, Download, Search, X, Undo2, Info, Check,
} from 'lucide-react'
import {
  MODE_DEMO, SLA, masuk, lupaSandi, daftarAkunDemo, SANDI_DEMO, bolehMatch, konfirmasiMatch, batalkanMatch,
  ringkas, kelompok, angka, persen, rupiah, tgl, waktu, selisihHari, unduhCSV, konfirmasiSelisih,
} from './lib.js'
import { AMBANG_MIRIP, SERVER_REKON, mkDari, statusGL, uraiMK } from './match.js'
import { tip } from './tip.jsx'

const W = { acc: '#3a63d6', or: '#E0662A', ok: '#1f9d6b', err: '#d64545', warn: '#e09a00', neu: '#8a94a8' }
const SRV_HEX = ['#3a63d6', '#E0662A', '#1f9d6b', '#8f75e6']

const KAT = {
  mk: ['Kandidat MK (MK beda tulis)', '#2A4BA8'],
  nominal: ['Selisih nominal (tidak bisa di-match)', '#E0662A'],
  int: ['Hanya ada di internal', '#e09a00'],
  eks: ['Hanya ada di eksternal', '#8f75e6'],
}
const katDari = (kategori, t) => kategori.get(t.id) || (t.sisi === 'INTERNAL' ? 'int' : 'eks')
const SRV_WARNA = ['', 'c1', 'c2', 'c3']

// =====================================================================
// KOMPONEN KECIL
// =====================================================================
function Kpi({ t, v, s, warna = '', onClick, tp }) {
  const Tag = onClick ? 'button' : 'div'
  return <Tag className={'kpi ' + warna} onClick={onClick} {...tip(tp)}><div className="t">{t}</div><div className="v">{v}</div><div className="s">{s}</div></Tag>
}
function Modal({ judul, sub, onTutup, children, kaki, lebar }) {
  useEffect(() => { const f = (e) => e.key === 'Escape' && onTutup(); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [onTutup])
  return (
    <div className="ovl" onClick={(e) => e.target === e.currentTarget && onTutup()}>
      <div className={'modal ' + (lebar ? 'lg' : '')} role="dialog" aria-modal="true">
        <div className="modal-h"><div><h3>{judul}</h3>{sub && <div className="sub">{sub}</div>}</div><button className="x" onClick={onTutup} aria-label="Tutup"><X /></button></div>
        <div className="modal-b">{children}</div>
        {kaki && <div className="modal-f">{kaki}</div>}
      </div>
    </div>
  )
}
function Drawer({ judul, sub, onTutup, children }) {
  useEffect(() => { const f = (e) => e.key === 'Escape' && onTutup(); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [onTutup])
  return (
    <>
      <div className="ovl" style={{ background: 'rgba(10,17,40,.35)' }} onClick={onTutup} />
      <aside className="drawer" role="dialog" aria-modal="true">
        <div className="modal-h"><div><h3>{judul}</h3>{sub && <div className="sub">{sub}</div>}</div><button className="x" onClick={onTutup} aria-label="Tutup"><X /></button></div>
        <div className="modal-b" style={{ flex: 1 }}>{children}</div>
      </aside>
    </>
  )
}
function Pager({ hal, setHal, total, per }) {
  const n = Math.max(1, Math.ceil(total / per))
  if (total <= per) return <div className="pager">{angka(total)} baris</div>
  return (
    <div className="pager">
      <span>{angka(hal * per + 1)}–{angka(Math.min(total, (hal + 1) * per))} dari {angka(total)}</span>
      <button className="btn sm" disabled={hal === 0} onClick={() => setHal(0)}>«</button>
      <button className="btn sm" disabled={hal === 0} onClick={() => setHal(hal - 1)}>‹ Sebelumnya</button>
      <span>Hal. {hal + 1} / {n}</span>
      <button className="btn sm" disabled={hal >= n - 1} onClick={() => setHal(hal + 1)}>Berikutnya ›</button>
      <button className="btn sm" disabled={hal >= n - 1} onClick={() => setHal(n - 1)}>»</button>
    </div>
  )
}
function StatusBadge({ s }) {
  return s === 'Matched' ? <span className="badge ok"><CheckCircle2 size={12} />Matched</span> : <span className="badge err"><AlertTriangle size={12} />Unmatched</span>
}
function Umur({ hari }) {
  if (hari > SLA.kritis) return <span className="badge err">{hari} hari · lewat SLA</span>
  if (hari >= SLA.peringatan) return <span className="badge warn">{hari} hari</span>
  return <span className="badge mut">hari ini</span>
}
// Sorot huruf yang berbeda antara dua nama modul (LCS per karakter).
function diff(a, b) {
  const n = a.length, m = b.length
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
  const ka = [], kb = []
  let i = 0, j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) { ka.push([a[i], 0]); kb.push([b[j], 0]); i++; j++ }
    else if (L[i + 1][j] >= L[i][j + 1]) ka.push([a[i++], 1])
    else kb.push([b[j++], 1])
  }
  while (i < n) ka.push([a[i++], 1])
  while (j < m) kb.push([b[j++], 1])
  const gabung = (arr, cls) => {
    const out = []
    for (const [c, d] of arr) { const l = out[out.length - 1]; if (l && l.d === d) l.s += c; else out.push({ s: c, d }) }
    return out.map((x, k) => x.d ? <mark key={k} className={cls}>{x.s === ' ' ? '␣' : x.s}</mark> : <span key={k}>{x.s}</span>)
  }
  return [gabung(ka, 'diff-del'), gabung(kb, 'diff-add')]
}
function NamaBanding({ a, b }) {
  const [da, dbb] = useMemo(() => diff(a, b), [a, b])
  return (
    <div className="nm">
      <span className="s">Internal</span><span className="v mono">{da}</span>
      <span className="s">Eksternal</span><span className="v mono">{dbb}</span>
    </div>
  )
}
function Skor({ x }) {
  return <span className={'score has-tip ' + (x.tingkat === 'Pasti' ? '' : 'sd')} {...tip({ judul: x.tingkat === 'Pasti' ? 'Pasti (100%)' : `Perlu dicek (${(x.skor * 100).toFixed(0)}%)`, sub: x.tingkat === 'Pasti' ? 'Boleh dipilih sekaligus' : 'Cek ke data sumber, centang satu per satu', baris: (x.alasan || []).map((a) => ({ w: W.ok, l: a, v: '' })) })}><span className="m"><i style={{ width: x.skor * 100 + '%' }} /></span>{x.tingkat === 'Pasti' ? '100%' : (x.skor * 100).toFixed(0) + '%'} · {x.tingkat}</span>
}

// Apa yang salah tulis di sisi eksternal dan seharusnya apa (acuan: MK internal).
function Koreksi({ daftar }) {
  if (!daftar?.length) return null
  return (
    <div className="kor">
      <div className="kor-t">Yang salah di eksternal</div>
      {daftar.map((r) => (
        <div key={r.bagian} className="kor-i">
          <span className="kor-b">{r.bagian}</span>
          <span className="mono kor-s">{r.salah || '(kosong)'}</span>
          <ArrowRight size={12} />
          <span className="mono kor-ok">{r.benar || '(kosong)'}</span>
          <span className="kor-j">{r.jenis}</span>
        </div>
      ))}
    </div>
  )
}

// Komponen MK yang dibaca sistem (grup, produk, GL/GNC, cabang, mata uang, jenis rekon).
function Komponen({ mk }) {
  const u = useMemo(() => uraiMK(mk), [mk])
  const isi = [['Grup', u.grup && [u.grup]], ['Produk', u.produk], ['GL/GNC', u.gl], ['Cabang', u.cabang], ['Uang', u.uang], ['Jenis', u.jenis], ['Kode', u.kode]].filter(([, v]) => v && v.length)
  if (!isi.length) return null
  return <div className="komp">{isi.map(([k, v]) => <span key={k}><i>{k}</i> {v.join(', ')}</span>)}</div>
}

// =====================================================================
// LOGIN
// =====================================================================
export function Login({ onMasuk }) {
  const [email, setEmail] = useState('')
  const [sandi, setSandi] = useState('')
  const [lihat, setLihat] = useState(false)
  const [galat, setGalat] = useState('')
  const [info, setInfo] = useState('')
  const [proses, setProses] = useState(false)
  const kirim = async (e) => {
    e.preventDefault(); setGalat(''); setInfo(''); setProses(true)
    try { onMasuk(await masuk(email, sandi)) } catch (er) { setGalat(er.message) } finally { setProses(false) }
  }
  const lupa = async () => {
    setGalat(''); setInfo('')
    if (!email) return setGalat('Isi email dulu, lalu klik "Lupa kata sandi".')
    try { await lupaSandi(email); setInfo(MODE_DEMO ? 'Mode demo: reset kata sandi tidak tersedia.' : 'Kalau email terdaftar, tautan reset kata sandi sudah dikirim.') } catch (er) { setGalat(er.message) }
  }
  return (
    <div className="login">
      <div className="login-l">
        <img src="/mandiri-logo.png" alt="Bank Mandiri" style={{ height: 96, width: 'auto', alignSelf: 'flex-start', margin: '-20px 0 0 -16px', filter: 'brightness(0) invert(1)' }} />
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div className="eyebrow" style={{ color: '#c9d6f7' }}>E-Channel Operation</div>
          <h1>Monitoring Rekonsiliasi IRS</h1>
          <p>Status modul, keterlambatan, dan hasil match/unmatch dari semua server rekon dalam satu tampilan.</p>
        </div>
        <div className="feat">
          <div><ShieldCheck size={18} /> Hanya user terverifikasi yang diaktifkan admin</div>
          <div><Zap size={18} /> Usulan match otomatis untuk nama modul tidak sesuai (MK)</div>
          <div><Bell size={18} /> Alert prioritas saat unmatch lewat SLA</div>
        </div>
      </div>
      <div className="login-r">
        <form className="login-box" onSubmit={kirim}>
          <h2>Masuk</h2>
          <p className="muted" style={{ marginTop: 0, marginBottom: 22 }}>Gunakan akun yang sudah diverifikasi dan diaktifkan admin.</p>
          {galat && <div className="err-box" role="alert">{galat}</div>}
          {info && <div className="info-box" style={{ marginTop: 0, marginBottom: 14 }}>{info}</div>}
          <div className="field">
            <label htmlFor="em">Email</label>
            <div style={{ position: 'relative' }}>
              <Mail size={18} className="muted" style={{ position: 'absolute', left: 12, top: 12 }} />
              <input id="em" type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@bankmandiri.co.id" style={{ width: '100%', paddingLeft: 38 }} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="pw">Kata sandi</label>
            <div style={{ position: 'relative' }}>
              <Lock size={18} className="muted" style={{ position: 'absolute', left: 12, top: 12 }} />
              <input id="pw" type={lihat ? 'text' : 'password'} required autoComplete="current-password" value={sandi} onChange={(e) => setSandi(e.target.value)} style={{ width: '100%', paddingLeft: 38, paddingRight: 40 }} />
              <button type="button" className="x" style={{ position: 'absolute', right: 4, top: 6 }} onClick={() => setLihat(!lihat)} aria-label="Lihat kata sandi">{lihat ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            </div>
          </div>
          <div className="row" style={{ justifyContent: 'flex-end', marginBottom: 16 }}>
            <button type="button" className="btn ghost sm" onClick={lupa}>Lupa kata sandi?</button>
          </div>
          <button className="btn pri" style={{ width: '100%', justifyContent: 'center', padding: '11px 14px', fontSize: 14 }} disabled={proses}>
            {proses ? <span className="spin" /> : <>Masuk <ArrowRight size={16} /></>}
          </button>
          {MODE_DEMO && (
            <div className="info-box">
              <b>Mode demo</b> (Supabase belum diisi di .env). Akun contoh, kata sandi <span className="mono">{SANDI_DEMO}</span>:
              <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
                {daftarAkunDemo.map((a) => <button type="button" key={a.email} className="btn sm" style={{ justifyContent: 'space-between' }} onClick={() => { setEmail(a.email); setSandi(SANDI_DEMO) }}><span className="mono">{a.email}</span><span className="badge acc">{a.peran}</span></button>)}
              </div>
            </div>
          )}
          <p className="muted" style={{ fontSize: 12, marginTop: 24 }}>Belum punya akun? Minta admin rekon ECO membuatkan dan mengaktifkan akun Anda. Pendaftaran mandiri tidak dibuka.</p>
        </form>
      </div>
    </div>
  )
}

// =====================================================================
// RINGKASAN
// =====================================================================
export function Ringkasan({ db, items, servers, filter, usulan, kategori, posisi, buka, alerts }) {
  const s = ringkas(items)
  const un = items.filter((t) => t.status === 'Unmatched')
  const srvTampil = filter.server === 'Semua' ? servers : [filter.server]
  const perKat = Object.keys(KAT).map((k) => { const a = un.filter((t) => katDari(kategori, t) === k); return { k, n: a.length, nom: a.reduce((x, t) => x + t.nominal, 0) } })
  const harian = useMemo(() => {
    const g = kelompok(items, 'tanggal')
    return [...g.keys()].sort().map((d) => { const r = ringkas(g.get(d)); return { d, ...r } })
  }, [items])
  const maxH = Math.max(1, ...harian.map((h) => h.total))
  const perUnit = [...kelompok(un, (t) => t.unit_kerja || '(tanpa unit)')].map(([u, a]) => ({ u, n: a.length })).sort((a, b) => b.n - a.n)
  const perSrv = srvTampil.map((sv) => ({ sv, r: ringkas(items.filter((t) => t.server === sv)) })).sort((a, b) => b.r.unmatched - a.r.unmatched)
  const tertua = un.reduce((m, t) => (!m || t.tanggal < m.tanggal ? t : m), null)
  const kritis = alerts.filter((a) => a.level === 'kritis')
  const srvUrut = srvTampil.map((sv, k) => ({ sv, w: SRV_HEX[servers.indexOf(sv) % 4] || SRV_HEX[k % 4], r: ringkas(items.filter((t) => t.server === sv)) }))
  const katBaris = (arr) => Object.keys(KAT).map((k) => { const a = arr.filter((t) => katDari(kategori, t) === k); return a.length ? { w: KAT[k][1], l: KAT[k][0], v: `${angka(a.length)} · ${rupiah(a.reduce((x, t) => x + t.nominal, 0), true)}` } : null }).filter(Boolean)
  const nPasti = usulan.unik.filter((x) => x.tingkat === 'Pasti').length
  const unitRingkas = useMemo(() => hitungUnit(items), [items])

  return (
    <>
      <div className="kpis">
        <Kpi t="Item rekon" v={angka(s.total)} s={<>pasangan matched + baris unmatched</>} tp={{ judul: 'Item rekon per server', sub: `${angka(s.total)} item`, baris: srvUrut.map((x) => ({ w: x.w, l: x.sv, v: angka(x.r.total) })), catatan: 'Satu pasangan Matched dihitung 1, satu baris Unmatched dihitung 1.' }} />
        <Kpi t="Matched" warna="ok" v={angka(s.matched)} s={<>senilai <b>{rupiah(s.nominalMatched, true)}</b></>} tp={{ judul: 'Matched per server', sub: rupiah(s.nominalMatched), baris: srvUrut.map((x) => ({ w: x.w, l: x.sv, v: `${angka(x.r.matched)} · ${rupiah(x.r.nominalMatched, true)}` })) }} />
        <Kpi t="Unmatched" warna="err" v={angka(s.unmatched)} s={<>senilai <b>{rupiah(s.nominalUnmatched, true)}</b></>} onClick={() => buka('data', { status: 'Unmatched' })} tp={{ judul: 'Unmatched per penyebab', sub: rupiah(s.nominalUnmatched), baris: [...katBaris(un), ...srvUrut.map((x) => ({ w: x.w, l: x.sv, v: angka(x.r.unmatched) }))], catatan: 'Klik untuk membuka daftar transaksi unmatched.' }} />
        <Kpi t="Matching rate" warna="orange" v={persen(s.rate, 2)} s={<>{angka(s.matched)} dari {angka(s.total)} item</>} tp={{ judul: 'Matching rate per server', baris: srvUrut.map((x) => ({ w: x.w, l: x.sv, v: x.r.total ? persen(x.r.rate, 2) : '-' })), catatan: 'Item Matched dibagi semua item.' }} />
        <Kpi t="Usulan MK" warna="warn" v={angka(usulan.unik.length)} s={<>{usulan.ambigu.length} kelompok perlu dipilih · <b>buka →</b></>} onClick={() => buka('mk')} tp={{ judul: 'Match otomatis MK', baris: [{ w: W.ok, l: 'Pasti', v: angka(nPasti) }, { w: W.warn, l: 'Perlu dicek', v: angka(usulan.unik.length - nPasti) }, { w: W.acc, l: 'Perlu pilih manual', v: angka(usulan.ambigu.length) }, { w: W.or, l: 'Selisih nominal (tidak bisa di-match)', v: angka(usulan.selisihNominal.length) }, { w: W.neu, l: 'Ditolak sistem', v: angka(usulan.ditolak.length) }], catatan: 'Semua usulan perlu dikonfirmasi. Klik untuk membuka.' }} />
      </div>

      {kritis.length > 0 && (
        <div className="card" style={{ borderColor: 'var(--err)', background: 'var(--err-soft)' }}>
          <div className="row"><AlertOctagon color="var(--err)" /><b>{kritis.length} alert kritis:</b> {kritis.map((a) => a.judul).join(' · ')}</div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))', gap: 14, marginBottom: 14 }}>
        {srvTampil.map((sv) => {
          const a = items.filter((t) => t.server === sv), r = ringkas(a), u = a.filter((t) => t.status === 'Unmatched')
          const mods = db.modul.filter((m) => m.server === sv)
          const src = db.sumber.find((x) => x.server === sv)
          return (
            <div key={sv} className={'srv ' + SRV_WARNA[servers.indexOf(sv) % 4]}>
              <div className="srv-h"><Server size={22} /><div><div className="code">{sv}</div><div className="nm">{angka(mods.length)} modul · {angka(mods.filter((m) => m.aktif).length)} aktif</div></div>
                <span className="per">{src && !src.ok ? 'Gagal dimuat' : persen(r.rate, 2) + ' match'}</span></div>
              <div className="srv-b">
                <div className="hero">
                  <div className="box has-tip" {...tip({ judul: `${sv} · frekuensi`, sub: `${angka(r.total)} item rekon`, baris: [{ w: W.ok, l: 'Matched', v: `${angka(r.matched)} · ${rupiah(r.nominalMatched, true)}` }, { w: W.err, l: 'Unmatched', v: `${angka(r.unmatched)} · ${rupiah(r.nominalUnmatched, true)}` }, { l: 'Unmatched internal', v: angka(u.filter((t) => t.sisi === 'INTERNAL').length) }, { l: 'Unmatched eksternal', v: angka(u.filter((t) => t.sisi === 'EKSTERNAL').length) }, { l: 'Matching rate', v: persen(r.rate, 2) }] })}><div className="lab">Frekuensi</div><div className="big">{angka(r.total)}</div><div className="sm"><b>{angka(r.matched)}</b> matched</div></div>
                  <div className="box has-tip" {...tip({ judul: `${sv} · unmatched`, sub: `${angka(r.unmatched)} baris · ${rupiah(r.nominalUnmatched)}`, baris: katBaris(u) })}><div className="lab">Unmatched</div><div className="big" style={{ color: r.unmatched ? 'var(--err)' : undefined }}>{angka(r.unmatched)}</div><div className="sm"><b>{rupiah(r.nominalUnmatched, true)}</b></div></div>
                </div>
                <div>
                  <div className="sec-t">Penyebab unmatch <span>{angka(u.length)} baris</span></div>
                  <div className="mix">{u.length ? Object.keys(KAT).map((k) => { const a = u.filter((t) => katDari(kategori, t) === k), n = a.length; return n ? <i key={k} {...tip({ judul: KAT[k][0], sub: sv, baris: [{ w: KAT[k][1], l: 'Baris', v: `${angka(n)} (${persen((n / u.length) * 100)})` }, { l: 'Nominal', v: rupiah(a.reduce((x, t) => x + t.nominal, 0)) }] })} style={{ flex: n, background: KAT[k][1] }} /> : null }) : <i style={{ flex: 1, background: 'var(--ok)' }} {...tip({ judul: sv, sub: 'Tidak ada unmatch' })} />}</div>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <div className="g2">
        <div className="card">
          <div className="card-h"><div><h2>Frekuensi per hari</h2><div className="sub">Item rekon per tanggal transaksi. Arahkan kursor ke batang untuk angka lengkap.</div></div>
            <div className="lg"><span><i style={{ background: 'var(--accent)' }} />Matched</span><span><i style={{ background: 'var(--orange)' }} />Unmatched</span></div></div>
          {harian.length ? <>
            <div className="chart">
              {harian.map((h) => (
                <div className="col" key={h.d} {...tip({ judul: tgl(h.d), sub: `Total ${angka(h.total)} item`, baris: [{ w: 'var(--accent)', l: 'Matched', v: angka(h.matched) }, { w: 'var(--orange)', l: 'Unmatched', v: angka(h.unmatched) }, { l: 'Matching rate', v: persen(h.rate, 2) }, { l: 'Nominal unmatched', v: rupiah(h.nominalUnmatched, true) }] })}>
                  <i className="u" style={{ height: (h.unmatched / maxH) * 100 + '%' }} />
                  <i style={{ height: (h.matched / maxH) * 100 + '%' }} />
                </div>
              ))}
            </div>
            <div className="xax">{harian.map((h, k) => <span key={h.d}>{k % Math.ceil(harian.length / 12) === 0 ? tgl(h.d, false) : ''}</span>)}</div>
          </> : <div className="empty">Tidak ada data di periode ini.</div>}
        </div>
        <div className="card">
          <div className="card-h"><div><h2>Komposisi unmatch</h2><div className="sub">Klik kategori untuk melihat transaksinya.</div></div><span className="badge mut">{angka(un.length)} baris</span></div>
          <div className="mix" style={{ height: 18 }}>{perKat.map((x) => x.n ? <i key={x.k} {...tip({ judul: KAT[x.k][0], sub: `${persen((x.n / un.length) * 100)} dari unmatched`, baris: [{ w: KAT[x.k][1], l: 'Baris', v: angka(x.n) }, { l: 'Nominal', v: rupiah(x.nom) }, ...srvTampil.map((sv, k) => ({ w: SRV_HEX[servers.indexOf(sv) % 4] || SRV_HEX[k % 4], l: sv, v: angka(un.filter((t) => t.server === sv && katDari(kategori, t) === x.k).length) }))] })} style={{ flex: x.n, background: KAT[x.k][1] }} /> : null)}</div>
          <div className="legend" style={{ gridTemplateColumns: '1fr' }}>
            {perKat.map((x) => (
              <div key={x.k} style={{ cursor: 'pointer' }} {...tip({ judul: KAT[x.k][0], baris: srvTampil.map((sv, k) => { const a = un.filter((t) => t.server === sv && katDari(kategori, t) === x.k); return { w: SRV_HEX[servers.indexOf(sv) % 4] || SRV_HEX[k % 4], l: sv, v: `${angka(a.length)} · ${rupiah(a.reduce((z, t) => z + t.nominal, 0), true)}` } }), catatan: x.k === 'nominal' ? 'Nominal tidak bisa di-match. Klik untuk melihat dan mengunduh daftarnya.' : 'Klik untuk melihat transaksinya.' })} onClick={() => buka(x.k === 'mk' ? 'mk' : x.k === 'nominal' ? 'mk' : 'data', x.k === 'nominal' ? { sub: 'nominal' } : x.k === 'mk' ? null : { status: 'Unmatched', kat: x.k })}>
                <i style={{ background: KAT[x.k][1] }} /><span>{KAT[x.k][0]}</span><b>{un.length ? persen((x.n / un.length) * 100) : '0%'}</b><em>{angka(x.n)} · {rupiah(x.nom, true)}</em>
              </div>
            ))}
          </div>
          <div className="howto" style={{ marginTop: 12, marginBottom: 0 }}>
            <b>Kandidat MK</b> bisa di-match di tab Match Otomatis setelah dikonfirmasi. <b>Selisih nominal</b> tidak bisa di-match, hanya ditandai dan bisa diunduh.
          </div>
        </div>
      </div>

      <div className="g2">
        <TopUnit units={unitRingkas} jenis="frek" posisi={posisi} onPilih={(u) => buka('unit', { unit: u })} />
        <TopUnit units={unitRingkas} jenis="un" posisi={posisi} onPilih={(u) => buka('unit', { unit: u })} />
      </div>

      <div className="g2">
        <div className="card">
          <div className="card-h"><h2>Insight utama</h2><span className="badge mut">posisi {tgl(posisi)}</span></div>
          <div className="ins-list">
            {perSrv[0] && <button className="insight" onClick={() => buka('data', { status: 'Unmatched', server: perSrv[0].sv })}><span className="ic"><Server size={18} /></span><div><div className="k">Server unmatch terbanyak</div><div className="d"><b>{perSrv[0].sv}</b> dengan {angka(perSrv[0].r.unmatched)} unmatched ({rupiah(perSrv[0].r.nominalUnmatched, true)}), matching rate {persen(perSrv[0].r.rate, 2)}.</div></div></button>}
            {perUnit[0] && <button className="insight" onClick={() => buka('unit', { unit: perUnit[0].u })}><span className="ic"><Users size={18} /></span><div><div className="k">Unit kerja unmatch terbanyak</div><div className="d"><b>{perUnit[0].u}</b> dengan {angka(perUnit[0].n)} unmatched. Total {perUnit.length} unit punya unmatch.</div></div></button>}
            {tertua && <button className={'insight ' + (selisihHari(posisi, tertua.tanggal) > SLA.kritis ? 'err' : 'warn')} onClick={() => buka('data', { status: 'Unmatched', umur: 'kritis' })}><span className="ic"><Clock size={18} /></span><div><div className="k">Unmatch tertua</div><div className="d">Sejak <b>{tgl(tertua.tanggal)}</b> ({selisihHari(posisi, tertua.tanggal)} hari), modul <b>{tertua.modul}</b> di {tertua.server}.</div></div></button>}
            <button className="insight ok" onClick={() => buka('mk')}><span className="ic"><Zap size={18} /></span><div><div className="k">Bisa diselesaikan sekarang</div><div className="d"><b>{angka(usulan.unik.length)}</b> usulan MK dengan nominal sama persis, {angka(usulan.unik.filter((x) => x.tingkat === 'Pasti').length)} di antaranya pasti.</div></div></button>
            {usulan.selisihNominal.length > 0 && <button className="insight warn" onClick={() => buka('mk', { sub: 'nominal' })}><span className="ic"><AlertTriangle size={18} /></span><div><div className="k">Selisih nominal</div><div className="d"><b>{angka(usulan.selisihNominal.length)}</b> pasangan selisih nominal, total selisih {rupiah(usulan.selisihNominal.reduce((a, x) => a + Math.abs(x.selisih), 0), true)}.</div></div></button>}
          </div>
        </div>
        <div className="navy" style={{ marginBottom: 0 }}>
          <h2>Status modul per server</h2>
          <div className="sub">Dari tabel status modul IRS. Klik tab Status Modul untuk rincian.</div>
          <div style={{ overflowX: 'auto' }}><table>
            <thead><tr><th>Server</th><th>Modul</th><th>Aktif</th><th>Tidak aktif</th><th>Rekon tidak jalan</th><th>Match rate</th></tr></thead>
            <tbody>
              {srvTampil.map((sv) => {
                const m = db.modul.filter((x) => x.server === sv), r = ringkas(items.filter((t) => t.server === sv))
                return (
                  <tr key={sv}>
                    <td><b style={{ color: '#fff' }}>{sv}</b></td><td>{angka(m.length)}</td><td>{angka(m.filter((x) => x.aktif).length)}</td>
                    <td>{angka(m.filter((x) => !x.aktif).length)}</td><td>{angka(m.filter((x) => /tidak jalan/i.test(x.statusRekon)).length)}</td>
                    <td>{r.total ? persen(r.rate, 2) : '-'}<span className="bars" {...tip({ judul: sv, sub: `Matching rate ${r.total ? persen(r.rate, 2) : '-'}`, baris: [{ w: '#5B8DEF', l: 'Matched', v: angka(r.matched) }, { w: '#f08a52', l: 'Unmatched', v: angka(r.unmatched) }, { l: 'Modul aktif', v: `${angka(m.filter((x) => x.aktif).length)} dari ${angka(m.length)}` }] })}><i style={{ width: r.rate + '%', background: '#5B8DEF' }} /><i style={{ flex: 1, background: '#f08a52' }} /></span></td>
                  </tr>
                )
              })}
            </tbody>
          </table></div>
        </div>
      </div>
      <p className="muted" style={{ fontSize: 12 }}>Cara menghitung: satu <b>item rekon</b> = satu pasangan Matched (internal + eksternal dihitung 1) atau satu baris Unmatched. Matching rate = item Matched ÷ semua item. Umur unmatch dihitung dari tanggal transaksi sampai posisi data terakhir; SLA peringatan T+{SLA.peringatan}, kritis lewat T+{SLA.kritis}.</p>
    </>
  )
}

// =====================================================================
// MATCH OTOMATIS (MK)
// =====================================================================
export function MatchMK({ db, user, servers = SERVER_REKON, usulan, toleransi, setToleransi, fokus, setFokus, toast, muat }) {
  const [sub, setSub] = useState(fokus?.sub || 'siap')
  useEffect(() => { if (fokus?.sub) { setSub(fokus.sub); setFokus(null) } }, [fokus, setFokus])
  const [tingkat, setTingkat] = useState('Semua')
  const [q, setQ] = useState('')
  const [pilih, setPilih] = useState(() => new Set())
  const [batas, setBatas] = useState(50)
  const [tinjau, setTinjau] = useState(null) // daftar pasangan yang akan dikonfirmasi
  const [pilihAmbigu, setPilihAmbigu] = useState({}) // internalId -> edge
  const [nomLihat, setNomLihat] = useState('belum')
  const [pilihN, setPilihN] = useState(() => new Set())
  const [tinjauN, setTinjauN] = useState(null)
  const boleh = bolehMatch(user)
  const hasil = db.log.filter((l) => l.aksi === 'MATCH_MK' && !l.dibatalkan)

  const cocok = (x) => !q || [mkDari(x.internal), mkDari(x.eksternal), x.internal.unit_kerja, x.internal.referensi, String(x.internal.id)].some((v) => String(v || '').toLowerCase().includes(q.toLowerCase()))
  const daftar = usulan.unik.filter((x) => (tingkat === 'Semua' || x.tingkat === tingkat) && cocok(x))
  const ambigu = usulan.ambigu.filter((g) => g.edges.some(cocok))
  const ditolak = usulan.ditolak.filter(cocok)
  const nominal = usulan.selisihNominal.filter((x) => cocok(x) && (nomLihat === 'semua' || (nomLihat === 'sudah' ? x.konfirmasi : !x.konfirmasi)))
  const nomBisa = nominal.filter((x) => !x.konfirmasi).slice(0, 300)
  const nomDipilih = usulan.selisihNominal.filter((x) => !x.konfirmasi && pilihN.has(x.id))
  const nomBelum = usulan.selisihNominal.filter((x) => !x.konfirmasi).length
  // buang pilihan yang sudah tidak ada (mis. setelah muat ulang)
  const valid = new Set(usulan.unik.map((x) => x.id))
  const dipilih = usulan.unik.filter((x) => pilih.has(x.id) && valid.has(x.id))
  const tog = (id) => { const n = new Set(pilih); n.has(id) ? n.delete(id) : n.add(id); setPilih(n) }
  const nPasti = usulan.unik.filter((x) => x.tingkat === 'Pasti').length

  const pilihanAmbigu = Object.values(pilihAmbigu).filter(Boolean)
  const bentrok = (() => { const s = new Set(); for (const e of pilihanAmbigu) { if (s.has(e.eksternal.id)) return true; s.add(e.eksternal.id) } return false })()

  return (
    <>
      <div className="card">
        <div className="card-h">
          <div><h2>Match otomatis: MK tidak sesuai</h2><div className="sub">MK = BISNIS UNIT + "_" + OBJECTIVE NAME. Sistem mencari transaksi internal dan eksternal yang tidak ter-match hanya karena MK-nya ditulis berbeda. Tidak ada yang berubah sampai Anda mengonfirmasi.</div></div>
          <span className="badge acc">{boleh ? 'Anda bisa mengonfirmasi' : 'Peran viewer: hanya melihat'}</span>
        </div>
        <details className="howto" open>
          <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Apa yang bisa dan tidak bisa di-match otomatis</summary>
          <div className="g2 bisa">
            <div><b className="ok-t">Bisa di-match (beda tulis MK)</b><ol>
              <li>MK sama persis, hanya batas BISNIS UNIT dan OBJECTIVE NAME beda: <span className="mono">GL_ALL_SUSPEND</span> + <span className="mono">19511501_CABANG_99102_EUR</span> = <span className="mono">GL_ALL_SUSPEND_19511501</span> + <span className="mono">CABANG_99102_EUR</span> (Pasti)</li>
              <li>Huruf besar-kecil: <span className="mono">gnc eco</span> = <span className="mono">GNC ECO</span></li>
              <li>Pemisah spasi / underscore / tanda baca: <span className="mono">GNC_ECO</span> = <span className="mono">GNC ECO</span></li>
              <li>Urutan kode tertukar: <span className="mono">WHO_19511601_99102_EUR</span> = <span className="mono">WHO_99102_19511601_EUR</span></li>
              <li>Singkatan baku: TARTUN = TARIK TUNAI, TRF = TRANSFER, TRANSK / TRANSAKSI = TRX</li>
              <li>Salah ketik kecil pada teks, mis. <span className="mono">MANDRII</span> seharusnya <span className="mono">MANDIRI</span> (Perlu dicek)</li>
              <li>Pasangan MK yang pernah dikonfirmasi dan disimpan sebagai alias</li>
              <li>Tanggal beda (berapa hari pun), kalau toleransi dipilih dan transaksi yang tanggalnya lebih awal masih OPEN, karena rekon bulk membawanya ke batch berikutnya. Pasangannya boleh OPEN atau CLOSED (Perlu dicek)</li>
            </ol></div>
            <div><b className="err-t">Tidak bisa di-match</b><ol>
              <li>Nominal berbeda, sekecil apa pun</li>
              <li>Nomor GL/GNC, kode cabang, atau mata uang berbeda</li>
              <li>Jenis rekon berbeda (TRX, SALDO, OBJ) atau kode H1/H2 dan angka lain berbeda</li>
              <li>Grup bisnis atau produk berbeda</li>
              <li>Beda server, atau server di luar {SERVER_REKON.join(', ')}</li>
              <li>MK eksternal adalah MK lain yang terdaftar di server itu</li>
              <li>Beda tanggal, tapi transaksi yang lebih awal sudah CLOSED atau status OPEN/CLOSED-nya kosong</li>
              <li>Lebih dari satu calon pasangan (dipilih manual)</li>
            </ol></div>
          </div>
          <div style={{ fontWeight: 700, marginTop: 8 }}>Aturan yang dipakai (semua wajib terpenuhi)</div>
          <ol>
            <li>Satu baris <b>internal</b> dan satu baris <b>eksternal</b>, keduanya masih <b>Unmatched</b>, di <b>server yang sama</b>, dan hanya di 3 server rekon: {SERVER_REKON.join(', ')}.</li>
            <li><b>Nominal sama persis</b> sampai sen. Selisih nominal tidak bisa di-match.</li>
            <li>Tanggal sama{toleransi ? ' (toleransi aktif: boleh beda tanggal kalau transaksi yang lebih awal masih OPEN dan pasangannya OPEN atau CLOSED; hasilnya otomatis jadi "Perlu dicek")' : ''}. Setelah di-match, kedua transaksi menjadi CLOSED.</li>
            <li>MK diurai jadi komponen. <b>Nomor GL/GNC, kode cabang, mata uang, jenis rekon (TRX/SALDO/OBJ), dan semua kode berangka (H1/H2, 1230, …) wajib sama persis.</b> Grup bisnis (GNC ECO, GNC ECO BATCH 2, GNC PPE, GNC YMHD) dan produk (PNPL, FEE BILLER, SUSPEND, QRIS, VISA, XL) juga wajib sama.</li>
            <li>MK eksternal bukan MK lain yang memang terdaftar di server itu.</li>
            <li><b>Pasti</b>: MK (BISNIS UNIT + "_" + OBJECTIVE NAME) sama persis walaupun pemisahan BISNIS UNIT / OBJECTIVE NAME beda, atau semua komponen sama dan bedanya hanya cara tulis (spasi/underscore, huruf besar-kecil, urutan kode, TARTUN = TARIK TUNAI, TRANSK = TRX), atau pasangan MK yang pernah dikonfirmasi (alias). <b>Perlu dicek</b>: teksnya beda sedikit (kemungkinan salah ketik, mirip ≥ {AMBANG_MIRIP * 100}%), tanggal beda, atau nomor referensi / Objective ID berbeda. Yang "Perlu dicek" harus dicentang satu per satu.</li>
            <li>Kalau satu transaksi punya lebih dari satu calon, tidak dipilihkan otomatis. Anda yang memilih di "Perlu pilih manual".</li>
          </ol>
          <div style={{ marginTop: 4 }}>Saat dikonfirmasi, database mengecek ulang status, server, nominal, tanggal, dan kode MK sebelum menyimpan, lalu mencatat siapa, kapan, dan catatannya di Riwayat Match. Match bisa dibatalkan dari Riwayat.</div>
        </details>
        <div className="kpis" style={{ marginBottom: 0 }}>
          <Kpi t="Siap dikonfirmasi" warna="ok" v={angka(usulan.unik.length)} s={<>pasangan 1-ke-1 yang jelas</>} onClick={() => setSub('siap')} tp={{ judul: 'Siap dikonfirmasi per server', baris: SERVER_REKON.map((sv) => ({ w: SRV_HEX[Math.max(0, servers.indexOf(sv)) % 4], l: sv, v: angka(usulan.unik.filter((x) => x.internal.server === sv).length) })), catatan: 'Satu internal dengan satu eksternal, tidak ada calon lain.' }} />
          <Kpi t="Pasti" v={angka(nPasti)} s={<>perlu dicek: <b>{angka(usulan.unik.length - nPasti)}</b></>} onClick={() => { setSub('siap'); setTingkat('Pasti') }} tp={{ judul: 'Tingkat usulan', baris: [{ w: W.ok, l: 'Pasti', v: angka(nPasti) }, { w: W.warn, l: 'Perlu dicek', v: angka(usulan.unik.length - nPasti) }], catatan: 'Pasti: MK sama atau hanya beda cara tulis. Perlu dicek: salah ketik kecil, tanggal beda (transaksi OPEN), atau referensi / Objective ID beda.' }} />
          <Kpi t="Perlu pilih manual" warna="warn" v={angka(usulan.ambigu.length)} s="kelompok dengan >1 calon" onClick={() => setSub('ambigu')} tp={{ judul: 'Perlu pilih manual', sub: `${angka(usulan.ambigu.reduce((a, g) => a + g.edges.length, 0))} calon pasangan di ${angka(usulan.ambigu.length)} kelompok`, catatan: 'Satu transaksi punya lebih dari satu calon yang sama-sama cocok. Sistem tidak memilihkan.' }} />
          <Kpi t="Selisih nominal" warna="orange" v={angka(usulan.selisihNominal.length)} s={<>tidak bisa di-match · <b>{angka(nomBelum)}</b> belum dikonfirmasi</>} onClick={() => setSub('nominal')} tp={{ judul: 'Selisih nominal', sub: `Total selisih ${rupiah(usulan.selisihNominal.reduce((a, x) => a + Math.abs(x.selisih), 0))}`, baris: SERVER_REKON.map((sv) => ({ w: SRV_HEX[Math.max(0, servers.indexOf(sv)) % 4], l: sv, v: angka(usulan.selisihNominal.filter((x) => x.internal.server === sv).length) })), catatan: 'Nominal tidak bisa di-match. Setiap selisih wajib dicek dan dikonfirmasi, lalu bisa diunduh.' }} />
          <Kpi t="Ditolak sistem" warna="neu" v={angka(usulan.ditolak.length)} s="mirip, tapi kode beda" onClick={() => setSub('ditolak')} tp={{ judul: 'Alasan ditolak', baris: [...kelompok(usulan.ditolak, (x) => x.alasan.replace(/\s*\(.*$/, '').replace(/: .*$/, ''))].sort((a, b) => b[1].length - a[1].length).slice(0, 6).map(([a, d]) => ({ w: W.neu, l: a, v: angka(d.length) })) }} />
        </div>
      </div>

      <div className="row" style={{ marginBottom: 12 }}>
        <div className="chips">
          <button className="chip" aria-pressed={sub === 'siap'} onClick={() => setSub('siap')}>Usulan siap <span className="n">{angka(usulan.unik.length)}</span></button>
          <button className="chip" aria-pressed={sub === 'ambigu'} onClick={() => setSub('ambigu')}>Perlu pilih manual <span className="n">{angka(usulan.ambigu.length)}</span></button>
          <button className="chip" aria-pressed={sub === 'nominal'} onClick={() => setSub('nominal')}>Selisih nominal <span className="n">{angka(usulan.selisihNominal.length)}</span></button>
          <button className="chip" aria-pressed={sub === 'ditolak'} onClick={() => setSub('ditolak')}>Ditolak sistem <span className="n">{angka(usulan.ditolak.length)}</span></button>
          <button className="chip" aria-pressed={sub === 'hasil'} onClick={() => setSub('hasil')}>Sudah di-match <span className="n">{angka(hasil.length)}</span></button>
        </div>
        <div style={{ position: 'relative' }}><Search size={15} className="muted" style={{ position: 'absolute', left: 10, top: 10 }} /><input type="search" placeholder="Cari MK, unit, referensi, ID…" value={q} onChange={(e) => setQ(e.target.value)} style={{ paddingLeft: 32 }} /></div>
        <span className="lbl">Toleransi tanggal</span>
        <select value={toleransi} onChange={(e) => { setToleransi(Number(e.target.value)); setPilih(new Set()) }}>
          <option value={0}>Tanggal sama</option><option value={Infinity}>Termasuk transaksi OPEN beda tanggal</option>
        </select>
      </div>

      {sub === 'siap' && <>
        <div className="row" style={{ marginBottom: 10 }}>
          <div className="chips">{['Semua', 'Pasti', 'Perlu dicek'].map((t) => <button key={t} className="chip" aria-pressed={tingkat === t} onClick={() => setTingkat(t)}>{t}</button>)}</div>
          <span className="spacer" />
          <button className="btn sm" disabled={!boleh} onClick={() => setPilih(new Set(daftar.filter((x) => x.tingkat === 'Pasti').map((x) => x.id)))}>Pilih semua yang Pasti ({angka(daftar.filter((x) => x.tingkat === 'Pasti').length)})</button>
          <button className="btn sm" disabled={!pilih.size} onClick={() => setPilih(new Set())}>Kosongkan</button>
          <button className="btn sm" disabled={!daftar.length} onClick={() => unduhCSV('perbaikan_mk.csv', [
            ['Tanggal', (x) => x.k.tanggal], ['Server', (x) => x.k.server], ['ID eksternal', (x) => x.k.id], ['Bagian', (x) => x.r.bagian], ['Tertulis', (x) => x.r.salah], ['Seharusnya', (x) => x.r.benar], ['Yang salah', (x) => x.r.jenis], ['Tingkat', (x) => x.t],
          ], daftar.flatMap((x) => x.koreksi.map((r) => ({ k: x.eksternal, r, t: x.tingkat }))))}><Download size={14} /> Daftar perbaikan</button>
        </div>
        {!daftar.length && <div className="card empty"><b>Tidak ada usulan</b>Tidak ada pasangan MK di filter ini.</div>}
        {daftar.slice(0, batas).map((x) => (
          <label key={x.id} className={'mk ' + (pilih.has(x.id) ? 'on' : '')}>
            <input type="checkbox" checked={pilih.has(x.id)} disabled={!boleh} onChange={() => tog(x.id)} />
            <div className="c-tgl"><b>{tgl(x.internal.tanggal)}</b><div className="muted" style={{ fontSize: 12 }}>{x.internal.server}</div>{x.eksternal.tanggal !== x.internal.tanggal && <div className="badge warn">eks. {tgl(x.eksternal.tanggal, false)}</div>}</div>
            <div><NamaBanding a={x.mkInternal} b={x.mkEksternal} /><Koreksi daftar={x.koreksi} /><Komponen mk={x.mkInternal} /></div>
            <div><div className="nom">{rupiah(x.internal.nominal)}</div><div style={{ fontSize: 11.5, color: 'var(--ok-ink)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}><Check size={13} /> sama di kedua sisi</div></div>
            <div><Skor x={x} />{x.alias && <div className="badge acc" style={{ marginTop: 4 }}>alias</div>}</div>
            <div className="why">{x.alasan.map((a) => <span key={a} className={/berbeda|Selisih|salah ketik/.test(a) ? 'w' : ''}>{a}</span>)}{x.internal.referensi && <span className="mono">Ref {x.internal.referensi}{x.eksternal.referensi && x.eksternal.referensi !== x.internal.referensi ? ' ≠ ' + x.eksternal.referensi : ''}</span>}</div>
          </label>
        ))}
        {daftar.length > batas && <div style={{ textAlign: 'center' }}><button className="btn" onClick={() => setBatas(batas + 100)}>Tampilkan lebih banyak ({angka(daftar.length - batas)} lagi)</button></div>}
        {dipilih.length > 0 && (
          <div className="sticky-act">
            <span><b>{angka(dipilih.length)}</b> pasangan dipilih · total <b>{rupiah(dipilih.reduce((a, x) => a + x.internal.nominal, 0))}</b> · {angka(dipilih.filter((x) => x.tingkat !== 'Pasti').length)} perlu dicek</span>
            <span className="spacer" />
            <button className="btn sm" onClick={() => setPilih(new Set())}>Batal pilih</button>
            <button className="btn ok" onClick={() => setTinjau(dipilih)}><CheckCircle2 size={16} /> Tinjau & konfirmasi</button>
          </div>
        )}
      </>}

      {sub === 'ambigu' && <>
        <div className="howto">Setiap kelompok punya lebih dari satu calon dengan nominal yang sama, jadi sistem <b>tidak memilihkan</b>. Pilih pasangan untuk tiap transaksi internal (satu baris eksternal hanya boleh dipakai sekali), lalu tinjau.</div>
        {!ambigu.length && <div className="card empty"><b>Tidak ada</b>Tidak ada kelompok yang perlu dipilih manual.</div>}
        {ambigu.map((g) => {
          const intl = [...new Map(g.edges.map((e) => [e.internal.id, e.internal])).values()]
          return (
            <div key={g.id} className="grp">
              <div className="grp-h"><b>{g.edges[0].internal.server} · {tgl(g.edges[0].internal.tanggal)} · {rupiah(g.edges[0].internal.nominal)}</b><span className="badge warn">{intl.length} internal · {new Set(g.edges.map((e) => e.eksternal.id)).size} calon eksternal</span></div>
              {intl.map((i) => (
                <div key={i.id} style={{ marginBottom: 8 }}>
                  <div style={{ fontSize: 13, marginBottom: 4 }}>Internal <span className="mono">#{i.id}</span> · <b className="mono">{mkDari(i)}</b> · ref {i.referensi || '-'}</div>
                  {g.edges.filter((e) => e.internal.id === i.id).map((e) => (
                    <label key={e.id} className={'mk ' + (pilihAmbigu[i.id]?.id === e.id ? 'on' : '')} style={{ marginLeft: 16 }}>
                      <input type="radio" name={'amb' + i.id} disabled={!boleh} checked={pilihAmbigu[i.id]?.id === e.id} onChange={() => setPilihAmbigu({ ...pilihAmbigu, [i.id]: e })} />
                      <div className="c-tgl mono">#{e.eksternal.id}</div>
                      <NamaBanding a={e.mkInternal} b={e.mkEksternal} />
                      <div className="nom">{rupiah(e.eksternal.nominal)}</div>
                      <div><Skor x={e} /></div>
                      <div className="why"><span>Ref {e.eksternal.referensi || '-'}</span>{e.eksternal.tanggal !== i.tanggal && <span className="w">tgl {tgl(e.eksternal.tanggal)}</span>}</div>
                    </label>
                  ))}
                  {pilihAmbigu[i.id] && <button className="btn sm" style={{ marginLeft: 16 }} onClick={() => setPilihAmbigu({ ...pilihAmbigu, [i.id]: null })}>Kosongkan pilihan</button>}
                </div>
              ))}
            </div>
          )
        })}
        {pilihanAmbigu.length > 0 && (
          <div className="sticky-act">
            <span><b>{pilihanAmbigu.length}</b> pasangan dipilih manual{bentrok && <b style={{ color: '#ffb199' }}> · ada baris eksternal yang dipilih dua kali</b>}</span>
            <span className="spacer" />
            <button className="btn sm" onClick={() => setPilihAmbigu({})}>Batal pilih</button>
            <button className="btn ok" disabled={bentrok} onClick={() => setTinjau(pilihanAmbigu)}><CheckCircle2 size={16} /> Tinjau & konfirmasi</button>
          </div>
        )}
      </>}

      {sub === 'nominal' && (
        <div className="card">
          <div className="card-h">
            <div><h2>Selisih nominal</h2><div className="sub">MK, server, dan tanggal cocok, tetapi nominal berbeda. <b>Nominal tidak bisa di-match.</b> Setiap selisih wajib dicek lalu dikonfirmasi; transaksinya tetap Unmatched dan konfirmasinya tercatat di Riwayat Match.</div></div>
            <div className="row">
              <div className="chips">{[['belum', 'Belum dikonfirmasi', usulan.selisihNominal.filter((x) => !x.konfirmasi).length], ['sudah', 'Sudah dikonfirmasi', usulan.selisihNominal.filter((x) => x.konfirmasi).length], ['semua', 'Semua', usulan.selisihNominal.length]].map(([k, l, n]) => <button key={k} className="chip" aria-pressed={nomLihat === k} onClick={() => { setNomLihat(k); setPilihN(new Set()) }}>{l} <span className="n">{angka(n)}</span></button>)}</div>
              <button className="btn" disabled={!nominal.length} onClick={() => unduhCSV('selisih_nominal.csv', [
                ['Tanggal', (x) => x.internal.tanggal], ['Server', (x) => x.internal.server], ['GL', (x) => x.mkInternal], ['BISNIS UNIT', (x) => x.internal.unit_kerja], ['OBJECTIVE NAME', (x) => x.internal.modul], ['ID internal', (x) => x.internal.id], ['Nominal internal', (x) => x.internal.nominal],
                ['ID eksternal', (x) => x.eksternal.id], ['GL eksternal', (x) => x.mkEksternal], ['BISNIS UNIT eksternal', (x) => x.eksternal.unit_kerja], ['OBJECTIVE NAME eksternal', (x) => x.eksternal.modul], ['Nominal eksternal', (x) => x.eksternal.nominal], ['Selisih (eks - int)', (x) => x.selisih], ['Referensi', (x) => x.internal.referensi],
                ['Status', (x) => (x.konfirmasi ? 'Sudah dikonfirmasi' : 'Belum dikonfirmasi')], ['Dikonfirmasi oleh', (x) => x.konfirmasi?.oleh], ['Waktu konfirmasi', (x) => x.konfirmasi?.waktu], ['Catatan', (x) => x.konfirmasi?.catatan],
              ], nominal)}><Download size={16} /> Unduh daftar</button>
            </div>
          </div>
          {nominal.length ? (
            <div className="tbl-wrap"><table className="tbl">
              <thead><tr><th>{boleh && nomLihat !== 'sudah' && <input type="checkbox" aria-label="Pilih semua" checked={nomBisa.length > 0 && nomBisa.every((x) => pilihN.has(x.id))} onChange={(e) => setPilihN(e.target.checked ? new Set(nomBisa.map((x) => x.id)) : new Set())} />}</th><th>Tanggal</th><th>Server</th><th>GL</th><th>BISNIS UNIT</th><th>OBJECTIVE NAME</th><th className="r">Internal</th><th className="r">Eksternal</th><th className="r">Selisih</th><th>Status</th></tr></thead>
              <tbody>{nominal.slice(0, 300).map((x) => (
                <tr key={x.id}>
                  <td>{!x.konfirmasi && boleh && <input type="checkbox" checked={pilihN.has(x.id)} onChange={() => { const n = new Set(pilihN); n.has(x.id) ? n.delete(x.id) : n.add(x.id); setPilihN(n) }} />}</td>
                  <td>{tgl(x.internal.tanggal)}</td><td>{x.internal.server}</td>
                  <td className="mono">{x.mkInternal}{x.mkEksternal !== x.mkInternal && <div className="muted">eks: {x.mkEksternal}</div>}</td>
                  <td className="mono">{x.internal.unit_kerja || '-'}{x.eksternal.unit_kerja !== x.internal.unit_kerja && <div className="muted">eks: {x.eksternal.unit_kerja || '-'}</div>}</td>
                  <td className="mono">{x.internal.modul}{x.eksternal.modul !== x.internal.modul && <div className="muted">eks: {x.eksternal.modul}</div>}</td>
                  <td className="r num">{rupiah(x.internal.nominal)}</td><td className="r num">{rupiah(x.eksternal.nominal)}</td><td className="r num" style={{ color: 'var(--err)', fontWeight: 800 }}>{x.selisih > 0 ? '+' : ''}{rupiah(x.selisih)}</td>
                  <td>{x.konfirmasi
                    ? <span className="badge ok has-tip" {...tip({ judul: 'Sudah dikonfirmasi', sub: 'Tetap Unmatched, tidak di-match', baris: [{ l: 'Oleh', v: x.konfirmasi.oleh }, { l: 'Waktu', v: waktu(x.konfirmasi.waktu) }], catatan: x.konfirmasi.catatan })}><Check size={12} /> Dikonfirmasi</span>
                    : <span className="badge or">Belum dikonfirmasi</span>}<div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>tidak bisa di-match</div></td>
                </tr>
              ))}</tbody>
            </table></div>
          ) : <div className="empty">Tidak ada selisih nominal di filter ini.</div>}
          {nominal.length > 300 && <div className="pager">Menampilkan 300 dari {angka(nominal.length)}. Unduh Excel untuk daftar lengkap.</div>}
          {nomDipilih.length > 0 && (
            <div className="sticky-act">
              <span><b>{angka(nomDipilih.length)}</b> selisih dipilih · total selisih <b>{rupiah(nomDipilih.reduce((a, x) => a + Math.abs(x.selisih), 0))}</b></span>
              <span className="spacer" />
              <button className="btn sm" onClick={() => setPilihN(new Set())}>Batal pilih</button>
              <button className="btn ok" onClick={() => setTinjauN(nomDipilih)}><CheckCircle2 size={16} /> Konfirmasi selisih</button>
            </div>
          )}
        </div>
      )}
      {tinjauN && <KonfirmasiSelisihModal daftar={tinjauN} user={user} db={db} onTutup={() => setTinjauN(null)} onSelesai={(n, gagal) => { setTinjauN(null); setPilihN(new Set()); toast(`${angka(n)} selisih nominal dikonfirmasi${gagal ? `, ${gagal} gagal` : ''}. Transaksinya tetap Unmatched.`, gagal ? 'err' : undefined); muat(true) }} />}

      {sub === 'hasil' && (
        <div className="card">
          <div className="card-h">
            <div><h2>Sudah di-match lewat MK</h2><div className="sub">Pasangan yang sudah dikonfirmasi dan sekarang berstatus Matched. Untuk membatalkan, buka tab Riwayat Match.</div></div>
            <button className="btn" disabled={!hasil.length} onClick={() => unduhCSV('hasil_match_mk.csv', [['Waktu', (l) => l.waktu], ['Oleh', (l) => l.oleh], ['Server', (l) => l.server], ['Tanggal trx', (l) => l.tanggal], ['MK internal', (l) => l.modul_internal], ['MK eksternal', (l) => l.modul_eksternal], ['Nominal', (l) => l.nominal], ['Catatan', (l) => l.catatan]], hasil)}><Download size={16} /> Unduh</button>
          </div>
          {hasil.length ? (
            <div className="tbl-wrap"><table className="tbl">
              <thead><tr><th>Waktu</th><th>Oleh</th><th>Server</th><th>MK internal / eksternal</th><th className="r">Nominal</th><th>Status</th></tr></thead>
              <tbody>{hasil.slice(0, 300).map((l) => (
                <tr key={l.id}><td>{waktu(l.waktu)}</td><td>{l.oleh}</td><td>{l.server}</td><td><NamaBanding a={l.modul_internal} b={l.modul_eksternal} /></td><td className="r num">{rupiah(l.nominal)}</td><td><StatusBadge s="Matched" /></td></tr>
              ))}</tbody>
            </table></div>
          ) : <div className="empty"><b>Belum ada</b>Belum ada pasangan yang dikonfirmasi. Pilih usulan di "Usulan siap", lalu Tinjau dan konfirmasi.</div>}
        </div>
      )}

      {sub === 'ditolak' && (
        <div className="card">
          <div className="card-h">
            <div><h2>Ditolak sistem</h2><div className="sub">Pasangan dengan nominal, server, dan tanggal sama, MK-nya mirip, tetapi <b>tidak diusulkan</b> karena ada kode yang beda. Daftar ini untuk menunjukkan apa yang sengaja tidak di-match. Tidak bisa dikonfirmasi.</div></div>
          </div>
          {ditolak.length ? (
            <div className="tbl-wrap"><table className="tbl">
              <thead><tr><th>Tanggal</th><th>Server</th><th>MK internal → eksternal</th><th className="r">Nominal</th><th>Alasan ditolak</th></tr></thead>
              <tbody>{ditolak.slice(0, 300).map((x) => (
                <tr key={x.id}><td>{tgl(x.internal.tanggal)}</td><td>{x.internal.server}</td><td><NamaBanding a={mkDari(x.internal)} b={mkDari(x.eksternal)} /></td><td className="r num">{rupiah(x.internal.nominal)}</td><td><span className="badge err">{x.alasan}</span></td></tr>
              ))}</tbody>
            </table></div>
          ) : <div className="empty">Tidak ada pasangan mirip yang ditolak di filter ini.</div>}
        </div>
      )}

      {tinjau && <KonfirmasiModal pasangan={tinjau} user={user} db={db} onTutup={() => setTinjau(null)} onSelesai={(hasil) => {
        const ok = hasil.filter((h) => h.ok).length, gagal = hasil.filter((h) => !h.ok)
        if (ok) { toast(`${angka(ok)} pasangan berhasil di-match. Hasilnya ada di "Sudah di-match".`); setSub('hasil') }
        if (gagal.length) toast(`${gagal.length} gagal: ${[...new Set(gagal.map((g) => g.pesan))].join('; ')}`, 'err')
        setPilih(new Set()); setPilihAmbigu({}); setTinjau(null); muat(true)
      }} />}
    </>
  )
}

function KonfirmasiSelisihModal({ daftar, user, db, onTutup, onSelesai }) {
  const [catatan, setCatatan] = useState('')
  const [setuju, setSetuju] = useState(false)
  const [proses, setProses] = useState(false)
  const [galat, setGalat] = useState([])
  const jalankan = async () => {
    setProses(true)
    const h = await konfirmasiSelisih(daftar, catatan.trim(), user, db)
    setProses(false)
    const gagal = h.filter((x) => !x.ok)
    if (gagal.length && gagal.length === h.length) { setGalat(gagal); return }
    onSelesai(h.length - gagal.length, gagal.length)
  }
  return (
    <Modal judul={`Konfirmasi ${angka(daftar.length)} selisih nominal`} sub="Nominal tidak bisa di-match. Konfirmasi hanya mencatat bahwa selisih ini sudah dicek." onTutup={() => !proses && onTutup()} lebar
      kaki={<><button className="btn" onClick={onTutup} disabled={proses}>Kembali</button><button className="btn ok" disabled={!setuju || !catatan.trim() || proses} onClick={jalankan}>{proses ? <span className="spin" /> : <CheckCircle2 size={16} />} Konfirmasi</button></>}>
      <div className="tbl-wrap" style={{ maxHeight: 260 }}><table className="tbl">
        <thead><tr><th>Tanggal</th><th>Server</th><th>BISNIS UNIT / OBJECTIVE NAME</th><th className="r">Internal</th><th className="r">Eksternal</th><th className="r">Selisih</th></tr></thead>
        <tbody>{daftar.map((x) => <tr key={x.id}><td>{tgl(x.internal.tanggal, false)}</td><td>{x.internal.server}</td><td className="mono">{x.internal.unit_kerja} / {x.internal.modul}</td><td className="r num">{rupiah(x.internal.nominal)}</td><td className="r num">{rupiah(x.eksternal.nominal)}</td><td className="r num" style={{ color: 'var(--err)', fontWeight: 800 }}>{x.selisih > 0 ? '+' : ''}{rupiah(x.selisih)}</td></tr>)}</tbody>
      </table></div>
      <div className="field" style={{ marginTop: 12 }}><label htmlFor="cn">Catatan hasil pengecekan (wajib)</label><textarea id="cn" rows={3} value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Contoh: selisih karena biaya admin, sudah dicek ke data sumber" /></div>
      <label className="row" style={{ gap: 8, alignItems: 'flex-start', fontSize: 13.5 }}><input type="checkbox" checked={setuju} onChange={(e) => setSetuju(e.target.checked)} style={{ marginTop: 3 }} /> Saya sudah mengecek setiap selisih di atas ke data sumber. Transaksinya tetap Unmatched dan tidak di-match.</label>
      {galat.length > 0 && <div className="err-box" style={{ marginTop: 10 }}>{galat.map((g) => <div key={g.id}>{g.pesan}</div>)}</div>}
    </Modal>
  )
}
function KonfirmasiModal({ pasangan, user, db, onTutup, onSelesai }) {
  const [yakin, setYakin] = useState(false)
  const [catatan, setCatatan] = useState('')
  const [alias, setAlias] = useState(true)
  const [proses, setProses] = useState(false)
  const total = pasangan.reduce((a, x) => a + x.internal.nominal, 0)
  const nPerlu = pasangan.filter((x) => x.tingkat !== 'Pasti').length
  const [cekPerlu, setCekPerlu] = useState(false)
  const semuaSama = pasangan.every((x) => Math.round(x.internal.nominal * 100) === Math.round(x.eksternal.nominal * 100))
  const jalankan = async () => {
    setProses(true)
    try { onSelesai(await konfirmasiMatch(pasangan, catatan, alias, user, db)) } catch (e) { onSelesai([{ ok: false, pesan: e.message }]) }
  }
  return (
    <Modal lebar judul="Konfirmasi match MK" sub={`${angka(pasangan.length)} pasangan · total ${rupiah(total)} · dicatat atas nama ${user.nama}`} onTutup={proses ? () => {} : onTutup}
      kaki={<>
        <button className="btn" onClick={onTutup} disabled={proses}>Kembali</button>
        <button className="btn ok" onClick={jalankan} disabled={!yakin || proses || !semuaSama || (nPerlu > 0 && !cekPerlu)}>{proses ? <span className="spin" /> : <CheckCircle2 size={16} />} Konfirmasi {angka(pasangan.length)} match</button>
      </>}>
      <div className="kpis" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}>
        <Kpi t="Pasangan" v={angka(pasangan.length)} s={`${angka(pasangan.length * 2)} baris berubah jadi Matched`} />
        <Kpi t="Total nominal" warna="ok" v={rupiah(total, true)} s="internal = eksternal" />
        <Kpi t="Perlu dicek" warna={nPerlu ? 'warn' : 'neu'} v={angka(nPerlu)} s={nPerlu ? 'periksa satu per satu' : 'semua pasti'} />
        <Kpi t="Nominal sama persis" warna={semuaSama ? 'ok' : 'err'} v={semuaSama ? 'Ya' : 'Tidak'} s="dicek ulang di database" />
      </div>
      <div className="tbl-wrap" style={{ maxHeight: 300, overflowY: 'auto', marginBottom: 14 }}>
        <table className="tbl">
          <thead><tr><th>Tanggal</th><th>Server</th><th>MK internal → eksternal</th><th className="r">Nominal</th><th>Tingkat</th></tr></thead>
          <tbody>{pasangan.map((x) => (
            <tr key={x.id}><td>{tgl(x.internal.tanggal)}</td><td>{x.internal.server}</td><td><NamaBanding a={x.mkInternal} b={x.mkEksternal} />{x.tingkat !== 'Pasti' && <div className="why" style={{ marginTop: 4 }}>{x.alasan.filter((a) => /berbeda|Selisih|salah ketik/.test(a)).map((a) => <span key={a} className="w">{a}</span>)}</div>}</td><td className="r num">{rupiah(x.internal.nominal)}</td><td><Skor x={x} /></td></tr>
          ))}</tbody>
        </table>
      </div>
      <div className="field"><label htmlFor="cat">Catatan (opsional, masuk jejak audit)</label><textarea id="cat" rows={2} value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="mis. nama modul di file switching berubah sejak 1 Nov" /></div>
      <label className="check" style={{ background: 'var(--soft)', marginBottom: 8 }}><input type="checkbox" checked={alias} onChange={(e) => setAlias(e.target.checked)} /><span><b>Simpan pasangan MK sebagai alias.</b> Lain kali pasangan MK yang sama langsung dianggap Pasti. Nominal, tanggal, dan kode GL/cabang/mata uang tetap wajib sama.</span></label>
      <label className="check"><input type="checkbox" checked={yakin} onChange={(e) => setYakin(e.target.checked)} /><span>Saya sudah memeriksa bahwa kedua MK di atas merujuk ke proses rekon yang sama dan nominalnya sama persis. Saya bertanggung jawab atas match ini.</span></label>
      {nPerlu > 0 && <label className="check" style={{ marginTop: 8, background: 'var(--warn-bg, #fff6e0)' }}><input type="checkbox" checked={cekPerlu} onChange={(e) => setCekPerlu(e.target.checked)} /><span>Ada <b>{angka(nPerlu)}</b> pasangan "Perlu dicek" (kemungkinan salah ketik, tanggal beda, atau referensi beda). Saya sudah mengecek masing-masing ke sumber datanya.</span></label>}
    </Modal>
  )
}

// =====================================================================
// STATUS GL / GNC
// Aturan: GL dianggap TIDAK MATCH jika salah satu MK di dalamnya Tidak Match.
// =====================================================================
export function StatusGL({ items, posisi, buka }) {
  const [lihat, setLihat] = useState('tidak')
  const [q, setQ] = useState('')
  const [buka1, setBuka1] = useState(null)
  const semua = useMemo(() => statusGL(items), [items])
  const adaGL = semua.filter((g) => g.gl)
  const tidak = adaGL.filter((g) => g.status === 'Tidak Match')
  const rows = semua.filter((g) => (lihat === 'semua' || (lihat === 'tidak' ? g.status === 'Tidak Match' : g.status === 'Match'))
    && (!q || (g.id + ' ' + g.mk.map((m) => m.mk).join(' ')).toLowerCase().includes(q.toLowerCase())))
  return (
    <>
      <div className="card">
        <div className="card-h">
          <div><h2>Status per GL / GNC</h2><div className="sub">Nomor GL/GNC dibaca dari MK (angka 8 digit atau lebih, mis. 19511501, 9910000003609). <b>GL dianggap Tidak Match jika salah satu MK di dalamnya Tidak Match.</b></div></div>
        </div>
        <div className="kpis" style={{ marginBottom: 0 }}>
          <Kpi t="GL/GNC terpantau" v={angka(adaGL.length)} s={<>{angka(adaGL.reduce((a, g) => a + g.mk.length, 0))} MK</>} onClick={() => setLihat('semua')} tp={{ judul: 'GL/GNC terpantau', baris: [{ w: W.err, l: 'Tidak Match', v: angka(tidak.length) }, { w: W.ok, l: 'Match', v: angka(adaGL.length - tidak.length) }, { l: 'MK tanpa nomor GL/GNC', v: angka(semua.filter((g) => !g.gl).reduce((a, g) => a + g.mk.length, 0)) }] }} />
          <Kpi t="GL Tidak Match" warna="err" v={angka(tidak.length)} s="minimal 1 MK tidak match" onClick={() => setLihat('tidak')} tp={{ judul: 'GL Tidak Match terbanyak', sub: 'Urut nominal unmatched', baris: [...tidak].sort((a, b) => b.nominalUnmatched - a.nominalUnmatched).slice(0, 6).map((g) => ({ w: W.err, l: `${g.gl} · ${g.mkTidak} MK`, v: rupiah(g.nominalUnmatched, true) })) }} />
          <Kpi t="GL Match" warna="ok" v={angka(adaGL.length - tidak.length)} s="semua MK match" onClick={() => setLihat('match')} />
          <Kpi t="MK tidak match" warna="warn" v={angka(tidak.reduce((a, g) => a + g.mkTidak, 0))} s="di GL yang tidak match" />
          <Kpi t="Nominal unmatched" warna="orange" v={rupiah(tidak.reduce((a, g) => a + g.nominalUnmatched, 0), true)} s="di GL yang tidak match" />
        </div>
      </div>
      <div className="card">
        <div className="card-h">
          <div className="chips">
            <button className="chip" aria-pressed={lihat === 'tidak'} onClick={() => setLihat('tidak')}>Tidak Match <span className="n">{angka(semua.filter((g) => g.status === 'Tidak Match').length)}</span></button>
            <button className="chip" aria-pressed={lihat === 'match'} onClick={() => setLihat('match')}>Match <span className="n">{angka(semua.filter((g) => g.status === 'Match').length)}</span></button>
            <button className="chip" aria-pressed={lihat === 'semua'} onClick={() => setLihat('semua')}>Semua <span className="n">{angka(semua.length)}</span></button>
          </div>
          <div className="row">
            <input type="search" placeholder="Cari nomor GL atau MK…" value={q} onChange={(e) => setQ(e.target.value)} />
            <button className="btn sm" disabled={!rows.length} onClick={() => unduhCSV('status_gl_mk.csv', [['GL/GNC', (x) => x.g.gl || '-'], ['Status GL', (x) => x.g.status], ['Server', (x) => x.m.server], ['MK', (x) => x.m.mk], ['Status MK', (x) => x.m.status], ['Item', (x) => x.m.total], ['Unmatched', (x) => x.m.unmatched], ['Nominal unmatched', (x) => x.m.nominalUnmatched], ['Unmatch tertua', (x) => x.m.tertua]], rows.flatMap((g) => g.mk.map((m) => ({ g, m }))))}><Download size={14} /> Excel</button>
          </div>
        </div>
        {rows.length ? <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>GL / GNC</th><th>Status</th><th>Server</th><th className="r">MK</th><th className="r">MK tidak match</th><th className="r">Unmatched</th><th className="r">Nominal unmatched</th><th>Unmatch tertua</th></tr></thead>
          <tbody>{rows.slice(0, 300).map((g) => (
            <GLBaris key={g.id} g={g} posisi={posisi} terbuka={buka1 === g.id} onKlik={() => setBuka1(buka1 === g.id ? null : g.id)} buka={buka} />
          ))}</tbody>
        </table></div> : <div className="empty">Tidak ada GL di filter ini.</div>}
        {rows.length > 300 && <div className="pager">Menampilkan 300 dari {angka(rows.length)}. Unduh Excel untuk daftar lengkap.</div>}
      </div>
    </>
  )
}
function GLBaris({ g, posisi, terbuka, onKlik, buka }) {
  return (
    <>
      <tr className="click" onClick={onKlik} {...tip({ judul: g.gl ? 'GL/GNC ' + g.gl : 'Tanpa nomor GL/GNC', sub: `${g.status} · ${g.mkTidak} dari ${g.mk.length} MK tidak match`, baris: [...g.mk].sort((a, b) => b.unmatched - a.unmatched).slice(0, 8).map((m) => ({ w: m.status === 'Match' ? W.ok : W.err, l: m.mk, v: m.unmatched ? angka(m.unmatched) + ' unmatched' : 'Match' })), catatan: g.mk.length > 8 ? `dan ${g.mk.length - 8} MK lain. Klik untuk melihat semua.` : 'Klik untuk melihat MK.' })}>
        <td><b className="mono">{g.gl || 'Tanpa nomor GL/GNC'}</b><div className="muted" style={{ fontSize: 12 }}>{terbuka ? '▾ sembunyikan MK' : '▸ lihat ' + g.mk.length + ' MK'}</div></td>
        <td>{g.status === 'Match' ? <span className="badge ok"><CheckCircle2 size={12} />Match</span> : <span className="badge err"><AlertTriangle size={12} />Tidak Match</span>}</td>
        <td>{g.server.join(', ')}</td><td className="r num">{angka(g.mk.length)}</td>
        <td className="r num" style={{ color: g.mkTidak ? 'var(--err)' : undefined, fontWeight: g.mkTidak ? 800 : undefined }}>{angka(g.mkTidak)}</td>
        <td className="r num">{angka(g.unmatched)}</td><td className="r num">{rupiah(g.nominalUnmatched)}</td>
        <td>{g.tertua ? <Umur hari={selisihHari(posisi, g.tertua)} /> : '-'}</td>
      </tr>
      {terbuka && g.mk.map((m) => (
        <tr key={m.server + m.mk} className="sub-row">
          <td colSpan={2} className="mono" style={{ paddingLeft: 28 }}>{m.mk}</td>
          <td>{m.server}</td><td className="r num">{angka(m.total)} item</td>
          <td>{m.status === 'Match' ? <span className="badge ok">Match</span> : <span className="badge err">Tidak Match</span>}</td>
          <td className="r num">{angka(m.unmatched)}</td><td className="r num">{rupiah(m.nominalUnmatched)}</td>
          <td>{m.unmatched > 0 && <button className="btn sm" onClick={() => buka('data', { status: 'Unmatched', q: m.mk })}>Lihat transaksi <ArrowRight size={13} /></button>}</td>
        </tr>
      ))}
    </>
  )
}

// =====================================================================
// UNIT KERJA
// =====================================================================
function hitungUnit(items) {
  return [...kelompok(items, (t) => t.unit_kerja || '(tanpa unit)')].map(([u, a]) => {
    const r = ringkas(a), un = a.filter((t) => t.status === 'Unmatched')
    return { u, ...r, items: a, server: [...new Set(a.map((t) => t.server))].sort(), modul: new Set(a.map((t) => t.server + '|' + mkDari(t))).size, tertua: un.reduce((m, t) => (!m || t.tanggal < m ? t.tanggal : m), null) }
  })
}
const tipUnit = (x, posisi) => tip({ judul: x.u, sub: `${x.server.join(', ')} · ${x.modul} GL`, baris: [{ w: W.acc, l: 'Frekuensi', v: angka(x.total) }, { w: W.ok, l: 'Matched', v: angka(x.matched) }, { w: W.err, l: 'Unmatched', v: angka(x.unmatched) }, { l: 'Nominal unmatched', v: rupiah(x.nominalUnmatched, true) }, { l: 'Matching rate', v: persen(x.rate, 2) }, { l: 'Unmatch tertua', v: x.tertua ? `${tgl(x.tertua, false)} (${selisihHari(posisi, x.tertua)} hari)` : '-' }], catatan: 'Klik untuk rincian per GL.' })
// Top 10 unit kerja (dipakai di Ringkasan dan Unit Kerja)
function TopUnit({ units, jenis, posisi, onPilih, jumlahUnit }) {
  const top = jenis === 'frek' ? [...units].sort((a, b) => b.total - a.total).slice(0, 10) : [...units].filter((x) => x.unmatched > 0).sort((a, b) => b.unmatched - a.unmatched || b.nominalUnmatched - a.nominalUnmatched).slice(0, 10)
  const maks = (jenis === 'frek' ? top[0]?.total : top[0]?.unmatched) || 1
  return (
    <div className="card">
      {jenis === 'frek'
        ? <div className="card-h"><div><h2>Top 10 · frekuensi terbanyak</h2><div className="sub">Jumlah item rekon per unit kerja, sesuai filter periode & server.</div></div><span className="badge acc">{jumlahUnit ?? units.length} unit</span></div>
        : <div className="card-h"><div><h2>Top 10 · unmatched terbanyak</h2><div className="sub">Unit dengan baris unmatched paling banyak.</div></div><span className="badge or">{units.filter((x) => x.unmatched).length} unit punya unmatch</span></div>}
      {top.length ? <div className={'rank' + (jenis === 'frek' ? '' : ' or')}>{top.map((x, k) => (
        <button key={x.u} className="rank-i" onClick={() => onPilih(x.u)} {...tipUnit(x, posisi)}><span className="no">{k + 1}</span>
          {jenis === 'frek'
            ? <><div style={{ minWidth: 0 }}><div className="nm">{x.u}</div><div className="meta">{x.server.join(', ')} · {x.modul} GL · {persen(x.rate, 2)} match</div><div className="track"><i style={{ width: (x.total / maks) * 100 + '%' }} /></div></div>
              <div className="val">{angka(x.total)}<small>{angka(x.unmatched)} unmatched</small></div></>
            : <><div style={{ minWidth: 0 }}><div className="nm">{x.u}</div><div className="meta">{rupiah(x.nominalUnmatched, true)} · tertua {tgl(x.tertua, false)} ({selisihHari(posisi, x.tertua)} hari)</div><div className="track"><i style={{ width: (x.unmatched / maks) * 100 + '%' }} /></div></div>
              <div className="val">{angka(x.unmatched)}<small>dari {angka(x.total)}</small></div></>}
        </button>
      ))}</div> : <div className="empty"><b>Tidak ada unmatch</b>Semua unit 100% match di filter ini.</div>}
    </div>
  )
}

export function UnitKerja({ items, posisi, fokus, setFokus, buka }) {
  const [mode, setMode] = useState('10')
  const [urut, setUrut] = useState('frek')
  const [q, setQ] = useState('')
  const [hanyaUn, setHanyaUn] = useState(false)
  const [detail, setDetail] = useState(null)
  const units = useMemo(() => hitungUnit(items), [items])
  useEffect(() => { if (fokus?.unit) { setDetail(fokus.unit); setFokus(null) } }, [fokus, setFokus])
  const URUT = { frek: ['Frekuensi terbanyak', (a, b) => b.total - a.total], un: ['Unmatched terbanyak', (a, b) => b.unmatched - a.unmatched || b.nominalUnmatched - a.nominalUnmatched], nom: ['Nominal unmatched terbesar', (a, b) => b.nominalUnmatched - a.nominalUnmatched], rate: ['Matching rate terendah', (a, b) => a.rate - b.rate || b.unmatched - a.unmatched] }
  const semua = units.filter((x) => (!q || x.u.toLowerCase().includes(q.toLowerCase())) && (!hanyaUn || x.unmatched > 0)).sort(URUT[urut][1])
  const tampil = mode === '10' ? semua.slice(0, 10) : semua
  const d = detail && units.find((x) => x.u === detail)

  return (
    <>
      <div className="g2">
        <TopUnit units={units} jenis="frek" posisi={posisi} onPilih={setDetail} />
        <TopUnit units={units} jenis="un" posisi={posisi} onPilih={setDetail} />
      </div>

      <div className="card">
        <div className="card-h">
          <div><h2>{mode === '10' ? 'Top 10 unit kerja' : 'Semua unit kerja'}</h2><div className="sub">Urut: {URUT[urut][0].toLowerCase()}. Klik baris untuk rincian per GL.</div></div>
          <div className="row">
            <div className="chips"><button className="chip" aria-pressed={mode === '10'} onClick={() => setMode('10')}>Top 10</button><button className="chip" aria-pressed={mode === 'all'} onClick={() => setMode('all')}>Semua <span className="n">{units.length}</span></button></div>
            <select value={urut} onChange={(e) => setUrut(e.target.value)} aria-label="Urutkan">{Object.entries(URUT).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select>
            <input type="search" placeholder="Cari unit kerja…" value={q} onChange={(e) => setQ(e.target.value)} />
            <label className="row" style={{ fontSize: 13, gap: 6 }}><input type="checkbox" checked={hanyaUn} onChange={(e) => setHanyaUn(e.target.checked)} /> Hanya yang ada unmatch</label>
            <button className="btn sm" onClick={() => unduhCSV('unit_kerja.csv', [['Unit kerja', (x) => x.u], ['Server', (x) => x.server.join(' ')], ['Jumlah GL', (x) => x.modul], ['Frekuensi', (x) => x.total], ['Matched', (x) => x.matched], ['Unmatched', (x) => x.unmatched], ['Nominal unmatched', (x) => x.nominalUnmatched], ['Matching rate %', (x) => Number(x.rate.toFixed(2))], ['Unmatch tertua', (x) => x.tertua]], semua)}><Download size={14} /> Excel</button>
          </div>
        </div>
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>#</th><th>Unit kerja</th><th>Server</th>
            <th className="r sort" onClick={() => setUrut('frek')}>Frekuensi{urut === 'frek' && ' ▼'}</th><th className="r">Matched</th>
            <th className="r sort" onClick={() => setUrut('un')}>Unmatched{urut === 'un' && ' ▼'}</th>
            <th className="r sort" onClick={() => setUrut('nom')}>Nominal unmatched{urut === 'nom' && ' ▼'}</th>
            <th className="r sort" onClick={() => setUrut('rate')}>Match rate{urut === 'rate' && ' ▲'}</th><th>Unmatch tertua</th></tr></thead>
          <tbody>{tampil.map((x, k) => (
            <tr key={x.u} className="click" onClick={() => setDetail(x.u)}>
              <td className="muted">{k + 1}</td><td><b>{x.u}</b><div className="muted" style={{ fontSize: 12 }}>{x.modul} GL</div></td><td>{x.server.join(', ')}</td>
              <td className="r num"><b>{angka(x.total)}</b></td><td className="r num">{angka(x.matched)}</td>
              <td className="r num" style={{ color: x.unmatched ? 'var(--err)' : undefined, fontWeight: 700 }}>{angka(x.unmatched)}</td><td className="r num">{rupiah(x.nominalUnmatched, true)}</td>
              <td className="r num">{persen(x.rate, 2)}</td><td>{x.tertua ? <Umur hari={selisihHari(posisi, x.tertua)} /> : <span className="badge ok">bersih</span>}</td>
            </tr>
          ))}</tbody>
        </table></div>
        {mode === '10' && semua.length > 10 && <div style={{ textAlign: 'center', marginTop: 10 }}><button className="btn" onClick={() => setMode('all')}>Tampilkan semua {semua.length} unit</button></div>}
        {!tampil.length && <div className="empty">Tidak ada unit yang cocok.</div>}
      </div>

      {d && (
        <Drawer judul={d.u} sub={`${d.server.join(', ')} · ${d.modul} GL`} onTutup={() => setDetail(null)}>
          <div className="kpis" style={{ gridTemplateColumns: 'repeat(3,minmax(0,1fr))' }}>
            <Kpi t="Frekuensi" v={angka(d.total)} s={`${persen(d.rate, 2)} match`} />
            <Kpi t="Unmatched" warna="err" v={angka(d.unmatched)} s={rupiah(d.nominalUnmatched, true)} />
            <Kpi t="Tertua" warna="warn" v={d.tertua ? selisihHari(posisi, d.tertua) + ' hr' : '-'} s={d.tertua ? tgl(d.tertua) : 'tidak ada unmatch'} />
          </div>
          <div className="sec-t">Per GL <span>GL = BISNIS UNIT + "_" + OBJECTIVE NAME · klik untuk melihat transaksinya</span></div>
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>GL</th><th>BISNIS UNIT</th><th>OBJECTIVE NAME</th><th>Server</th><th className="r">Frek.</th><th className="r">Matched</th><th className="r">Unmatch</th></tr></thead>
            <tbody>{[...kelompok(d.items, (t) => t.server + '|' + mkDari(t))].map(([k, a]) => ({ k, a, r: ringkas(a) })).sort((x, y) => y.r.unmatched - x.r.unmatched || y.r.total - x.r.total).map(({ k, a, r }) => (
              <tr key={k} className="click" onClick={() => buka('data', { unit: d.u, server: a[0].server, mk: mkDari(a[0]) })} {...tip({ judul: mkDari(a[0]), sub: a[0].server, baris: [{ w: W.ok, l: 'Matched', v: angka(r.matched) }, { w: W.err, l: 'Unmatched', v: angka(r.unmatched) }, { l: 'Nominal unmatched', v: rupiah(r.nominalUnmatched, true) }, { l: 'Matching rate', v: persen(r.rate, 2) }], catatan: 'Klik untuk melihat semua transaksinya, matched dan unmatched.' })}>
                <td className="mono">{mkDari(a[0])}</td><td className="mono">{a[0].unit_kerja || '-'}</td><td className="mono">{a[0].modul}</td><td>{a[0].server}</td>
                <td className="r num">{angka(r.total)}</td><td className="r num">{angka(r.matched)}</td><td className="r num" style={{ color: r.unmatched ? 'var(--err)' : undefined }}>{angka(r.unmatched)}</td>
              </tr>
            ))}</tbody>
          </table></div>
          <div className="row" style={{ marginTop: 14 }}>
            <button className="btn pri" onClick={() => buka('data', { unit: d.u, status: 'Unmatched' })}>Lihat transaksi unmatched <ArrowRight size={14} /></button>
            <button className="btn" onClick={() => buka('data', { unit: d.u })}>Semua transaksi unit ini</button>
          </div>
        </Drawer>
      )}
    </>
  )
}

// =====================================================================
// DATA TRANSAKSI
// =====================================================================
export function DataTransaksi({ db, trxF, posisi, kategori, fokus, setFokus, buka }) {
  const awal = { status: 'Semua', sisi: 'Semua', kat: 'Semua', metode: 'Semua', umur: 'Semua', unit: '', server: '', mk: '', q: '' }
  const [f, setF] = useState(awal)
  const [hal, setHal] = useState(0)
  const [det, setDet] = useState(null)
  useEffect(() => { if (fokus) { setF({ ...awal, ...fokus }); setFokus(null); setHal(0) } }, [fokus]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k, v) => { setF({ ...f, [k]: v }); setHal(0) }
  const rows = useMemo(() => {
    const q = f.q.toLowerCase()
    return trxF.filter((t) => (f.status === 'Semua' || t.status === f.status) && (f.sisi === 'Semua' || t.sisi === f.sisi)
      && (!f.unit || t.unit_kerja === f.unit) && (!f.server || t.server === f.server) && (!f.mk || mkDari(t) === f.mk)
      && (f.kat === 'Semua' || (t.status === 'Unmatched' && katDari(kategori, t) === f.kat))
      && (f.metode === 'Semua' || (t.status === 'Matched' && (f.metode === 'MK' ? t.metode_match === 'MK' : t.metode_match !== 'MK')))
      && (f.umur === 'Semua' || (t.status === 'Unmatched' && (f.umur === 'kritis' ? selisihHari(posisi, t.tanggal) > SLA.kritis : selisihHari(posisi, t.tanggal) >= SLA.peringatan && selisihHari(posisi, t.tanggal) <= SLA.kritis)))
      && (!q || [t.id, mkDari(t), t.objective_id, t.referensi, t.alasan].some((v) => String(v ?? '').toLowerCase().includes(q))))
      // urut: Unmatched dulu, lalu Matched; masing-masing tanggal terbaru dulu,
      // dan pasangan Matched (internal + eksternal) selalu berdampingan
      .sort((a, b) => {
        const st = (t) => (t.status === 'Unmatched' ? 0 : 1)
        if (st(a) !== st(b)) return st(a) - st(b)
        if (a.tanggal !== b.tanggal) return a.tanggal < b.tanggal ? 1 : -1
        const kp = (t) => (t.pasangan_id ? Math.min(t.id, t.pasangan_id) : t.id)
        if (kp(a) !== kp(b)) return kp(b) - kp(a)
        return a.sisi === b.sisi ? a.id - b.id : a.sisi === 'INTERNAL' ? -1 : 1
      })
  }, [trxF, f, kategori, posisi])
  const PER = 50
  // jumlah per status dengan filter lain yang sama (untuk tombol Unmatched / Matched / Semua)
  const hitung = useMemo(() => {
    const q = f.q.toLowerCase()
    const dasar = trxF.filter((t) => (f.sisi === 'Semua' || t.sisi === f.sisi) && (!f.unit || t.unit_kerja === f.unit) && (!f.server || t.server === f.server) && (!f.mk || mkDari(t) === f.mk)
      && (!q || [t.id, mkDari(t), t.objective_id, t.referensi, t.alasan].some((v) => String(v ?? '').toLowerCase().includes(q))))
    const un = dasar.filter((t) => t.status === 'Unmatched'), m = dasar.filter((t) => t.status === 'Matched')
    const h = { Unmatched: un.length, Matched: m.length, Semua: dasar.length, 'Matched:MK': m.filter((t) => t.metode_match === 'MK').length }
    h['Matched:SISTEM'] = m.length - h['Matched:MK']
    for (const k of Object.keys(KAT)) h['Unmatched:' + k] = un.filter((t) => katDari(kategori, t) === k).length
    return h
  }, [trxF, f, kategori])
  const halRows = rows.slice(hal * PER, hal * PER + PER)
  const tampilNilai = f.status === 'Unmatched' ? (f.kat === 'Semua' ? 'Unmatched' : 'Unmatched:' + f.kat) : f.status === 'Matched' ? (f.metode === 'Semua' ? 'Matched' : 'Matched:' + f.metode) : 'Semua'
  const pilihTampil = (v) => {
    const [st, sub] = v.split(':')
    setF({ ...f, status: st, kat: st === 'Unmatched' && sub ? sub : 'Semua', metode: st === 'Matched' && sub ? sub : 'Semua', umur: st === 'Unmatched' ? f.umur : 'Semua' })
    setHal(0)
  }
  const pasangan = det && det.pasangan_id ? db.trx.find((x) => x.id === det.pasangan_id) : null
  const aktif = Object.entries(f).filter(([k, v]) => v && v !== 'Semua' && k !== 'q')

  return (
    <div className="card">
      <div className="card-h">
        <div><h2>Data transaksi</h2><div className="sub">Semua baris dari kedua sisi (internal & eksternal) sesuai filter atas. Klik baris untuk detail dan pasangannya.</div></div>
        <button className="btn" onClick={() => unduhCSV('transaksi_rekon.csv', [['ID', (r) => r.id], ['Tanggal', (r) => r.tanggal], ['Server', (r) => r.server], ['Sisi', (r) => r.sisi], ['MK', (r) => mkDari(r)], ['Bisnis unit', (r) => r.unit_kerja], ['Objective name', (r) => r.modul], ['Objective ID', (r) => r.objective_id], ['Nominal', (r) => r.nominal], ['Status trx', (r) => r.status_trx], ['Referensi', (r) => r.referensi], ['Status', (r) => r.status], ['Kategori unmatch', (r) => r.status === 'Unmatched' ? KAT[katDari(kategori, r)][0] : ''], ['Umur (hari)', (r) => r.status === 'Unmatched' ? selisihHari(posisi, r.tanggal) : ''], ['Pasangan', (r) => r.pasangan_id], ['Metode', (r) => r.metode_match], ['Oleh', (r) => r.matched_by]], rows)}><Download size={16} /> Unduh {angka(rows.length)} baris</button>
      </div>
      <div className="row" style={{ marginBottom: 12 }}>
        <select className="tampil" value={tampilNilai} onChange={(e) => pilihTampil(e.target.value)} aria-label="Tampilkan">
          <option value="Semua">Semua (matched dan unmatched) · {angka(hitung.Semua)}</option>
          <optgroup label="Matched">
            <option value="Matched">Matched, semua · {angka(hitung.Matched)}</option>
            <option value="Matched:SISTEM">Matched oleh sistem IRS · {angka(hitung['Matched:SISTEM'])}</option>
            <option value="Matched:MK">Matched lewat match MK (dashboard) · {angka(hitung['Matched:MK'])}</option>
          </optgroup>
          <optgroup label="Unmatched">
            <option value="Unmatched">Unmatched, semua kategori · {angka(hitung.Unmatched)}</option>
            {Object.entries(KAT).map(([k, [l]]) => <option key={k} value={'Unmatched:' + k}>Unmatched: {l} · {angka(hitung['Unmatched:' + k])}</option>)}
          </optgroup>
        </select>
        <select value={f.sisi} onChange={(e) => set('sisi', e.target.value)} aria-label="Sisi"><option value="Semua">Semua sisi</option><option value="INTERNAL">Internal</option><option value="EKSTERNAL">Eksternal</option></select>
        <select value={f.umur} disabled={f.status !== 'Unmatched'} onChange={(e) => { setF({ ...f, umur: e.target.value, ...(e.target.value !== 'Semua' ? { status: 'Unmatched' } : {}) }); setHal(0) }} aria-label="Umur"><option value="Semua">Semua umur</option><option value="warn">T+{SLA.peringatan} s.d. T+{SLA.kritis}</option><option value="kritis">Lewat T+{SLA.kritis}</option></select>
        <input type="search" placeholder="Cari ID, modul, unit, referensi…" value={f.q} onChange={(e) => set('q', e.target.value)} />
        {f.unit && <span className="badge acc">Unit: {f.unit} <button className="x" style={{ fontSize: 14, padding: 0 }} onClick={() => set('unit', '')}>×</button></span>}
        {f.mk && <span className="badge acc">GL: {f.mk} <button className="x" style={{ fontSize: 14, padding: 0 }} onClick={() => set('mk', '')}>×</button></span>}
        {f.server && <span className="badge acc">Server: {f.server} <button className="x" style={{ fontSize: 14, padding: 0 }} onClick={() => set('server', '')}>×</button></span>}
        {(aktif.length > 0 || f.q) && <button className="btn sm" onClick={() => { setF(awal); setHal(0) }}>Reset</button>}
      </div>
      <div className="tbl-wrap"><table className="tbl">
        <thead><tr><th>ID</th><th>Tanggal</th><th>Server</th><th>Sisi</th><th>MK</th><th>Bisnis unit</th><th className="r">Nominal</th><th>Status</th><th>Keterangan</th></tr></thead>
        <tbody>{halRows.map((t, k) => (<Fragment key={t.id}>
          {f.status === 'Semua' && (k === 0 || halRows[k - 1].status !== t.status) && (
            <tr className="grp-row"><td colSpan={9}><span className={'badge ' + (t.status === 'Unmatched' ? 'err' : 'ok')}>{t.status}</span> <b>{angka(hitung[t.status])}</b> baris{k === 0 && hal > 0 ? ' (lanjutan)' : ''}</td></tr>
          )}
          <tr className="click" onClick={() => setDet(t)}>
            <td className="mono">#{t.id}</td><td>{tgl(t.tanggal)}</td><td>{t.server}</td><td><span className={'badge ' + (t.sisi === 'INTERNAL' ? 'acc' : 'mut')}>{t.sisi === 'INTERNAL' ? 'Internal' : 'Eksternal'}</span></td>
            <td className="mono">{mkDari(t)}</td><td>{t.unit_kerja}</td><td className="r num">{rupiah(t.nominal)}</td><td><StatusBadge s={t.status} /></td>
            <td>{t.status === 'Unmatched' ? <div className="row" style={{ gap: 4 }}><span className="badge" style={{ background: KAT[katDari(kategori, t)][1] + '22', color: KAT[katDari(kategori, t)][1] }}>{KAT[katDari(kategori, t)][0]}</span><Umur hari={selisihHari(posisi, t.tanggal)} /></div> : <span className="muted">{t.metode_match === 'MK' ? `MK · ${t.matched_by}` : 'Sistem IRS'}</span>}</td>
          </tr>
        </Fragment>))}</tbody>
      </table></div>
      {!rows.length && <div className="empty">Tidak ada transaksi yang cocok dengan filter.</div>}
      <Pager hal={hal} setHal={setHal} total={rows.length} per={PER} />

      {det && (
        <Drawer judul={`Transaksi #${det.id}`} sub={`${det.sisi === 'INTERNAL' ? 'Internal' : 'Eksternal'} · ${det.server} · ${tgl(det.tanggal)}`} onTutup={() => setDet(null)}>
          <div className="row" style={{ marginBottom: 12 }}><StatusBadge s={det.status} />{det.status === 'Unmatched' && <><span className="badge mut">{KAT[katDari(kategori, det)][0]}</span><Umur hari={selisihHari(posisi, det.tanggal)} /></>}</div>
          <dl className="kv">
            <dt>MK</dt><dd className="mono">{mkDari(det)}</dd><dt>Bisnis unit</dt><dd>{det.unit_kerja || '-'}</dd><dt>Objective name</dt><dd className="mono">{det.modul}</dd><dt>Objective ID</dt><dd className="mono">{det.objective_id || '-'}</dd><dt>Komponen MK</dt><dd><Komponen mk={mkDari(det)} /></dd><dt>Nominal</dt><dd>{rupiah(det.nominal)}</dd><dt>Status trx</dt><dd>{det.status_trx || '-'}</dd>
            <dt>Referensi</dt><dd className="mono">{det.referensi || '-'}</dd><dt>Alasan IRS</dt><dd>{det.alasan || '-'}</dd>
            {det.status === 'Matched' && <><dt>Metode</dt><dd>{det.metode_match === 'MK' ? 'Match MK (dikonfirmasi di dashboard)' : 'Match sistem IRS'}</dd>{det.matched_by && <><dt>Oleh</dt><dd>{det.matched_by} · {waktu(det.matched_at)}</dd></>}</>}
          </dl>
          {pasangan && <>
            <div className="sec-t" style={{ marginTop: 18 }}>Pasangan ({pasangan.sisi === 'INTERNAL' ? 'internal' : 'eksternal'})</div>
            <dl className="kv"><dt>ID</dt><dd className="mono">#{pasangan.id}</dd><dt>MK</dt><dd className="mono">{mkDari(pasangan)}</dd><dt>Nominal</dt><dd>{rupiah(pasangan.nominal)}</dd><dt>Tanggal</dt><dd>{tgl(pasangan.tanggal)}</dd><dt>Referensi</dt><dd className="mono">{pasangan.referensi || '-'}</dd></dl>
          </>}
          {det.status === 'Unmatched' && katDari(kategori, det) === 'mk' && <div className="howto" style={{ marginTop: 16 }}>Transaksi ini punya calon pasangan MK. <button className="btn sm pri" onClick={() => buka('mk')}>Buka Match Otomatis</button></div>}
          {det.status === 'Unmatched' && katDari(kategori, det) === 'nominal' && <div className="howto" style={{ marginTop: 16 }}><Info size={14} /> Ada pasangan dengan nominal berbeda. Nominal tidak bisa di-match. Lihat di <button className="btn sm" onClick={() => buka('mk', { sub: 'nominal' })}>daftar selisih nominal</button>.</div>}
        </Drawer>
      )}
    </div>
  )
}

// =====================================================================
// STATUS MODUL
// =====================================================================
export function StatusModul({ db, items, filter, fokus, setFokus }) {
  const [flag, setFlag] = useState('Semua')
  const [q, setQ] = useState('')
  const [hal, setHal] = useState(0)
  useEffect(() => { if (fokus?.flag) { setFlag(fokus.flag); setFokus(null) } }, [fokus, setFokus])
  const perModul = useMemo(() => kelompok(items, (t) => t.server + '|' + t.modul), [items])
  const FLAG = {
    Semua: ['Semua', () => true], aktif: ['Aktif', (m) => m.aktif], nonaktif: ['Tidak aktif', (m) => !m.aktif],
    'nonaktif-trx': ['Tidak aktif tapi masih ada transaksi', (m) => !m.aktif && /masih/i.test(m.statusTransaksi)],
    'rekon-mati': ['Rekon tidak jalan, transaksi masih ada', (m) => m.aktif && /tidak jalan/i.test(m.statusRekon) && /masih/i.test(m.statusTransaksi)],
  }
  const mods = db.modul.filter((m) => (filter.server === 'Semua' || m.server === filter.server))
  const rows = mods.filter((m) => FLAG[flag][1](m) && (!q || (m.modul + ' ' + m.nama).toLowerCase().includes(q.toLowerCase())))
  const PER = 50
  const perSrvTip = (k) => ({ judul: FLAG[k][0] + ' per server', baris: [...new Set(mods.map((m) => m.server))].map((sv, i) => { const a = mods.filter((m) => m.server === sv); return { w: SRV_HEX[i % 4], l: sv, v: `${angka(a.filter(FLAG[k][1]).length)} dari ${angka(a.length)}` } }), catatan: 'Klik untuk menyaring tabel.' })
  return (
    <>
      <div className="kpis">
        <Kpi t="Total modul" v={angka(mods.length)} s={`${new Set(mods.map((m) => m.server)).size} server`} onClick={() => setFlag('Semua')} tp={perSrvTip('Semua')} />
        <Kpi t="Aktif" warna="ok" v={angka(mods.filter(FLAG.aktif[1]).length)} s="Active" onClick={() => setFlag('aktif')} tp={perSrvTip('aktif')} />
        <Kpi t="Tidak aktif" warna="neu" v={angka(mods.filter(FLAG.nonaktif[1]).length)} s="Inactive" onClick={() => setFlag('nonaktif')} tp={perSrvTip('nonaktif')} />
        <Kpi t="Nonaktif, masih ada trx" warna="err" v={angka(mods.filter(FLAG['nonaktif-trx'][1]).length)} s="perlu ditinjau" onClick={() => setFlag('nonaktif-trx')} tp={perSrvTip('nonaktif-trx')} />
        <Kpi t="Rekon tidak jalan" warna="warn" v={angka(mods.filter(FLAG['rekon-mati'][1]).length)} s="padahal transaksi masih ada" onClick={() => setFlag('rekon-mati')} tp={perSrvTip('rekon-mati')} />
      </div>
      <div className="card">
        <div className="card-h">
          <div><h2>Status modul</h2><div className="sub">Dari tabel status modul per server. Frekuensi & unmatch mengikuti filter periode.</div></div>
          <div className="row">
            <select value={flag} onChange={(e) => { setFlag(e.target.value); setHal(0) }}>{Object.entries(FLAG).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select>
            <input type="search" placeholder="Cari modul atau NAME…" value={q} onChange={(e) => { setQ(e.target.value); setHal(0) }} />
          </div>
        </div>
        <div className="row" style={{ marginBottom: 10 }}>{db.sumber.map((s) => <span key={s.server} className={'badge ' + (s.ok ? 'ok' : 'err')}>{s.server}: {s.ok ? `${angka(s.baris)} baris dimuat` : 'gagal: ' + s.pesan}</span>)}</div>
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>Modul (ObjectiveName)</th><th>NAME</th><th>Server</th><th>Status</th><th>Status rekon</th><th>Status transaksi</th><th>Terakhir jalan</th><th className="r">Frek.</th><th className="r">Unmatch</th></tr></thead>
          <tbody>{rows.slice(hal * PER, hal * PER + PER).map((m, k) => {
            const a = perModul.get(m.server + '|' + m.modul) || [], r = ringkas(a)
            const warn = FLAG['nonaktif-trx'][1](m) || FLAG['rekon-mati'][1](m)
            return (
              <tr key={m.server + m.modul + k}>
                <td className="mono">{warn && <AlertTriangle size={13} color="var(--err)" style={{ verticalAlign: -2, marginRight: 4 }} />}{m.modul}</td><td>{m.nama}</td><td>{m.server}</td>
                <td>{m.aktif ? <span className="badge ok">Aktif</span> : <span className="badge mut">Tidak aktif</span>}</td>
                <td><span className={'badge ' + (/tidak jalan/i.test(m.statusRekon) ? 'warn' : 'acc')}>{m.statusRekon}</span></td>
                <td>{m.statusTransaksi}</td><td className="muted">{m.terakhirJalan || '-'}</td>
                <td className="r num">{angka(r.total)}</td><td className="r num" style={{ color: r.unmatched ? 'var(--err)' : undefined }}>{angka(r.unmatched)}</td>
              </tr>
            )
          })}</tbody>
        </table></div>
        {!rows.length && <div className="empty">Tidak ada modul yang cocok.</div>}
        <Pager hal={hal} setHal={setHal} total={rows.length} per={PER} />
      </div>
    </>
  )
}

// =====================================================================
// RIWAYAT MATCH (jejak audit)
// =====================================================================
export function Riwayat({ db, user, toast, muat }) {
  const [q, setQ] = useState('')
  const [batal, setBatal] = useState(null)
  const [alasan, setAlasan] = useState('')
  const [proses, setProses] = useState(false)
  const boleh = bolehMatch(user)
  const rows = db.log.filter((l) => !q || [l.oleh, l.modul_internal, l.modul_eksternal, l.server, l.catatan].some((v) => String(v || '').toLowerCase().includes(q.toLowerCase())))
  const jalankan = async () => {
    setProses(true)
    try { await batalkanMatch(batal.id, alasan, user, db); toast(batal.aksi === 'KONFIRMASI_NOMINAL' ? 'Konfirmasi selisih dibatalkan. Selisih kembali belum dikonfirmasi.' : 'Match dibatalkan. Kedua transaksi kembali Unmatched.'); setBatal(null); setAlasan(''); muat(true) } catch (e) { toast(e.message, 'err') } finally { setProses(false) }
  }
  return (
    <div className="card">
      <div className="card-h">
        <div><h2>Riwayat match (jejak audit)</h2><div className="sub">Setiap match MK, konfirmasi selisih nominal, dan pembatalannya tercatat: siapa, kapan, pasangan mana, dan catatannya.</div></div>
        <div className="row"><input type="search" placeholder="Cari user, modul, catatan…" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn sm" disabled={!rows.length} onClick={() => unduhCSV('riwayat_match.csv', [['Waktu', (l) => l.waktu], ['Oleh', (l) => l.oleh], ['Aksi', (l) => l.aksi], ['Server', (l) => l.server], ['ID internal', (l) => l.internal_id], ['Modul internal', (l) => l.modul_internal], ['ID eksternal', (l) => l.eksternal_id], ['Modul eksternal', (l) => l.modul_eksternal], ['Nominal', (l) => l.nominal], ['Tanggal trx', (l) => l.tanggal], ['Skor', (l) => l.skor], ['Catatan', (l) => l.catatan], ['Dibatalkan', (l) => (l.dibatalkan ? 'ya' : '')]], rows)}><Download size={14} /> Excel</button></div>
      </div>
      {!rows.length ? <div className="empty"><b>Belum ada riwayat</b>Match MK yang dikonfirmasi akan muncul di sini.</div> : (
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>Waktu</th><th>Oleh</th><th>Aksi</th><th>Server</th><th>Modul internal → eksternal</th><th className="r">Nominal</th><th>Catatan</th><th></th></tr></thead>
          <tbody>{rows.map((l) => (
            <tr key={l.id}>
              <td>{waktu(l.waktu)}</td><td>{l.oleh}</td>
              <td>{l.aksi === 'MATCH_MK' ? <span className={'badge ' + (l.dibatalkan ? 'mut' : 'ok')}>{l.dibatalkan ? 'Match (dibatalkan)' : 'Match MK'}</span> : l.aksi === 'KONFIRMASI_NOMINAL' ? <span className={'badge ' + (l.dibatalkan ? 'mut' : 'or')}>{l.dibatalkan ? 'Konfirmasi selisih (dibatalkan)' : 'Konfirmasi selisih nominal'}</span> : <span className="badge warn"><Undo2 size={11} /> Batal</span>}</td>
              <td>{l.server}</td><td className="mono">{l.modul_internal}<div className="muted">→ {l.modul_eksternal}</div></td><td className="r num">{rupiah(l.nominal)}{l.aksi === 'KONFIRMASI_NOMINAL' && l.selisih != null && <div style={{ color: 'var(--err)', fontSize: 12 }}>selisih {l.selisih > 0 ? '+' : ''}{rupiah(l.selisih)}</div>}</td>
              <td style={{ maxWidth: 240 }}>{l.catatan || <span className="muted">-</span>}</td>
              <td>{(l.aksi === 'MATCH_MK' || l.aksi === 'KONFIRMASI_NOMINAL') && !l.dibatalkan && boleh && <button className="btn sm" onClick={() => setBatal(l)}><Undo2 size={13} /> Batalkan</button>}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      {batal && (
        <Modal judul={batal.aksi === 'KONFIRMASI_NOMINAL' ? 'Batalkan konfirmasi selisih?' : 'Batalkan match?'} sub={`${batal.modul_internal} → ${batal.modul_eksternal} · ${rupiah(batal.nominal)}`} onTutup={() => !proses && setBatal(null)}
          kaki={<><button className="btn" onClick={() => setBatal(null)} disabled={proses}>Kembali</button><button className="btn pri" style={{ background: 'var(--err)', borderColor: 'var(--err)' }} disabled={!alasan.trim() || proses} onClick={jalankan}>{proses ? <span className="spin" /> : <Undo2 size={16} />} Batalkan</button></>}>
          <p style={{ marginTop: 0 }}>{batal.aksi === 'KONFIRMASI_NOMINAL' ? <>Selisih ini akan kembali <b>belum dikonfirmasi</b>. Transaksinya tetap Unmatched.</> : <>Kedua transaksi akan kembali menjadi <b>Unmatched</b>.</>} Pembatalan tercatat di riwayat.</p>
          <div className="field"><label htmlFor="al">Alasan pembatalan (wajib)</label><textarea id="al" rows={3} value={alasan} onChange={(e) => setAlasan(e.target.value)} /></div>
        </Modal>
      )}
    </div>
  )
}

