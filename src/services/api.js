// All app workflows. Every function checks who is calling (session) and what they may touch.
import { db, now, getSetting, setSetting } from '../db.js';
import {
  HOUR, DAY, isValidEmail, passwordIssue, computeDeposit, computePenalty, settleAgainstDeposit,
  borrowBlocker, levelFor, DEFAULT_PENALTY_CONFIG, karmaOf, karmaCostOf, DEFAULT_REMINDER_STAGES, dueStages, DAMAGE_WINDOW_HOURS,
} from '../logic/rules.js';
import {
  AppError, me, requireVerified, requireAdmin, assertSameCircle, assertParty, setSession, sessionId,
  hashPassword, newSalt, notify, notifyAdmins, recomputeTrust, getTrust,
} from './core.js';

const COLORS = ['#1F6E5E', '#EDB151', '#5B7DB1', '#C0675B', '#7A5BA6', '#3E8E7E', '#B08A3E', '#4F6D7A'];
const clean = (s) => String(s ?? '').trim();

// =====================================================================
// AUTHENTICATION & VERIFICATION
// =====================================================================
function makeOtp() { return String(Math.floor(1000 + Math.random() * 9000)); }

// Simulated email: the code is stored locally and shown in an in-app "demo inbox" banner.
// No real email is sent; the UI labels this clearly.
export async function sendOtp(email, purpose) {
  const e = clean(email).toLowerCase();
  if (!isValidEmail(e)) throw new AppError('errUniEmail');
  const exists = !!(await db.users.where({ email: e }).first());
  if ((purpose === 'reset' || purpose === 'login') && !exists) throw new AppError('errNoAccount');
  if (purpose === 'signup' && exists) throw new AppError('errEmailTaken');
  await db.otps.where({ email: e }).filter((o) => o.purpose === purpose).delete();
  const code = makeOtp();
  await db.otps.add({ email: e, purpose, code, expiresAt: now() + 10 * 60 * 1000, tries: 0 });
  return { code, email: e };
}

export async function checkOtp(email, purpose, code) {
  const e = clean(email).toLowerCase();
  const row = await db.otps.where({ email: e }).filter((o) => o.purpose === purpose).first();
  if (!row) throw new AppError('errOtpMissing');
  if (now() > row.expiresAt) throw new AppError('errOtpExpired');
  if (row.tries >= 5) throw new AppError('errOtpTries');
  if (row.code !== clean(code)) {
    await db.otps.update(row.id, { tries: row.tries + 1 });
    throw new AppError('errOtpWrong', { left: 4 - row.tries });
  }
  await db.otps.delete(row.id);
  return true;
}

export async function signUp({ name, email, password, circleId, room }) {
  const e = clean(email).toLowerCase();
  const errors = {};
  if (clean(name).length < 3) errors.name = 'errName';
  if (!isValidEmail(e)) errors.email = 'errUniEmail';
  const pi = passwordIssue(password);
  if (pi) errors.password = pi;
  if (!circleId) errors.circleId = 'errCircle';
  if (!clean(room)) errors.room = 'errRoom';
  if (Object.keys(errors).length) throw Object.assign(new AppError('errForm'), { fields: errors });
  if (await db.users.where({ email: e }).first()) throw Object.assign(new AppError('errEmailTaken'), { fields: { email: 'errEmailTaken' } });
  const salt = newSalt();
  const id = await db.users.add({
    name: clean(name), email: e, salt, passHash: await hashPassword(password, salt),
    circleId: Number(circleId), room: clean(room), role: 'member', verification: 'unverified',
    idCardPhoto: null, banned: false, createdAt: now(), color: COLORS[Math.floor(Math.random() * COLORS.length)],
  });
  await recomputeTrust(id);
  await setSession(id);
  return id;
}

// ---- Figma flow: details → email → OTP → account created (no password) ----
export function validateDetails({ name, dob, circleId, room, areaName, province, district }) {
  const errors = {};
  if (clean(name).length < 3) errors.name = 'errName';
  const d = dob ? new Date(dob) : null;
  if (!d || Number.isNaN(d.getTime()) || d.getTime() > now() || d.getFullYear() < 1920) errors.dob = 'errDob';
  if (!circleId && !(clean(areaName).length >= 2 && province && district)) errors.circleId = 'errCircle';
  if (!clean(room)) errors.room = 'errRoom';
  if (Object.keys(errors).length) throw Object.assign(new AppError('errForm'), { fields: errors });
  return true;
}

// Find the area's circle, or start a new one. The first person in a new area becomes its area admin.
async function resolveCircle(d) {
  if (d.circleId) return { circleId: Number(d.circleId), founder: false };
  const name = `${clean(d.areaName)}, ${d.district}`;
  const existing = await db.circles.filter((c) => c.name.toLowerCase() === name.toLowerCase() && c.district === d.district).first();
  if (existing) return { circleId: existing.id, founder: (await db.circleAdmins.where({ circleId: existing.id }).count()) === 0 };
  const circleId = await db.circles.add({ name, type: 'area', province: d.province, district: d.district, createdAt: now() });
  return { circleId, founder: true };
}

export async function signUpWithCode(details, email, code) {
  validateDetails(details);
  const e = clean(email).toLowerCase();
  if (!isValidEmail(e)) throw new AppError('errUniEmail');
  if (await db.users.where({ email: e }).first()) throw new AppError('errEmailTaken');
  await checkOtp(e, 'signup', code);
  const { circleId, founder } = await resolveCircle(details);
  const salt = newSalt();
  const id = await db.users.add({
    name: clean(details.name), dob: details.dob, email: e, salt, passHash: null,
    circleId, room: clean(details.room), role: founder ? 'admin' : 'member', verification: 'email_verified',
    idCardPhoto: null, idCardBack: null, banned: false, createdAt: now(), color: COLORS[Math.floor(Math.random() * COLORS.length)],
  });
  if (founder) await db.circleAdmins.add({ circleId, userId: id });
  await recomputeTrust(id);
  await setSession(id);
  return id;
}

// Log in with email + one-time code (Figma: "You'll need your email and a code to log back in").
export async function loginWithCode(email, code) {
  const e = clean(email).toLowerCase();
  const u = await db.users.where({ email: e }).first();
  if (!u) throw new AppError('errNoAccount');
  await checkOtp(e, 'login', code);
  if (u.banned) throw new AppError('errBannedLogin');
  await setSession(u.id);
  await recomputeTrust(u.id);
  return u;
}

export async function verifyEmail(code) {
  const u = await me();
  await checkOtp(u.email, 'signup', code);
  if (u.verification === 'unverified') await db.users.update(u.id, { verification: 'email_verified' });
}

// CNIC / Form-B front and back. Kept as a backup ID; only the area admin can see it.
export async function submitIdCard(photo, back) {
  const u = await me();
  if (!photo || !back) throw new AppError('errBothSides');
  if (u.verification === 'unverified') throw new AppError('errVerifyEmailFirst');
  if (u.verification === 'verified') return;
  // No admin approval step: the CNIC is stored as a backup ID and the member can start straight away.
  // Identity is checked face-to-face at every handover (see CHECKLIST 'ckIdentity').
  await db.users.update(u.id, { idCardPhoto: photo, idCardBack: back, verification: 'verified', idSubmittedAt: now(), verifiedAt: now(), rejectReason: null });
  await recomputeTrust(u.id);
  if (u.role === 'admin') await notify(u.id, 'founder', {}, '/admin');
  return;
}

export async function login(email, password) {
  const e = clean(email).toLowerCase();
  const u = await db.users.where({ email: e }).first();
  if (!u || (await hashPassword(password, u.salt)) !== u.passHash) throw new AppError('errLogin');
  if (u.banned) throw new AppError('errBannedLogin');
  await setSession(u.id);
  await recomputeTrust(u.id);
  return u;
}

export async function logout() { await setSession(null); }

export async function resetPassword(email, code, password) {
  const e = clean(email).toLowerCase();
  const pi = passwordIssue(password);
  if (pi) throw new AppError(pi);
  await checkOtp(e, 'reset', code);
  const u = await db.users.where({ email: e }).first();
  if (!u) throw new AppError('errNoAccount');
  const salt = newSalt();
  await db.users.update(u.id, { salt, passHash: await hashPassword(password, salt) });
}

export async function demoLogin(email) {
  const u = await db.users.where({ email }).first();
  if (!u) throw new AppError('errNoAccount');
  if (u.banned) throw new AppError('errBannedLogin');
  await setSession(u.id);
  await recomputeTrust(u.id);
  return u;
}

