import { angka, persen, rupiah, tgl, selisihHari } from '../lib.js'
import { tip } from '../tip.jsx'
import { W } from './konstanta.js'

const tipUnit = (x, hariIni) => tip({ judul: x.u, sub: `${x.server.join(', ')} · ${x.modul} GL`, baris: [{ w: W.acc, l: 'Frekuensi', v: angka(x.total) }, { w: W.ok, l: 'Matched', v: angka(x.matched) }, { w: W.err, l: 'Unmatched', v: angka(x.unmatched) }, { l: 'Nominal unmatched', v: rupiah(x.nominalUnmatched, true) }, { l: 'Matching rate', v: persen(x.rate, 2) }, { l: 'Unmatch tertua', v: x.tertua ? `${tgl(x.tertua, false)} (${selisihHari(hariIni, x.tertua)} hari)` : '-' }], catatan: 'Klik untuk rincian per GL.' })
// Top 10 unit kerja (dipakai di Ringkasan dan Unit Kerja)
export function TopUnit({ units, jenis, hariIni, onPilih, jumlahUnit }) {
  const top = jenis === 'frek' ? [...units].sort((a, b) => b.total - a.total).slice(0, 10) : [...units].filter((x) => x.unmatched > 0).sort((a, b) => b.unmatched - a.unmatched || (b.nominalUnmatched.IDR || 0) - (a.nominalUnmatched.IDR || 0)).slice(0, 10)
  const maks = (jenis === 'frek' ? top[0]?.total : top[0]?.unmatched) || 1
  return (
    <div className="card">
      {jenis === 'frek'
        ? <div className="card-h"><div><h2>Top 10 · frekuensi terbanyak</h2><div className="sub">Jumlah item rekon per unit kerja, sesuai filter periode & server.</div></div><span className="badge acc">{jumlahUnit ?? units.length} unit</span></div>
        : <div className="card-h"><div><h2>Top 10 · unmatched terbanyak</h2><div className="sub">Unit dengan baris unmatched paling banyak.</div></div><span className="badge or">{units.filter((x) => x.unmatched).length} unit punya unmatch</span></div>}
      {top.length ? <div className={'rank' + (jenis === 'frek' ? '' : ' or')}>{top.map((x, k) => (
        <button key={x.u} className="rank-i" onClick={() => onPilih(x.u)} {...tipUnit(x, hariIni)}><span className="no">{k + 1}</span>
          {jenis === 'frek'
            ? <><div style={{ minWidth: 0 }}><div className="nm">{x.u}</div><div className="meta">{x.server.join(', ')} · {x.modul} GL · {persen(x.rate, 2)} match</div><div className="track"><i style={{ width: (x.total / maks) * 100 + '%' }} /></div></div>
              <div className="val">{angka(x.total)}<small>{angka(x.unmatched)} unmatched</small></div></>
            : <><div style={{ minWidth: 0 }}><div className="nm">{x.u}</div><div className="meta">{rupiah(x.nominalUnmatched, true)} · tertua {tgl(x.tertua, false)} ({selisihHari(hariIni, x.tertua)} hari)</div><div className="track"><i style={{ width: (x.unmatched / maks) * 100 + '%' }} /></div></div>
              <div className="val">{angka(x.unmatched)}<small>dari {angka(x.total)}</small></div></>}
        </button>
      ))}</div> : <div className="empty"><b>Tidak ada unmatch</b>Semua unit 100% match di filter ini.</div>}
    </div>
  )
}
