// Demo data: three circles, members in every state, past loans, an active loan, an overdue
// escalated loan, an open dispute, an open report and posts on the request board.
import { db, now } from './db.js';
import { HOUR, DAY, computeDeposit, computePenalty, DEFAULT_PENALTY_CONFIG, DEFAULT_REMINDER_STAGES } from './logic/rules.js';
import { hashPassword, recomputeTrust } from './services/core.js';

export const DEMO_PASSWORD = 'saanjh123';
export const DEMO_ACCOUNTS = [
  { email: 'ayesha@example.com', role: 'borrower' },
  { email: 'waiz@example.com', role: 'lender' },
  { email: 'sana.admin@example.com', role: 'admin' },
];

// Clearly-labelled sample pictures (seed data has no real photos).
export function samplePhoto(label, color = '#1F6E5E', note = 'Sample photo') {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">
<rect width="400" height="300" fill="#E2EEE9"/><rect x="20" y="20" width="360" height="260" rx="18" fill="#fff" stroke="${color}" stroke-width="3" stroke-dasharray="10 8"/>
<circle cx="200" cy="120" r="46" fill="${color}" opacity="0.18"/><text x="200" y="132" font-family="Arial" font-size="34" text-anchor="middle" fill="${color}">&#9679;</text>
<text x="200" y="205" font-family="Arial" font-weight="bold" font-size="22" text-anchor="middle" fill="#1E1E1E">${label}</text>
<text x="200" y="238" font-family="Arial" font-size="15" text-anchor="middle" fill="#6B6B6B">${note}</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
function sampleCnic(name, side = 'front') {
  const body = side === 'front'
    ? `<rect x="22" y="78" width="110" height="135" rx="8" fill="#E2EEE9"/><circle cx="77" cy="125" r="26" fill="#9DBFB4"/><rect x="42" y="158" width="70" height="40" rx="20" fill="#9DBFB4"/>
<text x="150" y="100" font-family="Arial" font-size="13" fill="#555">Name</text><text x="150" y="122" font-family="Arial" font-size="19" font-weight="bold" fill="#1E1E1E">${name}</text>
<text x="150" y="152" font-family="Arial" font-size="13" fill="#555">Identity Number</text><text x="150" y="172" font-family="Arial" font-size="16" fill="#1E1E1E">XXXXX-XXXXXXX-X</text>`
    : `<text x="22" y="100" font-family="Arial" font-size="13" fill="#555">Present address</text><text x="22" y="122" font-family="Arial" font-size="16" fill="#1E1E1E">Hayatabad, Peshawar</text>
<rect x="290" y="80" width="110" height="110" fill="#E2EEE9"/><text x="345" y="140" font-family="Arial" font-size="12" text-anchor="middle" fill="#555">QR</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="430" height="270" viewBox="0 0 430 270">
<rect width="430" height="270" rx="16" fill="#fff" stroke="#1F6E5E" stroke-width="4"/><rect width="430" height="58" rx="16" fill="#1F6E5E"/>
<text x="20" y="37" font-family="Arial" font-weight="bold" font-size="19" fill="#fff">CNIC / Form-B — ${side === 'front' ? 'Front' : 'Back'}</text>
${body}
<text x="215" y="248" font-family="Arial" font-size="15" font-weight="bold" fill="#DD5A4E" text-anchor="middle">SAMPLE — demo data, not a real card</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

// Bump this whenever the starting data changes, so phones with older saved data get the new areas.
export const SEED_VERSION = 5;
export async function seedIfEmpty() {
  const ver = (await db.settings.get('seedVersion'))?.value;
  if ((await db.circles.count()) > 0 && ver === SEED_VERSION) return false;
  await db.transaction('rw', db.tables, async () => { for (const tb of db.tables) await tb.clear(); });
  await seed();
  await db.settings.put({ key: 'seedVersion', value: SEED_VERSION });
  return true;
}

export async function seed() {
  const T = now();
  const salt = 'demo-salt-saanjh';
  const passHash = await hashPassword(DEMO_PASSWORD, salt);

  // Circles are neighbourhoods. Everyone in one circle lives in the same area.
  const peshawar = await db.circles.add({ name: 'Hayatabad Phase 1, Peshawar', type: 'area', province: 'Khyber Pakhtunkhwa', district: 'Peshawar' });
  await db.circles.add({ name: 'University Town, Peshawar', type: 'area', province: 'Khyber Pakhtunkhwa', district: 'Peshawar' });
  const lahore = await db.circles.add({ name: 'DHA Phase 5, Lahore', type: 'area', province: 'Punjab', district: 'Lahore' });
  await db.circles.add({ name: 'Johar Town, Lahore', type: 'area', province: 'Punjab', district: 'Lahore' });
  const isb = await db.circles.add({ name: 'F-10, Islamabad', type: 'area', province: 'Islamabad Capital Territory', district: 'Islamabad' });
  await db.circles.add({ name: 'Gulshan-e-Iqbal Block 13, Karachi East', type: 'area', province: 'Sindh', district: 'Karachi East' });

  const cats = ['electronics', 'kitchen', 'tools', 'study', 'laundry', 'sports', 'events', 'others'];
  await db.categories.bulkPut(cats.map((key, i) => ({ key, order: i })));

  const mk = (name, email, circleId, room, color, extra = {}) =>
    db.users.add({ name, email, salt, passHash, circleId, room, role: 'member', verification: 'verified', idCardPhoto: sampleCnic(name, 'front'), idCardBack: sampleCnic(name, 'back'), dob: ['1998-03-11','2001-07-22','1995-11-02','2003-01-30','1999-09-09'][name.length % 5], banned: false, createdAt: T - 60 * DAY, color, ...extra });

  const sana = await mk('Sana Javed', 'sana.admin@example.com', peshawar, 'House 3, Street 1, Sector D-1', '#7A5BA6', { role: 'admin' });
  const ayesha = await mk('Ayesha Khan', 'ayesha@example.com', peshawar, 'House 214, Street 6, Sector E-3', '#EDB151');
  const waiz = await mk('Muhammad Waiz', 'waiz@example.com', peshawar, 'House 107, Street 2, Sector E-1', '#1F6E5E');
  const hira = await mk('Hira Shah', 'hira@example.com', peshawar, 'House 12, Street 9, Sector F-2', '#5B7DB1');
  const maryam = await mk('Maryam Ali', 'maryam@example.com', peshawar, 'House 220, Street 6, Sector E-3', '#C0675B');
  const zainab = await mk('Zainab Noor', 'zainab@example.com', peshawar, 'House 31, Street 4, Sector F-1', '#3E8E7E');
  const bilal = await mk('Bilal Ahmed', 'bilal@example.com', peshawar, 'House 115, Street 3, Sector E-2', '#4F6D7A');
  await mk('Fatima Rauf', 'fatima@example.com', peshawar, 'House 202, Street 8, Sector E-3', '#B08A3E', { createdAt: T - DAY });
  const ali = await mk('Ali Raza', 'ali.admin@example.com', lahore, 'House 40, Street 11, Block K', '#7A5BA6', { role: 'admin' });
  const usman = await mk('Usman Tariq', 'usman@example.com', lahore, 'House 9, Street 2, Block L', '#5B7DB1');
  const omar = await mk('Omar Farooq', 'omar.admin@example.com', isb, 'House 5, Street 30, F-10/2', '#7A5BA6', { role: 'admin' });

  await db.circleAdmins.bulkAdd([{ circleId: peshawar, userId: sana }, { circleId: lahore, userId: ali }, { circleId: isb, userId: omar }]);

  const item = (ownerId, circleId, name, category, description, ageYears, value, status = 'available', ago = 40) =>
    db.items.add({ ownerId, circleId, name, category, description, ageYears, value, status, photo: null, createdAt: T - ago * DAY });

  const iron = await item(waiz, peshawar, 'Philips Steam Iron', 'laundry', 'Steam iron, heats up in a minute. Please empty the water tank after use.', 2, 4500, 'available', 45);
  const calc = await item(waiz, peshawar, 'Casio fx-991ES Calculator', 'study', 'Scientific calculator, allowed in board and university exams. Fresh battery.', 3, 3500, 'available', 44);
  const charger = await item(waiz, peshawar, 'Dell Laptop Charger 65W', 'electronics', 'Original Dell 65W charger with round pin. Fits most Dell laptops.', 1, 5000, 'borrowed', 43);
  const drill = await item(waiz, peshawar, 'Bosch Drill Machine', 'tools', 'Corded drill with 6 bits. Good for hanging shelves and frames.', 4, 12000, 'available', 42);
  const spatula = await item(waiz, peshawar, 'Royal Ford Spatula', 'kitchen', 'Non-stick safe spatula, 12 cm head.', 1, 600, 'available', 41);
  const kettle = await item(hira, peshawar, 'Electric Kettle', 'kitchen', '1.7 litre kettle, boils in 3 minutes.', 2, 3000, 'available', 39);
  const rackets = await item(hira, peshawar, 'Badminton Rackets (pair)', 'sports', 'Two Yonex rackets with a shuttle tube.', 1, 2500, 'available', 38);
  const umbrella = await item(maryam, peshawar, 'Large Umbrella', 'others', 'Big black umbrella, fits two people.', 1, 800, 'available', 37);
  const dryer = await item(maryam, peshawar, 'Hair Dryer', 'electronics', 'Philips 1200W hair dryer with diffuser.', 2, 4000, 'borrowed', 36);
  await item(zainab, peshawar, 'Embroidered Shawl', 'events', 'Formal shawl for weddings and events. Dry clean only.', 1, 6000, 'available', 30);
  await item(zainab, peshawar, 'Geometry Box', 'study', 'Compass, protractor, set squares.', 1, 500, 'available', 29);
  await item(ayesha, peshawar, 'Extension Board (4 sockets)', 'electronics', '4-socket extension with 3 m cable and surge protection.', 1, 1200, 'available', 28);
  await item(ayesha, peshawar, 'Lab Coat (size M)', 'study', 'Clean white lab coat, size medium.', 2, 1500, 'available', 27);
  await item(bilal, peshawar, 'Power Bank 20000mAh', 'electronics', 'Fast-charging power bank with USB-C.', 1, 3500, 'available', 26);
  await item(usman, lahore, 'Travel Iron', 'laundry', 'Small travel iron. (DHA Lahore circle — Hayatabad members must never see this.)', 1, 2000, 'available', 20);
  await item(usman, lahore, 'Cricket Bat', 'sports', 'Tape-ball bat.', 2, 3000, 'available', 20);

  // ---- helper to create a whole borrowing record ----
  async function tx({ itemId, borrower, lender, days, startAgo, returnedAgo = null, status, extra = {} }) {
    const it = await db.items.get(itemId);
    const trust = 50;
    const dep = computeDeposit(it.value, trust);
    const reqAt = T - startAgo - 6 * HOUR;
    const requestId = await db.borrowRequests.add({ itemId, borrowerId: borrower, lenderId: lender, circleId: it.circleId, days, note: '', status: 'accepted', createdAt: reqAt, decidedAt: reqAt + HOUR, trustAtRequest: trust, valueAtRequest: it.value, depositAmount: dep.amount });
    const startedAt = T - startAgo;
    const dueAt = startedAt + days * DAY;
    const returnedAt = returnedAgo != null ? T - returnedAgo : null;
    const txId = await db.borrowingTransactions.add({ requestId, itemId, borrowerId: borrower, lenderId: lender, circleId: it.circleId, days, status, acceptedAt: reqAt + HOUR, startedAt, dueAt, returnedAt, stagesSent: [], overdue: false, escalated: false, late: returnedAt ? returnedAt > dueAt : false, ratedBy: [], closedAt: status === 'closed' ? returnedAt + HOUR : null, ...extra });
    const closed = status === 'closed';
    await db.deposits.add({ requestId, txId, amount: dep.amount, status: closed ? 'released' : 'held', deducted: 0, refunded: closed ? dep.amount : 0, history: [{ at: reqAt, ev: 'held', amount: dep.amount }, ...(closed ? [{ at: returnedAt + HOUR, ev: 'released', amount: dep.amount }] : [])] });
    const chatId = await db.chats.add({ txId, createdAt: reqAt + HOUR });
    await db.messages.add({ chatId, senderId: 0, system: 'chatOpened', createdAt: reqAt + HOUR });
    for (const uid of [lender, borrower]) {
      await db.conditionPhotos.add({ txId, phase: 'handover', userId: uid, data: samplePhoto(it.name, '#1F6E5E', 'Sample photo — at handover'), createdAt: startedAt - 10 * 60000 });
      await db.handoverRecords.add({ txId, userId: uid, checklist: { ckPowers: true, ckNoDamage: true, ckParts: true, ckWorks: true }, confirmedAt: startedAt });
      if (returnedAt) {
        await db.conditionPhotos.add({ txId, phase: 'return', userId: uid, data: samplePhoto(it.name, '#5B7DB1', 'Sample photo — at return'), createdAt: returnedAt - 10 * 60000 });
        await db.returnRecords.add({ txId, userId: uid, checklist: { condition: true }, confirmedAt: returnedAt });
      }
    }
    return { txId, chatId, requestId, startedAt, dueAt, returnedAt };
  }
  const msg = (chatId, senderId, text, at) => db.messages.add({ chatId, senderId, text, createdAt: at });
  const rateTx = (txId, fromId, toId, stars, comment, at, fromName) => db.ratings.add({ txId, fromId, toId, stars, comment, role: '', fromName, createdAt: at });

  // ---- history (gives trust scores) ----
  let h = await tx({ itemId: calc, borrower: ayesha, lender: waiz, days: 2, startAgo: 20 * DAY, returnedAgo: 18.5 * DAY, status: 'closed' });
  await rateTx(h.txId, waiz, ayesha, 5, 'Returned on time and in perfect shape.', T - 18 * DAY, 'Muhammad Waiz');
  await rateTx(h.txId, ayesha, waiz, 5, 'Very helpful, thanks!', T - 18 * DAY, 'Ayesha Khan');
  h = await tx({ itemId: kettle, borrower: ayesha, lender: hira, days: 3, startAgo: 12 * DAY, returnedAgo: 9.2 * DAY, status: 'closed' });
  await rateTx(h.txId, hira, ayesha, 4, 'All good.', T - 9 * DAY, 'Hira Shah');
  await rateTx(h.txId, ayesha, hira, 5, 'Kettle worked great.', T - 9 * DAY, 'Ayesha Khan');
  h = await tx({ itemId: iron, borrower: hira, lender: waiz, days: 1, startAgo: 30 * DAY, returnedAgo: 29.1 * DAY, status: 'closed' });
  await rateTx(h.txId, hira, waiz, 5, 'Iron works perfectly.', T - 29 * DAY, 'Hira Shah');
  await rateTx(h.txId, waiz, hira, 5, '', T - 29 * DAY, 'Muhammad Waiz');
  h = await tx({ itemId: drill, borrower: zainab, lender: waiz, days: 2, startAgo: 25 * DAY, returnedAgo: 23.1 * DAY, status: 'closed' });
  await rateTx(h.txId, zainab, waiz, 5, 'Saved my weekend.', T - 23 * DAY, 'Zainab Noor');
  h = await tx({ itemId: spatula, borrower: maryam, lender: waiz, days: 1, startAgo: 15 * DAY, returnedAgo: 14 * DAY, status: 'closed' });
  await rateTx(h.txId, maryam, waiz, 4, 'Nice spatula.', T - 14 * DAY, 'Maryam Ali');
  h = await tx({ itemId: umbrella, borrower: hira, lender: maryam, days: 1, startAgo: 10 * DAY, returnedAgo: 9 * DAY, status: 'closed' });
  await rateTx(h.txId, maryam, hira, 5, '', T - 9 * DAY, 'Maryam Ali');
  h = await tx({ itemId: umbrella, borrower: bilal, lender: maryam, days: 1, startAgo: 22 * DAY, returnedAgo: 19 * DAY, status: 'closed' });
  await rateTx(h.txId, maryam, bilal, 2, 'Returned two days late.', T - 19 * DAY, 'Maryam Ali');

  // ---- active: Ayesha has Waiz's charger, due in ~22 hours ----
  const act = await tx({ itemId: charger, borrower: ayesha, lender: waiz, days: 3, startAgo: 2 * DAY + 2 * HOUR, status: 'active' });
  await msg(act.chatId, ayesha, 'Assalam o alaikum! Can I pick up the charger after 5pm?', act.startedAt - 3 * HOUR);
  await msg(act.chatId, waiz, 'Walaikum salam, yes. Ring the bell at my gate.', act.startedAt - 2.8 * HOUR);
  await db.messages.add({ chatId: act.chatId, senderId: 0, system: 'handoverDone', createdAt: act.startedAt });

  // ---- overdue + escalated: Bilal has Maryam's hair dryer, 3 days late ----
  const od = await tx({ itemId: dryer, borrower: bilal, lender: maryam, days: 2, startAgo: 5 * DAY, status: 'active', extra: { stagesSent: DEFAULT_REMINDER_STAGES.map((s) => s.key), overdue: true, escalated: true } });
  await msg(od.chatId, maryam, 'Bilal, the dryer was due yesterday. Please return it today.', T - 2 * DAY);
  await msg(od.chatId, maryam, 'Still waiting. I need it for an event.', T - 20 * HOUR);
  const n = (userId, type, params, link, ago, read = 1) => db.notifications.add({ userId, type, params, link, read, createdAt: T - ago });
  await n(bilal, 'overdue', { item: 'Hair Dryer' }, `/tx/${od.txId}`, 2 * DAY);
  await n(sana, 'escalated', { item: 'Hair Dryer', name: 'Bilal Ahmed' }, '/admin/overdue', HOUR, 0);
  await db.strikes.add({ userId: bilal, circleId: peshawar, adminId: sana, adminName: 'Sana Javed', reason: 'Returned an umbrella 2 days late without replying to messages.', source: null, active: true, createdAt: T - 18 * DAY });
  await db.reports.add({ circleId: peshawar, reporterId: maryam, reportedId: bilal, reason: 'rsNoReturn', details: 'Hair dryer is 3 days overdue and he is not answering my messages.', txId: od.txId, status: 'open', createdAt: T - 10 * HOUR });

  // ---- dispute: Zainab returned Hira's rackets, Hira says a string broke ----
  const dp = await tx({ itemId: rackets, borrower: zainab, lender: hira, days: 2, startAgo: 3 * DAY, returnedAgo: 10 * HOUR, status: 'disputed', extra: { prevStatus: 'damage' } });
  await msg(dp.chatId, hira, 'One racket string is broken, it was fine when I gave it.', T - 9 * HOUR);
  await msg(dp.chatId, zainab, 'It snapped during normal play, it was already loose.', T - 8.5 * HOUR);
  const dmgPhoto = await db.conditionPhotos.add({ txId: dp.txId, phase: 'damage', userId: hira, data: samplePhoto('Broken racket string', '#DD5A4E', 'Sample photo — damage report'), createdAt: T - 9 * HOUR });
  const calcP = computePenalty({ value: 2500, ageYears: 1, severity: 'moderate', selfReported: false }, DEFAULT_PENALTY_CONFIG);
  await db.penalties.add({ txId: dp.txId, circleId: peshawar, reporterId: hira, selfReported: false, severity: 'moderate', description: 'One racket has a broken string and the grip tape is torn.', photoIds: [dmgPhoto], calc: calcP, amount: calcP.final, status: 'rejected', createdAt: T - 9 * HOUR });
  await db.disputes.add({ txId: dp.txId, circleId: peshawar, raisedBy: hira, against: zainab, description: 'Zainab rejected my damage report. The handover photos show both rackets were fine.', status: 'open', createdAt: T - 8 * HOUR, prevStatus: 'damage', history: [{ at: T - 8 * HOUR, status: 'open', by: hira }] });
  await n(sana, 'disputeAdmin', { item: 'Badminton Rackets (pair)' }, '/admin/disputes/1', 8 * HOUR, 0);

  // ---- pending requests to Waiz (two for the same iron = conflict demo) ----
  const pend = async (itemId, borrower, lender, days, ago, note) => {
    const it = await db.items.get(itemId);
    const dep = computeDeposit(it.value, 62);
    const id = await db.borrowRequests.add({ itemId, borrowerId: borrower, lenderId: lender, circleId: peshawar, days, note, status: 'pending', createdAt: T - ago, trustAtRequest: 62, valueAtRequest: it.value, depositAmount: dep.amount });
    await db.deposits.add({ requestId: id, txId: null, amount: dep.amount, status: 'held', deducted: 0, refunded: 0, history: [{ at: T - ago, ev: 'held', amount: dep.amount }] });
    return id;
  };
  await pend(iron, hira, waiz, 1, 3 * HOUR, 'Need it for a presentation tomorrow morning.');
  await pend(iron, maryam, waiz, 2, HOUR, '');
  await n(waiz, 'newRequest', { name: 'Hira Shah', item: 'Philips Steam Iron' }, '/incoming', 3 * HOUR, 0);
  await n(waiz, 'newRequest', { name: 'Maryam Ali', item: 'Philips Steam Iron' }, '/incoming', HOUR, 0);

  // ---- request board ----
  await db.itemRequests.bulkAdd([
    { circleId: peshawar, userId: maryam, itemName: 'iPhone Charger', category: 'electronics', description: 'Lightning cable, need it for one night.', status: 'open', createdAt: T - 2 * HOUR },
    { circleId: peshawar, userId: hira, itemName: 'Sprayer', category: 'others', description: 'For watering the plants in our lawn.', status: 'open', createdAt: T - 6 * HOUR },
    { circleId: peshawar, userId: zainab, itemName: 'Istri (iron)', category: 'laundry', description: 'Does anyone have an iron? Mine stopped working.', status: 'open', createdAt: T - 26 * HOUR },
    { circleId: lahore, userId: usman, itemName: 'Football', category: 'sports', description: 'DHA Lahore circle only.', status: 'open', createdAt: T - 3 * HOUR },
  ]);
  await db.settings.bulkPut([
    { key: 'penaltyConfig', value: DEFAULT_PENALTY_CONFIG },
    { key: 'reminderStages', value: DEFAULT_REMINDER_STAGES },
  ]);
  for (const u of await db.users.toArray()) await recomputeTrust(u.id);
}

export async function resetDemo() {
  await db.delete();
  await db.open();
  await seed();
  await db.settings.put({ key: 'seedVersion', value: SEED_VERSION });
}
