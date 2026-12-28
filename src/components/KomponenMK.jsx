import { useMemo } from 'react'
import { ArrowRight } from 'lucide-react'
import { uraiMK } from '../match.js'
import { selisihHari, tgl } from '../lib.js'
import { tip } from '../tip.jsx'
import { W } from './konstanta.js'

// Sorot huruf yang berbeda antara dua nama modul (LCS per karakter).
function diff(a, b) {
  const n = a.length, m = b.length
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
  const ka = [], kb = []
  let i = 0, j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) { ka.push([a[i], 0]); kb.push([b[j], 0]); i++; j++ }
    else if (L[i + 1][j] >= L[i][j + 1]) ka.push([a[i++], 1])
    else kb.push([b[j++], 1])
  }
  while (i < n) ka.push([a[i++], 1])
  while (j < m) kb.push([b[j++], 1])
  const gabung = (arr, cls) => {
    const out = []
    for (const [c, d] of arr) { const l = out[out.length - 1]; if (l && l.d === d) l.s += c; else out.push({ s: c, d }) }
    return out.map((x, k) => x.d ? <mark key={k} className={cls}>{x.s === ' ' ? '␣' : x.s}</mark> : <span key={k}>{x.s}</span>)
  }
  return [gabung(ka, 'diff-del'), gabung(kb, 'diff-add')]
}
export function NamaBanding({ a, b }) {
  const [da, dbb] = useMemo(() => diff(a, b), [a, b])
  return (
    <div className="nm">
      <span className="s">Internal</span><span className="v mono">{da}</span>
      <span className="s">Eksternal</span><span className="v mono">{dbb}</span>
    </div>
  )
}
/** Tanggal pasangan. Kalau beda tanggal, tampilkan tanggal dan status OPEN/CLOSED kedua sisi. */
export function TanggalPasangan({ x }) {
  const { internal: i, eksternal: e } = x
  if (i.tanggal === e.tanggal) return <b>{tgl(i.tanggal)}</b>
  return (
    <div className="tgl-p">
      {[['Internal', i], ['Eksternal', e]].map(([l, r]) => (
        <div key={l}><span className="muted">{l}</span><b>{tgl(r.tanggal)}</b><span className={'badge ' + (r.status_trx === 'OPEN' ? 'warn' : 'mut')}>{r.status_trx || 'Tanpa status'}</span></div>
      ))}
      <span className="muted">beda {Math.abs(selisihHari(i.tanggal, e.tanggal))} hari</span>
    </div>
  )
}
export function Skor({ x }) {
  return <span className={'score has-tip ' + (x.tingkat === 'Pasti' ? '' : 'sd')} {...tip({ judul: x.tingkat === 'Pasti' ? 'Pasti (100%)' : `Perlu dicek (${(x.skor * 100).toFixed(0)}%)`, sub: x.tingkat === 'Pasti' ? 'Boleh dipilih sekaligus' : 'Cek ke data sumber, centang satu per satu', baris: (x.alasan || []).map((a) => ({ w: W.ok, l: a, v: '' })) })}><span className="m"><i style={{ width: x.skor * 100 + '%' }} /></span>{x.tingkat === 'Pasti' ? '100%' : (x.skor * 100).toFixed(0) + '%'} · {x.tingkat}</span>
}

// Apa yang salah tulis di sisi eksternal dan seharusnya apa (acuan: MK internal).
export function Koreksi({ daftar }) {
  if (!daftar?.length) return null
  return (
    <div className="kor">
      <div className="kor-t">Yang salah di eksternal</div>
      {daftar.map((r) => (
        <div key={r.bagian} className="kor-i">
          <span className="kor-b">{r.bagian}</span>
          <span className="mono kor-s">{r.salah || '(kosong)'}</span>
          <ArrowRight size={12} />
          <span className="mono kor-ok">{r.benar || '(kosong)'}</span>
          <span className="kor-j">{r.jenis}</span>
        </div>
      ))}
    </div>
  )
}

// Komponen MK yang dibaca sistem (grup, produk, GL/GNC, cabang, mata uang, jenis rekon).
export function Komponen({ mk }) {
  const u = useMemo(() => uraiMK(mk), [mk])
  const isi = [['Grup', u.grup && [u.grup]], ['Produk', u.produk], ['GL/GNC', u.gl], ['Cabang', u.cabang], ['Uang', u.uang], ['Jenis', u.jenis], ['Kode', u.kode]].filter(([, v]) => v && v.length)
  if (!isi.length) return null
  return <div className="komp">{isi.map(([k, v]) => <span key={k}><i>{k}</i> {v.join(', ')}</span>)}</div>
}
