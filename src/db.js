// Local, persistent database (IndexedDB through Dexie). On Android this lives inside the app's
// WebView storage, so data survives app restarts. Every table matches an entity in the spec.
import Dexie from 'dexie';

export const db = new Dexie('saanjh');

db.version(1).stores({
  circles: '++id, name',
  circleAdmins: '++id, circleId, userId',
  users: '++id, &email, circleId, role, verification',
  trustScores: 'userId',
  categories: 'key',
  items: '++id, ownerId, circleId, status, category, createdAt',
  borrowRequests: '++id, itemId, borrowerId, lenderId, circleId, status, createdAt',
  borrowingTransactions: '++id, &requestId, itemId, borrowerId, lenderId, circleId, status, dueAt',
  handoverRecords: '++id, txId, userId',
  returnRecords: '++id, txId, userId',
  conditionPhotos: '++id, txId, phase, userId',
  deposits: '++id, &requestId, txId, status',
  penalties: '++id, txId, status, reporterId',
  ratings: '++id, txId, fromId, toId',
  strikes: '++id, userId, circleId, active',
  chats: '++id, &txId',
  messages: '++id, chatId, createdAt',
  notifications: '++id, userId, read, createdAt',
  itemRequests: '++id, circleId, userId, status, createdAt',
  requestResponses: '++id, requestId, userId',
  reports: '++id, circleId, reporterId, reportedId, status',
  disputes: '++id, txId, circleId, status',
  blocks: '++id, blockerId, blockedId',
  otps: '++id, email, purpose',
  settings: 'key',
});

// ---------- settings helpers ----------
export async function getSetting(key, fallback) {
  const row = await db.settings.get(key);
  return row ? row.value : fallback;
}
export async function setSetting(key, value) {
  await db.settings.put({ key, value });
}

// ---------- simulated clock ----------
// The demo can "fast-forward" time so due dates, reminders, overdue escalation and the
// 24-hour damage window can be shown in a few minutes. Offset is stored in settings.
let offsetMs = 0;
try { offsetMs = Number(globalThis.localStorage?.getItem('saanjh.timeOffset') || 0); } catch { /* storage blocked */ }
export function now() {
  return Date.now() + offsetMs;
}
export async function setTimeOffset(ms) {
  offsetMs = ms;
  try { localStorage.setItem('saanjh.timeOffset', String(ms)); } catch { /* storage may be unavailable */ }
  await setSetting('timeOffset', ms);
}
export function getTimeOffset() {
  return offsetMs;
}
export async function loadClock() {
  offsetMs = Number(await getSetting('timeOffset', offsetMs)) || 0;
}
