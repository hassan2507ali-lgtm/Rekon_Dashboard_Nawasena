import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { ringkas, kelompok, angka } from '../lib.js'
import { SRV_HEX } from '../components/konstanta.js'
import { Kpi } from '../components/Kpi.jsx'
import { Pager } from '../components/Pager.jsx'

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
