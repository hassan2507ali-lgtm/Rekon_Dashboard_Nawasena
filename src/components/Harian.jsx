// Dua kartu harian di Overview: tren harian tidak match dan data baru hari ini.
import { useMemo } from 'react'
import { angka, itemRekon, kelompok, tgl } from '../lib.js'
import { mkDari, uangDari, uraiMK } from '../match.js'
import { tip } from '../tip.jsx'
import { SRV_HEX } from './konstanta.js'

const SERI = [['open', 'Selisih open', 'var(--orange)'], ['closed', 'Selisih closed', 'var(--accent)'], ['mati', 'MK tidak jalan', 'var(--gold)']]
const HARI = 14

/** Jumlah MK per tanggal yang punya selisih open, selisih closed, atau rekonnya tidak jalan (status modul saat ini). */
function hitungTren(trx, modul) {
  const cache = new Map()
  const kunci = (server, mk) => { if (!cache.has(mk)) cache.set(mk, uraiMK(mk).kunci); return server + '|' + cache.get(mk) }
  const mati = new Set(modul.filter((m) => /tidak jalan/i.test(m.statusRekon)).map((m) => kunci(m.server, mkDari({ unit_kerja: m.nama === '-' ? '' : m.nama, modul: m.modul }))))
  return [...kelompok(trx, 'tanggal')].sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(-HARI).map(([d, a]) => {
    const net = { open: new Map(), closed: new Map() }, tidakJalan = new Set()
    for (const t of a) {
      const k = kunci(t.server, mkDari(t))
      if (mati.has(k)) tidakJalan.add(k)
      if (t.status === 'Matched') continue // pasangan match nominalnya sama, jadi tidak ada selisih
      const m = t.status_trx === 'CLOSED' ? net.closed : net.open, id = k + '~' + uangDari(t)
      m.set(id, (m.get(id) || 0) + (t.sisi === 'INTERNAL' ? 1 : -1) * Math.round(t.nominal * 100))
    }
    const berselisih = (m) => new Set([...m].filter(([, n]) => n).map(([id]) => id.slice(0, id.lastIndexOf('~')))).size
    return { d, open: berselisih(net.open), closed: berselisih(net.closed), mati: tidakJalan.size }
  })
}

export function TrenHarian({ trx, modul }) {
  const data = useMemo(() => hitungTren(trx, modul), [trx, modul])
  const maks = Math.max(4, Math.ceil(Math.max(0, ...data.flatMap((h) => SERI.map(([k]) => h[k]))) * 1.15))
  const x = (i) => ((i + 0.5) / data.length) * 100, y = (v) => 100 - (v / maks) * 100
  return (
    <div className="card hr-card">
      <div className="card-h">
        <div><h2>Tren harian tidak match</h2><div className="sub">Jumlah MK per tanggal transaksi, {HARI} hari data terakhir.</div></div>
        <div className="lg">{SERI.map(([k, l, w]) => <span key={k}><i style={{ background: w }} />{l}</span>)}</div>
      </div>
      {data.length ? <div className="hr-isi">
        <div className="hr-plot">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {[0, 25, 50, 75, 100].map((n) => <line key={n} x1="0" x2="100" y1={n} y2={n} stroke="var(--grid)" vectorEffect="non-scaling-stroke" />)}
            {SERI.map(([k, , w]) => <polyline key={k} points={data.map((h, i) => `${x(i)},${y(h[k])}`).join(' ')} fill="none" stroke={w} strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />)}
          </svg>
          {data.map((h) => (
            <div key={h.d} className="hr-k" {...tip({ judul: tgl(h.d), baris: SERI.map(([k, l, w]) => ({ w, l, v: angka(h[k]) + ' MK' })), catatan: 'MK tidak jalan memakai status modul saat ini.' })}>
              {SERI.map(([k, , w]) => <i key={k} style={{ top: y(h[k]) + '%', background: w }}><b>{angka(h[k])}</b></i>)}
            </div>
          ))}
        </div>
        <div className="hr-x">{data.map((h) => <span key={h.d}>{tgl(h.d, false)}</span>)}</div>
      </div> : <div className="empty">Tidak ada data di periode ini.</div>}
    </div>
  )
}

export function DataHariIni({ db, posisi, hariIni, servers, server }) {
  const fitur = useMemo(() => [...kelompok(itemRekon(db.trx).filter((t) => t.tanggal === posisi && (server === 'Semua' || t.server === server)), (t) => t.kategori_fitur || 'Tidak diketahui')]
    .map(([k, a]) => ({ k, n: a.length, un: a.filter((t) => t.status === 'Unmatched').length, srv: servers.map((s) => a.filter((t) => t.server === s).length) }))
    .sort((a, b) => b.n - a.n), [db, posisi, server, servers])
  const total = fitur.reduce((a, f) => a + f.n, 0), maks = Math.max(1, ...fitur.map((f) => f.n))
  const ini = posisi === hariIni
  return (
    <div className="card hr-card">
      <div className="card-h">
        <div><h2>Data baru hari ini</h2><div className="sub">{!posisi ? 'Belum ada data.' : ini ? `${angka(total)} item rekon masuk hari ini, per kategori fitur.` : `Belum ada data hari ini. Yang tampil data terakhir: ${angka(total)} item.`}</div></div>
        {posisi && <span className={'badge ' + (ini ? 'ok' : 'warn')}>{tgl(posisi)}</span>}
      </div>
      {fitur.length ? <>
        {fitur.slice(0, 10).map((f) => (
          <div className="hr-bar" key={f.k} {...tip({ judul: f.k, sub: `${angka(f.n)} item, ${angka(f.un)} unmatched`, baris: servers.map((s, i) => f.srv[i] ? { w: SRV_HEX[i % 4], l: s, v: angka(f.srv[i]) } : null) })}>
            <span>{f.k}</span>
            <div><div className="mix" style={{ width: (f.n / maks) * 100 + '%' }}>{f.srv.map((n, i) => n ? <i key={i} style={{ flex: n, background: SRV_HEX[i % 4] }} /> : null)}</div></div>
            <b>{angka(f.n)}</b>
          </div>
        ))}
        <div className="lg" style={{ marginTop: 'auto', paddingTop: 10 }}>{servers.map((s, i) => <span key={s}><i style={{ background: SRV_HEX[i % 4] }} />{s}</span>)}{fitur.length > 10 && <span className="muted">10 terbesar dari {fitur.length} kategori</span>}</div>
      </> : <div className="empty">Tidak ada transaksi untuk server ini.</div>}
    </div>
  )
}
