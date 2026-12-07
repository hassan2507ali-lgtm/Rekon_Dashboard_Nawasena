import { Fragment, useEffect, useMemo, useState } from 'react'
import { Download, Info } from 'lucide-react'
import { SLA, angka, rupiah, tgl, waktu, selisihHari, unduhCSV } from '../lib.js'
import { mkDari, uangDari } from '../match.js'
import { KAT, katDari } from '../components/konstanta.js'
import { Drawer } from '../components/Drawer.jsx'
import { Pager } from '../components/Pager.jsx'
import { StatusBadge, Umur } from '../components/Badge.jsx'
import { Komponen } from '../components/KomponenMK.jsx'

export function DataTransaksi({ db, trxF, hariIni, kategori, fokus, setFokus, buka }) {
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
      && (f.umur === 'Semua' || (t.status === 'Unmatched' && (f.umur === 'kritis' ? selisihHari(hariIni, t.tanggal) > SLA.kritis : selisihHari(hariIni, t.tanggal) >= SLA.peringatan && selisihHari(hariIni, t.tanggal) <= SLA.kritis)))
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
  }, [trxF, f, kategori, hariIni])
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
        <button className="btn" onClick={() => unduhCSV('transaksi_rekon.csv', [['ID', (r) => r.id], ['Tanggal', (r) => r.tanggal], ['Server', (r) => r.server], ['Sisi', (r) => r.sisi], ['MK', (r) => mkDari(r)], ['Bisnis unit', (r) => r.unit_kerja], ['Objective name', (r) => r.modul], ['Objective ID', (r) => r.objective_id], ['CUR', (r) => uangDari(r)], ['Nominal', (r) => r.nominal], ['Status trx', (r) => r.status_trx], ['Referensi', (r) => r.referensi], ['Status', (r) => r.status], ['Kategori unmatch', (r) => r.status === 'Unmatched' ? KAT[katDari(kategori, r)][0] : ''], ['Umur (hari)', (r) => r.status === 'Unmatched' ? selisihHari(hariIni, r.tanggal) : ''], ['Pasangan', (r) => r.pasangan_id], ['Metode', (r) => r.metode_match], ['Oleh', (r) => r.matched_by]], rows)}><Download size={16} /> Unduh {angka(rows.length)} baris</button>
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
            <td className="mono">{mkDari(t)}</td><td>{t.unit_kerja}</td><td className="r num">{rupiah(t.nominal, false, uangDari(t))}</td><td><StatusBadge s={t.status} /></td>
            <td>{t.status === 'Unmatched' ? <div className="row" style={{ gap: 4 }}><span className="badge" style={{ background: KAT[katDari(kategori, t)][1] + '22', color: KAT[katDari(kategori, t)][1] }}>{KAT[katDari(kategori, t)][0]}</span><Umur hari={selisihHari(hariIni, t.tanggal)} /></div> : <span className="muted">{t.metode_match === 'MK' ? `MK · ${t.matched_by}` : 'Sistem IRS'}</span>}</td>
          </tr>
        </Fragment>))}</tbody>
      </table></div>
      {!rows.length && <div className="empty">Tidak ada transaksi yang cocok dengan filter.</div>}
      <Pager hal={hal} setHal={setHal} total={rows.length} per={PER} />

      {det && (
        <Drawer judul={`Transaksi #${det.id}`} sub={`${det.sisi === 'INTERNAL' ? 'Internal' : 'Eksternal'} · ${det.server} · ${tgl(det.tanggal)}`} onTutup={() => setDet(null)}>
          <div className="row" style={{ marginBottom: 12 }}><StatusBadge s={det.status} />{det.status === 'Unmatched' && <><span className="badge mut">{KAT[katDari(kategori, det)][0]}</span><Umur hari={selisihHari(hariIni, det.tanggal)} /></>}</div>
          <dl className="kv">
            <dt>MK</dt><dd className="mono">{mkDari(det)}</dd><dt>Bisnis unit</dt><dd>{det.unit_kerja || '-'}</dd><dt>Objective name</dt><dd className="mono">{det.modul}</dd><dt>Objective ID</dt><dd className="mono">{det.objective_id || '-'}</dd><dt>Komponen MK</dt><dd><Komponen mk={mkDari(det)} /></dd><dt>Nominal</dt><dd>{rupiah(det.nominal, false, uangDari(det))}</dd><dt>Status trx</dt><dd>{det.status_trx || '-'}</dd>
            <dt>Referensi</dt><dd className="mono">{det.referensi || '-'}</dd><dt>Alasan IRS</dt><dd>{det.alasan || '-'}</dd>
            {det.status === 'Matched' && <><dt>Metode</dt><dd>{det.metode_match === 'MK' ? 'Match MK (dikonfirmasi di dashboard)' : 'Match sistem IRS'}</dd>{det.matched_by && <><dt>Oleh</dt><dd>{det.matched_by} · {waktu(det.matched_at)}</dd></>}</>}
          </dl>
          {pasangan && <>
            <div className="sec-t" style={{ marginTop: 18 }}>Pasangan ({pasangan.sisi === 'INTERNAL' ? 'internal' : 'eksternal'})</div>
            <dl className="kv"><dt>ID</dt><dd className="mono">#{pasangan.id}</dd><dt>MK</dt><dd className="mono">{mkDari(pasangan)}</dd><dt>Nominal</dt><dd>{rupiah(pasangan.nominal, false, uangDari(pasangan))}</dd><dt>Tanggal</dt><dd>{tgl(pasangan.tanggal)}</dd><dt>Referensi</dt><dd className="mono">{pasangan.referensi || '-'}</dd></dl>
          </>}
          {det.status === 'Unmatched' && katDari(kategori, det) === 'mk' && <div className="howto" style={{ marginTop: 16 }}>Transaksi ini punya calon pasangan MK. <button className="btn sm pri" onClick={() => buka('mk')}>Buka Match Otomatis</button></div>}
          {det.status === 'Unmatched' && katDari(kategori, det) === 'nominal' && <div className="howto" style={{ marginTop: 16 }}><Info size={14} /> Ada pasangan dengan nominal berbeda. Nominal tidak bisa di-match. Lihat di <button className="btn sm" onClick={() => buka('mk', { sub: 'nominal' })}>daftar selisih nominal</button>.</div>}
        </Drawer>
      )}
    </div>
  )
}
