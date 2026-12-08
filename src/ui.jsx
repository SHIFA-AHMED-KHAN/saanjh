// Shared context, hooks and components used by every screen.
import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate, NavLink } from 'react-router-dom';
import Dexie from 'dexie';
import {
  ArrowLeft, Bell, Camera, Image as ImageIcon, X, Home, Package, ClipboardList, Users, User, Shield,
  Plug, CookingPot, Wrench, BookOpen, Shirt, Trophy, PartyPopper, MoreHorizontal, Star, AlertTriangle, CheckCircle2, Info,
} from 'lucide-react';
import { translate, money, fmtDate, getLang, saveLang } from './i18n/index.js';
import { fileToDataUrl } from './services/photos.js';
import { db } from './db.js';

// ---------------------------------------------------------------- context
export const AppCtx = createContext(null);
export function useApp() { return useContext(AppCtx); }
export function useT() {
  const { lang } = useApp();
  return useCallback((k, p) => translate(lang, k, p), [lang]);
}

// Re-run a loader whenever the local database changes (live screens).
let version = 0;
const subs = new Set();
let timer = null;
Dexie.on('storagemutated', () => {
  clearTimeout(timer);
  timer = setTimeout(() => { version++; subs.forEach((f) => f(version)); }, 40);
});
export function useData(loader, deps = []) {
  const [state, setState] = useState({ data: undefined, error: null, loading: true });
  const [v, setV] = useState(version);
  useEffect(() => { subs.add(setV); return () => subs.delete(setV); }, []);
  useEffect(() => {
    let alive = true;
    loader().then((data) => alive && setState({ data, error: null, loading: false }))
      .catch((error) => { if (!error.key) console.error(error); alive && setState({ data: undefined, error, loading: false }); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v, ...deps]);
  return state;
}

// Runs an action with loading state + translated error toast.
export function useAction() {
  const { toast } = useApp();
  const t = useT();
  const [busy, setBusy] = useState(false);
  const run = async (fn, successKey) => {
    if (busy) return undefined;
    setBusy(true);
    try {
      const r = await fn();
      if (successKey) toast(t(successKey), 'success');
      return r;
    } catch (e) {
      if (!e.key) console.error(e); // expected validation errors are shown on screen, not logged
      if (!e.fields) toast(t(e.key || 'errGeneric', e.params), 'error');
      throw e;
    } finally { setBusy(false); }
  };
  return [run, busy];
}

// ---------------------------------------------------------------- logo
export function Logo({ size = 40 }) {
  return (
    <span className="logo" aria-label="Saanjh" style={{ fontSize: size }}>
      <span className="ur" lang="ur">سانجھ</span>
      <span className="en" style={{ fontSize: size * 0.42 }}>Saanjh</span>
    </span>
  );
}

// ---------------------------------------------------------------- layout
export function TopBar({ back, bell = false, right = null, logo = true, title }) {
  const nav = useNavigate();
  const t = useT();
  const { user } = useApp();
  const unread = useData(async () => (user ? db.notifications.where({ userId: user.id }).filter((n) => !n.read).count() : 0), [user?.id]).data || 0;
  return (
    <header className="topbar">
      <div className="slot">
        {back && (
          <button className="icon-btn" aria-label={t('back')} onClick={() => (typeof back === 'string' ? nav(back) : nav(-1))}>
            <ArrowLeft className="flip-rtl" size={22} />
          </button>
        )}
      </div>
      {logo ? <Logo size={38} /> : <h3>{title}</h3>}
      <div className="slot">
        {right}
        {bell && (
          <button className="icon-btn" aria-label={t('notifications')} onClick={() => nav('/notifications')}>
            <Bell size={22} />
            {unread > 0 && <span className="dot">{unread > 9 ? '9+' : unread}</span>}
          </button>
        )}
      </div>
    </header>
  );
}

export function Screen({ children, nav = true, back, bell, right, logo, title, className = '' }) {
  return (
    <>
      <TopBar back={back} bell={bell} right={right} logo={logo} title={title} />
      <main className={`screen ${nav ? '' : 'no-nav'} ${className}`}>{children}</main>
      {nav && <BottomNav />}
    </>
  );
}

export function BottomNav() {
  const t = useT();
  const { user } = useApp();
  const admin = user?.role === 'admin';
  const tabs = [
    ['/home', Home, 'navHome'],
    ['/loans', Package, 'navLoans'],
    ['/board', ClipboardList, 'navBoard'],
    admin ? ['/admin', Shield, 'navAdmin'] : ['/circle', Users, 'navCircle'],
    ['/profile', User, 'navProfile'],
  ];
  return (
    <nav className="bottomnav" aria-label={t('mainNav')}>
      {tabs.map(([to, Icon, k]) => (
        <NavLink key={to} to={to} className={({ isActive }) => (isActive ? 'active' : '')}>
          <Icon size={22} />
          <span>{t(k)}</span>
        </NavLink>
      ))}
    </nav>
  );
}

// ---------------------------------------------------------------- small parts
export function Avatar({ name = '?', color = '#1F6E5E', size = '' }) {
  return <span className={`avatar ${size}`} style={{ background: color }} aria-hidden>{(name || '?').trim()[0]?.toUpperCase()}</span>;
}

export const CAT_ICONS = { electronics: Plug, kitchen: CookingPot, tools: Wrench, study: BookOpen, laundry: Shirt, sports: Trophy, events: PartyPopper, others: MoreHorizontal };
export function CatIcon({ cat, size = 24 }) { const I = CAT_ICONS[cat] || MoreHorizontal; return <I size={size} />; }

export function ItemThumb({ item, big = false }) {
  if (big) {
    return item?.photo ? <img className="item-img" src={item.photo} alt={item.name} /> : <div className="item-img"><CatIcon cat={item?.category} size={64} /></div>;
  }
  return <span className="thumb">{item?.photo ? <img src={item.photo} alt="" /> : <CatIcon cat={item?.category} />}</span>;
}

export function Money({ v }) { const { lang } = useApp(); return <span className="num">{money(v, lang)}</span>; }
export function When({ ts, time = true }) { const { lang } = useApp(); return <span>{fmtDate(ts, lang, time)}</span>; }

export function SimTag() { const t = useT(); return <span className="sim-tag" title={t('simExplain')}>{t('simulated')}</span>; }

export function Alert({ kind = 'blue', children, icon = true }) {
  const I = kind === 'red' ? AlertTriangle : kind === 'green' ? CheckCircle2 : Info;
  return <div className={`alert ${kind}`} role={kind === 'red' ? 'alert' : 'status'}>{icon && <I size={18} />}<div>{children}</div></div>;
}

export function Empty({ icon: I = Package, title, text, action }) {
  return (
    <div className="empty">
      <div className="hero-ic white"><I size={40} /></div>
      <h3 style={{ color: 'var(--text)' }}>{title}</h3>
      {text && <p className="small">{text}</p>}
      {action}
    </div>
  );
}

export function Loading({ rows = 3 }) {
  const t = useT();
  return (
    <div aria-busy="true" aria-label={t('loading')} className="col">
      {Array.from({ length: rows }).map((_, i) => <div key={i} className="skel" style={{ height: 72 }} />)}
    </div>
  );
}

export function ErrorBox({ error }) {
  const t = useT();
  return <Alert kind="red">{t(error?.key || 'errGeneric', error?.params)}</Alert>;
}

export function Btn({ busy, children, className = '', ...p }) {
  return <button className={`btn ${className}`} disabled={busy || p.disabled} {...p}>{busy ? <span className="spinner" /> : children}</button>;
}

export function Field({ label, error, hint, children, id }) {
  const t = useT();
  return (
    <div className="field">
      {label && <label htmlFor={id}>{label}</label>}
      {children}
      {error ? <span className="error" role="alert">{t(error)}</span> : hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

export function Stars({ value, onChange, size = 28 }) {
  const t = useT();
  return (
    <span className="stars" role={onChange ? 'radiogroup' : undefined} aria-label={t('ratingOf', { n: value || 0 })}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" className={n <= value ? 'on' : ''} disabled={!onChange} onClick={() => onChange?.(n)} aria-label={t('nStars', { n })}>
          <Star size={size} fill={n <= value ? 'currentColor' : 'none'} />
        </button>
      ))}
    </span>
  );
}

export function Toggle({ on, onChange, label }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className={`toggle ${on ? 'on' : ''}`} onClick={() => onChange(!on)} />;
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map(([k, label]) => <button key={k} role="tab" aria-selected={value === k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{label}</button>)}
    </div>
  );
}

// Status pill for requests / loans / deposits / disputes.
const STATUS_COLOR = {
  pending: 'soft', accepted: 'green', declined: 'red', cancelled: 'grey',
  handover: 'blue', active: 'green', returning: 'blue', returned: 'green', damage: 'red', disputed: 'red', closed: 'grey',
  held: 'soft', released: 'green', refunded: 'green', partially_deducted: 'red', fully_deducted: 'red',
  open: 'soft', under_review: 'blue', resolved: 'green', rejected: 'red', resolving: 'blue', dismissed: 'grey', upheld: 'red',
  available: 'green', borrowed: 'soft', fulfilled: 'green', actioned: 'green', verified: 'green', unverified: 'grey', email_verified: 'soft',
};
export function Status({ s, overdue }) {
  const t = useT();
  if (overdue) return <span className="badge red">{t('st_overdue')}</span>;
  return <span className={`badge ${STATUS_COLOR[s] || 'grey'}`}>{t('st_' + s)}</span>;
}

// ---------------------------------------------------------------- photo picker
// Camera or gallery. On Android the file input offers the camera app (permission in manifest).
export function PhotoPicker({ photos = [], onAdd, onRemove, max = 4, label, error }) {
  const t = useT();
  const cam = useRef();
  const gal = useRef();
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  const pick = async (e) => {
    const files = [...(e.target.files || [])].slice(0, max - photos.length);
    e.target.value = '';
    if (!files.length) return;
    setBusy(true);
    try {
      for (const f of files) {
        if (!f.type.startsWith('image/')) { toast(t('errNotImage'), 'error'); continue; }
        await onAdd(await fileToDataUrl(f));
      }
    } catch (err) { toast(t(err.key || 'errPhoto'), 'error'); } finally { setBusy(false); }
  };
  return (
    <div>
      {label && <div className="small" style={{ fontWeight: 500, marginBottom: 6 }}>{label}</div>}
      {photos.length > 0 && (
        <div className="photo-grid mb">
          {photos.map((p) => (
            <div className="ph" key={p.id ?? p.data}>
              <img src={p.data} alt={t('conditionPhoto')} />
              {onRemove && <button className="x" aria-label={t('removePhoto')} onClick={() => onRemove(p)}><X size={14} /></button>}
            </div>
          ))}
        </div>
      )}
      {photos.length < max && (
        <div className={`photo-drop ${error ? 'err' : ''}`} style={error ? { borderColor: 'var(--danger)' } : null}>
          {busy ? <span className="spinner" /> : <Camera size={26} color="var(--green)" />}
          <span className="small">{t('addPhotoHint')}</span>
          <div className="row" style={{ marginTop: 4 }}>
            <button type="button" className="btn small" onClick={() => cam.current.click()}><Camera size={16} />{t('camera')}</button>
            <button type="button" className="btn small outline" onClick={() => gal.current.click()}><ImageIcon size={16} />{t('gallery')}</button>
          </div>
        </div>
      )}
      {error && <div className="error small" style={{ color: 'var(--danger)', marginTop: 6 }}>{t(error)}</div>}
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
      <input ref={gal} type="file" accept="image/*" multiple={max > 1} hidden onChange={pick} />
    </div>
  );
}

// ---------------------------------------------------------------- modal
export function Sheet({ open, onClose, children, label }) {
  useEffect(() => {
    if (!open) return undefined;
    const k = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}

// Promise-based confirmation dialog (error prevention for irreversible actions).
export function ConfirmHost({ req, done }) {
  const t = useT();
  if (!req) return null;
  return (
    <Sheet open onClose={() => done(false)} label={req.title}>
      <h2 style={{ marginTop: 0 }}>{req.title}</h2>
      {req.body && <p className="muted">{req.body}</p>}
      <div className="col mt">
        <button className={`btn ${req.danger ? 'danger' : ''}`} onClick={() => done(true)} autoFocus>{req.ok || t('confirm')}</button>
        <button className="btn outline" onClick={() => done(false)}>{t('cancel')}</button>
      </div>
    </Sheet>
  );
}

export function ToastHost({ toast }) {
  if (!toast) return null;
  return <div className={`toast ${toast.kind}`} role="status" aria-live="polite">{toast.msg}</div>;
}

export function useLangState() {
  const [lang, setLangState] = useState(getLang() || 'en');
  const setLang = (c) => { saveLang(c); setLangState(c); };
  return [lang, setLang];
}