export async function updateProfile({ name, room }) {
  const u = await me();
  const patch = {};
  if (name !== undefined) { if (clean(name).length < 3) throw new AppError('errName'); patch.name = clean(name); }
  if (room !== undefined) { if (!clean(room)) throw new AppError('errRoom'); patch.room = clean(room); }
  await db.users.update(u.id, patch);
}

export async function listCircles() { return db.circles.toArray(); }

// Public profile: house address is removed unless the viewer has an accepted borrowing with this person.
export async function publicUser(userId) {
  const viewer = await me();
  const u = await db.users.get(userId);
  if (!u) throw new AppError('errNotFound');
  assertSameCircle(viewer, u);
  const shareRoom = viewer.id === u.id || viewer.role === 'admin' || (await roomUnlocked(viewer.id, u.id));
  const trust = await getTrust(u.id);
  const ratings = await db.ratings.where({ toId: u.id }).reverse().sortBy('createdAt');
  return {
    id: u.id, name: u.name, color: u.color, circleId: u.circleId, role: u.role, verification: u.verification,
    banned: u.banned, createdAt: u.createdAt, room: shareRoom ? u.room : null, trust, ratings,
  };
}
async function roomUnlocked(a, b) {
  const tx = await db.borrowingTransactions
    .filter((t) => (t.borrowerId === a && t.lenderId === b) || (t.borrowerId === b && t.lenderId === a))
    .filter((t) => ['handover', 'active', 'returning'].includes(t.status))
    .first();
  return !!tx;
}

// =====================================================================
// ITEMS
// =====================================================================
function validateItem(d) {
  const errors = {};
  if (!d.photo) errors.photo = 'errPhotoNeeded';
  if (clean(d.name).length < 2) errors.name = 'errItemName';
  if (!d.category) errors.category = 'errCategory';
  if (clean(d.description).length < 5) errors.description = 'errDescription';
  const age = Number(d.ageYears);
  if (d.ageYears === '' || d.ageYears === null || d.ageYears === undefined || Number.isNaN(age) || age < 0 || age > 50) errors.ageYears = 'errAge';
  const value = Number(d.value);
  if (!value || value < 50 || value > 500000) errors.value = 'errValue';
  if (Object.keys(errors).length) throw Object.assign(new AppError('errForm'), { fields: errors });
  const karmaCost = d.karmaCost === undefined || d.karmaCost === '' ? karmaCostOf({ value }) : Number(d.karmaCost);
  if (!(karmaCost >= 1 && karmaCost <= 50)) throw Object.assign(new AppError('errForm'), { fields: { karmaCost: 'errKarmaCost' } });
  return { name: clean(d.name), category: d.category, description: clean(d.description), ageYears: age, value: Math.round(value), photo: d.photo, aiSuggested: !!d.aiSuggested, karmaCost };
}

export async function addItem(d) {
  const u = await requireVerified();
  const data = validateItem(d);
  return db.items.add({ ...data, ownerId: u.id, circleId: u.circleId, status: 'available', createdAt: now() });
}

export async function updateItem(id, d) {
  const u = await requireVerified();
  const it = await db.items.get(id);
  if (!it || it.ownerId !== u.id) throw new AppError('errNoAccess');
  const data = validateItem({ ...it, ...d });
  await db.items.update(id, data);
}

export async function deleteItem(id) {
  const u = await requireVerified();
  const it = await db.items.get(id);
  if (!it || it.ownerId !== u.id) throw new AppError('errNoAccess');
  if (it.status === 'borrowed') throw new AppError('errItemOnLoan');
  const open = await db.borrowRequests.where({ itemId: id }).filter((r) => r.status === 'pending').toArray();
  for (const r of open) await declineRequest(r.id, 'removed');
  await db.items.update(id, { status: 'removed' });
}

async function blockedBetween(a, b) {
  return (await db.blocks.filter((x) => (x.blockerId === a && x.blockedId === b) || (x.blockerId === b && x.blockedId === a)).count()) > 0;
}
async function blockedIds(userId) {
  const rows = await db.blocks.filter((x) => x.blockerId === userId || x.blockedId === userId).toArray();
  return new Set(rows.map((x) => (x.blockerId === userId ? x.blockedId : x.blockerId)));
}

