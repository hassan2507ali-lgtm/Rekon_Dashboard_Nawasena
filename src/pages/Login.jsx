import { useState } from 'react'
import { Lock, Mail, Eye, EyeOff, ShieldCheck, Zap, Bell, ArrowRight } from 'lucide-react'
import { MODE_DEMO, TAMPIL_AKUN_CONTOH, masuk, lupaSandi, daftarAkunDemo, SANDI_DEMO } from '../lib.js'

export function Login({ onMasuk }) {
  const [email, setEmail] = useState('')
  const [sandi, setSandi] = useState('')
  const [lihat, setLihat] = useState(false)
  const [galat, setGalat] = useState('')
  const [info, setInfo] = useState('')
  const [proses, setProses] = useState(false)
  const kirim = async (e) => {
    e.preventDefault(); setGalat(''); setInfo(''); setProses(true)
    try { onMasuk(await masuk(email, sandi)) } catch (er) { setGalat(er.message) } finally { setProses(false) }
  }
  const lupa = async () => {
    setGalat(''); setInfo('')
    if (!email) return setGalat('Isi email dulu, lalu klik "Lupa kata sandi".')
    try { await lupaSandi(email); setInfo(MODE_DEMO ? 'Mode demo: reset kata sandi tidak tersedia.' : 'Kalau email terdaftar, tautan reset kata sandi sudah dikirim.') } catch (er) { setGalat(er.message) }
  }
  return (
    <div className="login">
      <div className="login-l">
        <img src="/mandiri-logo.png" alt="Bank Mandiri" style={{ height: 96, width: 'auto', alignSelf: 'flex-start', margin: '-20px 0 0 -16px', filter: 'brightness(0) invert(1)' }} />
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div className="eyebrow" style={{ color: '#c9d6f7' }}>E-Channel Operation</div>
          <h1>Monitoring Rekonsiliasi IRS</h1>
          <p>Status modul, keterlambatan, dan hasil match/unmatch dari semua server rekon dalam satu tampilan.</p>
        </div>
        <div className="feat">
          <div><ShieldCheck size={18} /> Hanya user terverifikasi yang diaktifkan admin</div>
          <div><Zap size={18} /> Usulan match otomatis untuk nama modul tidak sesuai (MK)</div>
          <div><Bell size={18} /> Alert prioritas saat unmatch lewat SLA</div>
        </div>
      </div>
      <div className="login-r">
        <form className="login-box" onSubmit={kirim}>
          <h2>Masuk</h2>
          <p className="muted" style={{ marginTop: 0, marginBottom: 22 }}>Gunakan akun yang sudah diverifikasi dan diaktifkan admin.</p>
          {galat && <div className="err-box" role="alert">{galat}</div>}
          {info && <div className="info-box" style={{ marginTop: 0, marginBottom: 14 }}>{info}</div>}
          <div className="field">
            <label htmlFor="em">Email</label>
            <div style={{ position: 'relative' }}>
              <Mail size={18} className="muted" style={{ position: 'absolute', left: 12, top: 12 }} />
              <input id="em" type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@bankmandiri.co.id" style={{ width: '100%', paddingLeft: 38 }} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="pw">Kata sandi</label>
            <div style={{ position: 'relative' }}>
              <Lock size={18} className="muted" style={{ position: 'absolute', left: 12, top: 12 }} />
              <input id="pw" type={lihat ? 'text' : 'password'} required autoComplete="current-password" value={sandi} onChange={(e) => setSandi(e.target.value)} style={{ width: '100%', paddingLeft: 38, paddingRight: 40 }} />
              <button type="button" className="x" style={{ position: 'absolute', right: 4, top: 6 }} onClick={() => setLihat(!lihat)} aria-label="Lihat kata sandi">{lihat ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            </div>
          </div>
          <div className="row" style={{ justifyContent: 'flex-end', marginBottom: 16 }}>
            <button type="button" className="btn ghost sm" onClick={lupa}>Lupa kata sandi?</button>
          </div>
          <button className="btn pri" style={{ width: '100%', justifyContent: 'center', padding: '11px 14px', fontSize: 14 }} disabled={proses}>
            {proses ? <span className="spin" /> : <>Masuk <ArrowRight size={16} /></>}
          </button>
          {TAMPIL_AKUN_CONTOH && (
            <div className="info-box">
              {MODE_DEMO ? <><b>Mode demo</b> (offline, data contoh). Akun contoh</> : <b>Akun contoh</b>}, kata sandi <span className="mono">{SANDI_DEMO}</span>:
              <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
                {daftarAkunDemo.map((a) => <button type="button" key={a.email} className="btn sm" style={{ justifyContent: 'space-between' }} onClick={() => { setEmail(a.email); setSandi(SANDI_DEMO) }}><span className="mono">{a.email}</span><span className="badge acc">{a.peran}</span></button>)}
              </div>
            </div>
          )}
          <p className="muted" style={{ fontSize: 12, marginTop: 24 }}>Belum punya akun? Minta admin rekon ECO membuatkan dan mengaktifkan akun Anda. Pendaftaran mandiri tidak dibuka.</p>
        </form>
      </div>
    </div>
  )
}
