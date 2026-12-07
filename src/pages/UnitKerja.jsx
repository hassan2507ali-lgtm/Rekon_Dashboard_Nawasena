import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Download } from 'lucide-react'
import { ringkas, kelompok, angka, persen, rupiah, tgl, selisihHari, unduhCSV, teksValas } from '../lib.js'
import { mkDari } from '../match.js'
import { tip } from '../tip.jsx'
import { W } from '../components/konstanta.js'
import { Kpi } from '../components/Kpi.jsx'
import { Drawer } from '../components/Drawer.jsx'
import { Umur } from '../components/Badge.jsx'
import { hitungUnit } from '../components/hitungUnit.js'
import { TopUnit } from '../components/TopUnit.jsx'

export function UnitKerja({ items, hariIni, fokus, setFokus, buka }) {
  const [mode, setMode] = useState('10')
  const [urut, setUrut] = useState('frek')
  const [q, setQ] = useState('')
  const [hanyaUn, setHanyaUn] = useState(false)
  const [detail, setDetail] = useState(null)
  const units = useMemo(() => hitungUnit(items), [items])
  useEffect(() => { if (fokus?.unit) { setDetail(fokus.unit); setFokus(null) } }, [fokus, setFokus])
  const URUT = { frek: ['Frekuensi terbanyak', (a, b) => b.total - a.total], un: ['Unmatched terbanyak', (a, b) => b.unmatched - a.unmatched || (b.nominalUnmatched.IDR || 0) - (a.nominalUnmatched.IDR || 0)], nom: ['Nominal unmatched IDR terbesar', (a, b) => (b.nominalUnmatched.IDR || 0) - (a.nominalUnmatched.IDR || 0)], rate: ['Matching rate terendah', (a, b) => a.rate - b.rate || b.unmatched - a.unmatched] }
  const semua = units.filter((x) => (!q || x.u.toLowerCase().includes(q.toLowerCase())) && (!hanyaUn || x.unmatched > 0)).sort(URUT[urut][1])
  const tampil = mode === '10' ? semua.slice(0, 10) : semua
  const d = detail && units.find((x) => x.u === detail)

  return (
    <>
      <div className="g2">
        <TopUnit units={units} jenis="frek" hariIni={hariIni} onPilih={setDetail} />
        <TopUnit units={units} jenis="un" hariIni={hariIni} onPilih={setDetail} />
      </div>

      <div className="card">
        <div className="card-h">
          <div><h2>{mode === '10' ? 'Top 10 unit kerja' : 'Semua unit kerja'}</h2><div className="sub">Urut: {URUT[urut][0].toLowerCase()}. Klik baris untuk rincian per GL.</div></div>
          <div className="row">
            <div className="chips"><button className="chip" aria-pressed={mode === '10'} onClick={() => setMode('10')}>Top 10</button><button className="chip" aria-pressed={mode === 'all'} onClick={() => setMode('all')}>Semua <span className="n">{units.length}</span></button></div>
            <select value={urut} onChange={(e) => setUrut(e.target.value)} aria-label="Urutkan">{Object.entries(URUT).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select>
            <input type="search" placeholder="Cari unit kerja…" value={q} onChange={(e) => setQ(e.target.value)} />
            <label className="row" style={{ fontSize: 13, gap: 6 }}><input type="checkbox" checked={hanyaUn} onChange={(e) => setHanyaUn(e.target.checked)} /> Hanya yang ada unmatch</label>
            <button className="btn sm" onClick={() => unduhCSV('unit_kerja.csv', [['Unit kerja', (x) => x.u], ['Server', (x) => x.server.join(' ')], ['Jumlah GL', (x) => x.modul], ['Frekuensi', (x) => x.total], ['Matched', (x) => x.matched], ['Unmatched', (x) => x.unmatched], ['Nominal unmatched IDR', (x) => x.nominalUnmatched.IDR || 0], ['Nominal unmatched valas', (x) => teksValas(x.nominalUnmatched)], ['Matching rate %', (x) => Number(x.rate.toFixed(2))], ['Unmatch tertua', (x) => x.tertua]], semua)}><Download size={14} /> Excel</button>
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
              <td className="r num">{persen(x.rate, 2)}</td><td>{x.tertua ? <Umur hari={selisihHari(hariIni, x.tertua)} /> : <span className="badge ok">bersih</span>}</td>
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
            <Kpi t="Tertua" warna="warn" v={d.tertua ? selisihHari(hariIni, d.tertua) + ' hr' : '-'} s={d.tertua ? tgl(d.tertua) : 'tidak ada unmatch'} />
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
