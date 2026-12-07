import { useEffect } from 'react'
import { X } from 'lucide-react'

export function Modal({ judul, sub, onTutup, children, kaki, lebar }) {
  useEffect(() => { const f = (e) => e.key === 'Escape' && onTutup(); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [onTutup])
  return (
    <div className="ovl" onClick={(e) => e.target === e.currentTarget && onTutup()}>
      <div className={'modal ' + (lebar ? 'lg' : '')} role="dialog" aria-modal="true">
        <div className="modal-h"><div><h3>{judul}</h3>{sub && <div className="sub">{sub}</div>}</div><button className="x" onClick={onTutup} aria-label="Tutup"><X /></button></div>
        <div className="modal-b">{children}</div>
        {kaki && <div className="modal-f">{kaki}</div>}
      </div>
    </div>
  )
}
