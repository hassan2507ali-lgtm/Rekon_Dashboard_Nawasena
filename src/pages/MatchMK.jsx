import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Download, Search, Check, Wand2, Send } from 'lucide-react'
import { bolehMatch, ajukanSelisih, TUJUAN_PENGAJUAN, konfirmasiMatch, kelompok, angka, rupiah, tgl, waktu, unduhCSV, konfirmasiSelisih, jumlahUang } from '../lib.js'
import { AMBANG_MIRIP, SERVER_REKON, mkDari, uangDari } from '../match.js'
import { tip } from '../tip.jsx'
import { W, SRV_HEX } from '../components/konstanta.js'
import { Kpi } from '../components/Kpi.jsx'
import { Modal } from '../components/Modal.jsx'
import { GenerateModal, HASIL } from '../components/GenerateModal.jsx'
import { StatusBadge } from '../components/Badge.jsx'
import { NamaBanding, Skor, Koreksi, Komponen } from '../components/KomponenMK.jsx'

export function MatchMK({ db, user, servers = SERVER_REKON, usulan, toleransi, setToleransi, fokus, setFokus, toast, muat }) {
  const [sub, setSub] = useState(fokus?.sub || 'siap')
  useEffect(() => { if (fokus?.sub) { setSub(fokus.sub); setFokus(null) } }, [fokus, setFokus])
  const [tingkat, setTingkat] = useState('Semua')
  const [q, setQ] = useState('')
  const [pilih, setPilih] = useState(() => new Set())
  const [batas, setBatas] = useState(50)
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
  const daftar = usulan.unik.filter((x) => (tingkat === 'Semua' || x.tingkat === tingkat) && cocok(x))
  const ambigu = usulan.ambigu.filter((g) => g.edges.some(cocok))
  const URUT_SARAN = { koreksi: 0, pasangan: 1, tolak: 2 } // yang bisa ditindaklanjuti di atas
  const ditolak = usulan.ditolak.filter(cocok).sort((a, b) => URUT_SARAN[a.saran.jenis] - URUT_SARAN[b.saran.jenis])
  // status selisih: belum -> dalam pengajuan (ASP / EDA) -> sudah dikonfirmasi
  const stNom = (x) => (x.konfirmasi ? 'sudah' : x.pengajuan ? 'ajuan' : 'belum')
  const nominal = usulan.selisihNominal.filter((x) => cocok(x) && (nomLihat === 'semua' || stNom(x) === nomLihat))
  const nomBisa = nominal.filter((x) => !x.konfirmasi).slice(0, 300)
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
        <details className="howto" open>
          <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Apa yang bisa dan tidak bisa di-match otomatis</summary>
          <div className="g2 bisa">
            <div><b className="ok-t">Bisa di-match (beda tulis MK)</b><ol>
              <li>MK sama persis, hanya batas BISNIS UNIT dan OBJECTIVE NAME beda: <span className="mono">GL_ALL_SUSPEND</span> + <span className="mono">19511501_CABANG_99102_EUR</span> = <span className="mono">GL_ALL_SUSPEND_19511501</span> + <span className="mono">CABANG_99102_EUR</span> (Pasti)</li>
              <li>Huruf besar-kecil: <span className="mono">gnc eco</span> = <span className="mono">GNC ECO</span></li>
              <li>Pemisah spasi / underscore / tanda baca: <span className="mono">GNC_ECO</span> = <span className="mono">GNC ECO</span></li>
              <li>Urutan kode tertukar: <span className="mono">WHO_19511601_99102_EUR</span> = <span className="mono">WHO_99102_19511601_EUR</span></li>
              <li>Singkatan baku: TARTUN = TARIK TUNAI, TRF = TRANSFER, TRANSK / TRANSAKSI = TRX</li>
              <li>Salah ketik kecil pada teks, mis. <span className="mono">MANDRII</span> seharusnya <span className="mono">MANDIRI</span> (Perlu dicek)</li>
              <li>Pasangan MK yang pernah dikonfirmasi dan disimpan sebagai alias</li>
              <li>Tanggal beda (berapa hari pun), kalau toleransi dipilih dan transaksi yang tanggalnya lebih awal masih OPEN, karena rekon bulk membawanya ke batch berikutnya. Pasangannya boleh OPEN atau CLOSED (Perlu dicek)</li>
            </ol></div>
            <div><b className="err-t">Tidak bisa di-match otomatis (cek Generate di Ditolak sistem)</b><ol>
              <li>Nominal berbeda, sekecil apa pun</li>
              <li>Nomor GL/GNC, kode cabang, atau mata uang berbeda</li>
              <li>Jenis rekon berbeda (TRX, SALDO, OBJ) atau kode H1/H2 dan angka lain berbeda</li>
              <li>Grup bisnis atau produk berbeda</li>
              <li>Beda server, atau server di luar {SERVER_REKON.join(', ')}</li>
              <li>MK eksternal adalah MK lain yang terdaftar di server itu</li>
              <li>Beda tanggal, tapi transaksi yang lebih awal sudah CLOSED atau status OPEN/CLOSED-nya kosong</li>
              <li>Lebih dari satu calon pasangan (dipilih manual)</li>
            </ol></div>
          </div>
          <div style={{ fontWeight: 700, marginTop: 8 }}>Aturan yang dipakai (semua wajib terpenuhi)</div>
          <ol>
            <li>Satu baris <b>internal</b> dan satu baris <b>eksternal</b>, keduanya masih <b>Unmatched</b>, di <b>server yang sama</b>, dan hanya di 3 server rekon: {SERVER_REKON.join(', ')}.</li>
            <li><b>Nominal sama persis</b> sampai sen. Selisih nominal tidak bisa di-match.</li>
            <li>Tanggal sama{toleransi ? ' (toleransi aktif: boleh beda tanggal kalau transaksi yang lebih awal masih OPEN dan pasangannya OPEN atau CLOSED; hasilnya otomatis jadi "Perlu dicek")' : ''}. Setelah di-match, kedua transaksi menjadi CLOSED.</li>
            <li>MK diurai jadi komponen. <b>Nomor GL/GNC, kode cabang, mata uang, jenis rekon (TRX/SALDO/OBJ), dan semua kode berangka (H1/H2, 1230, …) wajib sama persis.</b> Grup bisnis (GNC ECO, GNC ECO BATCH 2, GNC PPE, GNC YMHD) dan produk (PNPL, FEE BILLER, SUSPEND, QRIS, VISA, XL) juga wajib sama.</li>
            <li>MK eksternal bukan MK lain yang memang terdaftar di server itu.</li>
            <li><b>Pasti</b>: MK (BISNIS UNIT + "_" + OBJECTIVE NAME) sama persis walaupun pemisahan BISNIS UNIT / OBJECTIVE NAME beda, atau semua komponen sama dan bedanya hanya cara tulis (spasi/underscore, huruf besar-kecil, urutan kode, TARTUN = TARIK TUNAI, TRANSK = TRX), atau pasangan MK yang pernah dikonfirmasi (alias). <b>Perlu dicek</b>: teksnya beda sedikit (kemungkinan salah ketik, mirip ≥ {AMBANG_MIRIP * 100}%), tanggal beda, atau nomor referensi / Objective ID berbeda. Yang "Perlu dicek" harus dicentang satu per satu.</li>
            <li>Kalau satu transaksi punya lebih dari satu calon, tidak dipilihkan otomatis. Anda yang memilih di "Perlu pilih manual".</li>
          </ol>
          <div style={{ marginTop: 4 }}>Saat dikonfirmasi, database mengecek ulang status, server, nominal, tanggal, dan kode MK sebelum menyimpan, lalu mencatat siapa, kapan, dan catatannya di Riwayat Match. Match bisa dibatalkan dari Riwayat.</div>
        </details>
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
        <select value={toleransi} onChange={(e) => { setToleransi(Number(e.target.value)); setPilih(new Set()) }}>
          <option value={0}>Tanggal sama</option><option value={Infinity}>Termasuk transaksi OPEN beda tanggal</option>
        </select>
      </div>

      {sub === 'siap' && <>
        <div className="row" style={{ marginBottom: 10 }}>
          <div className="chips">{['Semua', 'Pasti', 'Perlu dicek'].map((t) => <button key={t} className="chip" aria-pressed={tingkat === t} onClick={() => setTingkat(t)}>{t}</button>)}</div>
          <span className="spacer" />
          <button className="btn sm" disabled={!boleh} onClick={() => setPilih(new Set(daftar.filter((x) => x.tingkat === 'Pasti').map((x) => x.id)))}>Pilih semua yang Pasti ({angka(daftar.filter((x) => x.tingkat === 'Pasti').length)})</button>
          <button className="btn sm" disabled={!pilih.size} onClick={() => setPilih(new Set())}>Kosongkan</button>
          <button className="btn sm" disabled={!daftar.length} onClick={() => unduhCSV('perbaikan_mk.csv', [
            ['Tanggal', (x) => x.k.tanggal], ['Server', (x) => x.k.server], ['ID eksternal', (x) => x.k.id], ['Bagian', (x) => x.r.bagian], ['Tertulis', (x) => x.r.salah], ['Seharusnya', (x) => x.r.benar], ['Yang salah', (x) => x.r.jenis], ['Tingkat', (x) => x.t],
          ], daftar.flatMap((x) => x.koreksi.map((r) => ({ k: x.eksternal, r, t: x.tingkat }))))}><Download size={14} /> Daftar perbaikan</button>
        </div>
        {!daftar.length && <div className="card empty"><b>Tidak ada usulan</b>Tidak ada pasangan MK di filter ini.</div>}
        {daftar.slice(0, batas).map((x) => (
          <label key={x.id} className={'mk ' + (pilih.has(x.id) ? 'on' : '')}>
            <input type="checkbox" checked={pilih.has(x.id)} disabled={!boleh} onChange={() => tog(x.id)} />
            <div className="c-tgl"><b>{tgl(x.internal.tanggal)}</b><div className="muted" style={{ fontSize: 12 }}>{x.internal.server}</div>{x.eksternal.tanggal !== x.internal.tanggal && <div className="badge warn">eks. {tgl(x.eksternal.tanggal, false)}</div>}</div>
            <div><NamaBanding a={x.mkInternal} b={x.mkEksternal} /><Koreksi daftar={x.koreksi} /><Komponen mk={x.mkInternal} /></div>
            <div><div className="nom">{rupiah(x.internal.nominal, false, uangDari(x.internal))}</div><div style={{ fontSize: 11.5, color: 'var(--ok-ink)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}><Check size={13} /> sama di kedua sisi</div></div>
            <div><Skor x={x} />{x.alias && <div className="badge acc" style={{ marginTop: 4 }}>alias</div>}</div>
            <div className="why">{x.alasan.map((a) => <span key={a} className={/berbeda|Selisih|salah ketik/.test(a) ? 'w' : ''}>{a}</span>)}{x.internal.referensi && <span className="mono">Ref {x.internal.referensi}{x.eksternal.referensi && x.eksternal.referensi !== x.internal.referensi ? ' ≠ ' + x.eksternal.referensi : ''}</span>}</div>
          </label>
        ))}
        {daftar.length > batas && <div style={{ textAlign: 'center' }}><button className="btn" onClick={() => setBatas(batas + 100)}>Tampilkan lebih banyak ({angka(daftar.length - batas)} lagi)</button></div>}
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
        {ambigu.map((g) => {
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
                      <div className="c-tgl mono">#{e.eksternal.id}</div>
                      <NamaBanding a={e.mkInternal} b={e.mkEksternal} />
                      <div className="nom">{rupiah(e.eksternal.nominal, false, uangDari(e.eksternal))}</div>
                      <div><Skor x={e} /></div>
                      <div className="why"><span>Ref {e.eksternal.referensi || '-'}</span>{e.eksternal.tanggal !== i.tanggal && <span className="w">tgl {tgl(e.eksternal.tanggal)}</span>}</div>
                    </label>
                  ))}
                  {pilihAmbigu[i.id] && <button className="btn sm" style={{ marginLeft: 16 }} onClick={() => setPilihAmbigu({ ...pilihAmbigu, [i.id]: null })}>Kosongkan pilihan</button>}
                </div>
              ))}
            </div>
          )
        })}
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
              <thead><tr><th>{boleh && nomLihat !== 'sudah' && <input type="checkbox" aria-label="Pilih semua" checked={nomBisa.length > 0 && nomBisa.every((x) => pilihN.has(x.id))} onChange={(e) => setPilihN(e.target.checked ? new Set(nomBisa.map((x) => x.id)) : new Set())} />}</th><th>Tanggal</th><th>Server</th><th>GL</th><th>BISNIS UNIT</th><th>OBJECTIVE NAME</th><th className="r">Internal</th><th className="r">Eksternal</th><th className="r">Selisih</th><th>Status</th></tr></thead>
              <tbody>{nominal.slice(0, 300).map((x) => (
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
          {nominal.length > 300 && <div className="pager">Menampilkan 300 dari {angka(nominal.length)}. Unduh Excel untuk daftar lengkap.</div>}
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
              <tbody>{ajuan.slice(0, 300).map((l) => (
                <tr key={l.id}>
                  <td>{waktu(l.waktu)}</td><td>{l.oleh}</td><td><b>{l.tujuan}</b></td><td>{l.server}</td><td><NamaBanding a={l.modul_internal} b={l.modul_eksternal} /></td>
                  <td className="r num">{rupiah(l.nominal, false, uangLog(l))}</td><td className="r num" style={{ color: 'var(--err)', fontWeight: 800 }}>{l.selisih > 0 ? '+' : ''}{rupiah(l.selisih, false, uangLog(l))}</td>
                  <td style={{ maxWidth: 220 }}>{l.catatan}</td>
                  <td>{selesaiAjuan.has(l.internal_id + ':' + l.eksternal_id) ? <span className="badge ok"><Check size={12} /> Selesai, dikonfirmasi</span> : <span className="badge acc"><Send size={11} /> Dalam pengajuan</span>}</td>
                </tr>
              ))}</tbody>
            </table></div>
          ) : <div className="empty"><b>Belum ada pengajuan</b>Klik Pengajuan di tab Selisih nominal untuk minta cek ulang ke ASP / EDA.</div>}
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
              <tbody>{hasil.slice(0, 300).map((l) => (
                <tr key={l.id}><td>{waktu(l.waktu)}</td><td>{l.oleh}</td><td>{l.server}</td><td><NamaBanding a={l.modul_internal} b={l.modul_eksternal} /></td><td className="r num">{rupiah(l.nominal, false, uangLog(l))}</td><td><StatusBadge s="Matched" /></td></tr>
              ))}</tbody>
            </table></div>
          ) : <div className="empty"><b>Belum ada</b>Belum ada pasangan yang dikonfirmasi. Pilih usulan di "Usulan siap", lalu Tinjau dan konfirmasi.</div>}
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
              <tbody>{ditolak.slice(0, 300).map((x) => (
                <tr key={x.id}><td>{tgl(x.internal.tanggal)}</td><td>{x.internal.server}</td><td><NamaBanding a={mkDari(x.internal)} b={mkDari(x.eksternal)} /></td><td className="r num">{rupiah(x.internal.nominal, false, uangDari(x.internal))}</td><td><span className="badge err">{x.alasan}</span></td>
                  <td>{gen.has(x.id) && <div style={{ marginBottom: 6 }}><span className={'badge ' + HASIL[x.saran.jenis][1]}>{HASIL[x.saran.jenis][0]}</span></div>}<button className="btn sm" onClick={() => { setGen(new Set(gen).add(x.id)); setGenLihat(x) }}>{gen.has(x.id) ? 'Lihat' : <><Wand2 size={13} /> Generate</>}</button></td></tr>
              ))}</tbody>
            </table></div>
          ) : <div className="empty">Tidak ada pasangan mirip yang ditolak di filter ini.</div>}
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
            <tr key={x.id}><td>{tgl(x.internal.tanggal)}</td><td>{x.internal.server}</td><td><NamaBanding a={x.mkInternal} b={x.mkEksternal} />{x.tingkat !== 'Pasti' && <div className="why" style={{ marginTop: 4 }}>{x.alasan.filter((a) => /berbeda|Selisih|salah ketik/.test(a)).map((a) => <span key={a} className="w">{a}</span>)}</div>}</td><td className="r num">{rupiah(x.internal.nominal, false, uangDari(x.internal))}</td><td><Skor x={x} /></td></tr>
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
