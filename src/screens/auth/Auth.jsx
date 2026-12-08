import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, Link, Navigate } from 'react-router-dom';
import { Mail, ShieldCheck, Users, HandHeart, Clock, Ban, LogOut, IdCard } from 'lucide-react';
import { Logo, useApp, useT, useAction, useData, Btn, Field, PhotoPicker, Alert, SimTag } from '../../ui.jsx';
import { LANG_LIST, getLang } from '../../i18n/index.js';
import * as api from '../../services/api.js';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../../seed.js';
import { db } from '../../db.js';
import { PROVINCES, districtsOf, presetAreas } from '../../logic/places.js';

export function Splash({ user }) {
  const nav = useNavigate();
  useEffect(() => {
    const id = setTimeout(() => {
      if (!getLang()) nav('/language', { replace: true });
      else if (!user) nav('/welcome', { replace: true });
      else nav(user.role === 'admin' ? '/admin' : '/home', { replace: true });
    }, 900);
    return () => clearTimeout(id);
  }, [user, nav]);
  return (
    <main className="screen no-nav" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18 }}>
      <Logo size={72} />
      <p className="muted center">Borrow from neighbours you trust.<br /><span lang="ur" style={{ fontFamily: 'var(--font-ur)' }}>اپنے پڑوسیوں سے ادھار لیں</span></p>
      <span className="spinner" aria-label="loading" />
    </main>
  );
}

// First screen in the Figma file: pick a language.
export function LanguagePick() {
  const { setLang } = useApp();
  const nav = useNavigate();
  const choose = (c) => { setLang(c); nav('/welcome', { replace: true }); };
  return (
    <main className="screen no-nav" style={{ paddingTop: 70 }}>
      <div className="center"><Logo size={64} /></div>
      <p style={{ marginTop: 40, fontSize: 17 }}>Borrow from your neighbours you can trust!</p>
      <p lang="ur" dir="rtl" style={{ fontFamily: 'var(--font-ur)', fontSize: 18 }}>اپنے پڑوسیوں سے ادھار لیں</p>
      <p className="muted small center" style={{ marginTop: 50 }}>Choose your language · اپنی زبان چنیں</p>
      <div className="lang-pick mt">
        {LANG_LIST.map((l) => (
          <button key={l.code} className="btn outline" onClick={() => choose(l.code)} lang={l.code === 'ur' ? 'ur' : 'en'} style={l.code === 'ur' ? { fontFamily: 'var(--font-ur)', fontSize: 18 } : null}>{l.native}</button>
        ))}
      </div>
    </main>
  );
}

export function Onboarding() {
  const t = useT();
  const nav = useNavigate();
  const [i, setI] = useState(0);
  const slides = [
    [Users, 'ob1t', 'ob1b'],
    [ShieldCheck, 'ob2t', 'ob2b'],
    [HandHeart, 'ob3t', 'ob3b'],
  ];
  const [Icon, title, body] = slides[i];
  return (
    <main className="screen no-nav" style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <div className="row between"><span /><button className="btn ghost" onClick={() => nav('/settings/language')}>{t('language')}</button></div>
      <div className="center" style={{ marginTop: 20 }}><Logo size={56} /></div>
      <div className="center" style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        <div className="hero-ic green"><Icon size={44} /></div>
        <h1>{t(title)}</h1>
        <p className="muted">{t(body)}</p>
        <div className="row" style={{ justifyContent: 'center', gap: 6, marginTop: 10 }} aria-label={t('stepOf', { n: i + 1, total: 3 })}>
          {slides.map((_, k) => <span key={k} style={{ width: k === i ? 22 : 8, height: 8, borderRadius: 4, background: k === i ? 'var(--green)' : '#D5CFC4', transition: 'width .2s' }} />)}
        </div>
      </div>
      <div className="col">
        {i < 2 ? (
          <>
            <button className="btn" onClick={() => setI(i + 1)}>{t('next')}</button>
            <button className="btn ghost" style={{ width: '100%' }} onClick={() => setI(2)}>{t('skip')}</button>
          </>
        ) : (
          <>
            <button className="btn" onClick={() => nav('/signup')}>{t('createAccount')}</button>
            <button className="btn outline" onClick={() => nav('/login')}>{t('login')}</button>
            <a className="btn ghost" style={{ width: '100%' }} href="duo.html">{t('twoPhones')}</a>
          </>
        )}
      </div>
    </main>
  );
}

