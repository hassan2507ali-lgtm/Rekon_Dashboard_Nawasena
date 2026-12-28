import { ChevronDown, ChevronUp } from 'lucide-react'

/** Tombol buka/ciutkan isi sebuah kartu. */
export function TombolLipat({ buka, onKlik, nama }) {
  return <button className="btn" aria-expanded={buka} aria-label={`${buka ? 'Ciutkan' : 'Buka'} ${nama}`} onClick={onKlik}>{buka ? <ChevronUp size={16} /> : <ChevronDown size={16} />} {buka ? 'Ciutkan' : 'Buka'}</button>
}
