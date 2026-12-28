import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Download, Search, Check, Wand2, Send } from 'lucide-react'
import { bolehMatch, ajukanSelisih, TUJUAN_PENGAJUAN, konfirmasiMatch, kelompok, angka, rupiah, tgl, waktu, unduhCSV, konfirmasiSelisih, jumlahUang } from '../lib.js'
import { SERVER_REKON, mkDari, uangDari } from '../match.js'
import { tip } from '../tip.jsx'
import { W, SRV_HEX } from '../components/konstanta.js'
import { Kpi } from '../components/Kpi.jsx'
import { Modal } from '../components/Modal.jsx'
import { GenerateModal, HASIL } from '../components/GenerateModal.jsx'
import { StatusBadge } from '../components/Badge.jsx'
import { NamaBanding, Skor, Koreksi, Komponen, TanggalPasangan } from '../components/KomponenMK.jsx'
import { Pager } from '../components/Pager.jsx'

const PER = 10 // baris per halaman di semua sub-tab
const PERHATIAN = /berbeda|Beda tanggal|salah ketik/ // alasan yang perlu dilihat user (disorot)
const bedaTanggal = (x) => x.internal.tanggal !== x.eksternal.tanggal

export function MatchMK({ db, user, servers = SERVER_REKON, usulan, toleransi, setToleransi, fokus, setFokus, toast, muat }) {
  const [sub, setSub] = useState(fokus?.sub || 'siap')
  useEffect(() => { if (fokus?.sub) { setSub(fokus.sub); setFokus(null) } }, [fokus, setFokus])
  const [tingkat, setTingkat] = useState('Semua')
  const [q, setQ] = useState('')
  const [pilih, setPilih] = useState(() => new Set())
  const [tinjau, setTinjau] = useState(null) // daftar pasangan yang akan dikonfirmasi
  const [pilihAmbigu, setPilihAmbigu] = useState({}) // internalId -> edge
  const [nomLihat, setNomLihat] = useState('belum')
  const [pilihN, setPilihN] = useState(() => new Set())
  const [tinjauN, setTinjauN] = useState(null)
  const [gen, setGen] = useState(() => new Set()) // pasangan ditolak yang sudah di-generate
  const [genLihat, setGenLihat] = useState(null)
  const boleh = bolehMatch(user)
  const perId = useMemo(() => new Map(db.trx.map((t) => [t.id, t])), [db])
  const uangLog = (l) => uangDari(perId.get(l.internal_id) || { mk: l.modul_internal })
  const hasil = db.log.filter((l) => l.aksi === 'MATCH_MK' && !l.dibatalkan)

  const cocok = (x) => !q || [mkDari(x.internal), mkDari(x.eksternal), x.internal.unit_kerja, x.internal.referensi, String(x.internal.id)].some((v) => String(v || '').toLowerCase().includes(q.toLowerCase()))
  const daftar = usulan.unik.filter((x) => (tingkat === 'Semua' || (tingkat === 'Beda tanggal' ? bedaTanggal(x) : x.tingkat === tingkat)) && cocok(x))
  const ambigu = usulan.ambigu.filter((g) => g.edges.some(cocok))
  const URUT_SARAN = { koreksi: 0, pasangan: 1, tolak: 2 } // yang bisa ditindaklanjuti di atas
  const ditolak = usulan.ditolak.filter(cocok).sort((a, b) => URUT_SARAN[a.saran.jenis] - URUT_SARAN[b.saran.jenis])
  // status selisih: belum -> dalam pengajuan (ASP / EDA) -> sudah dikonfirmasi
  const stNom = (x) => (x.konfirmasi ? 'sudah' : x.pengajuan ? 'ajuan' : 'belum')
  const nominal = usulan.selisihNominal.filter((x) => cocok(x) && (nomLihat === 'semua' || stNom(x) === nomLihat))
  // Halaman kembali ke awal setiap kali sub-tab, filter, atau pencarian berubah.
  const kunciHal = [sub, tingkat, q, nomLihat, toleransi].join('|')
  const [halSt, setHalSt] = useState({ kunci: '', n: 0 })
  const halDari = (a) => Math.min(halSt.kunci === kunciHal ? halSt.n : 0, Math.max(0, Math.ceil(a.length / PER) - 1))
  const iris = (a) => a.slice(halDari(a) * PER, (halDari(a) + 1) * PER)
  const pager = (a) => a.length > 0 && <Pager hal={halDari(a)} setHal={(n) => setHalSt({ kunci: kunciHal, n })} total={a.length} per={PER} />
  const nomBisa = iris(nominal).filter((x) => !x.konfirmasi) // yang bisa dicentang di halaman ini
  const nomDipilih = usulan.selisihNominal.filter((x) => !x.konfirmasi && pilihN.has(x.id))
  const nomBelum = usulan.selisihNominal.filter((x) => stNom(x) === 'belum').length
  const [ajukan, setAjukan] = useState(null) // daftar selisih yang akan diajukan
  const ajuan = db.log.filter((l) => l.aksi === 'PENGAJUAN_NOMINAL' && !l.dibatalkan)
  const selesaiAjuan = new Set(db.log.filter((l) => l.aksi === 'KONFIRMASI_NOMINAL' && !l.dibatalkan).map((l) => l.internal_id + ':' + l.eksternal_id))
  // buang pilihan yang sudah tidak ada (mis. setelah muat ulang)
  const valid = new Set(usulan.unik.map((x) => x.id))
  const dipilih = usulan.unik.filter((x) => pilih.has(x.id) && valid.has(x.id))
  const tog = (id) => { const n = new Set(pilih); n.has(id) ? n.delete(id) : n.add(id); setPilih(n) }
  const nPasti = usulan.unik.filter((x) => x.tingkat === 'Pasti').length

  const pilihanAmbigu = Object.values(pilihAmbigu).filter(Boolean)
  const bentrok = (() => { const s = new Set(); for (const e of pilihanAmbigu) { if (s.has(e.eksternal.id)) return true; s.add(e.eksternal.id) } return false })()

  return (
    <>
      <div className="card">
        <div className="card-h">
          <div><h2>Match otomatis: MK tidak sesuai</h2><div className="sub">MK = BISNIS UNIT + "_" + OBJECTIVE NAME. Sistem mencari transaksi internal dan eksternal yang tidak ter-match hanya karena MK-nya ditulis berbeda. Tidak ada yang berubah sampai Anda mengonfirmasi.</div></div>
          <span className="badge acc">{boleh ? 'Anda bisa mengonfirmasi' : 'Peran viewer: hanya melihat'}</span>
        </div>
        <div className="kpis" style={{ marginBottom: 0 }}>
          <Kpi t="Siap dikonfirmasi" warna="ok" v={angka(usulan.unik.length)} s={<>pasangan 1-ke-1 yang jelas</>} onClick={() => setSub('siap')} tp={{ judul: 'Siap dikonfirmasi per server', baris: SERVER_REKON.map((sv) => ({ w: SRV_HEX[Math.max(0, servers.indexOf(sv)) % 4], l: sv, v: angka(usulan.unik.filter((x) => x.internal.server === sv).length) })), catatan: 'Satu internal dengan satu eksternal, tidak ada calon lain.' }} />
          <Kpi t="Pasti" v={angka(nPasti)} s={<>perlu dicek: <b>{angka(usulan.unik.length - nPasti)}</b></>} onClick={() => { setSub('siap'); setTingkat('Pasti') }} tp={{ judul: 'Tingkat usulan', baris: [{ w: W.ok, l: 'Pasti', v: angka(nPasti) }, { w: W.warn, l: 'Perlu dicek', v: angka(usulan.unik.length - nPasti) }], catatan: 'Pasti: MK sama atau hanya beda cara tulis. Perlu dicek: salah ketik kecil, tanggal beda (transaksi OPEN), atau referensi / Objective ID beda.' }} />
          <Kpi t="Perlu pilih manual" warna="warn" v={angka(usulan.ambigu.length)} s="kelompok dengan >1 calon" onClick={() => setSub('ambigu')} tp={{ judul: 'Perlu pilih manual', sub: `${angka(usulan.ambigu.reduce((a, g) => a + g.edges.length, 0))} calon pasangan di ${angka(usulan.ambigu.length)} kelompok`, catatan: 'Satu transaksi punya lebih dari satu calon yang sama-sama cocok. Sistem tidak memilihkan.' }} />
          <Kpi t="Selisih nominal" warna="orange" v={angka(usulan.selisihNominal.length)} s={<>tidak bisa di-match · <b>{angka(nomBelum)}</b> belum dikonfirmasi</>} onClick={() => setSub('nominal')} tp={{ judul: 'Selisih nominal', sub: `Total selisih ${rupiah(jumlahUang(usulan.selisihNominal, (x) => Math.abs(x.selisih), (x) => x.internal))}`, baris: SERVER_REKON.map((sv) => ({ w: SRV_HEX[Math.max(0, servers.indexOf(sv)) % 4], l: sv, v: angka(usulan.selisihNominal.filter((x) => x.internal.server === sv).length) })), catatan: 'Nominal tidak bisa di-match. Setiap selisih wajib dicek dan dikonfirmasi, lalu bisa diunduh.' }} />
          <Kpi t="Ditolak sistem" warna="neu" v={angka(usulan.ditolak.length)} s="mirip, tapi kode beda" onClick={() => setSub('ditolak')} tp={{ judul: 'Alasan ditolak', baris: [...kelompok(usulan.ditolak, (x) => x.alasan.replace(/\s*\(.*$/, '').replace(/: .*$/, ''))].sort((a, b) => b[1].length - a[1].length).slice(0, 6).map(([a, d]) => ({ w: W.neu, l: a, v: angka(d.length) })) }} />
        </div>
      </div>

      <div className="row" style={{ marginBottom: 12 }}>
        <div className="chips">
          <button className="chip" aria-pressed={sub === 'siap'} onClick={() => setSub('siap')}>Usulan siap <span className="n">{angka(usulan.unik.length)}</span></button>
          <button className="chip" aria-pressed={sub === 'ambigu'} onClick={() => setSub('ambigu')}>Perlu pilih manual <span className="n">{angka(usulan.ambigu.length)}</span></button>
          <button className="chip" aria-pressed={sub === 'nominal'} onClick={() => setSub('nominal')}>Selisih nominal <span className="n">{angka(usulan.selisihNominal.length)}</span></button>
          <button className="chip" aria-pressed={sub === 'ditolak'} onClick={() => setSub('ditolak')}>Ditolak sistem <span className="n">{angka(usulan.ditolak.length)}</span></button>
          <button className="chip" aria-pressed={sub === 'ajuan'} onClick={() => setSub('ajuan')}>Dalam pengajuan <span className="n">{angka(ajuan.filter((l) => !selesaiAjuan.has(l.internal_id + ':' + l.eksternal_id)).length)}</span></button>
          <button className="chip" aria-pressed={sub === 'hasil'} onClick={() => setSub('hasil')}>Sudah di-match <span className="n">{angka(hasil.length)}</span></button>
        </div>
        <div style={{ position: 'relative' }}><Search size={15} className="muted" style={{ position: 'absolute', left: 10, top: 10 }} /><input type="search" placeholder="Cari MK, unit, referensi, ID…" value={q} onChange={(e) => setQ(e.target.value)} style={{ paddingLeft: 32 }} /></div>
        <span className="lbl">Toleransi tanggal</span>
        <select value={toleransi} onChange={(e) => { setToleransi(Number(e.target.value)); setPilih(new Set()); if (tingkat === 'Beda tanggal') setTingkat('Semua') }}>
          <option value={0}>Hanya pasangan bertanggal sama</option><option value={Infinity}>Tambah pasangan beda tanggal (yang lebih awal masih OPEN)</option>
        </select>
      </div>

      {sub === 'siap' && <>
        <div className="row" style={{ marginBottom: 10 }}>
          <div className="chips">{['Semua', 'Pasti', 'Perlu dicek', ...(toleransi ? ['Beda tanggal'] : [])].map((t) => <button key={t} className="chip" aria-pressed={tingkat === t} onClick={() => setTingkat(t)}>{t}{t === 'Beda tanggal' && <> <span className="n">{angka(usulan.unik.filter(bedaTanggal).length)}</span></>}</button>)}</div>
          <span className="spacer" />
          <button className="btn sm" disabled={!boleh} onClick={() => setPilih(new Set(daftar.filter((x) => x.tingkat === 'Pasti').map((x) => x.id)))}>Pilih semua yang Pasti ({angka(daftar.filter((x) => x.tingkat === 'Pasti').length)})</button>
          <button className="btn sm" disabled={!pilih.size} onClick={() => setPilih(new Set())}>Kosongkan</button>
          <button className="btn sm" disabled={!daftar.length} onClick={() => unduhCSV('perbaikan_mk.csv', [
            ['Tanggal', (x) => x.k.tanggal], ['Server', (x) => x.k.server], ['ID eksternal', (x) => x.k.id], ['Bagian', (x) => x.r.bagian], ['Tertulis', (x) => x.r.salah], ['Seharusnya', (x) => x.r.benar], ['Yang salah', (x) => x.r.jenis], ['Tingkat', (x) => x.t],
          ], daftar.flatMap((x) => x.koreksi.map((r) => ({ k: x.eksternal, r, t: x.tingkat }))))}><Download size={14} /> Daftar perbaikan</button>
        </div>
        {!daftar.length && <div className="card empty"><b>Tidak ada usulan</b>Tidak ada pasangan MK di filter ini.</div>}
        {iris(daftar).map((x) => (
          <label key={x.id} className={'mk ' + (pilih.has(x.id) ? 'on' : '')}>
            <input type="checkbox" checked={pilih.has(x.id)} disabled={!boleh} onChange={() => tog(x.id)} />
            <div className="c-tgl"><TanggalPasangan x={x} /><div className="muted" style={{ fontSize: 12 }}>{x.internal.server}</div></div>
            <div><NamaBanding a={x.mkInternal} b={x.mkEksternal} /><Koreksi daftar={x.koreksi} /><Komponen mk={x.mkInternal} /></div>
            <div><div className="nom">{rupiah(x.internal.nominal, false, uangDari(x.internal))}</div><div style={{ fontSize: 11.5, color: 'var(--ok-ink)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}><Check size={13} /> sama di kedua sisi</div></div>
            <div><Skor x={x} />{x.alias && <div className="badge acc" style={{ marginTop: 4 }}>alias</div>}</div>
            <div className="why">{x.alasan.map((a) => <span key={a} className={PERHATIAN.test(a) ? 'w' : ''}>{a}</span>)}{x.internal.referensi && <span className="mono">Ref {x.internal.referensi}{x.eksternal.referensi && x.eksternal.referensi !== x.internal.referensi ? ' ≠ ' + x.eksternal.referensi : ''}</span>}</div>
          </label>
        ))}
        {pager(daftar)}
        {dipilih.length > 0 && (
          <div className="sticky-act">
            <span><b>{angka(dipilih.length)}</b> pasangan dipilih · total <b>{rupiah(jumlahUang(dipilih, (x) => x.internal.nominal, (x) => x.internal))}</b> · {angka(dipilih.filter((x) => x.tingkat !== 'Pasti').length)} perlu dicek</span>
            <span className="spacer" />
            <button className="btn sm" onClick={() => setPilih(new Set())}>Batal pilih</button>
            <button className="btn ok" onClick={() => setTinjau(dipilih)}><CheckCircle2 size={16} /> Tinjau & konfirmasi</button>
          </div>
        )}
      </>}

      {sub === 'ambigu' && <>
        <div className="howto">Setiap kelompok punya lebih dari satu calon dengan nominal yang sama, jadi sistem <b>tidak memilihkan</b>. Pilih pasangan untuk tiap transaksi internal (satu baris eksternal hanya boleh dipakai sekali), lalu tinjau.</div>
        {!ambigu.length && <div className="card empty"><b>Tidak ada</b>Tidak ada kelompok yang perlu dipilih manual.</div>}
        {iris(ambigu).map((g) => {
          const intl = [...new Map(g.edges.map((e) => [e.internal.id, e.internal])).values()]
          return (
            <div key={g.id} className="grp">
              <div className="grp-h"><b>{g.edges[0].internal.server} · {tgl(g.edges[0].internal.tanggal)} · {rupiah(g.edges[0].internal.nominal, false, uangDari(g.edges[0].internal))}</b><span className="badge warn">{intl.length} internal · {new Set(g.edges.map((e) => e.eksternal.id)).size} calon eksternal</span></div>
              {intl.map((i) => (
                <div key={i.id} style={{ marginBottom: 8 }}>
                  <div style={{ fontSize: 13, marginBottom: 4 }}>Internal <span className="mono">#{i.id}</span> · <b className="mono">{mkDari(i)}</b> · ref {i.referensi || '-'}</div>
                  {g.edges.filter((e) => e.internal.id === i.id).map((e) => (
                    <label key={e.id} className={'mk ' + (pilihAmbigu[i.id]?.id === e.id ? 'on' : '')} style={{ marginLeft: 16 }}>
                      <input type="radio" name={'amb' + i.id} disabled={!boleh} checked={pilihAmbigu[i.id]?.id === e.id} onChange={() => setPilihAmbigu({ ...pilihAmbigu, [i.id]: e })} />
                      <div className="c-tgl"><span className="mono">#{e.eksternal.id}</span>{bedaTanggal(e) && <TanggalPasangan x={e} />}</div>
                      <NamaBanding a={e.mkInternal} b={e.mkEksternal} />
                      <div className="nom">{rupiah(e.eksternal.nominal, false, uangDari(e.eksternal))}</div>
                      <div><Skor x={e} /></div>
                      <div className="why"><span>Ref {e.eksternal.referensi || '-'}</span></div>
                    </label>
                  ))}
                  {pilihAmbigu[i.id] && <button className="btn sm" style={{ marginLeft: 16 }} onClick={() => setPilihAmbigu({ ...pilihAmbigu, [i.id]: null })}>Kosongkan pilihan</button>}
                </div>
              ))}
            </div>
          )
        })}
        {pager(ambigu)}
        {pilihanAmbigu.length > 0 && (
          <div className="sticky-act">
            <span><b>{pilihanAmbigu.length}</b> pasangan dipilih manual{bentrok && <b style={{ color: '#ffb199' }}> · ada baris eksternal yang dipilih dua kali</b>}</span>
            <span className="spacer" />
            <button className="btn sm" onClick={() => setPilihAmbigu({})}>Batal pilih</button>
            <button className="btn ok" disabled={bentrok} onClick={() => setTinjau(pilihanAmbigu)}><CheckCircle2 size={16} /> Tinjau & konfirmasi</button>
          </div>
        )}
      </>}

      {sub === 'nominal' && (
        <div className="card">
          <div className="card-h">
            <div><h2>Selisih nominal</h2><div className="sub">MK, server, dan tanggal cocok, tetapi nominal berbeda. <b>Nominal tidak bisa di-match.</b> Setiap selisih wajib dicek lalu dikonfirmasi, atau klik <b>Pengajuan</b> untuk minta dicek ulang ke ASP / EDA. Transaksinya tetap Unmatched dan semuanya tercatat di Riwayat Match.</div></div>
            <div className="row">
              <div className="chips">{[['belum', 'Belum dikonfirmasi', nomBelum], ['ajuan', 'Dalam pengajuan', usulan.selisihNominal.filter((x) => stNom(x) === 'ajuan').length], ['sudah', 'Sudah dikonfirmasi', usulan.selisihNominal.filter((x) => x.konfirmasi).length], ['semua', 'Semua', usulan.selisihNominal.length]].map(([k, l, n]) => <button key={k} className="chip" aria-pressed={nomLihat === k} onClick={() => { setNomLihat(k); setPilihN(new Set()) }}>{l} <span className="n">{angka(n)}</span></button>)}</div>
              <button className="btn" disabled={!nominal.length} onClick={() => unduhCSV('selisih_nominal.csv', [
                ['Tanggal', (x) => x.internal.tanggal], ['Server', (x) => x.internal.server], ['GL', (x) => x.mkInternal], ['BISNIS UNIT', (x) => x.internal.unit_kerja], ['OBJECTIVE NAME', (x) => x.internal.modul], ['ID internal', (x) => x.internal.id], ['CUR', (x) => uangDari(x.internal)], ['Nominal internal', (x) => x.internal.nominal],
                ['ID eksternal', (x) => x.eksternal.id], ['GL eksternal', (x) => x.mkEksternal], ['BISNIS UNIT eksternal', (x) => x.eksternal.unit_kerja], ['OBJECTIVE NAME eksternal', (x) => x.eksternal.modul], ['Nominal eksternal', (x) => x.eksternal.nominal], ['Selisih (eks - int)', (x) => x.selisih], ['Referensi', (x) => x.internal.referensi],
                ['Status', (x) => (x.konfirmasi ? 'Sudah dikonfirmasi' : x.pengajuan ? 'Dalam pengajuan ke ' + x.pengajuan.tujuan : 'Belum dikonfirmasi')], ['Diajukan ke', (x) => x.pengajuan?.tujuan], ['Diajukan oleh', (x) => x.pengajuan?.oleh], ['Dikonfirmasi oleh', (x) => x.konfirmasi?.oleh], ['Waktu konfirmasi', (x) => x.konfirmasi?.waktu], ['Catatan', (x) => x.konfirmasi?.catatan],
              ], nominal)}><Download size={16} /> Unduh daftar</button>
            </div>
          </div>
          {nominal.length ? (
            <div className="tbl-wrap"><table className="tbl">
              <thead><tr><th>{boleh && nomLihat !== 'sudah' && <input type="checkbox" aria-label="Pilih semua di halaman ini" title="Pilih semua di halaman ini" checked={nomBisa.length > 0 && nomBisa.every((x) => pilihN.has(x.id))} onChange={(e) => { const n = new Set(pilihN); nomBisa.forEach((x) => (e.target.checked ? n.add(x.id) : n.delete(x.id))); setPilihN(n) }} />}</th><th>Tanggal</th><th>Server</th><th>GL</th><th>BISNIS UNIT</th><th>OBJECTIVE NAME</th><th className="r">Internal</th><th className="r">Eksternal</th><th className="r">Selisih</th><th>Status</th></tr></thead>
              <tbody>{iris(nominal).map((x) => (
                <tr key={x.id}>
                  <td>{!x.konfirmasi && boleh && <input type="checkbox" checked={pilihN.has(x.id)} onChange={() => { const n = new Set(pilihN); n.has(x.id) ? n.delete(x.id) : n.add(x.id); setPilihN(n) }} />}</td>
                  <td>{tgl(x.internal.tanggal)}</td><td>{x.internal.server}</td>
                  <td className="mono">{x.mkInternal}{x.mkEksternal !== x.mkInternal && <div className="muted">eks: {x.mkEksternal}</div>}</td>
                  <td className="mono">{x.internal.unit_kerja || '-'}{x.eksternal.unit_kerja !== x.internal.unit_kerja && <div className="muted">eks: {x.eksternal.unit_kerja || '-'}</div>}</td>
                  <td className="mono">{x.internal.modul}{x.eksternal.modul !== x.internal.modul && <div className="muted">eks: {x.eksternal.modul}</div>}</td>
                  <td className="r num">{rupiah(x.internal.nominal, false, uangDari(x.internal))}</td><td className="r num">{rupiah(x.eksternal.nominal, false, uangDari(x.eksternal))}</td><td className="r num" style={{ color: 'var(--err)', fontWeight: 800 }}>{x.selisih > 0 ? '+' : ''}{rupiah(x.selisih, false, uangDari(x.internal))}</td>
                  <td>{x.konfirmasi
                    ? <span className="badge ok has-tip" {...tip({ judul: 'Sudah dikonfirmasi', sub: 'Tetap Unmatched, tidak di-match', baris: [{ l: 'Oleh', v: x.konfirmasi.oleh }, { l: 'Waktu', v: waktu(x.konfirmasi.waktu) }], catatan: x.konfirmasi.catatan })}><Check size={12} /> Dikonfirmasi</span>
                    : x.pengajuan
                      ? <span className="badge acc has-tip" {...tip({ judul: 'Dalam pengajuan ke ' + x.pengajuan.tujuan, sub: 'Menunggu hasil cek ulang', baris: [{ l: 'Diajukan oleh', v: x.pengajuan.oleh }, { l: 'Waktu', v: waktu(x.pengajuan.waktu) }], catatan: x.pengajuan.catatan })}><Send size={11} /> Dalam pengajuan · {x.pengajuan.tujuan}</span>
                      : <span className="badge or">Belum dikonfirmasi</span>}<div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>tidak bisa di-match</div>
                    {boleh && !x.konfirmasi && !x.pengajuan && <button className="btn sm" style={{ marginTop: 6 }} onClick={() => setAjukan([x])}><Send size={13} /> Pengajuan</button>}</td>
                </tr>
              ))}</tbody>
            </table></div>
          ) : <div className="empty">Tidak ada selisih nominal di filter ini.</div>}
          {pager(nominal)}
          {nomDipilih.length > 0 && (
            <div className="sticky-act">
              <span><b>{angka(nomDipilih.length)}</b> selisih dipilih · total selisih <b>{rupiah(jumlahUang(nomDipilih, (x) => Math.abs(x.selisih), (x) => x.internal))}</b></span>
              <span className="spacer" />
              <button className="btn sm" onClick={() => setPilihN(new Set())}>Batal pilih</button>
              <button className="btn" disabled={nomDipilih.some((x) => x.pengajuan)} title={nomDipilih.some((x) => x.pengajuan) ? 'Ada yang sudah dalam pengajuan' : undefined} onClick={() => setAjukan(nomDipilih)}><Send size={16} /> Ajukan cek ulang</button>
              <button className="btn ok" onClick={() => setTinjauN(nomDipilih)}><CheckCircle2 size={16} /> Konfirmasi selisih</button>
            </div>
          )}
        </div>
      )}
      {tinjauN && <KonfirmasiSelisihModal daftar={tinjauN} user={user} db={db} onTutup={() => setTinjauN(null)} onSelesai={(n, gagal) => { setTinjauN(null); setPilihN(new Set()); toast(`${angka(n)} selisih nominal dikonfirmasi${gagal ? `, ${gagal} gagal` : ''}. Transaksinya tetap Unmatched.`, gagal ? 'err' : undefined); muat(true) }} />}

      {ajukan && <PengajuanModal daftar={ajukan} user={user} db={db} onTutup={() => setAjukan(null)} onSelesai={(n, gagal, tujuan) => { setAjukan(null); setPilihN(new Set()); toast(`${angka(n)} selisih diajukan ke ${tujuan} untuk dicek ulang${gagal ? `, ${gagal} gagal` : ''}. Lihat di "Dalam pengajuan".`, gagal ? 'err' : undefined); muat(true) }} />}

      {sub === 'ajuan' && (
        <div className="card">
          <div className="card-h">
            <div><h2>Dalam pengajuan</h2><div className="sub">Selisih nominal yang diajukan untuk dicek ulang ke ASP / EDA. Transaksinya tetap Unmatched. Setelah ada jawaban, konfirmasi selisihnya di tab Selisih nominal. Untuk membatalkan pengajuan, buka Riwayat Match.</div></div>
            <button className="btn" disabled={!ajuan.length} onClick={() => unduhCSV('pengajuan_selisih.csv', [['Waktu', (l) => l.waktu], ['Diajukan oleh', (l) => l.oleh], ['Tujuan', (l) => l.tujuan], ['Server', (l) => l.server], ['Tanggal trx', (l) => l.tanggal], ['ID internal', (l) => l.internal_id], ['MK internal', (l) => l.modul_internal], ['ID eksternal', (l) => l.eksternal_id], ['MK eksternal', (l) => l.modul_eksternal], ['CUR', uangLog], ['Nominal internal', (l) => l.nominal], ['Selisih (eks - int)', (l) => l.selisih], ['Catatan', (l) => l.catatan], ['Status', (l) => (selesaiAjuan.has(l.internal_id + ':' + l.eksternal_id) ? 'Selesai, sudah dikonfirmasi' : 'Dalam pengajuan')]], ajuan)}><Download size={16} /> Unduh</button>
          </div>
          {ajuan.length ? (
            <div className="tbl-wrap"><table className="tbl">
              <thead><tr><th>Waktu</th><th>Diajukan oleh</th><th>Tujuan</th><th>Server</th><th>MK internal / eksternal</th><th className="r">Nominal</th><th className="r">Selisih</th><th>Catatan</th><th>Status</th></tr></thead>
              <tbody>{iris(ajuan).map((l) => (
                <tr key={l.id}>
                  <td>{waktu(l.waktu)}</td><td>{l.oleh}</td><td><b>{l.tujuan}</b></td><td>{l.server}</td><td><NamaBanding a={l.modul_internal} b={l.modul_eksternal} /></td>
                  <td className="r num">{rupiah(l.nominal, false, uangLog(l))}</td><td className="r num" style={{ color: 'var(--err)', fontWeight: 800 }}>{l.selisih > 0 ? '+' : ''}{rupiah(l.selisih, false, uangLog(l))}</td>
                  <td style={{ maxWidth: 220 }}>{l.catatan}</td>
                  <td>{selesaiAjuan.has(l.internal_id + ':' + l.eksternal_id) ? <span className="badge ok"><Check size={12} /> Selesai, dikonfirmasi</span> : <span className="badge acc"><Send size={11} /> Dalam pengajuan</span>}</td>
                </tr>
              ))}</tbody>
            </table></div>
          ) : <div className="empty"><b>Belum ada pengajuan</b>Klik Pengajuan di tab Selisih nominal untuk minta cek ulang ke ASP / EDA.</div>}
          {pager(ajuan)}
        </div>
      )}

      {sub === 'hasil' && (
        <div className="card">
          <div className="card-h">
            <div><h2>Sudah di-match lewat MK</h2><div className="sub">Pasangan yang sudah dikonfirmasi dan sekarang berstatus Matched. Untuk membatalkan, buka tab Riwayat Match.</div></div>
            <button className="btn" disabled={!hasil.length} onClick={() => unduhCSV('hasil_match_mk.csv', [['Waktu', (l) => l.waktu], ['Oleh', (l) => l.oleh], ['Server', (l) => l.server], ['Tanggal trx', (l) => l.tanggal], ['MK internal', (l) => l.modul_internal], ['MK eksternal', (l) => l.modul_eksternal], ['CUR', uangLog], ['Nominal', (l) => l.nominal], ['Catatan', (l) => l.catatan]], hasil)}><Download size={16} /> Unduh</button>
          </div>
          {hasil.length ? (
            <div className="tbl-wrap"><table className="tbl">
              <thead><tr><th>Waktu</th><th>Oleh</th><th>Server</th><th>MK internal / eksternal</th><th className="r">Nominal</th><th>Status</th></tr></thead>
              <tbody>{iris(hasil).map((l) => (
                <tr key={l.id}><td>{waktu(l.waktu)}</td><td>{l.oleh}</td><td>{l.server}</td><td><NamaBanding a={l.modul_internal} b={l.modul_eksternal} /></td><td className="r num">{rupiah(l.nominal, false, uangLog(l))}</td><td><StatusBadge s="Matched" /></td></tr>
              ))}</tbody>
            </table></div>
          ) : <div className="empty"><b>Belum ada</b>Belum ada pasangan yang dikonfirmasi. Pilih usulan di "Usulan siap", lalu Tinjau dan konfirmasi.</div>}
          {pager(hasil)}
        </div>
      )}

      {sub === 'ditolak' && (
        <div className="card">
          <div className="card-h">
            <div><h2>Ditolak sistem</h2><div className="sub">Pasangan yang nominal dan servernya sama dan MK-nya mirip, tetapi <b>tidak diusulkan</b> karena ada yang beda. Klik <b>Generate</b> untuk melihat MK yang seharusnya. Kalau ada buktinya, MK bisa dikoreksi lalu di-match.</div></div>
            {ditolak.length > 0 && <button className="btn pri" onClick={() => setGen(new Set([...gen, ...ditolak.map((x) => x.id)]))}><Wand2 size={16} /> Generate semua</button>}
          </div>
          {ditolak.length ? (
            <div className="tbl-wrap"><table className="tbl">
              <thead><tr><th>Tanggal</th><th>Server</th><th>MK internal → eksternal</th><th className="r">Nominal</th><th>Alasan ditolak</th><th>Solusi</th></tr></thead>
              <tbody>{iris(ditolak).map((x) => (
                <tr key={x.id}><td><TanggalPasangan x={x} /></td><td>{x.internal.server}</td><td><NamaBanding a={mkDari(x.internal)} b={mkDari(x.eksternal)} /></td><td className="r num">{rupiah(x.internal.nominal, false, uangDari(x.internal))}</td><td><span className="badge err">{x.alasan}</span></td>
                  <td>{gen.has(x.id) && <div style={{ marginBottom: 6 }}><span className={'badge ' + HASIL[x.saran.jenis][1]}>{HASIL[x.saran.jenis][0]}</span></div>}<button className="btn sm" onClick={() => { setGen(new Set(gen).add(x.id)); setGenLihat(x) }}>{gen.has(x.id) ? 'Lihat' : <><Wand2 size={13} /> Generate</>}</button></td></tr>
              ))}</tbody>
            </table></div>
          ) : <div className="empty">Tidak ada pasangan mirip yang ditolak di filter ini.</div>}
          {pager(ditolak)}
        </div>
      )}

      {genLihat && <GenerateModal x={genLihat} user={user} db={db} boleh={boleh} onTutup={() => setGenLihat(null)}
        onSelesai={() => { setGenLihat(null); toast('MK dikoreksi dan pasangan berhasil di-match. Hasilnya ada di "Sudah di-match".'); setSub('hasil'); muat(true) }}
        onPasangan={(edges) => {
          // kosongkan filter dulu supaya pasangannya pasti kelihatan
          const jelas = edges.length === 1 && usulan.unik.find((u) => u.id === edges[0].id)
          setGenLihat(null); setTingkat('Semua'); setQ(jelas ? String(edges[0].internal.id) : ''); setSub(jelas || edges.every((p) => usulan.unik.some((u) => u.id === p.id)) ? 'siap' : 'ambigu')
        }} />}
      {tinjau && <KonfirmasiModal pasangan={tinjau} user={user} db={db} onTutup={() => setTinjau(null)} onSelesai={(hasil) => {
        const ok = hasil.filter((h) => h.ok).length, gagal = hasil.filter((h) => !h.ok)
        if (ok) { toast(`${angka(ok)} pasangan berhasil di-match. Hasilnya ada di "Sudah di-match".`); setSub('hasil') }
        if (gagal.length) toast(`${gagal.length} gagal: ${[...new Set(gagal.map((g) => g.pesan))].join('; ')}`, 'err')
        setPilih(new Set()); setPilihAmbigu({}); setTinjau(null); muat(true)
      }} />}
    </>
  )
}

function PengajuanModal({ daftar, user, db, onTutup, onSelesai }) {
  const [tujuan, setTujuan] = useState('')
  const [catatan, setCatatan] = useState('')
  const [proses, setProses] = useState(false)
  const [galat, setGalat] = useState([])
  const total = jumlahUang(daftar, (x) => Math.abs(x.selisih), (x) => x.internal)
  const jalankan = async () => {
    setProses(true)
    const h = await ajukanSelisih(daftar, tujuan, catatan.trim(), user, db)
    setProses(false)
    const gagal = h.filter((x) => !x.ok)
    if (gagal.length && gagal.length === h.length) { setGalat(gagal); return }
    onSelesai(h.length - gagal.length, gagal.length, tujuan)
  }
  return (
    <Modal lebar judul={`Pengajuan cek ulang ${angka(daftar.length)} selisih nominal`} sub={`Total selisih ${rupiah(total)} · diajukan atas nama ${user.nama}`} onTutup={() => !proses && onTutup()}
      kaki={<><button className="btn" onClick={onTutup} disabled={proses}>Kembali</button><button className="btn pri" disabled={!tujuan || !catatan.trim() || proses} onClick={jalankan}>{proses ? <span className="spin" /> : <Send size={16} />} Ajukan{tujuan ? ' ke ' + tujuan : ''}</button></>}>
      <div className="tbl-wrap" style={{ maxHeight: 260 }}><table className="tbl">
        <thead><tr><th>Tanggal</th><th>Server</th><th>MK</th><th className="r">Internal</th><th className="r">Eksternal</th><th className="r">Selisih</th></tr></thead>
        <tbody>{daftar.map((x) => <tr key={x.id}><td>{tgl(x.internal.tanggal, false)}</td><td>{x.internal.server}</td><td className="mono">{x.mkInternal}</td><td className="r num">{rupiah(x.internal.nominal, false, uangDari(x.internal))}</td><td className="r num">{rupiah(x.eksternal.nominal, false, uangDari(x.eksternal))}</td><td className="r num" style={{ color: 'var(--err)', fontWeight: 800 }}>{x.selisih > 0 ? '+' : ''}{rupiah(x.selisih, false, uangDari(x.internal))}</td></tr>)}</tbody>
      </table></div>
      <div className="field" style={{ marginTop: 12 }}><label htmlFor="aj-t">Ajukan ke (wajib)</label>
        <select id="aj-t" value={tujuan} onChange={(e) => setTujuan(e.target.value)}><option value="">Pilih tujuan…</option>{TUJUAN_PENGAJUAN.map((t) => <option key={t} value={t}>{t}</option>)}</select>
      </div>
      <div className="field"><label htmlFor="aj-c">Catatan untuk tim yang mengecek (wajib)</label><textarea id="aj-c" rows={3} value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Contoh: mohon cek nominal di sisi eksternal, kemungkinan biaya admin belum dipotong" /></div>
      <div className="muted" style={{ fontSize: 12 }}>Transaksinya tetap Unmatched. Statusnya menjadi <b>Dalam pengajuan</b> sampai selisihnya dikonfirmasi, dan pengajuan bisa dibatalkan dari Riwayat Match.</div>
      {galat.length > 0 && <div className="err-box" style={{ marginTop: 10 }}>{galat.map((g) => <div key={g.id}>{g.pesan}</div>)}</div>}
    </Modal>
  )
}
function KonfirmasiSelisihModal({ daftar, user, db, onTutup, onSelesai }) {
  const [catatan, setCatatan] = useState('')
  const [setuju, setSetuju] = useState(false)
  const [proses, setProses] = useState(false)
  const [galat, setGalat] = useState([])
  const jalankan = async () => {
    setProses(true)
    const h = await konfirmasiSelisih(daftar, catatan.trim(), user, db)
    setProses(false)
    const gagal = h.filter((x) => !x.ok)
    if (gagal.length && gagal.length === h.length) { setGalat(gagal); return }
    onSelesai(h.length - gagal.length, gagal.length)
  }
  return (
    <Modal judul={`Konfirmasi ${angka(daftar.length)} selisih nominal`} sub="Nominal tidak bisa di-match. Konfirmasi hanya mencatat bahwa selisih ini sudah dicek." onTutup={() => !proses && onTutup()} lebar
      kaki={<><button className="btn" onClick={onTutup} disabled={proses}>Kembali</button><button className="btn ok" disabled={!setuju || !catatan.trim() || proses} onClick={jalankan}>{proses ? <span className="spin" /> : <CheckCircle2 size={16} />} Konfirmasi</button></>}>
      <div className="tbl-wrap" style={{ maxHeight: 260 }}><table className="tbl">
        <thead><tr><th>Tanggal</th><th>Server</th><th>BISNIS UNIT / OBJECTIVE NAME</th><th className="r">Internal</th><th className="r">Eksternal</th><th className="r">Selisih</th></tr></thead>
        <tbody>{daftar.map((x) => <tr key={x.id}><td>{tgl(x.internal.tanggal, false)}</td><td>{x.internal.server}</td><td className="mono">{x.internal.unit_kerja} / {x.internal.modul}</td><td className="r num">{rupiah(x.internal.nominal, false, uangDari(x.internal))}</td><td className="r num">{rupiah(x.eksternal.nominal, false, uangDari(x.eksternal))}</td><td className="r num" style={{ color: 'var(--err)', fontWeight: 800 }}>{x.selisih > 0 ? '+' : ''}{rupiah(x.selisih, false, uangDari(x.internal))}</td></tr>)}</tbody>
      </table></div>
      <div className="field" style={{ marginTop: 12 }}><label htmlFor="cn">Catatan hasil pengecekan (wajib)</label><textarea id="cn" rows={3} value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Contoh: selisih karena biaya admin, sudah dicek ke data sumber" /></div>
      <label className="row" style={{ gap: 8, alignItems: 'flex-start', fontSize: 13.5 }}><input type="checkbox" checked={setuju} onChange={(e) => setSetuju(e.target.checked)} style={{ marginTop: 3 }} /> Saya sudah mengecek setiap selisih di atas ke data sumber. Transaksinya tetap Unmatched dan tidak di-match.</label>
      {galat.length > 0 && <div className="err-box" style={{ marginTop: 10 }}>{galat.map((g) => <div key={g.id}>{g.pesan}</div>)}</div>}
    </Modal>
  )
}
function KonfirmasiModal({ pasangan, user, db, onTutup, onSelesai }) {
  const [yakin, setYakin] = useState(false)
  const [catatan, setCatatan] = useState('')
  const [alias, setAlias] = useState(true)
  const [proses, setProses] = useState(false)
  const total = jumlahUang(pasangan, (x) => x.internal.nominal, (x) => x.internal)
  const nPerlu = pasangan.filter((x) => x.tingkat !== 'Pasti').length
  const [cekPerlu, setCekPerlu] = useState(false)
  const semuaSama = pasangan.every((x) => Math.round(x.internal.nominal * 100) === Math.round(x.eksternal.nominal * 100))
  const jalankan = async () => {
    setProses(true)
    try { onSelesai(await konfirmasiMatch(pasangan, catatan, alias, user, db)) } catch (e) { onSelesai([{ ok: false, pesan: e.message }]) }
  }
  return (
    <Modal lebar judul="Konfirmasi match MK" sub={`${angka(pasangan.length)} pasangan · total ${rupiah(total)} · dicatat atas nama ${user.nama}`} onTutup={proses ? () => {} : onTutup}
      kaki={<>
        <button className="btn" onClick={onTutup} disabled={proses}>Kembali</button>
        <button className="btn ok" onClick={jalankan} disabled={!yakin || proses || !semuaSama || (nPerlu > 0 && !cekPerlu)}>{proses ? <span className="spin" /> : <CheckCircle2 size={16} />} Konfirmasi {angka(pasangan.length)} match</button>
      </>}>
      <div className="kpis" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}>
        <Kpi t="Pasangan" v={angka(pasangan.length)} s={`${angka(pasangan.length * 2)} baris berubah jadi Matched`} />
        <Kpi t="Total nominal" warna="ok" v={rupiah(total, true)} s="internal = eksternal" />
        <Kpi t="Perlu dicek" warna={nPerlu ? 'warn' : 'neu'} v={angka(nPerlu)} s={nPerlu ? 'periksa satu per satu' : 'semua pasti'} />
        <Kpi t="Nominal sama persis" warna={semuaSama ? 'ok' : 'err'} v={semuaSama ? 'Ya' : 'Tidak'} s="dicek ulang di database" />
      </div>
      <div className="tbl-wrap" style={{ maxHeight: 300, overflowY: 'auto', marginBottom: 14 }}>
        <table className="tbl">
          <thead><tr><th>Tanggal</th><th>Server</th><th>MK internal → eksternal</th><th className="r">Nominal</th><th>Tingkat</th></tr></thead>
          <tbody>{pasangan.map((x) => (
            <tr key={x.id}><td><TanggalPasangan x={x} /></td><td>{x.internal.server}</td><td><NamaBanding a={x.mkInternal} b={x.mkEksternal} />{x.tingkat !== 'Pasti' && <div className="why" style={{ marginTop: 4 }}>{x.alasan.filter((a) => PERHATIAN.test(a)).map((a) => <span key={a} className="w">{a}</span>)}</div>}</td><td className="r num">{rupiah(x.internal.nominal, false, uangDari(x.internal))}</td><td><Skor x={x} /></td></tr>
          ))}</tbody>
        </table>
      </div>
      <div className="field"><label htmlFor="cat">Catatan (opsional, masuk jejak audit)</label><textarea id="cat" rows={2} value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="mis. nama modul di file switching berubah sejak 1 Nov" /></div>
      <label className="check" style={{ background: 'var(--soft)', marginBottom: 8 }}><input type="checkbox" checked={alias} onChange={(e) => setAlias(e.target.checked)} /><span><b>Simpan pasangan MK sebagai alias.</b> Lain kali pasangan MK yang sama langsung dianggap Pasti. Nominal, tanggal, dan kode GL/cabang/mata uang tetap wajib sama.</span></label>
      <label className="check"><input type="checkbox" checked={yakin} onChange={(e) => setYakin(e.target.checked)} /><span>Saya sudah memeriksa bahwa kedua MK di atas merujuk ke proses rekon yang sama dan nominalnya sama persis. Saya bertanggung jawab atas match ini.</span></label>
      {nPerlu > 0 && <label className="check" style={{ marginTop: 8, background: 'var(--warn-bg, #fff6e0)' }}><input type="checkbox" checked={cekPerlu} onChange={(e) => setCekPerlu(e.target.checked)} /><span>Ada <b>{angka(nPerlu)}</b> pasangan "Perlu dicek" (kemungkinan salah ketik, tanggal beda, atau referensi beda). Saya sudah mengecek masing-masing ke sumber datanya.</span></label>}
    </Modal>
  )
}
