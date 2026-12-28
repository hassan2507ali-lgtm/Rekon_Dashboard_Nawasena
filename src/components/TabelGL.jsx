import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Download } from 'lucide-react'
import { angka, kelompok, rupiah, unduhCSV, urutUang } from '../lib.js'
import { Pager } from './Pager.jsx'
import { TombolLipat } from './TombolLipat.jsx'

// Rincian GL/GNC per status (dihitung dari transaksi, lihat rekapGL.js). [kunci, judul, jenis]
const KOLOM = [
  ['no_gl', 'No GL / No GNC'], ['gl_name', 'GL Name'], ['mk', 'MK (Biz Unit, Objective Name)'], ['sic', 'SIC'], ['cur', 'CUR'],
  ['server', 'Server IRS'], ['status_rekon', 'Status Rekon'], ['status_aktivitas', 'Status Aktivitas'], ['branch', 'Branch'],
  ['intact', 'Intact'], ['kategori_fitur', 'Kategori Fitur'], ['kondisi_rekon', 'Kondisi Rekon'],
  ['trx_closed', 'Trx Closed', 'n'], ['trx_open', 'Trx Open', 'n'], ['selisih_closed', 'Selisih Closed', 'rp'], ['selisih_open', 'Selisih Open', 'rp'],
]
// Kolom status yang bisa jadi dasar pengelompokan
const STATUS = [['status_rekon', 'Status Rekon'], ['kondisi_rekon', 'Kondisi Rekon'], ['status_aktivitas', 'Status Aktivitas']]
const TANPA = 'Tidak terdaftar di Status Modul' // status kosong: MK-nya tidak ada di tabel modul
const DIJUMLAH = ['trx_closed', 'trx_open']
const PER_UANG = ['selisih_closed', 'selisih_open'] // dijumlahkan per mata uang, tidak dicampur
const PER = 25
const uang = (v) => v.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const isi = (r, k) => (k === 'server' && r[k] ? 'IRS ' + r[k] : r[k])
const tulis = (v, jenis) => (v === null || v === undefined || v === '' ? '-' : jenis === 'rp' ? uang(v) : jenis === 'n' ? angka(v) : v)

function Sel({ k, jenis, v }) {
  if (k === 'status_rekon' && v) return <span className={'badge ' + (/tidak jalan/i.test(v) ? 'err' : 'ok')}>{v}</span>
  if (k === 'kondisi_rekon' && v) return <span className={'badge ' + (/open/i.test(v) ? 'warn' : /closed/i.test(v) ? 'acc' : 'ok')}>{v}</span>
  return tulis(v, jenis)
}

/** Jumlah kolom selisih per mata uang: [[cur, nilai], ...], yang nol dibuang. */
function jumlahSelisih(rows, k) {
  const o = {}
  for (const r of rows) o[r.cur || 'IDR'] = (o[r.cur || 'IDR'] || 0) + r[k]
  return urutUang(Object.keys(o).filter((c) => Math.round(o[c] * 100))).map((c) => [c, o[c]])
}
const jumlahTrx = (rows, k) => rows.reduce((a, r) => a + (r[k] || 0), 0)
function Selisih({ daftar }) {
  return daftar.length ? daftar.map(([c, v]) => <div key={c} className={v < 0 ? 'err-t' : undefined} style={{ whiteSpace: 'nowrap' }}>{rupiah(v, false, c)}</div>) : uang(0)
}

