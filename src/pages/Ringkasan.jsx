import { useMemo } from 'react'
import { Zap, AlertTriangle, AlertOctagon, Server, Users, Clock } from 'lucide-react'
import { SLA, ringkas, kelompok, angka, persen, rupiah, tgl, selisihHari, jumlahUang } from '../lib.js'
import { tip } from '../tip.jsx'
import { W, SRV_HEX, KAT, katDari, SRV_WARNA } from '../components/konstanta.js'
import { Kpi } from '../components/Kpi.jsx'
import { hitungUnit } from '../components/hitungUnit.js'
import { TrenHarian, DataHariIni } from '../components/Harian.jsx'
import { TopUnit } from '../components/TopUnit.jsx'

export function Ringkasan({ db, trxF, items, servers, filter, usulan, kategori, posisi, hariIni, buka, alerts }) {
  const s = ringkas(items)
  const un = items.filter((t) => t.status === 'Unmatched')
  const srvTampil = filter.server === 'Semua' ? servers : [filter.server]
  const perKat = Object.keys(KAT).map((k) => { const a = un.filter((t) => katDari(kategori, t) === k); return { k, n: a.length, nom: jumlahUang(a) } })
  const harian = useMemo(() => {
    const g = kelompok(items, 'tanggal')
    return [...g.keys()].sort().map((d) => { const r = ringkas(g.get(d)); return { d, ...r } })
  }, [items])
  const maxH = Math.max(1, ...harian.map((h) => h.total))
  const perUnit = [...kelompok(un, (t) => t.unit_kerja || '(tanpa unit)')].map(([u, a]) => ({ u, n: a.length })).sort((a, b) => b.n - a.n)
  const perSrv = srvTampil.map((sv) => ({ sv, r: ringkas(items.filter((t) => t.server === sv)) })).sort((a, b) => b.r.unmatched - a.r.unmatched)
  const tertua = un.reduce((m, t) => (!m || t.tanggal < m.tanggal ? t : m), null)
  const kritis = alerts.filter((a) => a.level === 'kritis')
  const srvUrut = srvTampil.map((sv, k) => ({ sv, w: SRV_HEX[servers.indexOf(sv) % 4] || SRV_HEX[k % 4], r: ringkas(items.filter((t) => t.server === sv)) }))
  const katBaris = (arr) => Object.keys(KAT).map((k) => { const a = arr.filter((t) => katDari(kategori, t) === k); return a.length ? { w: KAT[k][1], l: KAT[k][0], v: `${angka(a.length)} · ${rupiah(jumlahUang(a), true)}` } : null }).filter(Boolean)
  const nPasti = usulan.unik.filter((x) => x.tingkat === 'Pasti').length
  const unitRingkas = useMemo(() => hitungUnit(items), [items])

  return (
    <>
      <div className="kpis">
        <Kpi t="Item rekon" v={angka(s.total)} s="matched + unmatched" tp={{ judul: 'Item rekon per server', sub: `${angka(s.total)} item`, baris: srvUrut.map((x) => ({ w: x.w, l: x.sv, v: angka(x.r.total) })), catatan: 'Satu pasangan Matched dihitung 1, satu baris Unmatched dihitung 1.' }} />
        <Kpi t="Matched" warna="ok" v={angka(s.matched)} s={<>senilai <b>{rupiah(s.nominalMatched, true)}</b></>} tp={{ judul: 'Matched per server', sub: rupiah(s.nominalMatched), baris: srvUrut.map((x) => ({ w: x.w, l: x.sv, v: `${angka(x.r.matched)} · ${rupiah(x.r.nominalMatched, true)}` })) }} />
        <Kpi t="Unmatched" warna="err" v={angka(s.unmatched)} s={<>senilai <b>{rupiah(s.nominalUnmatched, true)}</b></>} onClick={() => buka('data', { status: 'Unmatched' })} tp={{ judul: 'Unmatched per penyebab', sub: rupiah(s.nominalUnmatched), baris: [...katBaris(un), ...srvUrut.map((x) => ({ w: x.w, l: x.sv, v: angka(x.r.unmatched) }))], catatan: 'Klik untuk membuka daftar transaksi unmatched.' }} />
        <Kpi t="Matching rate" warna="orange" v={persen(s.rate, 2)} s={<>{angka(s.matched)} dari {angka(s.total)} item</>} tp={{ judul: 'Matching rate per server', baris: srvUrut.map((x) => ({ w: x.w, l: x.sv, v: x.r.total ? persen(x.r.rate, 2) : '-' })), catatan: 'Item Matched dibagi semua item.' }} />
        <Kpi t="Usulan MK" warna="warn" v={angka(usulan.unik.length)} s={<>{usulan.ambigu.length} perlu dipilih · <b>buka →</b></>} onClick={() => buka('mk')} tp={{ judul: 'Match otomatis MK', baris: [{ w: W.ok, l: 'Pasti', v: angka(nPasti) }, { w: W.warn, l: 'Perlu dicek', v: angka(usulan.unik.length - nPasti) }, { w: W.acc, l: 'Perlu pilih manual', v: angka(usulan.ambigu.length) }, { w: W.or, l: 'Selisih nominal (tidak bisa di-match)', v: angka(usulan.selisihNominal.length) }, { w: W.neu, l: 'Ditolak sistem', v: angka(usulan.ditolak.length) }], catatan: 'Semua usulan perlu dikonfirmasi. Klik untuk membuka.' }} />
      </div>

      {kritis.length > 0 && (
        <div className="card" style={{ borderColor: 'var(--err)', background: 'var(--err-soft)' }}>
          <div className="row"><AlertOctagon color="var(--err)" /><b>{kritis.length} alert kritis:</b> {kritis.map((a) => a.judul).join(' · ')}</div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))', gap: 14, marginBottom: 14 }}>
        {srvTampil.map((sv) => {
          const a = items.filter((t) => t.server === sv), r = ringkas(a), u = a.filter((t) => t.status === 'Unmatched')
          const mods = db.modul.filter((m) => m.server === sv)
          const src = db.sumber.find((x) => x.server === sv)
          return (
            <div key={sv} className={'srv ' + SRV_WARNA[servers.indexOf(sv) % 4]}>
              <div className="srv-h"><Server size={22} /><div><div className="code">{sv}</div><div className="nm">{angka(mods.length)} modul · {angka(mods.filter((m) => m.aktif).length)} aktif</div></div>
                <span className="per">{src && !src.ok ? 'Gagal dimuat' : persen(r.rate, 2) + ' match'}</span></div>
              <div className="srv-b">
                <div className="hero">
                  <div className="box has-tip" {...tip({ judul: `${sv} · frekuensi`, sub: `${angka(r.total)} item rekon`, baris: [{ w: W.ok, l: 'Matched', v: `${angka(r.matched)} · ${rupiah(r.nominalMatched, true)}` }, { w: W.err, l: 'Unmatched', v: `${angka(r.unmatched)} · ${rupiah(r.nominalUnmatched, true)}` }, { l: 'Unmatched internal', v: angka(u.filter((t) => t.sisi === 'INTERNAL').length) }, { l: 'Unmatched eksternal', v: angka(u.filter((t) => t.sisi === 'EKSTERNAL').length) }, { l: 'Matching rate', v: persen(r.rate, 2) }] })}><div className="lab">Frekuensi</div><div className="big">{angka(r.total)}</div><div className="sm"><b>{angka(r.matched)}</b> matched</div></div>
                  <div className="box has-tip" {...tip({ judul: `${sv} · unmatched`, sub: `${angka(r.unmatched)} baris · ${rupiah(r.nominalUnmatched)}`, baris: katBaris(u) })}><div className="lab">Unmatched</div><div className="big" style={{ color: r.unmatched ? 'var(--err)' : undefined }}>{angka(r.unmatched)}</div><div className="sm"><b>{rupiah(r.nominalUnmatched, true)}</b></div></div>
                </div>
                <div>
                  <div className="sec-t">Penyebab unmatch <span>{angka(u.length)} baris</span></div>
                  <div className="mix">{u.length ? Object.keys(KAT).map((k) => { const a = u.filter((t) => katDari(kategori, t) === k), n = a.length; return n ? <i key={k} {...tip({ judul: KAT[k][0], sub: sv, baris: [{ w: KAT[k][1], l: 'Baris', v: `${angka(n)} (${persen((n / u.length) * 100)})` }, { l: 'Nominal', v: rupiah(jumlahUang(a)) }] })} style={{ flex: n, background: KAT[k][1] }} /> : null }) : <i style={{ flex: 1, background: 'var(--ok)' }} {...tip({ judul: sv, sub: 'Tidak ada unmatch' })} />}</div>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <div className="g2 rata lebar-kiri">
        <div className="card">
          <div className="card-h"><div><h2>Frekuensi per hari</h2><div className="sub">Item rekon per tanggal transaksi. Arahkan kursor ke batang untuk angka lengkap.</div></div>
            <div className="lg"><span><i style={{ background: 'var(--accent)' }} />Matched</span><span><i style={{ background: 'var(--orange)' }} />Unmatched</span></div></div>
          {harian.length ? <>
            <div className="chart">
              {harian.map((h) => (
                <div className="col" key={h.d} {...tip({ judul: tgl(h.d), sub: `Total ${angka(h.total)} item`, baris: [{ w: 'var(--accent)', l: 'Matched', v: angka(h.matched) }, { w: 'var(--orange)', l: 'Unmatched', v: angka(h.unmatched) }, { l: 'Matching rate', v: persen(h.rate, 2) }, { l: 'Nominal unmatched', v: rupiah(h.nominalUnmatched, true) }] })}>
                  <i className="u" style={{ height: (h.unmatched / maxH) * 100 + '%' }} />
                  <i style={{ height: (h.matched / maxH) * 100 + '%' }} />
                </div>
              ))}
            </div>
            <div className="xax">{harian.map((h, k) => <span key={h.d}>{k % Math.ceil(harian.length / 12) === 0 ? tgl(h.d, false) : ''}</span>)}</div>
          </> : <div className="empty">Tidak ada data di periode ini.</div>}
        </div>
        <div className="card komposisi">
          <div className="card-h"><div><h2>Komposisi unmatch</h2><div className="sub">Klik kategori untuk melihat transaksinya.</div></div><span className="badge mut">{angka(un.length)} baris</span></div>
          <div className="mix" style={{ height: 18 }}>{perKat.map((x) => x.n ? <i key={x.k} {...tip({ judul: KAT[x.k][0], sub: `${persen((x.n / un.length) * 100)} dari unmatched`, baris: [{ w: KAT[x.k][1], l: 'Baris', v: angka(x.n) }, { l: 'Nominal', v: rupiah(x.nom) }, ...srvTampil.map((sv, k) => ({ w: SRV_HEX[servers.indexOf(sv) % 4] || SRV_HEX[k % 4], l: sv, v: angka(un.filter((t) => t.server === sv && katDari(kategori, t) === x.k).length) }))] })} style={{ flex: x.n, background: KAT[x.k][1] }} /> : null)}</div>
          <div className="legend" style={{ gridTemplateColumns: '1fr' }}>
            {perKat.map((x) => (
              <div key={x.k} style={{ cursor: 'pointer' }} {...tip({ judul: KAT[x.k][0], baris: srvTampil.map((sv, k) => { const a = un.filter((t) => t.server === sv && katDari(kategori, t) === x.k); return { w: SRV_HEX[servers.indexOf(sv) % 4] || SRV_HEX[k % 4], l: sv, v: `${angka(a.length)} · ${rupiah(jumlahUang(a), true)}` } }), catatan: x.k === 'nominal' ? 'Nominal tidak bisa di-match. Klik untuk melihat dan mengunduh daftarnya.' : 'Klik untuk melihat transaksinya.' })} onClick={() => buka(x.k === 'mk' ? 'mk' : x.k === 'nominal' ? 'mk' : 'data', x.k === 'nominal' ? { sub: 'nominal' } : x.k === 'mk' ? null : { status: 'Unmatched', kat: x.k })}>
                <i style={{ background: KAT[x.k][1] }} /><span>{KAT[x.k][0]}</span><b>{un.length ? persen((x.n / un.length) * 100) : '0%'}</b><em>{angka(x.n)} · {rupiah(x.nom, true)}</em>
              </div>
            ))}
          </div>
          <div className="howto" style={{ marginTop: 'auto', marginBottom: 0 }}>
            <b>Kandidat MK</b> bisa di-match di tab Match Otomatis setelah dikonfirmasi. <b>Selisih nominal</b> tidak bisa di-match, hanya ditandai dan bisa diunduh.
          </div>
        </div>
      </div>

      <div className="g2 rata">
        <TrenHarian trx={trxF} modul={db.modul} />
        <DataHariIni db={db} posisi={posisi} hariIni={hariIni} servers={servers} server={filter.server} />
      </div>

      <div className="g2">
        <TopUnit units={unitRingkas} jenis="frek" hariIni={hariIni} onPilih={(u) => buka('unit', { unit: u })} />
        <TopUnit units={unitRingkas} jenis="un" hariIni={hariIni} onPilih={(u) => buka('unit', { unit: u })} />
      </div>

      <div className="g2 rata">
        <div className="card">
          <div className="card-h"><h2>Insight utama</h2><span className="badge mut">posisi {tgl(posisi)}</span></div>
          <div className="ins-list">
            {perSrv[0] && <button className="insight" onClick={() => buka('data', { status: 'Unmatched', server: perSrv[0].sv })}><span className="ic"><Server size={18} /></span><div><div className="k">Server unmatch terbanyak</div><div className="d"><b>{perSrv[0].sv}</b> dengan {angka(perSrv[0].r.unmatched)} unmatched ({rupiah(perSrv[0].r.nominalUnmatched, true)}), matching rate {persen(perSrv[0].r.rate, 2)}.</div></div></button>}
            {perUnit[0] && <button className="insight" onClick={() => buka('unit', { unit: perUnit[0].u })}><span className="ic"><Users size={18} /></span><div><div className="k">Unit kerja unmatch terbanyak</div><div className="d"><b>{perUnit[0].u}</b> dengan {angka(perUnit[0].n)} unmatched. Total {perUnit.length} unit punya unmatch.</div></div></button>}
            {tertua && <button className={'insight ' + (selisihHari(hariIni, tertua.tanggal) > SLA.kritis ? 'err' : 'warn')} onClick={() => buka('data', { status: 'Unmatched', umur: 'kritis' })}><span className="ic"><Clock size={18} /></span><div><div className="k">Unmatch tertua</div><div className="d">Sejak <b>{tgl(tertua.tanggal)}</b> ({selisihHari(hariIni, tertua.tanggal)} hari), modul <b>{tertua.modul}</b> di {tertua.server}.</div></div></button>}
            <button className="insight ok" onClick={() => buka('mk')}><span className="ic"><Zap size={18} /></span><div><div className="k">Bisa diselesaikan sekarang</div><div className="d"><b>{angka(usulan.unik.length)}</b> usulan MK dengan nominal sama persis, {angka(usulan.unik.filter((x) => x.tingkat === 'Pasti').length)} di antaranya pasti.</div></div></button>
            {usulan.selisihNominal.length > 0 && <button className="insight warn" onClick={() => buka('mk', { sub: 'nominal' })}><span className="ic"><AlertTriangle size={18} /></span><div><div className="k">Selisih nominal</div><div className="d"><b>{angka(usulan.selisihNominal.length)}</b> pasangan selisih nominal, total selisih {rupiah(jumlahUang(usulan.selisihNominal, (x) => Math.abs(x.selisih), (x) => x.internal), true)}.</div></div></button>}
          </div>
        </div>
        <div className="navy" style={{ marginBottom: 0 }}>
          <h2>Status modul per server</h2>
          <div className="sub">Dari tabel status modul IRS. Klik tab Status Modul untuk rincian.</div>
          <div style={{ overflowX: 'auto' }}><table>
            <thead><tr><th>Server</th><th>Modul</th><th>Aktif</th><th>Tidak aktif</th><th>Rekon tidak jalan</th><th>Match rate</th></tr></thead>
            <tbody>
              {srvTampil.map((sv) => {
                const m = db.modul.filter((x) => x.server === sv), r = ringkas(items.filter((t) => t.server === sv))
                return (
                  <tr key={sv}>
                    <td><b style={{ color: '#fff' }}>{sv}</b></td><td>{angka(m.length)}</td><td>{angka(m.filter((x) => x.aktif).length)}</td>
                    <td>{angka(m.filter((x) => !x.aktif).length)}</td><td>{angka(m.filter((x) => /tidak jalan/i.test(x.statusRekon)).length)}</td>
                    <td>{r.total ? persen(r.rate, 2) : '-'}<span className="bars" {...tip({ judul: sv, sub: `Matching rate ${r.total ? persen(r.rate, 2) : '-'}`, baris: [{ w: '#5B8DEF', l: 'Matched', v: angka(r.matched) }, { w: '#f08a52', l: 'Unmatched', v: angka(r.unmatched) }, { l: 'Modul aktif', v: `${angka(m.filter((x) => x.aktif).length)} dari ${angka(m.length)}` }] })}><i style={{ width: r.rate + '%', background: '#5B8DEF' }} /><i style={{ flex: 1, background: '#f08a52' }} /></span></td>
                  </tr>
                )
              })}
            </tbody>
          </table></div>
        </div>
      </div>
      <p className="muted" style={{ fontSize: 12 }}>Cara menghitung: satu <b>item rekon</b> = satu pasangan Matched (internal + eksternal dihitung 1) atau satu baris Unmatched. Matching rate = item Matched ÷ semua item. Umur unmatch dihitung dari tanggal transaksi sampai hari ini; nominal dijumlahkan per mata uang, tidak dikonversi; SLA peringatan T+{SLA.peringatan}, kritis lewat T+{SLA.kritis}.</p>
    </>
  )
}
