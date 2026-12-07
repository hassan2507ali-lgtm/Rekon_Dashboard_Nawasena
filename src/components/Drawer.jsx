import { useEffect } from 'react'
import { X } from 'lucide-react'

export function Drawer({ judul, sub, onTutup, children }) {
  useEffect(() => { const f = (e) => e.key === 'Escape' && onTutup(); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [onTutup])
  return (
    <>
      <div className="ovl" style={{ background: 'rgba(10,17,40,.35)' }} onClick={onTutup} />
      <aside className="drawer" role="dialog" aria-modal="true">
        <div className="modal-h"><div><h3>{judul}</h3>{sub && <div className="sub">{sub}</div>}</div><button className="x" onClick={onTutup} aria-label="Tutup"><X /></button></div>
        <div className="modal-b" style={{ flex: 1 }}>{children}</div>
      </aside>
    </>
  )
}
