import { Fragment, useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Download } from 'lucide-react'
import { itemRekon, angka, persen, rupiah, tgl, selisihHari, unduhCSV, urutUang } from '../lib.js'
import { mkDari, normalNama, uraiMK, uangDari } from '../match.js'
import { KAT, katDari } from '../components/konstanta.js'
import { TabelGL } from '../components/TabelGL.jsx'
import { TombolLipat } from '../components/TombolLipat.jsx'
import { rekapGL } from '../rekapGL.js'

const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const dua = (n) => String(n).padStart(2, '0')
const hariTerakhir = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate() 

/** Rentang periode terpilih dan pembandingnya. Periode yang masih berjalan dipotong di posisi
 *  data, dan pembandingnya dipotong di hari yang sama supaya perbandingannya setara. */
function hitungPeriode(tahun, bulan, banding, posisi) {
  const buat = (y, m, potong) => {
    const akhirBulan = m || 12
    const bulanAkhir = potong ? potong.m || akhirBulan : akhirBulan
    const hari = Math.min(potong ? potong.d : 31, hariTerakhir(y, bulanAkhir))
    return { dari: `${y}-${dua(m || 1)}-01`, sampai: `${y}-${dua(bulanAkhir)}-${dua(hari)}`, label: m ? `${NAMA_BULAN[m - 1]} ${y}` : String(y) }
  }
  const penuh = buat(tahun, bulan)
  const berjalan = posisi < penuh.sampai
  const kini = berjalan ? { ...penuh, sampai: posisi } : penuh
  const potong = berjalan ? { m: bulan ? 0 : +posisi.slice(5, 7), d: +posisi.slice(8, 10) } : null
  const [y, m] = !bulan || banding === 'tahun' ? [tahun - 1, bulan] : bulan === 1 ? [tahun - 1, 12] : [tahun, bulan - 1]
  return { kini, lalu: buat(y, m, potong), berjalan }
}
// Baris tabel. tipe: n = jumlah, rp = nominal, unik = jumlah unik (tidak dirata-rata), pct = rasio.
// arah: 1 = naik itu baik, -1 = naik itu buruk, 0 = netral (menentukan warna Δ).
const jumlah = (a) => a.reduce((x, t) => x + t.nominal, 0)
const cocok = (t) => t.status === 'Matched'
const belum = (t) => t.status === 'Unmatched'
const unik = (a, f) => new Set(a.filter((t) => t.sisi === 'INTERNAL').map(f)).size
// Baris nominal per mata uang. Mata uang utama (IDR, atau yang dipilih) lengkap, sisanya ringkas.
function barisNominal(mataUang) {
  return mataUang.flatMap((c, i) => {
    const n = (a) => jumlah(a.filter((t) => uangDari(t) === c)), nu = (a) => n(a.filter(belum))
    return [
      { l: `Nominal (${c === 'IDR' ? 'Rp' : c})`, kls: 'utama', tipe: 'rp', arah: 0, f: n },
      ...(i ? [] : [{ l: `a. Nominal matched ${c}`, kls: 'anak', tipe: 'rp', arah: 1, f: (a) => n(a.filter(cocok)) }]),
      { l: `${i ? 'a' : 'b'}. Nominal unmatched ${c}`, kls: 'anak', tipe: 'rp', arah: -1, f: nu },
      ...(i ? [] : [{ l: `Nominal unmatched to total ${c}`, kls: 'rasio', tipe: 'pct', arah: -1, f: (a) => { const x = n(a); return x ? (nu(a) / x) * 100 : null } }]),
    ]
  })
}
function daftarBaris(kategori, mataUang) {
  return [
    { l: 'Item rekon', kls: 'utama top', tipe: 'n', arah: 0, f: (a) => a.length },
    { l: 'Matched', kls: 'utama', tipe: 'n', arah: 1, f: (a) => a.filter(cocok).length },
    { l: 'a. Sistem IRS', kls: 'anak', tipe: 'n', arah: 1, f: (a) => a.filter((t) => cocok(t) && t.metode_match !== 'MK').length },
    { l: 'b. Match MK (dashboard)', kls: 'anak', tipe: 'n', arah: 1, f: (a) => a.filter((t) => cocok(t) && t.metode_match === 'MK').length },
    { l: 'Matching rate', kls: 'rasio', tipe: 'pct', arah: 1, f: (a) => (a.length ? (a.filter(cocok).length / a.length) * 100 : null) },
    { l: 'Unmatched', kls: 'utama', tipe: 'n', arah: -1, f: (a) => a.filter(belum).length },
    ...Object.keys(KAT).map((k, i) => ({ l: `${'abcd'[i]}. ${KAT[k][0].replace(/ \(.*\)/, '')}`, kls: 'anak', tipe: 'n', arah: -1, f: (a) => a.filter((t) => belum(t) && katDari(kategori, t) === k).length })),
    { l: 'Unmatched rate', kls: 'rasio', tipe: 'pct', arah: -1, f: (a) => (a.length ? (a.filter(belum).length / a.length) * 100 : null) },
    ...barisNominal(mataUang),
    { l: 'Bisnis unit bertransaksi', kls: 'anak pisah', tipe: 'unik', arah: 0, f: (a) => unik(a, (t) => t.unit_kerja) },
    { l: 'Modul bertransaksi', kls: 'anak', tipe: 'unik', arah: 0, f: (a) => unik(a, mkDari) },
  ]
}
/** Tandai baris anak dengan induknya, supaya bisa diciutkan. Baris rasio selalu tampil. */
function denganInduk(baris) {
  let induk = null
  return baris.map((b) => {
    if (b.kls.includes('utama')) induk = b.l
    else if (b.kls.includes('pisah')) induk = null
    return { ...b, induk: b.kls.includes('anak') ? induk : null }
  })
}
const tulis = (v, tipe, rata) => {
  if (v === null) return '-'
  if (tipe === 'pct') return persen(v, 2)
  if (tipe === 'rp') return rupiah(v, true).replace('Rp ', '')
  return rata && tipe === 'n' ? v.toLocaleString('id-ID', { maximumFractionDigits: 1 }) : angka(v)
}

