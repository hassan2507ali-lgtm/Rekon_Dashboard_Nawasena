import { useState } from 'react'
import { ArrowRight, Ban, Check, CheckCircle2, Wand2 } from 'lucide-react'
import { koreksiMatch, rupiah, tgl } from '../lib.js'
import { mkDari, uangDari } from '../match.js'
import { Modal } from './Modal.jsx'
import { NamaBanding, TanggalPasangan } from './KomponenMK.jsx'

// Hasil Generate untuk pasangan yang ditolak (aturannya di saranDitolak, match.js)
export const HASIL = { koreksi: ['Bisa dikoreksi', 'ok'], pasangan: ['Ada pasangan yang benar', 'acc'], tolak: ['Tetap ditolak', 'err'] }

export function GenerateModal({ x, user, db, boleh, onTutup, onSelesai, onPasangan }) {
  const [catatan, setCatatan] = useState('')
  const [proses, setProses] = useState(false)
  const [galat, setGalat] = useState('')
  const s = x.saran
  const tutup = () => !proses && onTutup()
  const jalankan = async () => {
    setProses(true); setGalat('')
    try { await koreksiMatch(x, catatan.trim(), user, db); onSelesai() } catch (e) { setGalat(e.message); setProses(false) }
  }
  return (
    <Modal lebar judul={<><Wand2 size={18} style={{ verticalAlign: -3 }} /> Hasil generate</>} sub={`${x.internal.server} · ${x.internal.tanggal === x.eksternal.tanggal ? tgl(x.internal.tanggal) + ' · ' : ''}${rupiah(x.internal.nominal, false, uangDari(x.internal))}`} onTutup={tutup}
      kaki={<>
        <button className="btn" onClick={tutup} disabled={proses}>Tutup</button>
        {s.jenis === 'pasangan' && <button className="btn pri" onClick={() => onPasangan(s.edges)}>Buka pasangan yang benar <ArrowRight size={16} /></button>}
        {s.jenis === 'koreksi' && boleh && <button className="btn ok" disabled={!catatan.trim() || proses} onClick={jalankan}>{proses ? <span className="spin" /> : <Check size={16} />} Koreksi & match</button>}
      </>}>
      <div className="row" style={{ marginBottom: 10 }}><span className={'badge ' + HASIL[s.jenis][1]}>{HASIL[s.jenis][0]}</span><span className="muted">Awalnya ditolak: {x.alasan}</span></div>
      <NamaBanding a={mkDari(x.internal)} b={mkDari(x.eksternal)} />
      {x.internal.tanggal !== x.eksternal.tanggal && <div style={{ marginTop: 8 }}><TanggalPasangan x={x} /></div>}

      {s.jenis === 'koreksi' && <>
        <div className="gen-box">
          <div className="sec-t">MK yang seharusnya</div>
          <div className="mono gen-mk">{s.benar}</div>
          <div className="muted">MK sisi {s.acuan === 'INTERNAL' ? 'eksternal' : 'internal'} akan diubah mengikuti sisi {s.acuan.toLowerCase()}.</div>
        </div>
        <table className="tbl" style={{ marginBottom: 12 }}>
          <thead><tr><th>Bagian</th><th>Salah</th><th>Seharusnya</th></tr></thead>
          <tbody>{s.beda.map((r) => <tr key={r.label}><td>{r.label}</td><td className="mono err-t">{r.salah || '(tidak ada)'}</td><td className="mono ok-t"><b>{r.benar || '(tidak ada)'}</b></td></tr>)}</tbody>
        </table>
        <div className="sec-t">Buktinya</div>
        <ul className="gen-bukti">{s.bukti.map((b) => <li key={b}><CheckCircle2 size={14} color="var(--ok)" /> {b}</li>)}</ul>
        {boleh ? <div className="field"><label htmlFor="gen-cat">Alasan koreksi (wajib)</label><textarea id="gen-cat" rows={2} value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Mis. sudah dicek ke file sumber, kode GL salah input" /></div>
          : <div className="howto">Peran viewer hanya bisa melihat. Koreksi dilakukan operator atau admin.</div>}
        {boleh && <div className="muted" style={{ fontSize: 12 }}>Cek ke data sumber sebelum melanjutkan. Koreksi tercatat di Riwayat Match atas nama {user.nama} dan bisa dibatalkan.</div>}
      </>}

      {s.jenis === 'pasangan' && <div className="gen-box">
        <div className="sec-t">Bukan pasangannya. {s.edges.length > 1 ? 'Calon yang benar' : 'Yang benar'}</div>
        {s.edges.slice(0, 5).map((p) => <div key={p.id} className="gen-p"><NamaBanding a={p.mkInternal} b={p.mkEksternal} /><span className="muted">ID {p.internal.id} dan {p.eksternal.id}</span></div>)}
        {s.edges.length > 5 && <div className="muted">dan {s.edges.length - 5} calon lain</div>}
      </div>}

      {s.jenis === 'tolak' && <div className="gen-box err"><Ban size={18} color="var(--err)" /><div><b>Tidak bisa di-match.</b> {s.alasan}</div></div>}
      {galat && <div className="err-box" style={{ marginTop: 10 }}>{galat}</div>}
    </Modal>
  )
}
