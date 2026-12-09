import { useMemo, useState } from 'react'
import { Download, Undo2 } from 'lucide-react'
import { bolehMatch, batalkanMatch, rupiah, waktu, unduhCSV } from '../lib.js'
import { uangDari } from '../match.js'
import { Modal } from '../components/Modal.jsx'

export function Riwayat({ db, user, toast, muat }) {
  const [q, setQ] = useState('')
  const [batal, setBatal] = useState(null)
  const [alasan, setAlasan] = useState('')
  const [proses, setProses] = useState(false)
  const perId = useMemo(() => new Map(db.trx.map((t) => [t.id, t])), [db])
  const uangLog = (l) => uangDari(perId.get(l.internal_id) || { mk: l.modul_internal })
  const boleh = bolehMatch(user)
  const rows = db.log.filter((l) => !q || [l.oleh, l.modul_internal, l.modul_eksternal, l.server, l.catatan].some((v) => String(v || '').toLowerCase().includes(q.toLowerCase())))
  const jalankan = async () => {
    setProses(true)
    try { await batalkanMatch(batal.id, alasan, user, db); toast(batal.aksi === 'PENGAJUAN_NOMINAL' ? 'Pengajuan dibatalkan. Selisih kembali belum dikonfirmasi.' : batal.aksi === 'KONFIRMASI_NOMINAL' ? 'Konfirmasi selisih dibatalkan. Selisih kembali belum dikonfirmasi.' : 'Match dibatalkan. Kedua transaksi kembali Unmatched.'); setBatal(null); setAlasan(''); muat(true) } catch (e) { toast(e.message, 'err') } finally { setProses(false) }
  }
  return (
    <div className="card">
      <div className="card-h">
        <div><h2>Riwayat match (jejak audit)</h2><div className="sub">Setiap match MK, konfirmasi selisih nominal, dan pembatalannya tercatat: siapa, kapan, pasangan mana, dan catatannya.</div></div>
        <div className="row"><input type="search" placeholder="Cari user, modul, catatan…" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn sm" disabled={!rows.length} onClick={() => unduhCSV('riwayat_match.csv', [['Waktu', (l) => l.waktu], ['Oleh', (l) => l.oleh], ['Aksi', (l) => l.aksi], ['Tujuan', (l) => l.tujuan], ['Server', (l) => l.server], ['ID internal', (l) => l.internal_id], ['Modul internal', (l) => l.modul_internal], ['ID eksternal', (l) => l.eksternal_id], ['Modul eksternal', (l) => l.modul_eksternal], ['CUR', uangLog], ['Nominal', (l) => l.nominal], ['Tanggal trx', (l) => l.tanggal], ['Skor', (l) => l.skor], ['MK hasil koreksi', (l) => l.koreksi?.mk_benar || ''], ['Catatan', (l) => l.catatan], ['Dibatalkan', (l) => (l.dibatalkan ? 'ya' : '')]], rows)}><Download size={14} /> Excel</button></div>
      </div>
      {!rows.length ? <div className="empty"><b>Belum ada riwayat</b>Match MK yang dikonfirmasi akan muncul di sini.</div> : (
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>Waktu</th><th>Oleh</th><th>Aksi</th><th>Server</th><th>Modul internal → eksternal</th><th className="r">Nominal</th><th>Catatan</th><th></th></tr></thead>
          <tbody>{rows.map((l) => (
            <tr key={l.id}>
              <td>{waktu(l.waktu)}</td><td>{l.oleh}</td>
              <td>{l.aksi === 'MATCH_MK' ? <span className={'badge ' + (l.dibatalkan ? 'mut' : 'ok')}>{l.dibatalkan ? 'Match (dibatalkan)' : l.koreksi ? 'Koreksi + match MK' : 'Match MK'}</span> : l.aksi === 'PENGAJUAN_NOMINAL' ? <span className={'badge ' + (l.dibatalkan ? 'mut' : 'acc')}>{l.dibatalkan ? 'Pengajuan (dibatalkan)' : 'Pengajuan ke ' + l.tujuan}</span> : l.aksi === 'KONFIRMASI_NOMINAL' ? <span className={'badge ' + (l.dibatalkan ? 'mut' : 'or')}>{l.dibatalkan ? 'Konfirmasi selisih (dibatalkan)' : 'Konfirmasi selisih nominal'}</span> : <span className="badge warn"><Undo2 size={11} /> Batal</span>}</td>
              <td>{l.server}</td><td className="mono">{l.modul_internal}<div className="muted">→ {l.modul_eksternal}</div>{l.koreksi && <div className="ok-t">MK {l.koreksi.sisi.toLowerCase()} dikoreksi jadi {l.koreksi.mk_benar}</div>}</td><td className="r num">{rupiah(l.nominal, false, uangLog(l))}{['KONFIRMASI_NOMINAL', 'PENGAJUAN_NOMINAL'].includes(l.aksi) && l.selisih != null && <div style={{ color: 'var(--err)', fontSize: 12 }}>selisih {l.selisih > 0 ? '+' : ''}{rupiah(l.selisih, false, uangLog(l))}</div>}</td>
              <td style={{ maxWidth: 240 }}>{l.catatan || <span className="muted">-</span>}</td>
              <td>{['MATCH_MK', 'KONFIRMASI_NOMINAL', 'PENGAJUAN_NOMINAL'].includes(l.aksi) && !l.dibatalkan && boleh && <button className="btn sm" onClick={() => setBatal(l)}><Undo2 size={13} /> Batalkan</button>}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      {batal && (
        <Modal judul={batal.aksi === 'PENGAJUAN_NOMINAL' ? 'Batalkan pengajuan ke ' + batal.tujuan + '?' : batal.aksi === 'KONFIRMASI_NOMINAL' ? 'Batalkan konfirmasi selisih?' : 'Batalkan match?'} sub={`${batal.modul_internal} → ${batal.modul_eksternal} · ${rupiah(batal.nominal, false, uangLog(batal))}`} onTutup={() => !proses && setBatal(null)}
          kaki={<><button className="btn" onClick={() => setBatal(null)} disabled={proses}>Kembali</button><button className="btn pri" style={{ background: 'var(--err)', borderColor: 'var(--err)' }} disabled={!alasan.trim() || proses} onClick={jalankan}>{proses ? <span className="spin" /> : <Undo2 size={16} />} Batalkan</button></>}>
          <p style={{ marginTop: 0 }}>{batal.aksi === 'PENGAJUAN_NOMINAL' ? <>Pengajuan ini ditarik dan selisihnya kembali <b>belum dikonfirmasi</b>. Transaksinya tetap Unmatched.</> : batal.aksi === 'KONFIRMASI_NOMINAL' ? <>Selisih ini akan kembali <b>belum dikonfirmasi</b>. Transaksinya tetap Unmatched.</> : <>Kedua transaksi akan kembali menjadi <b>Unmatched</b>.</>} Pembatalan tercatat di riwayat.</p>
          <div className="field"><label htmlFor="al">Alasan pembatalan (wajib)</label><textarea id="al" rows={3} value={alasan} onChange={(e) => setAlasan(e.target.value)} /></div>
        </Modal>
      )}
    </div>
  )
}
