import { useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import { angka, rupiah, unduhCSV, urutUang } from '../lib.js'
import { Pager } from './Pager.jsx'

// Tabel rincian per GL/GNC (dihitung dari transaksi, lihat rekapGL.js). [kunci, judul, jenis]
const KOLOM = [
  ['no_gl', 'No GL / No GNC'], ['gl_name', 'GL Name'], ['mk', 'MK (Biz Unit, Objective Name)'], ['sic', 'SIC'], ['cur', 'CUR'],
  ['server', 'Server IRS'], ['status_rekon', 'Status Rekon'], ['status_aktivitas', 'Status Aktivitas'], ['branch', 'Branch'],
  ['intact', 'Intact'], ['kategori_fitur', 'Kategori Fitur'], ['kondisi_rekon', 'Kondisi Rekon'],
  ['trx_closed', 'Trx Closed', 'n'], ['trx_open', 'Trx Open', 'n'], ['selisih_closed', 'Selisih Closed', 'rp'], ['selisih_open', 'Selisih Open', 'rp'],
]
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

export function TabelGL({ rows }) {
  const [q, setQ] = useState('')
  const [urut, setUrut] = useState({ k: 'no_gl', naik: true })
  const [hal, setHal] = useState(0)
  const tampil = useMemo(() => {
    const kata = q.trim().toLowerCase()
    const num = KOLOM.find(([k]) => k === urut.k)[2]
    const arah = urut.naik ? 1 : -1
    return rows.filter((r) => !kata || KOLOM.some(([k]) => String(isi(r, k) ?? '').toLowerCase().includes(kata)))
      .sort((a, b) => (num ? 0 : !a[urut.k] - !b[urut.k]) || arah * (num ? (a[urut.k] ?? 0) - (b[urut.k] ?? 0) : String(a[urut.k] ?? '').localeCompare(String(b[urut.k] ?? ''), 'id', { numeric: true })))
  }, [rows, q, urut])
  const total = Object.fromEntries(DIJUMLAH.map((k) => [k, tampil.reduce((a, r) => a + (r[k] || 0), 0)]))
  const totalUang = Object.fromEntries(PER_UANG.map((k) => {
    const o = {}
    for (const r of tampil) o[r.cur || 'IDR'] = (o[r.cur || 'IDR'] || 0) + r[k]
    return [k, urutUang(Object.keys(o).filter((c) => Math.round(o[c] * 100))).map((c) => [c, o[c]])]
  }))
  const h = Math.min(hal, Math.max(0, Math.ceil(tampil.length / PER) - 1)) // filter bisa memperpendek daftar
  const klikUrut = (k) => { setUrut({ k, naik: urut.k === k ? !urut.naik : true }); setHal(0) }

  return (
    <div className="card">
      <div className="card-h">
        <div><h2>Rincian per GL / GNC</h2><div className="sub">Dari semua tanggal, ikut pilihan Bisnis unit dan Mata uang. Selisih = internal − eksternal, dalam mata uang di kolom CUR.</div></div>
        <div className="row">
          <input type="search" placeholder="Cari GL, MK, SIC, branch…" aria-label="Cari di rincian GL" value={q} onChange={(e) => { setQ(e.target.value); setHal(0) }} />
          <button className="btn" disabled={!tampil.length} onClick={() => unduhCSV('rincian_gl.csv', KOLOM.map(([k, l]) => [l, (r) => isi(r, k)]), tampil)}><Download size={16} /> Unduh Excel</button>
        </div>
      </div>
      {!tampil.length ? <div className="empty">{rows.length || q ? 'Tidak ada GL yang cocok dengan pencarian.' : 'Tidak ada rincian GL untuk pilihan ini.'}</div>
          : <>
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
              <tfoot><tr>{KOLOM.map(([k, , jenis], i) => <td key={k} className={jenis ? 'r num' : ''}>{i === 0 ? 'Total' : k in totalUang ? (totalUang[k].length ? totalUang[k].map(([c, v]) => <div key={c} className={v < 0 ? 'err-t' : undefined} style={{ whiteSpace: 'nowrap' }}>{rupiah(v, false, c)}</div>) : uang(0)) : k in total ? tulis(total[k], jenis) : ''}</td>)}</tr></tfoot>
            </table></div>
            <Pager hal={h} setHal={setHal} total={tampil.length} per={PER} />
          </>}
    </div>
  )
}
