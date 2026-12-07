import { angka } from '../lib.js'

export function Pager({ hal, setHal, total, per }) {
  const n = Math.max(1, Math.ceil(total / per))
  if (total <= per) return <div className="pager">{angka(total)} baris</div>
  return (
    <div className="pager">
      <span>{angka(hal * per + 1)}–{angka(Math.min(total, (hal + 1) * per))} dari {angka(total)}</span>
      <button className="btn sm" disabled={hal === 0} onClick={() => setHal(0)}>«</button>
      <button className="btn sm" disabled={hal === 0} onClick={() => setHal(hal - 1)}>‹ Sebelumnya</button>
      <span>Hal. {hal + 1} / {n}</span>
      <button className="btn sm" disabled={hal >= n - 1} onClick={() => setHal(hal + 1)}>Berikutnya ›</button>
      <button className="btn sm" disabled={hal >= n - 1} onClick={() => setHal(n - 1)}>»</button>
    </div>
  )
}
