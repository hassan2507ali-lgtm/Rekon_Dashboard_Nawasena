import { CheckCircle2, AlertTriangle } from 'lucide-react'
import { SLA } from '../lib.js'

export function StatusBadge({ s }) {
  return s === 'Matched' ? <span className="badge ok"><CheckCircle2 size={12} />Matched</span> : <span className="badge err"><AlertTriangle size={12} />Unmatched</span>
}
export function Umur({ hari }) {
  if (hari > SLA.kritis) return <span className="badge err">{hari} hari · lewat SLA</span>
  if (hari >= SLA.peringatan) return <span className="badge warn">{hari} hari</span>
  return <span className="badge mut">hari ini</span>
}