function Delta({ b, kini, lalu }) {
  if (kini === null || lalu === null || (b.tipe !== 'pct' && !lalu)) return <span className="muted">-</span>
  const d = b.tipe === 'pct' ? (kini - lalu) * 100 : ((kini - lalu) / Math.abs(lalu)) * 100
  const bulat = Math.round(d * 10) / 10
  const teks = (bulat > 0 ? '+' : '') + (b.tipe === 'pct' ? bulat.toLocaleString('id-ID', { minimumFractionDigits: 1 }) + ' bps' : persen(bulat))
  const nada = !bulat || !b.arah ? 'mut' : bulat * b.arah > 0 ? 'ok' : 'err'
  return <span className={'badge num ' + nada}>{teks}</span>
}

function Pilih({ label, value, onChange, opsi, disabled }) {
  return (
    <label className="dd-f"><span>{label}</span>
      <select value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>{opsi.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
    </label>
  )
}
export function DetailData({ db, posisi, servers, kategori }) {
  // Tahun/bulan null = belum dipilih, ikut posisi data terbaru.
  const [f, setF] = useState({ unit: '', uang: '', tipe: 'total', banding: 'bulan', tahun: null, bulan: null })
  const set = (x) => setF((s) => ({ ...s, ...x }))
  const tahun = f.tahun ?? +posisi.slice(0, 4)
  const bulan = f.bulan ?? +posisi.slice(5, 7) // 0 = semua bulan
  const rata = f.tipe === 'rata'
  const [buka, setBuka] = useState(true) // kartu tabel dibuka atau diciutkan
  const [tutup, setTutup] = useState(() => new Set()) // baris induk yang diciutkan

  const items = useMemo(() => itemRekon(db.trx).map((t) => ({ ...t, _unit: normalNama(t.unit_kerja), _uang: t.cur ? [t.cur] : uraiMK(mkDari(t)).uang })), [db])
  const opsi = useMemo(() => {
    const unit = new Map(), uang = new Set(), bln = new Set()
    for (const t of items) {
      if (t.sisi === 'INTERNAL' && t.unit_kerja && !unit.has(t._unit)) unit.set(t._unit, t.unit_kerja)
      for (const u of t._uang) uang.add(u)
      bln.add(t.tanggal.slice(0, 7))
    }
    return { unit: [...unit].sort((a, b) => a[1].localeCompare(b[1])), uang: [...uang].sort(), bln: [...bln].sort() }
  }, [items])
  const glSemua = useMemo(() => rekapGL(db.trx, db.modul), [db])
  const gl = useMemo(() => (f.unit || f.uang
    ? rekapGL(db.trx.filter((t) => !f.unit || normalNama(t.unit_kerja) === f.unit), db.modul).filter((g) => !f.uang || (f.uang === '-' ? !g.cur : g.cur === f.uang))
    : glSemua), [db, glSemua, f.unit, f.uang])
  const hasil = useMemo(() => {
    if (!posisi) return null
    const p = hitungPeriode(tahun, bulan, f.banding, posisi)
    const dasar = items.filter((t) => (!f.unit || t._unit === f.unit) && (!f.uang || (f.uang === '-' ? !t._uang.length : t._uang.includes(f.uang))))
    const hitung = ({ dari, sampai }) => {
      const a = dasar.filter((t) => t.tanggal >= dari && t.tanggal <= sampai)
      const hari = selisihHari(sampai, dari) + 1
      return { n: a.length, hari, kolom: [...servers.map((s) => a.filter((t) => t.server === s)), a] }
    }
    const kini = hitung(p.kini), lalu = hitung(p.lalu)
    const nilai = (b, x) => x.kolom.map((a) => {
      if (!x.n) return null // tidak ada data sama sekali di periode ini: tampil "-", bukan 0
      const v = b.f(a)
      return rata && (b.tipe === 'n' || b.tipe === 'rp') ? v / x.hari : v
    })
    const hariAda = new Set(items.filter((t) => t.tanggal >= p.kini.dari && t.tanggal <= p.kini.sampai).map((t) => t.tanggal)).size
    const mataUang = urutUang(new Set([...kini.kolom.at(-1), ...lalu.kolom.at(-1)].map(uangDari)))
    return { p, kini, lalu, hariAda, baris: denganInduk(daftarBaris(kategori, mataUang)).map((b) => ({ ...b, kini: nilai(b, kini), lalu: nilai(b, lalu) })) }
  }, [items, posisi, tahun, bulan, f, servers, kategori, rata])

  if (!hasil) return <><div className="card empty">Belum ada data transaksi.</div><TabelGL rows={gl} /></>
  const { p, kini, lalu, hariAda, baris } = hasil
  const kol = [...servers, 'Total'], T = kol.length - 1
  const gagal = db.sumber.filter((s) => !s.ok).length
  const kosong = kini.hari - hariAda
  const semuaInduk = [...new Set(baris.map((b) => b.induk).filter(Boolean))]
  const adaTerbuka = semuaInduk.some((l) => !tutup.has(l))
  const lipat = (l) => { const n = new Set(tutup); if (!n.delete(l)) n.add(l); setTutup(n) }
  const tahunAda = [...new Set(opsi.bln.map((b) => b.slice(0, 4)))].reverse()
  const bulanAda = opsi.bln.filter((b) => b.startsWith(tahun + '-')).map((b) => +b.slice(5))
  const rentang = (x) => `${tgl(x.dari)} s.d. ${tgl(x.sampai)}`
  const sel = (b, v) => (
    v.map((x, k) => <td key={k} className={'r num' + (k === 0 ? ' batas' : '')}>{tulis(x, b.tipe, rata)}</td>)
  )
  const unduh = () => unduhCSV('detail_data_rekon.csv', [
    ['Segmen', (b) => b.l],
    ...kol.map((s, k) => [`${s} (${p.kini.label})`, (b) => b.kini[k] ?? '']),
    ...kol.map((s, k) => [`${s} (${p.lalu.label})`, (b) => b.lalu[k] ?? '']),
  ], baris)
  // Daftar transaksi yang lolos semua pilihan di atas (periode, bisnis unit, mata uang)
  const trxPilihan = kini.kolom[T]
  const unduhTrx = () => unduhCSV(`rekon_item_${p.kini.dari}_sd_${p.kini.sampai}.csv`, [
    ['ID', (r) => r.id], ['Tanggal', (r) => r.tanggal], ['Server', (r) => r.server], ['Sisi', (r) => r.sisi], ['Modul', (r) => r.modul],
    ['Unit kerja', (r) => r.unit_kerja], ['CUR', (r) => uangDari(r)], ['Branch', (r) => r.branch], ['Intact', (r) => r.intact], ['Nominal', (r) => r.nominal], ['Referensi', (r) => r.referensi], ['Status', (r) => r.status],
    ['Kategori unmatch', (r) => (belum(r) ? KAT[katDari(kategori, r)][0] : '')], ['Alasan', (r) => r.alasan], ['Metode match', (r) => r.metode_match], ['Di-match oleh', (r) => r.matched_by],
  ], trxPilihan)
  return (
    <>
      <div className="g2 dd-atas">
        <div className="card">
          <div className="sec-t">Pilihan</div>
          <div className="dd-grid">
            <Pilih label="Bisnis unit" value={f.unit} onChange={(v) => set({ unit: v })} opsi={[['', 'Semua'], ...opsi.unit]} />
            <Pilih label="Mata uang" value={f.uang} onChange={(v) => set({ uang: v })} opsi={[['', 'Semua'], ...opsi.uang.map((u) => [u, u]), ['-', 'Tanpa kode mata uang']]} />
            <Pilih label="Tipe" value={f.tipe} onChange={(v) => set({ tipe: v })} opsi={[['total', 'Kumulatif'], ['rata', 'Rata-rata per hari']]} />
            <Pilih label="Pembanding" value={bulan ? f.banding : 'tahun'} disabled={!bulan} onChange={(v) => set({ banding: v })} opsi={[['bulan', 'Bulan sebelumnya'], ['tahun', bulan ? 'Bulan sama tahun lalu' : 'Tahun sebelumnya']]} />
            <Pilih label="Tahun" value={tahun} onChange={(v) => set({ tahun: +v, bulan: 0 })} opsi={tahunAda.map((y) => [y, y])} />
            <Pilih label="Bulan" value={bulan} onChange={(v) => set({ tahun, bulan: +v })} opsi={[[0, 'Semua'], ...bulanAda.map((m) => [m, NAMA_BULAN[m - 1]])]} />
          </div>
        </div>
        <div className="card">
          <div className="sec-t">Informasi periode</div>
          <dl className="dd-info">
            <div><dt>Periode</dt><dd>{p.kini.label}{p.berjalan && ' (berjalan)'}</dd></div>
            <div><dt>Rentang</dt><dd>{rentang(p.kini)}</dd></div>
            <div><dt>Pembanding</dt><dd>{rentang(p.lalu)}</dd></div>
            <div><dt>Hari data</dt><dd>{angka(hariAda)} dari {angka(kini.hari)} hari</dd></div>
            <div><dt>Status</dt><dd>{gagal ? <span className="badge err">{gagal} server gagal dimuat</span> : kosong ? <span className="badge warn">{angka(kosong)} hari tanpa data</span> : <span className="badge ok">OK</span>}</dd></div>
          </dl>
        </div>
      </div>
      <div className="card">
        <div className="card-h">
          <div><h2>Detail data</h2><div className="sub">Rekon per server, {p.kini.label} dibanding {p.lalu.label}. Δ dihitung dari kolom Total.{!lalu.n && ' Belum ada data di periode pembanding.'}</div></div>
          <div className="row">
            <button className="btn" onClick={unduh}><Download size={16} /> Unduh tabel ini</button>
            <button className="btn pri" onClick={unduhTrx} disabled={!trxPilihan.length}><Download size={16} /> Unduh Excel ({angka(trxPilihan.length)} transaksi)</button>
            <TombolLipat buka={buka} onKlik={() => setBuka(!buka)} nama="Detail data" />
          </div>
        </div>
        {buka && <><div className="tbl-wrap"><table className="tbl dd-tbl">
          <thead>
            <tr><th rowSpan={2}>Segmen<button className="dd-semua" onClick={() => setTutup(new Set(adaTerbuka ? semuaInduk : []))}>{adaTerbuka ? 'Ciutkan semua' : 'Buka semua'}</button></th><th colSpan={kol.length} className="batas tengah">{p.kini.label}</th><th colSpan={kol.length + 1} className="batas tengah">vs {p.lalu.label}</th></tr>
            <tr>{[0, 1].map((g) => kol.map((s, k) => <th key={g + s} className={'r' + (k === 0 ? ' batas' : '')}>{s}</th>))}<th className="r">Δ</th></tr>
          </thead>
          <tbody>{baris.filter((b) => !tutup.has(b.induk)).map((b) => (
            <Fragment key={b.l}>
              {b.kls.includes('pisah') && <tr className="dd-sela"><td colSpan={kol.length * 2 + 2} /></tr>}
              <tr className={'dd-' + b.kls.split(' ').join(' dd-')}>
                <td>{semuaInduk.includes(b.l) ? <button className="dd-lipat" aria-expanded={!tutup.has(b.l)} onClick={() => lipat(b.l)}>{tutup.has(b.l) ? <ChevronRight size={14} /> : <ChevronDown size={14} />}{b.l}</button> : b.l}</td>{sel(b, b.kini)}{sel(b, b.lalu)}<td className="r"><Delta b={b} kini={b.kini[T]} lalu={b.lalu[T]} /></td>
              </tr>
            </Fragment>
          ))}</tbody>
        </table></div>
        <p className="muted" style={{ fontSize: 12, margin: '10px 0 0' }}>Nominal ditampilkan per mata uang, tidak dikonversi. T = triliun, M = miliar, jt = juta. Δ rasio dalam basis poin (100 bps = 1%). Hijau = membaik, merah = memburuk.{p.berjalan && ' Periode masih berjalan, jadi pembanding dipotong di hari yang sama.'}</p></>}
      </div>
      <TabelGL rows={gl} />
    </>
  )
}
