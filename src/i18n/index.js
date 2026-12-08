import en from './en.js';
import ur from './ur.js';
import ro from './ro.js';

export const LANGS = { en, ur, ro };
export const LANG_LIST = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'ur', label: 'Urdu', native: 'اردو' },
  { code: 'ro', label: 'Roman Urdu', native: 'Roman Urdu' },
];

export function getLang() {
  try { return localStorage.getItem('saanjh.lang') || (new URLSearchParams(location.search).get('user') ? 'en' : null); } catch { return null; }
}
export function saveLang(code) {
  try { localStorage.setItem('saanjh.lang', code); } catch { /* ignore */ }
  applyDir(code);
}
export function applyDir(code) {
  document.documentElement.lang = code === 'ur' ? 'ur' : 'en';
  document.documentElement.dir = code === 'ur' ? 'rtl' : 'ltr';
}

export function translate(lang, key, params = {}) {
  const dict = LANGS[lang] || en;
  // simple plural: use key_one when n === 1 (e.g. "1 day" instead of "1 days")
  if (params && Number(params.n) === 1 && (dict[key + '_one'] ?? en[key + '_one']) !== undefined) key = key + '_one';
  let s = dict[key] ?? en[key];
  if (s === undefined) {
    if (import.meta.env?.DEV) console.warn('missing i18n key', key);
    return key;
  }
  return s.replace(/\{(\w+)\}/g, (_, k) => (params[k] !== undefined ? (k === 'amount' || k === 'max' ? fmtNum(params[k], lang) : String(params[k])) : ''));
}

export function fmtNum(n, lang) {
  return Number(n || 0).toLocaleString('en-PK');
}
export function money(n, lang) {
  const v = Number(n || 0).toLocaleString('en-PK');
  return lang === 'ur' ? `${v} روپے` : `Rs. ${v}`;
}
export function fmtDate(ts, lang, withTime = true) {
  if (!ts) return '—';
  const loc = lang === 'ur' ? 'ur-PK' : 'en-GB';
  const o = { day: 'numeric', month: 'short' };
  if (withTime) Object.assign(o, { hour: 'numeric', minute: '2-digit' });
  try { return new Date(ts).toLocaleString(loc, o); } catch { return new Date(ts).toLocaleString(); }
}
export function timeLeft(ms, t) {
  const neg = ms < 0;
  const a = Math.abs(ms);
  const d = Math.floor(a / 86400000);
  const h = Math.floor((a % 86400000) / 3600000);
  const m = Math.floor((a % 3600000) / 60000);
  const s = d > 0 ? t('tDH', { d, h }) : h > 0 ? t('tHM', { h, m }) : t('tM', { m });
  return neg ? t('lateBy', { time: s }) : t('leftIn', { time: s });
}
export function ago(ts, nowTs, t) {
  const a = Math.max(0, nowTs - ts);
  const m = Math.floor(a / 60000);
  if (m < 1) return t('justNow');
  if (m < 60) return t('mAgo', { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t('hAgo', { n: h });
  return t('dAgo', { n: Math.floor(h / 24) });
}
