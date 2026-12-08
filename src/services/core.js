import { db, now, getSetting, setSetting } from '../db.js';
import { computeTrust, levelFor } from '../logic/rules.js';

// AppError carries an i18n key so every error message is translated on screen.
export class AppError extends Error {
  constructor(key, params) {
    super(key);
    this.key = key;
    this.params = params || {};
  }
}

// ---------- session ----------
let currentId = null;
const listeners = new Set();
export function onSession(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function sessionId() { return currentId; }
// ?user=email opens this window as that person (used by the two-phone page); it does not touch other windows.
let tabOnly = false;
export async function setSession(id) {
  currentId = id;
  if (!tabOnly) await setSetting('session', id);
  listeners.forEach((f) => f(id));
}
export async function restoreSession() {
  const asUser = new URLSearchParams(globalThis.location?.search || '').get('user');
  if (asUser) {
    tabOnly = true;
    const u = await db.users.where({ email: asUser.toLowerCase() }).first();
    currentId = u && !u.banned ? u.id : null;
    return currentId;
  }
  const id = await getSetting('session', null);
  if (id) {
    const u = await db.users.get(id);
    if (u && !u.banned) currentId = id;
    else await setSetting('session', null);
  }
  return currentId;
}

export async function me() {
  if (!currentId) throw new AppError('errLoginFirst');
  const u = await db.users.get(currentId);
  if (!u) throw new AppError('errLoginFirst');
  if (u.banned) throw new AppError('errBanned');
  return u;
}
export async function requireVerified() {
  const u = await me();
  if (u.verification !== 'verified') throw new AppError('errNotVerified');
  return u;
}
export async function requireAdmin() {
  const u = await me();
  const isAdmin = u.role === 'admin' && (await db.circleAdmins.where({ circleId: u.circleId }).filter((a) => a.userId === u.id).count()) > 0;
  if (!isAdmin) throw new AppError('errAdminOnly');
  return u;
}
export function isAdmin(u) { return !!u && u.role === 'admin'; }

// Closed circle rule: data from another circle is never returned or touched.
export function assertSameCircle(u, row) {
  if (!row || row.circleId !== u.circleId) throw new AppError('errOtherCircle');
}
// Transaction evidence is visible only to the two parties and their circle admin.
export function assertParty(u, tx) {
  assertSameCircle(u, tx);
  if (tx.borrowerId !== u.id && tx.lenderId !== u.id && u.role !== 'admin') throw new AppError('errNoAccess');
}

// ---------- password hashing (PBKDF2, never store plain passwords) ----------
function hex(buf) { return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join(''); }
export function newSalt() { const a = new Uint8Array(16); crypto.getRandomValues(a); return hex(a); }
export async function hashPassword(password, salt) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 20000, hash: 'SHA-256' }, key, 256);
  return hex(bits);
}

// ---------- notifications ----------
let nativeNotify = null;
export function setNativeNotifier(fn) { nativeNotify = fn; }
export async function notify(userId, type, params = {}, link = null) {
  const id = await db.notifications.add({ userId, type, params, link, read: 0, createdAt: now() });
  if (nativeNotify && userId === currentId) nativeNotify({ id, type, params });
  return id;
}
export async function notifyAdmins(circleId, type, params, link) {
  const admins = await db.circleAdmins.where({ circleId }).toArray();
  for (const a of admins) await notify(a.userId, type, params, link);
}

// ---------- trust ----------
export async function trustStats(userId) {
  const u = await db.users.get(userId);
  const asBorrower = await db.borrowingTransactions.where({ borrowerId: userId }).toArray();
  const asLender = await db.borrowingTransactions.where({ lenderId: userId }).toArray();
  const done = ['returned', 'closed'];
  const confirmedPens = await db.penalties.where('status').anyOf('accepted', 'resolving', 'resolved', 'upheld').toArray();
  const confirmedDamageTx = new Set(confirmedPens.filter((p) => !p.selfReported).map((p) => p.txId));
  const honestDamageTx = new Set(confirmedPens.filter((p) => p.selfReported).map((p) => p.txId));
  const goodBorrows = asBorrower.filter((t) => done.includes(t.status) && !t.late && !confirmedDamageTx.has(t.id) && !honestDamageTx.has(t.id)).length;
  const honestDamages = asBorrower.filter((t) => honestDamageTx.has(t.id)).length;
  const lateReturns = asBorrower.filter((t) => t.late).length;
  const confirmedDamages = asBorrower.filter((t) => confirmedDamageTx.has(t.id)).length;
  const lends = asLender.filter((t) => done.includes(t.status)).length;
  const ratings = await db.ratings.where({ toId: userId }).toArray();
  const ratingAvg = ratings.length ? ratings.reduce((a, r) => a + r.stars, 0) / ratings.length : 0;
  const strikes = await db.strikes.where({ userId }).filter((s) => s.active).count();
  return {
    verified: u?.verification === 'verified',
    goodBorrows, lends, lateReturns, confirmedDamages, honestDamages,
    ratingCount: ratings.length, ratingAvg: Math.round(ratingAvg * 10) / 10, strikes,
  };
}

export async function recomputeTrust(userId) {
  const stats = await trustStats(userId);
  const { score, parts } = computeTrust(stats);
  const level = levelFor(score).level;
  const prev = await db.trustScores.get(userId);
  const row = { userId, score, level, parts, stats };
  // Only write when something changed, so live screens don't loop on re-render.
  if (!prev || JSON.stringify({ ...prev, updatedAt: undefined }) !== JSON.stringify({ ...row, updatedAt: undefined })) {
    await db.trustScores.put({ ...row, updatedAt: now() });
  }
  return row;
}
export async function getTrust(userId) {
  return (await db.trustScores.get(userId)) || recomputeTrust(userId);
}
