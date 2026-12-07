import { useMemo, useState } from 'react'
import { CheckCircle2, AlertTriangle, ArrowRight, Download } from 'lucide-react'
import { angka, rupiah, selisihHari, unduhCSV, teksValas } from '../lib.js'
import { statusGL, tambahUang } from '../match.js'
import { tip } from '../tip.jsx'
import { W } from '../components/konstanta.js'
import { Kpi } from '../components/Kpi.jsx'
import { Umur } from '../components/Badge.jsx'

// STATUS GL / GNC
// Aturan: GL dianggap TIDAK MATCH jika salah satu MK di dalamnya Tidak Match.
// =====================================================================
export function StatusGL({ items, hariIni, buka }) {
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
          <Kpi t="GL Tidak Match" warna="err" v={angka(tidak.length)} s="minimal 1 MK tidak match" onClick={() => setLihat('tidak')} tp={{ judul: 'GL Tidak Match terbanyak', sub: 'Urut nominal unmatched IDR', baris: [...tidak].sort((a, b) => (b.nominalUnmatched.IDR || 0) - (a.nominalUnmatched.IDR || 0)).slice(0, 6).map((g) => ({ w: W.err, l: `${g.gl} · ${g.mkTidak} MK`, v: rupiah(g.nominalUnmatched, true) })) }} />
          <Kpi t="GL Match" warna="ok" v={angka(adaGL.length - tidak.length)} s="semua MK match" onClick={() => setLihat('match')} />
          <Kpi t="MK tidak match" warna="warn" v={angka(tidak.reduce((a, g) => a + g.mkTidak, 0))} s="di GL yang tidak match" />
          <Kpi t="Nominal unmatched" warna="orange" v={rupiah(tidak.reduce((a, g) => { for (const [c, n] of Object.entries(g.nominalUnmatched)) tambahUang(a, c, n); return a }, {}), true)} s="di GL yang tidak match" />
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
            <button className="btn sm" disabled={!rows.length} onClick={() => unduhCSV('status_gl_mk.csv', [['GL/GNC', (x) => x.g.gl || '-'], ['Status GL', (x) => x.g.status], ['Server', (x) => x.m.server], ['MK', (x) => x.m.mk], ['Status MK', (x) => x.m.status], ['Item', (x) => x.m.total], ['Unmatched', (x) => x.m.unmatched], ['Nominal unmatched IDR', (x) => x.m.nominalUnmatched.IDR || 0], ['Nominal unmatched valas', (x) => teksValas(x.m.nominalUnmatched)], ['Unmatch tertua', (x) => x.m.tertua]], rows.flatMap((g) => g.mk.map((m) => ({ g, m }))))}><Download size={14} /> Excel</button>
          </div>
        </div>
        {rows.length ? <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>GL / GNC</th><th>Status</th><th>Server</th><th className="r">MK</th><th className="r">MK tidak match</th><th className="r">Unmatched</th><th className="r">Nominal unmatched</th><th>Unmatch tertua</th></tr></thead>
          <tbody>{rows.slice(0, 300).map((g) => (
            <GLBaris key={g.id} g={g} hariIni={hariIni} terbuka={buka1 === g.id} onKlik={() => setBuka1(buka1 === g.id ? null : g.id)} buka={buka} />
          ))}</tbody>
        </table></div> : <div className="empty">Tidak ada GL di filter ini.</div>}
        {rows.length > 300 && <div className="pager">Menampilkan 300 dari {angka(rows.length)}. Unduh Excel untuk daftar lengkap.</div>}
      </div>
    </>
  )
}
function GLBaris({ g, hariIni, terbuka, onKlik, buka }) {
  return (
    <>
      <tr className="click" onClick={onKlik} {...tip({ judul: g.gl ? 'GL/GNC ' + g.gl : 'Tanpa nomor GL/GNC', sub: `${g.status} · ${g.mkTidak} dari ${g.mk.length} MK tidak match`, baris: [...g.mk].sort((a, b) => b.unmatched - a.unmatched).slice(0, 8).map((m) => ({ w: m.status === 'Match' ? W.ok : W.err, l: m.mk, v: m.unmatched ? angka(m.unmatched) + ' unmatched' : 'Match' })), catatan: g.mk.length > 8 ? `dan ${g.mk.length - 8} MK lain. Klik untuk melihat semua.` : 'Klik untuk melihat MK.' })}>
        <td><b className="mono">{g.gl || 'Tanpa nomor GL/GNC'}</b><div className="muted" style={{ fontSize: 12 }}>{terbuka ? '▾ sembunyikan MK' : '▸ lihat ' + g.mk.length + ' MK'}</div></td>
        <td>{g.status === 'Match' ? <span className="badge ok"><CheckCircle2 size={12} />Match</span> : <span className="badge err"><AlertTriangle size={12} />Tidak Match</span>}</td>
        <td>{g.server.join(', ')}</td><td className="r num">{angka(g.mk.length)}</td>
        <td className="r num" style={{ color: g.mkTidak ? 'var(--err)' : undefined, fontWeight: g.mkTidak ? 800 : undefined }}>{angka(g.mkTidak)}</td>
        <td className="r num">{angka(g.unmatched)}</td><td className="r num">{rupiah(g.nominalUnmatched)}</td>
        <td>{g.tertua ? <Umur hari={selisihHari(hariIni, g.tertua)} /> : '-'}</td>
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