// Items in MY circle only, excluding removed items, banned owners and blocked people.
export async function circleItems() {
  const u = await me();
  const hide = await blockedIds(u.id);
  const owners = new Map((await db.users.where({ circleId: u.circleId }).toArray()).map((x) => [x.id, x]));
  return (await db.items.where({ circleId: u.circleId }).toArray())
    .filter((it) => it.status !== 'removed' && !hide.has(it.ownerId) && owners.get(it.ownerId) && !owners.get(it.ownerId).banned)
    .map((it) => ({ ...it, karmaCost: karmaCostOf(it), ownerName: owners.get(it.ownerId).name, ownerColor: owners.get(it.ownerId).color }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function getItem(id) {
  const u = await me();
  const it = await db.items.get(Number(id));
  if (!it || it.status === 'removed') throw new AppError('errNotFound');
  assertSameCircle(u, it);
  const owner = await db.users.get(it.ownerId);
  const ownerTrust = await getTrust(it.ownerId);
  return { ...it, karmaCost: karmaCostOf(it), ownerName: owner.name, ownerColor: owner.color, ownerTrust: ownerTrust.score };
}

export async function myItems() {
  const u = await me();
  return (await db.items.where({ ownerId: u.id }).toArray()).map((i) => ({ ...i, karmaCost: karmaCostOf(i) })).filter((i) => i.status !== 'removed').sort((a, b) => b.createdAt - a.createdAt);
}

// =====================================================================
// REQUEST BOARD ("Does anyone have an iron?")
// =====================================================================
export async function postItemRequest({ itemName, category, description, neededBy }) {
  const u = await requireVerified();
  const errors = {};
  if (clean(itemName).length < 2) errors.itemName = 'errItemName';
  if (!category) errors.category = 'errCategory';
  if (Object.keys(errors).length) throw Object.assign(new AppError('errForm'), { fields: errors });
  const id = await db.itemRequests.add({
    circleId: u.circleId, userId: u.id, itemName: clean(itemName), category, description: clean(description),
    neededBy: neededBy || null, status: 'open', createdAt: now(),
  });
  return id;
}

export async function boardRequests() {
  const u = await me();
  const hide = await blockedIds(u.id);
  const users = new Map((await db.users.where({ circleId: u.circleId }).toArray()).map((x) => [x.id, x]));
  const rows = await db.itemRequests.where({ circleId: u.circleId }).toArray();
  const out = [];
  for (const r of rows) {
    if (hide.has(r.userId) || !users.get(r.userId)) continue;
    const responses = await db.requestResponses.where({ requestId: r.id }).toArray();
    out.push({ ...r, userName: users.get(r.userId).name, userColor: users.get(r.userId).color, responses: responses.length, iResponded: responses.some((x) => x.userId === u.id) });
  }
  return out.sort((a, b) => (a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1) || b.createdAt - a.createdAt);
}

export async function getItemRequest(id) {
  const u = await me();
  const r = await db.itemRequests.get(Number(id));
  if (!r) throw new AppError('errNotFound');
  assertSameCircle(u, r);
  const owner = await db.users.get(r.userId);
  const responses = [];
  for (const x of await db.requestResponses.where({ requestId: r.id }).toArray()) {
    const ru = await db.users.get(x.userId);
    const item = x.itemId ? await db.items.get(x.itemId) : null;
    responses.push({ ...x, userName: ru.name, userColor: ru.color, item });
  }
  return { ...r, userName: owner.name, userColor: owner.color, responses };
}

export async function respondToRequest(requestId, { itemId, message }) {
  const u = await requireVerified();
  const r = await db.itemRequests.get(Number(requestId));
  if (!r) throw new AppError('errNotFound');
  assertSameCircle(u, r);
  if (r.userId === u.id) throw new AppError('errOwnRequest');
  if (r.status !== 'open') throw new AppError('errRequestClosed');
  if (await blockedBetween(u.id, r.userId)) throw new AppError('errBlocked');
  if (await db.requestResponses.where({ requestId: r.id }).filter((x) => x.userId === u.id).count()) throw new AppError('errAlreadyResponded');
  if (itemId) {
    const it = await db.items.get(Number(itemId));
    if (!it || it.ownerId !== u.id) throw new AppError('errNoAccess');
  }
  await db.requestResponses.add({ requestId: r.id, userId: u.id, itemId: itemId ? Number(itemId) : null, message: clean(message), createdAt: now() });
  await notify(r.userId, 'boardResponse', { name: u.name, item: r.itemName }, `/board/${r.id}`);
}

export async function closeItemRequest(id, status = 'fulfilled') {
  const u = await me();
  const r = await db.itemRequests.get(Number(id));
  if (!r || r.userId !== u.id) throw new AppError('errNoAccess');
  await db.itemRequests.update(r.id, { status });
}

// =====================================================================
// BORROWING: request → approval
// =====================================================================
export async function borrowQuote(itemId, days) {
  const u = await me();
  const it = await db.items.get(Number(itemId));
  if (!it) throw new AppError('errNotFound');
  assertSameCircle(u, it);
  const trust = await recomputeTrust(u.id);
  const deposit = computeDeposit(it.value, trust.score);
  const activeCount = await activeBorrowCount(u.id);
  const hasPending = (await db.borrowRequests.where({ itemId: it.id }).filter((r) => r.borrowerId === u.id && r.status === 'pending').count()) > 0;
  const owner = await db.users.get(it.ownerId);
  const blocker = borrowBlocker({ user: u, item: it, owner, activeCount, hasPending, blocked: await blockedBetween(u.id, it.ownerId), trust: trust.score });
  const lvl = levelFor(trust.score);
  const karmaCost = karmaCostOf(it);
  const karma = karmaOf(u);
  it.ownerName = owner?.name;
  return { item: it, trust: trust.score, level: lvl, deposit, days, dueAt: now() + days * DAY, blocker: blocker || (karma < karmaCost ? 'errNoKarma' : null), activeCount, karmaCost, karma };
}

async function activeBorrowCount(userId) {
  const pending = await db.borrowRequests.where({ borrowerId: userId }).filter((r) => r.status === 'pending').count();
  const tx = await db.borrowingTransactions.where({ borrowerId: userId }).filter((t) => ['handover', 'active', 'returning'].includes(t.status)).count();
  return pending + tx;
}

export async function requestBorrow(itemId, days, note = '') {
  const d = Number(days);
  if (!d || d < 1 || d > 14) throw new AppError('errDays');
  const q = await borrowQuote(itemId, d);
  if (q.blocker) throw new AppError(q.blocker, { max: q.level.maxValue, count: q.level.maxActive });
  const u = await me();
  return db.transaction('rw', db.borrowRequests, db.deposits, db.notifications, async () => {
    const id = await db.borrowRequests.add({
      itemId: q.item.id, borrowerId: u.id, lenderId: q.item.ownerId, circleId: u.circleId, days: d, note: clean(note),
      status: 'pending', createdAt: now(), trustAtRequest: q.trust, valueAtRequest: q.item.value, depositAmount: q.deposit.amount, karmaCost: q.karmaCost,
    });
    // Simulated escrow: the deposit is shown as "held", no real money moves.
    await db.deposits.add({ requestId: id, txId: null, amount: q.deposit.amount, status: 'held', deducted: 0, refunded: 0, history: [{ at: now(), ev: 'held', amount: q.deposit.amount }] });
    await notify(q.item.ownerId, 'newRequest', { name: u.name, item: q.item.name }, `/incoming`);
    await notify(u.id, 'requestSent', { item: q.item.name }, `/request/${id}`);
    return id;
  });
}

async function requestView(r) {
  const item = await db.items.get(r.itemId);
  const borrower = await db.users.get(r.borrowerId);
  const lender = await db.users.get(r.lenderId);
  const tx = await db.borrowingTransactions.where({ requestId: r.id }).first();
  const deposit = await db.deposits.where({ requestId: r.id }).first();
  return { ...r, item, borrowerName: borrower.name, borrowerColor: borrower.color, lenderName: lender.name, lenderColor: lender.color, txId: tx?.id, deposit };
}

export async function getRequest(id) {
  const u = await me();
  const r = await db.borrowRequests.get(Number(id));
  if (!r) throw new AppError('errNotFound');
  assertParty(u, r);
  const v = await requestView(r);
  v.borrowerTrust = (await getTrust(r.borrowerId)).score;
  return v;
}

export async function incomingRequests() {
  const u = await me();
  const rows = await db.borrowRequests.where({ lenderId: u.id }).toArray();
  return Promise.all(rows.sort((a, b) => b.createdAt - a.createdAt).map(async (r) => ({ ...(await requestView(r)), borrowerTrust: (await getTrust(r.borrowerId)).score })));
}
export async function outgoingRequests() {
  const u = await me();
  const rows = await db.borrowRequests.where({ borrowerId: u.id }).toArray();
  return Promise.all(rows.sort((a, b) => b.createdAt - a.createdAt).map(requestView));
}

export async function acceptRequest(id) {
  const u = await requireVerified();
  const r = await db.borrowRequests.get(Number(id));
  if (!r || r.lenderId !== u.id) throw new AppError('errNoAccess');
  if (r.status !== 'pending') throw new AppError('errRequestHandled');
  const it = await db.items.get(r.itemId);
  if (it.status !== 'available') throw new AppError('errNotAvailable');
  const txId = await db.transaction('rw', [db.borrowRequests, db.borrowingTransactions, db.items, db.deposits, db.chats, db.messages, db.notifications], async () => {
    await db.borrowRequests.update(r.id, { status: 'accepted', decidedAt: now() });
    await db.items.update(it.id, { status: 'borrowed' });
    const txId = await db.borrowingTransactions.add({
      requestId: r.id, itemId: r.itemId, borrowerId: r.borrowerId, lenderId: r.lenderId, circleId: r.circleId,
      days: r.days, status: 'handover', acceptedAt: now(), startedAt: null, dueAt: null, returnedAt: null,
      handoverCode: String(Math.floor(1000 + Math.random() * 9000)), codeTries: 0, codeOk: false, depositPaid: false,
      stagesSent: [], overdue: false, escalated: false, late: false, ratedBy: [],
    });
    const dep = await db.deposits.where({ requestId: r.id }).first();
    await db.deposits.update(dep.id, { txId });
    const chatId = await db.chats.add({ txId, createdAt: now() });
    await db.messages.add({ chatId, senderId: 0, system: 'chatOpened', createdAt: now() });
    await notify(r.borrowerId, 'accepted', { name: u.name, item: it.name }, `/tx/${txId}`);
    // Conflicting requests for the same item are declined automatically.
    const others = await db.borrowRequests.where({ itemId: r.itemId }).filter((x) => x.status === 'pending' && x.id !== r.id).toArray();
    for (const o of others) {
      await db.borrowRequests.update(o.id, { status: 'declined', declineReason: 'taken', decidedAt: now() });
      await releaseDepositForRequest(o.id, 'refunded');
      await notify(o.borrowerId, 'declined', { name: u.name, item: it.name }, `/request/${o.id}`);
    }
    return txId;
  });
  return txId;
}

async function releaseDepositForRequest(requestId, status) {
  const dep = await db.deposits.where({ requestId }).first();
  if (dep && dep.status === 'held') {
    await db.deposits.update(dep.id, { status, refunded: dep.amount, history: [...dep.history, { at: now(), ev: status, amount: dep.amount }] });
  }
}

export async function declineRequest(id, reason = '') {
  const u = await me();
  const r = await db.borrowRequests.get(Number(id));
  if (!r || r.lenderId !== u.id) throw new AppError('errNoAccess');
  if (r.status !== 'pending') throw new AppError('errRequestHandled');
  const it = await db.items.get(r.itemId);
  await db.borrowRequests.update(r.id, { status: 'declined', declineReason: reason, decidedAt: now() });
  await releaseDepositForRequest(r.id, 'refunded');
  await notify(r.borrowerId, 'declined', { name: u.name, item: it.name }, `/request/${r.id}`);
}

export async function cancelRequest(id) {
  const u = await me();
  const r = await db.borrowRequests.get(Number(id));
  if (!r || r.borrowerId !== u.id) throw new AppError('errNoAccess');
  if (r.status !== 'pending') throw new AppError('errRequestHandled');
  await db.borrowRequests.update(r.id, { status: 'cancelled', decidedAt: now() });
  await releaseDepositForRequest(r.id, 'refunded');
  const it = await db.items.get(r.itemId);
  await notify(r.lenderId, 'cancelled', { name: u.name, item: it.name }, `/incoming`);
}

// =====================================================================
// TRANSACTIONS: handover → active → return → damage window → close
// =====================================================================
export const CHECKLIST = ['ckIdentity', 'ckPowers', 'ckNoDamage', 'ckParts', 'ckWorks'];

export async function getTx(id) {
  const u = await me();
  const tx = await db.borrowingTransactions.get(Number(id));
  if (!tx) throw new AppError('errNotFound');
  assertParty(u, tx);
  const item = await db.items.get(tx.itemId);
  const borrower = await db.users.get(tx.borrowerId);
  const lender = await db.users.get(tx.lenderId);
  const photos = await db.conditionPhotos.where({ txId: tx.id }).toArray();
  const handovers = await db.handoverRecords.where({ txId: tx.id }).toArray();
  const returns = await db.returnRecords.where({ txId: tx.id }).toArray();
  const deposit = await db.deposits.where({ requestId: tx.requestId }).first();
  const penalties = await db.penalties.where({ txId: tx.id }).toArray();
  const ratings = await db.ratings.where({ txId: tx.id }).toArray();
  const dispute = await db.disputes.where({ txId: tx.id }).last();
  const chat = await db.chats.where({ txId: tx.id }).first();
  const unlocked = ['handover', 'active', 'returning'].includes(tx.status) || u.role === 'admin';
  return {
    ...tx, item,
    borrower: { id: borrower.id, name: borrower.name, color: borrower.color, dob: borrower.dob, room: unlocked || tx.borrowerId === u.id ? borrower.room : null },
    lender: { id: lender.id, name: lender.name, color: lender.color, dob: lender.dob, room: unlocked || tx.lenderId === u.id ? lender.room : null },
    photos, handovers, returns, deposit, penalties, ratings, dispute, chatId: chat?.id,
    myRole: tx.borrowerId === u.id ? 'borrower' : tx.lenderId === u.id ? 'lender' : 'admin',
    handoverCode: tx.lenderId === u.id ? tx.handoverCode : undefined, // only the lender sees the code
    damageWindowEnds: tx.returnedAt ? tx.returnedAt + DAMAGE_WINDOW_HOURS * HOUR : null,
  };
}

export async function myTransactions() {
  const u = await me();
  const rows = await db.borrowingTransactions.filter((t) => t.borrowerId === u.id || t.lenderId === u.id).toArray();
  const out = [];
  for (const t of rows) {
    const item = await db.items.get(t.itemId);
    const other = await db.users.get(t.borrowerId === u.id ? t.lenderId : t.borrowerId);
    out.push({ ...t, item, otherName: other.name, otherColor: other.color, myRole: t.borrowerId === u.id ? 'borrower' : 'lender' });
  }
  return out.sort((a, b) => (b.acceptedAt || 0) - (a.acceptedAt || 0));
}

export async function addConditionPhoto(txId, phase, data) {
  const u = await me();
  const tx = await db.borrowingTransactions.get(Number(txId));
  if (!tx) throw new AppError('errNotFound');
  if (tx.borrowerId !== u.id && tx.lenderId !== u.id) throw new AppError('errNoAccess');
  const allowed = { handover: ['handover'], return: ['active', 'returning'], damage: ['returning', 'returned', 'damage'] };
  if (!allowed[phase]?.includes(tx.status)) throw new AppError('errWrongStage');
  return db.conditionPhotos.add({ txId: tx.id, phase, userId: u.id, data, createdAt: now() });
}
export async function removeConditionPhoto(photoId) {
  const u = await me();
  const p = await db.conditionPhotos.get(photoId);
  if (!p || p.userId !== u.id) throw new AppError('errNoAccess');
  const tx = await db.borrowingTransactions.get(p.txId);
  const rec = await (p.phase === 'handover' ? db.handoverRecords : db.returnRecords).where({ txId: tx.id }).filter((r) => r.userId === u.id).first();
  if (rec) throw new AppError('errAlreadyConfirmed');
  await db.conditionPhotos.delete(photoId);
}

// Figma "Confirm Handover": the borrower types the 4-digit code shown on the lender's screen.
export async function verifyHandoverCode(txId, code) {
  const u = await me();
  const tx = await db.borrowingTransactions.get(Number(txId));
  if (!tx || tx.borrowerId !== u.id) throw new AppError('errNoAccess');
  if (tx.status !== 'handover') throw new AppError('errWrongStage');
  if (tx.codeOk) return true;
  if ((tx.codeTries || 0) >= 3) throw new AppError('errCodeLocked');
  if (String(code).trim() !== tx.handoverCode) {
    const tries = (tx.codeTries || 0) + 1;
    await db.borrowingTransactions.update(tx.id, { codeTries: tries });
    throw new AppError(tries >= 3 ? 'errCodeLocked' : 'errCodeWrong', { left: 3 - tries });
  }
  await db.borrowingTransactions.update(tx.id, { codeOk: true });
  await sysMessage(tx.id, 'codeOk');
  return true;
}
// Lender can show a fresh code if the borrower used up the tries.
export async function newHandoverCode(txId) {
  const u = await me();
  const tx = await db.borrowingTransactions.get(Number(txId));
  if (!tx || tx.lenderId !== u.id || tx.status !== 'handover') throw new AppError('errNoAccess');
  await db.borrowingTransactions.update(tx.id, { handoverCode: String(Math.floor(1000 + Math.random() * 9000)), codeTries: 0, codeOk: false });
}

// Borrower pays the deposit into escrow at pickup (simulated: no real money moves).
export const PAY_METHODS = ['jazzcash', 'easypaisa', 'card'];
export async function payDeposit(txId, method) {
  const u = await me();
  const tx = await db.borrowingTransactions.get(Number(txId));
  if (!tx || tx.borrowerId !== u.id) throw new AppError('errNoAccess');
  if (tx.status !== 'handover') throw new AppError('errWrongStage');
  if (!PAY_METHODS.includes(method)) throw new AppError('errChoice');
  if (tx.depositPaid) return;
  const dep = await db.deposits.where({ requestId: tx.requestId }).first();
  await db.deposits.update(dep.id, { paidAt: now(), method, history: [...dep.history, { at: now(), ev: 'paid', amount: dep.amount }] });
  await db.borrowingTransactions.update(tx.id, { depositPaid: true, payMethod: method });
  await sysMessage(tx.id, 'depositPaid');
  const item = await db.items.get(tx.itemId);
  await notify(tx.lenderId, 'depositPaid', { name: u.name, item: item.name, amount: dep.amount }, `/tx/${tx.id}/handover`);
}

// "Confirm it works" — needs this person's photos and the full shared checklist.
export async function confirmHandover(txId, checklist) {
  const u = await me();
  const tx = await db.borrowingTransactions.get(Number(txId));
  if (!tx || (tx.borrowerId !== u.id && tx.lenderId !== u.id)) throw new AppError('errNoAccess');
  if (tx.status !== 'handover') throw new AppError('errWrongStage');
  if (!CHECKLIST.every((k) => checklist?.[k])) throw new AppError('errChecklist');
  const photos = await db.conditionPhotos.where({ txId: tx.id }).filter((p) => p.phase === 'handover' && p.userId === u.id).count();
  if (!photos) throw new AppError('errPhotoNeeded');
  if (await db.handoverRecords.where({ txId: tx.id }).filter((r) => r.userId === u.id).count()) throw new AppError('errAlreadyConfirmed');
  if (tx.borrowerId === u.id && tx.handoverCode && (!tx.codeOk || !tx.depositPaid)) throw new AppError('errCodeAndPay');
  await db.handoverRecords.add({ txId: tx.id, userId: u.id, checklist, confirmedAt: now() });
  const otherId = tx.borrowerId === u.id ? tx.lenderId : tx.borrowerId;
  const both = (await db.handoverRecords.where({ txId: tx.id }).count()) >= 2;
  const item = await db.items.get(tx.itemId);
  if (both) {
    const startedAt = now();
    await db.borrowingTransactions.update(tx.id, { status: 'active', startedAt, dueAt: startedAt + tx.days * DAY });
    // karma moves from borrower to lender
    const req = await db.borrowRequests.get(tx.requestId);
    const cost = req.karmaCost ?? karmaCostOf(item);
    const b = await db.users.get(tx.borrowerId), l = await db.users.get(tx.lenderId);
    await db.users.update(b.id, { karma: karmaOf(b) - cost });
    await db.users.update(l.id, { karma: karmaOf(l) + cost });
    await db.borrowingTransactions.update(tx.id, { karmaPaid: cost });
    await sysMessage(tx.id, 'handoverDone');
    await notify(tx.borrowerId, 'handoverDone', { item: item.name }, `/tx/${tx.id}`);
    await notify(tx.lenderId, 'handoverDone', { item: item.name }, `/tx/${tx.id}`);
  } else {
    await notify(otherId, 'handoverWaiting', { name: u.name, item: item.name }, `/tx/${tx.id}/handover`);
  }
  return both;
}

export async function startReturn(txId) {
  const u = await me();
  const tx = await db.borrowingTransactions.get(Number(txId));
  if (!tx || (tx.borrowerId !== u.id && tx.lenderId !== u.id)) throw new AppError('errNoAccess');
  if (tx.status === 'returning') return;
  if (tx.status !== 'active') throw new AppError('errWrongStage');
  await db.borrowingTransactions.update(tx.id, { status: 'returning', returnStartedAt: now() });
  const item = await db.items.get(tx.itemId);
  await notify(tx.borrowerId === u.id ? tx.lenderId : tx.borrowerId, 'returnStarted', { name: u.name, item: item.name }, `/tx/${tx.id}/return`);
}

export async function confirmReturn(txId, checklist) {
  const u = await me();
  const tx = await db.borrowingTransactions.get(Number(txId));
  if (!tx || (tx.borrowerId !== u.id && tx.lenderId !== u.id)) throw new AppError('errNoAccess');
  if (tx.status !== 'returning') throw new AppError('errWrongStage');
  if (!checklist?.condition) throw new AppError('errChecklist');
  const photos = await db.conditionPhotos.where({ txId: tx.id }).filter((p) => p.phase === 'return' && p.userId === u.id).count();
  if (!photos) throw new AppError('errPhotoNeeded');
  if (await db.returnRecords.where({ txId: tx.id }).filter((r) => r.userId === u.id).count()) throw new AppError('errAlreadyConfirmed');
  await db.returnRecords.add({ txId: tx.id, userId: u.id, checklist, confirmedAt: now() });
  const both = (await db.returnRecords.where({ txId: tx.id }).count()) >= 2;
  const item = await db.items.get(tx.itemId);
  if (both) {
    const returnedAt = now();
    const late = !!tx.dueAt && returnedAt > tx.dueAt;
    const openPenalty = await db.penalties.where({ txId: tx.id }).filter((p) => ['pending', 'accepted', 'resolving'].includes(p.status)).count();
    await db.borrowingTransactions.update(tx.id, { status: openPenalty ? 'damage' : 'returned', returnedAt, late });
    await db.items.update(item.id, { status: 'available' });
    await sysMessage(tx.id, 'returnDone');
    for (const id of [tx.borrowerId, tx.lenderId]) {
      await notify(id, 'returnDone', { item: item.name }, `/tx/${tx.id}`);
      await recomputeTrust(id);
    }
  } else {
    await notify(tx.borrowerId === u.id ? tx.lenderId : tx.borrowerId, 'returnWaiting', { name: u.name, item: item.name }, `/tx/${tx.id}/return`);
  }
  return both;
}

// Lender says the item is fine: release the deposit before the 24 h window ends.
export async function releaseDeposit(txId) {
  const u = await me();
  const tx = await db.borrowingTransactions.get(Number(txId));
  if (!tx || tx.lenderId !== u.id) throw new AppError('errNoAccess');
  if (tx.status !== 'returned') throw new AppError('errWrongStage');
  await closeTx(tx, 'released');
}

async function closeTx(tx, depositStatus) {
  const dep = await db.deposits.where({ requestId: tx.requestId }).first();
  if (dep && dep.status === 'held') {
    await db.deposits.update(dep.id, { status: depositStatus, refunded: dep.amount - dep.deducted, history: [...dep.history, { at: now(), ev: depositStatus, amount: dep.amount - dep.deducted }] });
  }
  await db.borrowingTransactions.update(tx.id, { status: 'closed', closedAt: now() });
  const item = await db.items.get(tx.itemId);
  await notify(tx.borrowerId, 'depositReleased', { item: item.name, amount: dep ? dep.amount - dep.deducted : 0 }, `/tx/${tx.id}`);
  await recomputeTrust(tx.borrowerId);
  await recomputeTrust(tx.lenderId);
}

// ---------- damage ----------
export async function penaltyConfig() { return getSetting('penaltyConfig', DEFAULT_PENALTY_CONFIG); }

export async function previewPenalty(txId, severity, asSelfReport) {
  const tx = await db.borrowingTransactions.get(Number(txId));
  const item = await db.items.get(tx.itemId);
  const req = await db.borrowRequests.get(tx.requestId);
  return computePenalty({ value: req.valueAtRequest, ageYears: item.ageYears, severity, selfReported: asSelfReport }, await penaltyConfig());
}

export async function reportDamage(txId, { severity, description, photoIds }) {
  const u = await me();
  const tx = await db.borrowingTransactions.get(Number(txId));
  if (!tx || (tx.borrowerId !== u.id && tx.lenderId !== u.id)) throw new AppError('errNoAccess');
  if (!['returning', 'returned', 'damage'].includes(tx.status)) throw new AppError('errWrongStage');
  if (tx.status === 'returned' && now() > tx.returnedAt + DAMAGE_WINDOW_HOURS * HOUR) throw new AppError('errWindowClosed');
  if (!['minor', 'moderate', 'severe'].includes(severity)) throw new AppError('errSeverity');
  if (clean(description).length < 10) throw new AppError('errDamageDesc');
  if (!photoIds?.length) throw new AppError('errPhotoNeeded');
  if (await db.penalties.where({ txId: tx.id }).filter((p) => ['pending', 'accepted', 'resolving'].includes(p.status)).count()) throw new AppError('errDamageOpen');
  const selfReported = tx.borrowerId === u.id;
  const calc = await previewPenalty(tx.id, severity, selfReported);
  const id = await db.penalties.add({
    txId: tx.id, circleId: tx.circleId, reporterId: u.id, selfReported, severity, description: clean(description), photoIds,
    calc, amount: calc.final, status: 'pending', createdAt: now(),
  });
  if (tx.status === 'returned') await db.borrowingTransactions.update(tx.id, { status: 'damage' });
  const item = await db.items.get(tx.itemId);
  await notify(selfReported ? tx.lenderId : tx.borrowerId, 'damageReported', { name: u.name, item: item.name }, `/damage/${id}`);
  return id;
}

export async function getPenalty(id) {
  const u = await me();
  const p = await db.penalties.get(Number(id));
  if (!p) throw new AppError('errNotFound');
  const tx = await getTx(p.txId);
  assertParty(u, tx);
  const photos = await db.conditionPhotos.bulkGet(p.photoIds || []);
  return { ...p, tx, photos: photos.filter(Boolean) };
}

// The non-reporting party confirms the damage (accept) or rejects it (goes to a dispute).
export async function respondDamage(id, accept) {
  const u = await me();
  const p = await db.penalties.get(Number(id));
  const tx = await db.borrowingTransactions.get(p.txId);
  const responder = p.selfReported ? tx.lenderId : tx.borrowerId;
  if (u.id !== responder) throw new AppError('errNoAccess');
  if (p.status !== 'pending') throw new AppError('errWrongStage');
  const item = await db.items.get(tx.itemId);
  if (accept) {
    await db.penalties.update(p.id, { status: 'accepted', acceptedAt: now() });
    await notify(tx.borrowerId, 'damageConfirmed', { item: item.name, amount: p.amount }, `/damage/${p.id}`);
  } else {
    await db.penalties.update(p.id, { status: 'rejected' });
    await notify(p.reporterId, 'damageRejected', { name: u.name, item: item.name }, `/damage/${p.id}`);
  }
}

// Borrower chooses: repair, replace or pay the calculated amount.
export async function chooseResolution(id, choice) {
  const u = await me();
  const p = await db.penalties.get(Number(id));
  const tx = await db.borrowingTransactions.get(p.txId);
  if (u.id !== tx.borrowerId) throw new AppError('errNoAccess');
  if (p.status !== 'accepted') throw new AppError('errWrongStage');
  if (!['repair', 'replace', 'pay'].includes(choice)) throw new AppError('errChoice');
  const item = await db.items.get(tx.itemId);
  if (choice === 'pay') {
    const dep = await db.deposits.where({ requestId: tx.requestId }).first();
    const s = settleAgainstDeposit(dep.amount - dep.deducted, p.amount);
    const deducted = dep.deducted + s.deducted;
    const status = deducted >= dep.amount ? 'fully_deducted' : 'partially_deducted';
    await db.deposits.update(dep.id, {
      deducted, refunded: dep.amount - deducted, status,
      history: [...dep.history, { at: now(), ev: 'deducted', amount: s.deducted }, ...(s.balanceDue ? [{ at: now(), ev: 'balanceDue', amount: s.balanceDue }] : []), { at: now(), ev: 'refunded', amount: dep.amount - deducted }],
    });
    await db.penalties.update(p.id, { status: 'resolved', resolution: 'pay', settlement: s, resolvedAt: now() });
    await notify(tx.lenderId, 'damagePaid', { name: u.name, item: item.name, amount: p.amount }, `/damage/${p.id}`);
    await finishAfterPenalty(tx);
  } else {
    await db.penalties.update(p.id, { status: 'resolving', resolution: choice });
    await notify(tx.lenderId, choice === 'repair' ? 'damageRepair' : 'damageReplace', { name: u.name, item: item.name }, `/damage/${p.id}`);
  }
}

// Lender confirms the repair or replacement was done.
export async function confirmFixed(id) {
  const u = await me();
  const p = await db.penalties.get(Number(id));
  const tx = await db.borrowingTransactions.get(p.txId);
  if (u.id !== tx.lenderId) throw new AppError('errNoAccess');
  if (p.status !== 'resolving') throw new AppError('errWrongStage');
  await db.penalties.update(p.id, { status: 'resolved', resolvedAt: now() });
  await finishAfterPenalty(tx);
}

async function finishAfterPenalty(tx) {
  const fresh = await db.borrowingTransactions.get(tx.id);
  if (fresh.returnedAt) {
    const dep = await db.deposits.where({ requestId: tx.requestId }).first();
    await closeTx(fresh, dep.deducted ? dep.status : 'released');
  }
  await recomputeTrust(tx.borrowerId);
}

// ---------- ratings ----------
export async function rate(txId, stars, comment = '') {
  const u = await me();
  const tx = await db.borrowingTransactions.get(Number(txId));
  if (!tx || (tx.borrowerId !== u.id && tx.lenderId !== u.id)) throw new AppError('errNoAccess');
  if (!['returned', 'damage', 'closed', 'disputed'].includes(tx.status)) throw new AppError('errRateLater');
  const s = Number(stars);
  if (!(s >= 1 && s <= 5)) throw new AppError('errStars');
  if (await db.ratings.where({ txId: tx.id }).filter((r) => r.fromId === u.id).count()) throw new AppError('errRated');
  const toId = tx.borrowerId === u.id ? tx.lenderId : tx.borrowerId;
  await db.ratings.add({ txId: tx.id, fromId: u.id, toId, stars: s, comment: clean(comment), role: tx.borrowerId === u.id ? 'asLender' : 'asBorrower', fromName: u.name, createdAt: now() });
  await recomputeTrust(toId);
  await notify(toId, 'rated', { name: u.name, stars: s }, `/profile`);
}

// =====================================================================
// CHAT (kept as evidence: messages cannot be edited or deleted)
// =====================================================================
async function sysMessage(txId, key) {
  const chat = await db.chats.where({ txId }).first();
  if (chat) await db.messages.add({ chatId: chat.id, senderId: 0, system: key, createdAt: now() });
}
export async function chatFor(txId) {
  const tx = await getTx(txId);
  const msgs = await db.messages.where({ chatId: tx.chatId }).sortBy('createdAt');
  return { tx, msgs };
}
export async function sendMessage(txId, text) {
  const u = await me();
  const tx = await db.borrowingTransactions.get(Number(txId));
  if (!tx || (tx.borrowerId !== u.id && tx.lenderId !== u.id)) throw new AppError('errNoAccess');
  const t = clean(text);
  if (!t) return;
  if (t.length > 1000) throw new AppError('errMsgLong');
  if (await blockedBetween(tx.borrowerId, tx.lenderId)) throw new AppError('errBlocked');
  const chat = await db.chats.where({ txId: tx.id }).first();
  await db.messages.add({ chatId: chat.id, senderId: u.id, text: t, createdAt: now() });
  const other = tx.borrowerId === u.id ? tx.lenderId : tx.borrowerId;
  const unread = await db.notifications.where({ userId: other }).filter((n) => !n.read && n.type === 'message' && n.link === `/chat/${tx.id}`).count();
  if (!unread) await notify(other, 'message', { name: u.name }, `/chat/${tx.id}`);
}
export async function myChats() {
  const list = await myTransactions();
  const out = [];
  for (const t of list) {
    const chat = await db.chats.where({ txId: t.id }).first();
    if (!chat) continue;
    const last = (await db.messages.where({ chatId: chat.id }).sortBy('createdAt')).pop();
    out.push({ ...t, last });
  }
  return out.sort((a, b) => (b.last?.createdAt || 0) - (a.last?.createdAt || 0));
}

// =====================================================================
// NOTIFICATIONS
// =====================================================================
export async function myNotifications() {
  const u = await me();
  return (await db.notifications.where({ userId: u.id }).toArray()).sort((a, b) => b.createdAt - a.createdAt);
}
export async function markRead(id) {
  const u = await me();
  const n = await db.notifications.get(id);
  if (n && n.userId === u.id) await db.notifications.update(id, { read: 1 });
}
export async function markAllRead() {
  const u = await me();
  await db.notifications.where({ userId: u.id }).modify({ read: 1 });
}

// =====================================================================
// SAFETY: block, report, disputes
// =====================================================================
export async function blockUser(userId) {
  const u = await me();
  const other = await db.users.get(Number(userId));
  assertSameCircle(u, other);
  if (other.id === u.id) throw new AppError('errSelf');
  if (!(await db.blocks.filter((b) => b.blockerId === u.id && b.blockedId === other.id).count())) await db.blocks.add({ blockerId: u.id, blockedId: other.id, createdAt: now() });
  // pending requests between the two are cancelled
  const pend = await db.borrowRequests.filter((r) => r.status === 'pending' && ((r.borrowerId === u.id && r.lenderId === other.id) || (r.borrowerId === other.id && r.lenderId === u.id))).toArray();
  for (const r of pend) { await db.borrowRequests.update(r.id, { status: 'cancelled', decidedAt: now() }); await releaseDepositForRequest(r.id, 'refunded'); }
}
export async function unblockUser(userId) {
  const u = await me();
  await db.blocks.filter((b) => b.blockerId === u.id && b.blockedId === Number(userId)).delete();
}
export async function myBlocks() {
  const u = await me();
  const rows = await db.blocks.where({ blockerId: u.id }).toArray();
  return Promise.all(rows.map(async (b) => ({ ...b, user: await db.users.get(b.blockedId) })));
}
export async function isBlockedByMe(userId) {
  const u = await me();
  return (await db.blocks.filter((b) => b.blockerId === u.id && b.blockedId === Number(userId)).count()) > 0;
}

export const REPORT_REASONS = ['rsNoReturn', 'rsDamage', 'rsHarass', 'rsFake', 'rsScam', 'rsOther'];
export async function reportUser(userId, reason, details, txId = null) {
  const u = await me();
  const other = await db.users.get(Number(userId));
  assertSameCircle(u, other);
  if (other.id === u.id) throw new AppError('errSelf');
  if (!REPORT_REASONS.includes(reason)) throw new AppError('errReason');
  if (clean(details).length < 10) throw new AppError('errDetails');
  const id = await db.reports.add({ circleId: u.circleId, reporterId: u.id, reportedId: other.id, reason, details: clean(details), txId, status: 'open', createdAt: now() });
  await notifyAdmins(u.circleId, 'newReport', { name: other.name }, `/admin/reports`);
  return id;
}

export async function openDispute(txId, description) {
  const u = await me();
  const tx = await db.borrowingTransactions.get(Number(txId));
  if (!tx || (tx.borrowerId !== u.id && tx.lenderId !== u.id)) throw new AppError('errNoAccess');
  if (['handover'].includes(tx.status)) throw new AppError('errWrongStage');
  if (clean(description).length < 15) throw new AppError('errDisputeDesc');
  if (await db.disputes.where({ txId: tx.id }).filter((d) => ['open', 'under_review'].includes(d.status)).count()) throw new AppError('errDisputeOpen');
  const id = await db.disputes.add({
    txId: tx.id, circleId: tx.circleId, raisedBy: u.id, against: tx.borrowerId === u.id ? tx.lenderId : tx.borrowerId,
    description: clean(description), status: 'open', createdAt: now(), prevStatus: tx.status, history: [{ at: now(), status: 'open', by: u.id }],
  });
  await db.borrowingTransactions.update(tx.id, { status: 'disputed', prevStatus: tx.status });
  await sysMessage(tx.id, 'disputeOpened');
  const item = await db.items.get(tx.itemId);
  await notify(tx.borrowerId === u.id ? tx.lenderId : tx.borrowerId, 'disputeOpened', { name: u.name, item: item.name }, `/dispute/${id}`);
  await notifyAdmins(tx.circleId, 'disputeAdmin', { item: item.name }, `/admin/disputes/${id}`);
  return id;
}

// Full evidence pack: before/after photos, chat, damage reports, related reports.
export async function disputeEvidence(id) {
  const u = await me();
  const d = await db.disputes.get(Number(id));
  if (!d) throw new AppError('errNotFound');
  const tx = await getTx(d.txId);
  assertParty(u, tx);
  const chat = await db.messages.where({ chatId: tx.chatId }).sortBy('createdAt');
  const reports = await db.reports.filter((r) => r.txId === tx.id || ((r.reporterId === tx.borrowerId && r.reportedId === tx.lenderId) || (r.reporterId === tx.lenderId && r.reportedId === tx.borrowerId))).toArray();
  const raisedBy = await db.users.get(d.raisedBy);
  const decidedBy = d.decidedBy ? await db.users.get(d.decidedBy) : null;
  return { ...d, tx, chat, reports, raisedByName: raisedBy.name, decidedByName: decidedBy?.name };
}

export async function myDisputes() {
  const u = await me();
  const rows = await db.disputes.filter((d) => d.raisedBy === u.id || d.against === u.id).toArray();
  return Promise.all(rows.map(async (d) => ({ ...d, item: await db.items.get((await db.borrowingTransactions.get(d.txId)).itemId) })));
}

// =====================================================================
// ADMIN (circle admin only, own circle only)
// =====================================================================
export async function adminStats() {
  const a = await requireAdmin();
  const c = a.circleId;
  const users = await db.users.where({ circleId: c }).toArray();
  const txs = await db.borrowingTransactions.where({ circleId: c }).toArray();
  return {
    members: users.length,
    pendingVerifications: users.filter((u) => u.verification === 'pending').length,
    activeLoans: txs.filter((t) => ['handover', 'active', 'returning'].includes(t.status)).length,
    overdue: txs.filter((t) => t.overdue && ['active', 'returning'].includes(t.status)).length,
    openDisputes: await db.disputes.where({ circleId: c }).filter((d) => ['open', 'under_review'].includes(d.status)).count(),
    openReports: await db.reports.where({ circleId: c }).filter((r) => r.status === 'open').count(),
    items: await db.items.where({ circleId: c }).filter((i) => i.status !== 'removed').count(),
    banned: users.filter((u) => u.banned).length,
    circle: await db.circles.get(c),
  };
}

export async function adminMembers() {
  const a = await requireAdmin();
  const users = await db.users.where({ circleId: a.circleId }).toArray();
  return Promise.all(users.map(async (u) => ({
    id: u.id, name: u.name, email: u.email, room: u.room, role: u.role, verification: u.verification, banned: u.banned, color: u.color, createdAt: u.createdAt,
    trust: (await getTrust(u.id)).score, strikes: await db.strikes.where({ userId: u.id }).filter((s) => s.active).count(),
  })));
}

export async function adminMember(userId) {
  const a = await requireAdmin();
  const u = await db.users.get(Number(userId));
  assertSameCircle(a, u);
  const strikes = await db.strikes.where({ userId: u.id }).toArray();
  const txs = await db.borrowingTransactions.filter((t) => t.borrowerId === u.id || t.lenderId === u.id).toArray();
  const reports = await db.reports.filter((r) => r.reportedId === u.id).toArray();
  return { ...u, passHash: undefined, salt: undefined, trust: await recomputeTrust(u.id), strikes: strikes.sort((x, y) => y.createdAt - x.createdAt), txCount: txs.length, reports };
}

export async function adminPendingVerifications() {
  const a = await requireAdmin();
  return db.users.where({ circleId: a.circleId }).filter((u) => u.verification === 'pending').toArray();
}
export async function approveVerification(userId) {
  const a = await requireAdmin();
  const u = await db.users.get(Number(userId));
  assertSameCircle(a, u);
  if (u.verification !== 'pending') throw new AppError('errWrongStage');
  await db.users.update(u.id, { verification: 'verified', verifiedAt: now(), verifiedBy: a.id });
  await recomputeTrust(u.id);
  await notify(u.id, 'verified', {}, '/home');
}
export async function rejectVerification(userId, reason) {
  const a = await requireAdmin();
  const u = await db.users.get(Number(userId));
  assertSameCircle(a, u);
  if (clean(reason).length < 5) throw new AppError('errReasonText');
  await db.users.update(u.id, { verification: 'email_verified', rejectReason: clean(reason), idCardPhoto: null, idCardBack: null });
  await notify(u.id, 'verifyRejected', { reason: clean(reason) }, '/verify-id');
}

// Only circle admins issue strikes. 1 = warning, 2 = serious warning, 3 = ban.
export async function issueStrike(userId, reason, source = null) {
  const a = await requireAdmin();
  const u = await db.users.get(Number(userId));
  assertSameCircle(a, u);
  if (u.id === a.id) throw new AppError('errSelf');
  if (clean(reason).length < 5) throw new AppError('errReasonText');
  await db.strikes.add({ userId: u.id, circleId: a.circleId, adminId: a.id, adminName: a.name, reason: clean(reason), source, active: true, createdAt: now() });
  const count = await db.strikes.where({ userId: u.id }).filter((s) => s.active).count();
  if (count >= 3) {
    await db.users.update(u.id, { banned: true, bannedAt: now() });
    const items = await db.items.where({ ownerId: u.id }).filter((i) => i.status === 'available').toArray();
    for (const it of items) {
      for (const r of await db.borrowRequests.where({ itemId: it.id }).filter((x) => x.status === 'pending').toArray()) {
        await db.borrowRequests.update(r.id, { status: 'declined', declineReason: 'banned', decidedAt: now() });
        await releaseDepositForRequest(r.id, 'refunded');
      }
    }
  }
  await notify(u.id, count >= 3 ? 'banned' : count === 2 ? 'strike2' : 'strike1', { reason: clean(reason) }, '/profile/strikes');
  await recomputeTrust(u.id);
  return count;
}
export async function revokeStrike(strikeId) {
  const a = await requireAdmin();
  const s = await db.strikes.get(Number(strikeId));
  assertSameCircle(a, s);
  await db.strikes.update(s.id, { active: false, revokedAt: now(), revokedBy: a.id });
  const count = await db.strikes.where({ userId: s.userId }).filter((x) => x.active).count();
  if (count < 3) await db.users.update(s.userId, { banned: false });
  await recomputeTrust(s.userId);
}
export async function adminStrikes() {
  const a = await requireAdmin();
  const rows = await db.strikes.where({ circleId: a.circleId }).toArray();
  return Promise.all(rows.sort((x, y) => y.createdAt - x.createdAt).map(async (s) => ({ ...s, userName: (await db.users.get(s.userId)).name })));
}
export async function myStrikes() {
  const u = await db.users.get(sessionId());
  return (await db.strikes.where({ userId: u.id }).toArray()).sort((x, y) => y.createdAt - x.createdAt);
}

export async function adminReports() {
  const a = await requireAdmin();
  const rows = await db.reports.where({ circleId: a.circleId }).toArray();
  return Promise.all(rows.sort((x, y) => y.createdAt - x.createdAt).map(async (r) => ({ ...r, reporterName: (await db.users.get(r.reporterId)).name, reportedName: (await db.users.get(r.reportedId)).name })));
}
export async function resolveReport(id, outcome, note) {
  const a = await requireAdmin();
  const r = await db.reports.get(Number(id));
  assertSameCircle(a, r);
  if (!['dismissed', 'actioned'].includes(outcome)) throw new AppError('errChoice');
  await db.reports.update(r.id, { status: outcome, adminNote: clean(note), resolvedAt: now(), resolvedBy: a.id });
  await notify(r.reporterId, 'reportResolved', { outcome }, null);
}

export async function adminOverdue() {
  const a = await requireAdmin();
  const rows = await db.borrowingTransactions.where({ circleId: a.circleId }).filter((t) => ['active', 'returning'].includes(t.status) && t.dueAt && now() > t.dueAt).toArray();
  return Promise.all(rows.map(async (t) => ({ ...t, item: await db.items.get(t.itemId), borrowerName: (await db.users.get(t.borrowerId)).name, lenderName: (await db.users.get(t.lenderId)).name })));
}

export async function adminActivity() {
  const a = await requireAdmin();
  const rows = await db.borrowingTransactions.where({ circleId: a.circleId }).toArray();
  const reqs = await db.borrowRequests.where({ circleId: a.circleId }).filter((r) => r.status === 'pending').toArray();
  const tx = await Promise.all(rows.map(async (t) => ({ ...t, item: await db.items.get(t.itemId), borrowerName: (await db.users.get(t.borrowerId)).name, lenderName: (await db.users.get(t.lenderId)).name })));
  const pending = await Promise.all(reqs.map(async (r) => ({ ...r, item: await db.items.get(r.itemId), borrowerName: (await db.users.get(r.borrowerId)).name, lenderName: (await db.users.get(r.lenderId)).name })));
  return { tx: tx.sort((x, y) => (y.acceptedAt || 0) - (x.acceptedAt || 0)), pending };
}

export async function adminDisputes() {
  const a = await requireAdmin();
  const rows = await db.disputes.where({ circleId: a.circleId }).toArray();
  return Promise.all(rows.sort((x, y) => y.createdAt - x.createdAt).map(async (d) => {
    const tx = await db.borrowingTransactions.get(d.txId);
    return { ...d, item: await db.items.get(tx.itemId), raisedByName: (await db.users.get(d.raisedBy)).name, againstName: (await db.users.get(d.against)).name };
  }));
}
export async function setDisputeStatus(id, status) {
  const a = await requireAdmin();
  const d = await db.disputes.get(Number(id));
  assertSameCircle(a, d);
  if (status !== 'under_review') throw new AppError('errChoice');
  await db.disputes.update(d.id, { status, history: [...d.history, { at: now(), status, by: a.id }] });
  for (const uid of [d.raisedBy, d.against]) await notify(uid, 'disputeUpdate', { status }, `/dispute/${d.id}`);
}
// outcome: 'uphold' (penalty stands), 'dismiss' (no penalty, deposit released), 'none' (no penalty involved) or 'reject' (dispute rejected)
export async function decideDispute(id, { outcome, decision, reasoning }) {
  const a = await requireAdmin();
  const d = await db.disputes.get(Number(id));
  assertSameCircle(a, d);
  if (!['open', 'under_review'].includes(d.status)) throw new AppError('errWrongStage');
  if (!['uphold', 'dismiss', 'none', 'reject'].includes(outcome)) throw new AppError('errChoice');
  if (clean(decision).length < 5 || clean(reasoning).length < 10) throw new AppError('errDecision');
  const status = outcome === 'reject' ? 'rejected' : 'resolved';
  await db.disputes.update(d.id, { status, outcome, decision: clean(decision), reasoning: clean(reasoning), decidedBy: a.id, decidedAt: now(), history: [...d.history, { at: now(), status, by: a.id }] });
  const tx = await db.borrowingTransactions.get(d.txId);
  const pen = await db.penalties.where({ txId: tx.id }).filter((p) => ['pending', 'rejected', 'accepted'].includes(p.status)).last();
  // Decide what happens to an open damage claim.
  let penaltyStands = null;
  if (pen) {
    if (outcome === 'uphold') penaltyStands = true;
    else if (outcome === 'dismiss') penaltyStands = false;
    else if (outcome === 'reject') penaltyStands = d.raisedBy === tx.borrowerId; // borrower's challenge rejected → claim stands
  }
  if (penaltyStands === true) {
    await db.penalties.update(pen.id, { status: 'accepted', upheldBy: a.id });
    await db.borrowingTransactions.update(tx.id, { status: tx.returnedAt ? 'damage' : tx.prevStatus });
    await notify(tx.borrowerId, 'damageConfirmed', { item: (await db.items.get(tx.itemId)).name, amount: pen.amount }, `/damage/${pen.id}`);
  } else if (penaltyStands === false) {
    await db.penalties.update(pen.id, { status: 'dismissed' });
    if (tx.returnedAt) await closeTx({ ...tx }, 'released');
    else await db.borrowingTransactions.update(tx.id, { status: tx.prevStatus });
  } else {
    const back = tx.prevStatus === 'damage' && !pen ? 'returned' : tx.prevStatus;
    await db.borrowingTransactions.update(tx.id, { status: back });
  }
  await sysMessage(tx.id, 'disputeDecided');
  for (const uid of [d.raisedBy, d.against]) await notify(uid, 'disputeDecided', { status }, `/dispute/${d.id}`);
  await recomputeTrust(tx.borrowerId);
}

export async function adminSettings() {
  await requireAdmin();
  return { penalty: await penaltyConfig(), reminders: await getSetting('reminderStages', DEFAULT_REMINDER_STAGES) };
}
export async function saveAdminSettings({ penalty, reminders }) {
  await requireAdmin();
  const p = penalty;
  const nums = [p.wearPerYear, p.minFactor, p.severity.minor, p.severity.moderate, p.severity.severe, p.honestyDiscount];
  if (nums.some((n) => !(Number.isFinite(Number(n)) && n >= 0 && n <= 100))) throw new AppError('errPercent');
  if (reminders.some((r) => !Number.isFinite(Number(r.hours)))) throw new AppError('errHours');
  const sorted = reminders.map((r) => Number(r.hours));
  if (sorted.some((h, i) => i && h <= sorted[i - 1])) throw new AppError('errStageOrder');
  await setSetting('penaltyConfig', {
    wearPerYear: Number(p.wearPerYear), minFactor: Number(p.minFactor), honestyDiscount: Number(p.honestyDiscount),
    severity: { minor: Number(p.severity.minor), moderate: Number(p.severity.moderate), severe: Number(p.severity.severe) },
  });
  await setSetting('reminderStages', reminders.map((r) => ({ key: r.key, hours: Number(r.hours) })));
}

// =====================================================================
// BACKGROUND ENGINE: reminders, overdue, escalation, damage window
// Runs on app start, every 30 s, and after the demo clock moves.
// =====================================================================
export async function tick() {
  const t = now();
  const stages = await getSetting('reminderStages', DEFAULT_REMINDER_STAGES);
  const active = await db.borrowingTransactions.filter((x) => ['active', 'returning'].includes(x.status) && x.dueAt).toArray();
  for (const tx of active) {
    const due = dueStages(tx.dueAt, t, stages, tx.stagesSent || []);
    if (!due.length) continue;
    const item = await db.items.get(tx.itemId);
    const patch = { stagesSent: [...(tx.stagesSent || []), ...due] };
    for (const s of due) {
      if (s === 'reminder') await notify(tx.borrowerId, 'dueSoon', { item: item.name }, `/tx/${tx.id}`);
      if (s === 'strong') await notify(tx.borrowerId, 'dueNow', { item: item.name }, `/tx/${tx.id}`);
      if (s === 'overdue') {
        patch.overdue = true;
        await notify(tx.borrowerId, 'overdue', { item: item.name }, `/tx/${tx.id}`);
        await notify(tx.lenderId, 'overdueLender', { item: item.name }, `/tx/${tx.id}`);
      }
      if (s === 'escalate') {
        patch.escalated = true; patch.overdue = true;
        const b = await db.users.get(tx.borrowerId);
        await notifyAdmins(tx.circleId, 'escalated', { item: item.name, name: b.name }, `/admin/overdue`);
        await notify(tx.borrowerId, 'escalatedBorrower', { item: item.name }, `/tx/${tx.id}`);
      }
    }
    await db.borrowingTransactions.update(tx.id, patch);
  }
  // 24 h window passed with no damage report → deposit released automatically
  const returned = await db.borrowingTransactions.where('status').equals('returned').toArray();
  for (const tx of returned) {
    if (t > tx.returnedAt + DAMAGE_WINDOW_HOURS * HOUR) await closeTx(tx, 'released');
  }
}

// Circle directory for members: names, trust and role only (no email, no address).
export async function adminMembersSafe() {
  const u = await me();
  const hide = await blockedIds(u.id);
  const users = await db.users.where({ circleId: u.circleId }).filter((x) => x.verification === 'verified' && !x.banned && !hide.has(x.id)).toArray();
  return Promise.all(users.map(async (x) => ({ id: x.id, name: x.name, color: x.color, role: x.role, trust: (await getTrust(x.id)).score })));
}

// Simulated escrow ledger for the current user (as borrower).
export async function myDeposits() {
  const u = await me();
  const reqs = await db.borrowRequests.where({ borrowerId: u.id }).toArray();
  const out = [];
  for (const r of reqs) {
    const dep = await db.deposits.where({ requestId: r.id }).first();
    if (!dep) continue;
    const item = await db.items.get(r.itemId);
    const lender = await db.users.get(r.lenderId);
    out.push({ ...dep, item, lenderName: lender.name, requestStatus: r.status, createdAt: r.createdAt });
  }
  return out.sort((a, b) => b.createdAt - a.createdAt);
}