export function Login() {
  // Figma: "Enter your email" → Send Code → OTP Verification. No password.
  const t = useT();
  const nav = useNavigate();
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(null);
  const [err, setErr] = useState(null);
  const [run, busy] = useAction();
  const send = async () => { setErr(null); try { setSent(await run(() => api.sendOtp(email, 'login'))); setStep(2); setCode(''); } catch (e) { setErr(e); } };
  return (
    <main className="screen no-nav">
      <div className="row"><button className="btn ghost" onClick={() => (step === 2 ? setStep(1) : nav('/welcome'))}>← {t('back')}</button></div>
      <div className="center" style={{ marginTop: 30 }}><Logo size={56} /></div>
      {step === 1 ? (
        <>
          <h1 className="mt">{t('enterEmail')}</h1>
          <Field label={t('emailAddress')} id="email">
            <input id="email" className="input" type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" />
          </Field>
          {err && <div className="mb"><Alert kind="red">{t(err.key, err.params)}</Alert></div>}
          <Btn busy={busy} disabled={!email} onClick={send}>{t('sendCode')}</Btn>
          <p className="center small mt">{t('noAccount')} <Link to="/signup">{t('createAccount')}</Link></p>
        </>
      ) : (
        <>
          <h1 className="center mt">{t('otpTitle')}</h1>
          <p className="muted center">{t('otpSub', { email })}</p>
          <OtpBoxes value={code} onChange={setCode} bad={!!err} />
          {err && <p className="center small" style={{ color: 'var(--danger)' }} role="alert">{t(err.key, err.params)}</p>}
          <Resend onResend={send} />
          <Btn busy={busy} disabled={code.length !== 4} onClick={async () => {
            setErr(null);
            try { const u = await run(() => api.loginWithCode(email, code)); nav(u.role === 'admin' ? '/admin' : '/home', { replace: true }); } catch (e) { setErr(e); }
          }}>{t('verifyOtp')}</Btn>
          <DemoInbox code={sent?.code} email={sent?.email} />
        </>
      )}
    </main>
  );
}

