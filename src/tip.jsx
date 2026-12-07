// Tooltip detail yang muncul saat kursor diarahkan ke grafik, batang, kartu, atau segmen.
// Pakai: <div {...tip({ judul, sub, baris: [{ w: warna, l: label, v: nilai }], catatan })}>
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

let setter = null
const tampil = (c, x, y) => setter && setter({ c, x, y })
const sembunyi = () => setter && setter(null)

export function tip(c) {
  if (!c) return {}
  return {
    onMouseEnter: (e) => tampil(c, e.clientX, e.clientY),
    onMouseMove: (e) => tampil(c, e.clientX, e.clientY),
    onMouseLeave: sembunyi,
    onFocus: (e) => { const r = e.currentTarget.getBoundingClientRect(); tampil(c, r.left + r.width / 2, r.top) },
    onBlur: sembunyi,
  }
}

export function TipLayer() {
  const [s, setS] = useState(null)
  const ref = useRef(null)
  const [pos, setPos] = useState({ left: -9999, top: -9999 })
  useEffect(() => {
    setter = setS
    const h = () => setS(null)
    window.addEventListener('scroll', h, true)
    window.addEventListener('mousedown', h)
    window.addEventListener('blur', h)
    return () => { setter = null; window.removeEventListener('scroll', h, true); window.removeEventListener('mousedown', h); window.removeEventListener('blur', h) }
  }, [])
  useLayoutEffect(() => {
    if (!s || !ref.current) return
    const w = ref.current.offsetWidth, h = ref.current.offsetHeight, vw = window.innerWidth, vh = window.innerHeight, g = 14
    let left = s.x + g, top = s.y - h - g
    if (left + w > vw - 8) left = s.x - w - g
    if (left < 8) left = Math.max(8, Math.min(vw - w - 8, s.x - w / 2))
    if (top < 8) top = s.y + g
    if (top + h > vh - 8) top = vh - h - 8
    setPos({ left, top })
  }, [s])
  if (!s) return null
  const { judul, sub, baris = [], catatan } = s.c
  return (
    <div ref={ref} className="htip" role="tooltip" style={pos}>
      {judul && <div className="htip-j">{judul}</div>}
      {sub && <div className="htip-s">{sub}</div>}
      {baris.length > 0 && <div className="htip-b">{baris.filter(Boolean).map((b, k) => (
        <div key={k} className="htip-r">{b.w ? <i style={{ background: b.w }} /> : <i className="kosong" />}<span>{b.l}</span><b>{b.v}</b></div>
      ))}</div>}
      {catatan && <div className="htip-c">{catatan}</div>}
    </div>
  )
}
