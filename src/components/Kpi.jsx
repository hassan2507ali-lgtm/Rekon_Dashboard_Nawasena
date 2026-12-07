import { tip } from '../tip.jsx'

export function Kpi({ t, v, s, warna = '', onClick, tp }) {
  const Tag = onClick ? 'button' : 'div'
  return <Tag className={'kpi ' + warna} onClick={onClick} {...tip(tp)}><div className="t">{t}</div><div className="v">{v}</div><div className="s">{s}</div></Tag>
}
