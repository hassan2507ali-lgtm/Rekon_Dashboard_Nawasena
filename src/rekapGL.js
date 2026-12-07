// Rekap transaksi per GL: satu baris = satu MK di satu server, mata uang, branch, dan intact.
// MK yang hanya beda cara tulis digabung; nama yang ditampilkan mengikuti sisi internal.
import { mkDari, uraiMK } from './match.js'

// Dari NILAI selisih (internal - eksternal), bukan dari ada tidaknya transaksi.
const kondisi = (tutup, buka) => (tutup && buka ? 'Selisih open dan closed' : buka ? 'Selisih open' : tutup ? 'Selisih closed' : 'Tidak ada selisih')
const sen = (n) => Math.round(n * 100)

export function rekapGL(trx, modul) {
  const cache = new Map()
  const urai = (mk) => { if (!cache.has(mk)) cache.set(mk, uraiMK(mk)); return cache.get(mk) }
  const status = new Map(modul.map((m) => [m.server + '|' + urai(mkDari({ unit_kerja: m.nama === '-' ? '' : m.nama, modul: m.modul })).kunci, m]))
  const g = new Map()
  for (const t of trx) {
    const mk = mkDari(t), u = urai(mk)
    const cur = t.cur || u.uang[0] || null, branch = t.branch || u.cabang[0] || null
    const intact = t.intact && String(t.intact) !== '0' ? String(t.intact) : null
    const id = [t.server, u.kunci, cur, branch, intact].join('|')
    let r = g.get(id)
    if (!r) {
      const m = status.get(t.server + '|' + u.kunci)
      r = {
        id, mk, server: t.server, cur, branch, intact, no_gl: t.no_gl || u.gl[0] || null, gl_name: t.gl_name || null, sic: t.sic || null, kategori_fitur: t.kategori_fitur || null,
        status_rekon: m?.statusRekon || null, status_aktivitas: m ? `${m.aktif ? 'Active' : 'Inactive'} - ${/masih/i.test(m.statusTransaksi) ? 'ada transaksi' : 'tidak ada transaksi'}` : null,
        trx_closed: 0, trx_open: 0, selisih_closed: 0, selisih_open: 0,
      }
      g.set(id, r)
    }
    if (t.sisi === 'INTERNAL') r.mk = mk
    const st = (t.status_trx || (t.status === 'Matched' ? 'CLOSED' : 'OPEN')) === 'CLOSED' ? 'closed' : 'open'
    r['trx_' + st]++
    r['selisih_' + st] += (t.sisi === 'INTERNAL' ? 1 : -1) * sen(t.nominal)
  }
  return [...g.values()].map((r) => ({ ...r, selisih_closed: r.selisih_closed / 100, selisih_open: r.selisih_open / 100, kondisi_rekon: kondisi(r.selisih_closed, r.selisih_open) }))
}