export function SignUp() {
  // Figma: Welcome On Board (details) → Enter your email → OTP Verification → CNIC / Form-B
  const t = useT();
  const nav = useNavigate();
  const circles = useData(() => api.listCircles()).data || [];
  const [step, setStep] = useState(1);
  const [f, setF] = useState({ name: '', dob: '', circleId: '', room: '' });
  const [province, setProvince] = useState('');
  const [district, setDistrict] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(null);
  const [err, setErr] = useState(null);
  const [errs, setErrs] = useState({});
  const [run, busy] = useAction();
  const [areaKey, setAreaKey] = useState('');
  const [otherArea, setOtherArea] = useState('');
  const districts = districtsOf(province);
  // areas = neighbourhoods already on Saanjh in this district + common ones from the list
  const existing = circles.filter((c) => c.province === province && c.district === district);
  const names = new Set(existing.map((c) => c.name.split(',')[0]));
  const areaOptions = [
    ...existing.map((c) => ({ key: 'c' + c.id, label: c.name.split(',')[0] })),
    ...presetAreas(province, district).filter((a) => !names.has(a)).map((a) => ({ key: 'a' + a, label: a })),
  ].sort((a, b) => a.label.localeCompare(b.label));
  const details = {
    ...f, province, district,
    circleId: areaKey.startsWith('c') ? Number(areaKey.slice(1)) : '',
    areaName: areaKey.startsWith('a') ? areaKey.slice(1) : areaKey === 'other' ? otherArea : '',
  };
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); if (errs[k]) setErrs({ ...errs, [k]: null }); };
  const send = async () => { setErr(null); try { setSent(await run(() => api.sendOtp(email, 'signup'))); setStep(3); setCode(''); } catch (e) { setErr(e); } };

  if (step === 1) {
    return (
      <main className="screen no-nav">
        <div className="row"><button className="btn ghost" onClick={() => nav('/welcome')}>← {t('back')}</button></div>
        <div className="center" style={{ marginTop: 10 }}><Logo size={48} /></div>
        <h1 className="center">{t('welcomeOnBoard')}</h1>
        <p className="muted center small">{t('signupSub')}</p>
        <form className="mt" noValidate onSubmit={(e) => { e.preventDefault(); try { api.validateDetails(details); setStep(2); } catch (ex) { setErrs(ex.fields || {}); } }}>
          <Field label={t('fullName')} error={errs.name} id="nm"><input id="nm" className={`input ${errs.name ? 'err' : ''}`} value={f.name} onChange={set('name')} autoComplete="name" /></Field>
          <Field label={t('dob')} error={errs.dob} id="db"><input id="db" type="date" className={`input ${errs.dob ? 'err' : ''}`} value={f.dob} onChange={set('dob')} /></Field>
          <Field label={t('province')} id="pv">
            <select id="pv" className="input" value={province} onChange={(e) => { setProvince(e.target.value); setDistrict(''); setAreaKey(''); }}>
              <option value="">{t('selectProvince')}</option>
              {PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </Field>
          <Field label={t('district')} id="ds">
            <select id="ds" className="input" value={district} disabled={!province} onChange={(e) => { setDistrict(e.target.value); setAreaKey(''); }}>
              <option value="">{t('selectDistrict')}</option>
              {districts.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </Field>
          <Field label={t('yourCircle')} error={errs.circleId} hint={t('circleHint')} id="cr">
            <select id="cr" className={`input ${errs.circleId ? 'err' : ''}`} value={areaKey} disabled={!district} onChange={(e) => { setAreaKey(e.target.value); if (errs.circleId) setErrs({ ...errs, circleId: null }); }}>
              <option value="">{t('selectCircle')}</option>
              {areaOptions.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
              <option value="other">{t('otherArea')}</option>
            </select>
          </Field>
          {areaKey === 'other' && (
            <Field label={t('typeArea')} hint={t('newAreaNote')} id="oa"><input id="oa" className="input" value={otherArea} onChange={(e) => setOtherArea(e.target.value)} placeholder={t('areaPh')} /></Field>
          )}
          <Field label={t('roomNumber')} error={errs.room} hint={t('roomHint')} id="rm"><input id="rm" className={`input ${errs.room ? 'err' : ''}`} value={f.room} onChange={set('room')} placeholder="House 12, Street 4, Sector E-3" /></Field>
          <div className="row between mt">
            <Link to="/login" className="small">{t('haveAccount')}</Link>
            <button type="submit" className="btn" style={{ width: 'auto', padding: '12px 28px' }}>{t('go')}</button>
          </div>
        </form>
      </main>
    );
  }
  return (
    <main className="screen no-nav">
      <div className="row"><button className="btn ghost" onClick={() => setStep(step - 1)}>← {t('back')}</button></div>
      <div className="center"><Logo size={48} /></div>
      {step === 2 ? (
        <>
          <h1 className="mt">{t('enterEmail')}</h1>
          <Field label={t('emailAddress')} hint={t('uniEmailHint')} id="em"><input id="em" className="input" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" /></Field>
          {err && <div className="mb"><Alert kind="red">{t(err.key, err.params)}</Alert></div>}
          <Btn busy={busy} disabled={!email} onClick={send}>{t('sendCode')}</Btn>
        </>
      ) : (
        <>
          <h1 className="center mt">{t('otpTitle')}</h1>
          <p className="muted center">{t('otpSub', { email })}</p>
          <OtpBoxes value={code} onChange={setCode} bad={!!err} />
          {err && <p className="center small" style={{ color: 'var(--danger)' }} role="alert">{t(err.key, err.params)}</p>}
          <Resend onResend={send} />
          <Btn busy={busy} disabled={code.length !== 4} onClick={async () => {
            setErr(null);
            try { await run(() => api.signUpWithCode(details, email, code), 'emailVerified'); nav('/verify-id', { replace: true }); } catch (e) { setErr(e); }
          }}>{t('verifyOtp')}</Btn>
          <DemoInbox code={sent?.code} email={sent?.email} />
        </>
      )}
    </main>
  );
}

function Resend({ onResend }) {
  const t = useT();
  const [left, restart] = useResend();
  return <p className="center small mt">{left > 0 ? t('resendIn', { s: String(left).padStart(2, '0') }) : <button className="btn ghost" onClick={() => { onResend(); restart(); }}>{t('resendCode')}</button>}</p>;
}

// Simulated inbox banner: no real email is sent in this academic prototype.
function DemoInbox({ code, email }) {
  const t = useT();
  if (!code) return null;
  return (
    <div className="alert mustard mt" role="status">
      <Mail size={18} />
      <div>
        <div className="row between"><strong>{t('demoInbox')}</strong><SimTag /></div>
        <div className="small">{t('demoInboxBody', { email })}</div>
        <div className="num" style={{ fontSize: 22, fontWeight: 700, letterSpacing: 6 }}>{code}</div>
      </div>
    </div>
  );
}

function OtpBoxes({ value, onChange, bad }) {
  const refs = [useRef(), useRef(), useRef(), useRef()];
  const t = useT();
  const digits = (value + '    ').slice(0, 4).split('');
  const set = (i, d) => {
    const v = d.replace(/\D/g, '');
    if (v.length > 1) { onChange(v.slice(0, 4)); refs[Math.min(3, v.length - 1)].current?.focus(); return; }
    const arr = digits.map((x) => x.trim());
    arr[i] = v;
    onChange(arr.join(''));
    if (v && i < 3) refs[i + 1].current.focus();
  };
  return (
    <div className={`otp ${bad ? 'bad' : ''}`}>
      {digits.map((d, i) => (
        <input key={i} ref={refs[i]} inputMode="numeric" maxLength={4} aria-label={t('digitN', { n: i + 1 })} value={d.trim()}
          onChange={(e) => set(i, e.target.value)} onKeyDown={(e) => { if (e.key === 'Backspace' && !d.trim() && i) refs[i - 1].current.focus(); }} />
      ))}
    </div>
  );
}

function useResend(sec = 30) {
  const [left, setLeft] = useState(sec);
  useEffect(() => { if (left <= 0) return undefined; const id = setTimeout(() => setLeft(left - 1), 1000); return () => clearTimeout(id); }, [left]);
  return [left, () => setLeft(sec)];
}

export function OtpVerify() {
  const t = useT();
  const nav = useNavigate();
  const { user } = useApp();
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(null);
  const [err, setErr] = useState(null);
  const [left, restart] = useResend();
  const [run, busy] = useAction();
  useEffect(() => { if (user) api.sendOtp(user.email, 'signup').then(setSent); }, [user?.email]);
  if (user && user.verification !== 'unverified') return <Navigate to="/verify-id" replace />;
  const verify = async () => {
    setErr(null);
    try { await run(() => api.verifyEmail(code), 'emailVerified'); nav('/verify-id', { replace: true }); } catch (e) { setErr(e); }
  };
  return (
    <main className="screen no-nav">
      <div className="row between"><span /><button className="btn ghost" onClick={() => api.logout().then(() => nav('/welcome'))}><LogOut size={16} />{t('logout')}</button></div>
      <div className="center"><Logo size={48} /></div>
      <h1 className="center mt">{t('otpTitle')}</h1>
      <p className="muted center">{t('otpSub', { email: user?.email })}</p>
      <div className="mt"><OtpBoxes value={code} onChange={setCode} bad={!!err} /></div>
      {err && <p className="center small" style={{ color: 'var(--danger)' }} role="alert">{t(err.key, err.params)}</p>}
      <p className="center small mt">
        {left > 0 ? t('resendIn', { s: left }) : <button className="btn ghost" onClick={async () => { setSent(await api.sendOtp(user.email, 'signup')); restart(); setCode(''); setErr(null); }}>{t('resendCode')}</button>}
      </p>
      <Btn busy={busy} onClick={verify} disabled={code.length !== 4}>{t('verifyOtp')}</Btn>
      <DemoInbox code={sent?.code} email={sent?.email} />
    </main>
  );
}

// Figma: "Upload your CNIC / Form-B picture" — front and back. Kept as a backup ID, seen only by the area admin.
export function IdVerify() {
  const t = useT();
  const nav = useNavigate();
  const { user } = useApp();
  const [photo, setPhoto] = useState(null);
  const [back, setBack] = useState(null);
  const [run, busy] = useAction();
  if (user?.verification === 'unverified') return <Navigate to="/otp" replace />;
  if (user?.verification === 'pending') return <Navigate to="/pending" replace />;
  if (user?.verification === 'verified') return <Navigate to="/home" replace />;
  return (
    <main className="screen no-nav">
      <div className="center"><Logo size={48} /></div>
      <h1 className="mt">{t('idTitle')}</h1>
      <p className="muted">{t('idSub')}</p>
      {user?.rejectReason && <Alert kind="red">{t('idRejected', { reason: user.rejectReason })}</Alert>}
      <div className="mt">
        <PhotoPicker label={t('idFront')} photos={photo ? [{ id: 1, data: photo }] : []} max={1} onAdd={async (d) => setPhoto(d)} onRemove={() => setPhoto(null)} />
      </div>
      <div className="mt">
        <PhotoPicker label={t('idBack')} photos={back ? [{ id: 2, data: back }] : []} max={1} onAdd={async (d) => setBack(d)} onRemove={() => setBack(null)} />
      </div>
      <div className="mt"><Alert kind="blue">{t('idPrivacy')}</Alert></div>
      <div className="mt"><Btn busy={busy} disabled={!photo || !back} onClick={async () => { await run(() => api.submitIdCard(photo, back), 'idSubmitted'); nav('/home', { replace: true }); }}>{t('submitForReview')}</Btn></div>
      <button className="btn ghost mt" style={{ width: '100%' }} onClick={() => api.logout().then(() => nav('/welcome'))}>{t('logout')}</button>
    </main>
  );
}

export function Pending() {
  const t = useT();
  const nav = useNavigate();
  const { user } = useApp();
  if (user?.verification === 'verified') return <Navigate to="/home" replace />;
  if (user?.verification === 'email_verified') return <Navigate to="/verify-id" replace />;
  return (
    <main className="screen no-nav center">
      <div style={{ marginTop: 20 }}><Logo size={48} /></div>
      <div className="hero-ic white" style={{ marginTop: 40 }}><Clock size={44} color="var(--mustard)" /></div>
      <h1>{t('pendingTitle')}</h1>
      <p className="muted">{t('pendingSub')}</p>
      <div className="card mt" style={{ textAlign: 'start' }}>
        <div className="timeline">
          <div className="ev"><strong>{t('stepEmail')}</strong><div className="small muted">{user?.email}</div></div>
          <div className="ev"><strong>{t('stepId')}</strong></div>
          <div className="ev todo"><strong>{t('stepAdmin')}</strong><div className="small muted">{t('stepAdminSub')}</div></div>
        </div>
      </div>
      <div className="col mt">
        <button className="btn outline" onClick={() => nav('/notifications')}>{t('notifications')}</button>
        <button className="btn outline" onClick={() => nav('/settings')}>{t('settings')}</button>
        <button className="btn ghost" style={{ width: '100%' }} onClick={() => api.logout().then(() => nav('/welcome'))}>{t('logout')}</button>
      </div>
    </main>
  );
}

export function Banned() {
  const t = useT();
  const nav = useNavigate();
  return (
    <main className="screen no-nav center">
      <div className="hero-ic soft" style={{ marginTop: 60 }}><Ban size={44} /></div>
      <h1>{t('bannedTitle')}</h1>
      <p className="muted">{t('bannedSub')}</p>
      <button className="btn outline mt" onClick={() => api.logout().then(() => nav('/welcome', { replace: true }))}>{t('back')}</button>
    </main>
  );
}

export function Forgot() {
  const t = useT();
  const nav = useNavigate();
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [sent, setSent] = useState(null);
  const [err, setErr] = useState(null);
  const [run, busy] = useAction();
  return (
    <main className="screen no-nav">
      <div className="row"><button className="btn ghost" onClick={() => nav(-1)}>← {t('back')}</button></div>
      <div className="center"><Logo size={48} /></div>
      {step === 1 ? (
        <>
          <h1 className="mt">{t('enterEmail')}</h1>
          <p className="muted">{t('forgotSub')}</p>
          <Field label={t('emailAddress')} id="fe"><input id="fe" className="input" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" /></Field>
          {err && <div className="mb"><Alert kind="red">{t(err)}</Alert></div>}
          <Btn busy={busy} disabled={!email} onClick={async () => { setErr(null); try { setSent(await run(() => api.sendOtp(email, 'reset'))); setStep(2); } catch (e) { setErr(e.key); } }}>{t('sendCode')}</Btn>
        </>
      ) : (
        <>
          <h1 className="mt">{t('resetTitle')}</h1>
          <p className="muted">{t('otpSub', { email })}</p>
          <OtpBoxes value={code} onChange={setCode} bad={!!err} />
          <Field label={t('newPassword')} hint={t('passHint')} id="np"><input id="np" className="input mt" type="password" value={pw} onChange={(e) => setPw(e.target.value)} dir="ltr" /></Field>
          {err && <div className="mb"><Alert kind="red">{t(err)}</Alert></div>}
          <Btn busy={busy} disabled={code.length !== 4 || !pw} onClick={async () => { setErr(null); try { await run(() => api.resetPassword(email, code, pw), 'passwordChanged'); nav('/login', { replace: true }); } catch (e) { setErr(e.key); } }}>{t('resetPassword')}</Btn>
          <DemoInbox code={sent?.code} email={sent?.email} />
        </>
      )}
    </main>
  );
}