/** Ringkasan GL/GNC per status. Klik satu status untuk membuka daftar GL/GNC di dalamnya. */
export function TabelGL({ rows }) {
  const [q, setQ] = useState('')
  const [dasar, setDasar] = useState('status_rekon')
  const [pilih, setPilih] = useState(null) // status yang rinciannya dibuka
  const [buka, setBuka] = useState(true)
  const cocok = useMemo(() => {
    const kata = q.trim().toLowerCase()
    return rows.filter((r) => !kata || KOLOM.some(([k]) => String(isi(r, k) ?? '').toLowerCase().includes(kata)))
  }, [rows, q])
  const grup = useMemo(() => [...kelompok(cocok, (r) => r[dasar] || TANPA)].map(([status, a]) => ({
    status, rows: a, gl: new Set(a.map((r) => r.no_gl).filter(Boolean)).size,
    ...Object.fromEntries(DIJUMLAH.map((k) => [k, jumlahTrx(a, k)])), ...Object.fromEntries(PER_UANG.map((k) => [k, jumlahSelisih(a, k)])),
  })).sort((a, b) => (a.status === TANPA) - (b.status === TANPA) || b.rows.length - a.rows.length), [cocok, dasar])
  const terbuka = grup.find((g) => g.status === pilih)
  const label = STATUS.find(([k]) => k === dasar)[1]

  return (
    <div className="card">
      <div className="card-h">
        <div><h2>Rincian GL / GNC per status</h2><div className="sub">Dari semua tanggal, ikut pilihan Bisnis unit dan Mata uang. Klik status untuk melihat GL/GNC di dalamnya. Selisih = internal − eksternal.</div></div>
        <div className="row">
          <select aria-label="Kelompokkan berdasarkan" value={dasar} onChange={(e) => { setDasar(e.target.value); setPilih(null) }}>{STATUS.map(([k, l]) => <option key={k} value={k}>Per {l}</option>)}</select>
          <input type="search" placeholder="Cari GL, MK, SIC, branch…" aria-label="Cari di rincian GL" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn" disabled={!cocok.length} onClick={() => unduhCSV('rincian_gl.csv', KOLOM.map(([k, l]) => [l, (r) => isi(r, k)]), grup.flatMap((g) => g.rows))}><Download size={16} /> Unduh Excel</button>
          <TombolLipat buka={buka} onKlik={() => setBuka(!buka)} nama="Rincian GL / GNC" />
        </div>
      </div>
      {buka && (!grup.length ? <div className="empty">{rows.length ? 'Tidak ada GL yang cocok dengan pencarian.' : 'Tidak ada rincian GL untuk pilihan ini.'}</div> : <>
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>{label}</th><th className="r">Nomor GL / GNC</th><th className="r">Baris rincian</th><th className="r">Trx Closed</th><th className="r">Trx Open</th><th className="r">Selisih Closed</th><th className="r">Selisih Open</th></tr></thead>
          <tbody>{grup.map((g) => (
            <tr key={g.status} className="click" onClick={() => setPilih(g === terbuka ? null : g.status)}>
              <td><button className="dd-lipat" aria-expanded={g === terbuka}>{g === terbuka ? <ChevronDown size={14} /> : <ChevronRight size={14} />}{g.status === TANPA ? <span className="badge mut">{TANPA}</span> : <Sel k={dasar} v={g.status} />}</button></td>
              <td className="r num">{angka(g.gl)}</td><td className="r num">{angka(g.rows.length)}</td>
              {DIJUMLAH.map((k) => <td key={k} className="r num">{angka(g[k])}</td>)}
              {PER_UANG.map((k) => <td key={k} className="r num"><Selisih daftar={g[k]} /></td>)}
            </tr>
          ))}</tbody>
        </table></div>
        {terbuka && <DaftarGL key={dasar + terbuka.status + q} judul={terbuka.status} rows={terbuka.rows} />}
      </>)}
    </div>
  )
}

function DaftarGL({ judul, rows }) {
  const [urut, setUrut] = useState({ k: 'no_gl', naik: true })
  const [hal, setHal] = useState(0)
  const tampil = useMemo(() => {
    const num = KOLOM.find(([k]) => k === urut.k)[2]
    const arah = urut.naik ? 1 : -1
    return [...rows].sort((a, b) => (num ? 0 : !a[urut.k] - !b[urut.k]) || arah * (num ? (a[urut.k] ?? 0) - (b[urut.k] ?? 0) : String(a[urut.k] ?? '').localeCompare(String(b[urut.k] ?? ''), 'id', { numeric: true })))
  }, [rows, urut])
  const h = Math.min(hal, Math.max(0, Math.ceil(tampil.length / PER) - 1)) // filter bisa memperpendek daftar
  const klikUrut = (k) => { setUrut({ k, naik: urut.k === k ? !urut.naik : true }); setHal(0) }
  return (
    <div style={{ marginTop: 16 }}>
      <div className="sec-t">GL / GNC: {judul}</div>
      <div className="tbl-wrap"><table className="tbl gl-tbl">
        <thead><tr>{KOLOM.map(([k, l, jenis]) => (
          <th key={k} className={jenis ? 'r' : ''} aria-sort={urut.k === k ? (urut.naik ? 'ascending' : 'descending') : undefined}>
            <button className="gl-urut" onClick={() => klikUrut(k)}>{l}{urut.k === k ? (urut.naik ? ' ▲' : ' ▼') : ''}</button>
          </th>
        ))}</tr></thead>
        <tbody>{tampil.slice(h * PER, (h + 1) * PER).map((r, i) => (
          <tr key={r.id ?? i}>{KOLOM.map(([k, , jenis]) => (
            <td key={k} className={(jenis ? 'r num' : '') + (jenis === 'rp' && r[k] < 0 ? ' err-t' : '')}><Sel k={k} jenis={jenis} v={isi(r, k)} /></td>
          ))}</tr>
        ))}</tbody>
        <tfoot><tr>{KOLOM.map(([k, , jenis], i) => <td key={k} className={jenis ? 'r num' : ''}>{i === 0 ? 'Total' : PER_UANG.includes(k) ? <Selisih daftar={jumlahSelisih(tampil, k)} /> : DIJUMLAH.includes(k) ? angka(jumlahTrx(tampil, k)) : ''}</td>)}</tr></tfoot>
      </table></div>
      <Pager hal={h} setHal={setHal} total={tampil.length} per={PER} />
    </div>
  )
}
