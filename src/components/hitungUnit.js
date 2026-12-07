import { ringkas, kelompok } from '../lib.js'
import { mkDari } from '../match.js'

export function hitungUnit(items) {
  return [...kelompok(items, (t) => t.unit_kerja || '(tanpa unit)')].map(([u, a]) => {
    const r = ringkas(a), un = a.filter((t) => t.status === 'Unmatched')
    return { u, ...r, items: a, server: [...new Set(a.map((t) => t.server))].sort(), modul: new Set(a.map((t) => t.server + '|' + mkDari(t))).size, tertua: un.reduce((m, t) => (!m || t.tanggal < m ? t.tanggal : m), null) }
  })
}
