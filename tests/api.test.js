import { describe, it, expect, beforeAll } from 'vitest';
import { db, setTimeOffset } from '../src/db.js';
import { seed } from '../src/seed.js';
import { setSession } from '../src/services/core.js';
import * as api from '../src/services/api.js';
import { DAY, HOUR } from '../src/logic/rules.js';

const as = async (email) => api.demoLogin(email);
const id = async (email) => (await db.users.where({ email }).first()).id;
const itemId = async (name) => (await db.items.filter((i) => i.name === name).first()).id;
const ok = { ckIdentity: true, ckPowers: true, ckNoDamage: true, ckParts: true, ckWorks: true };
const err = async (p) => { try { await p; return null; } catch (e) { return e.key || e.message; } };

beforeAll(async () => { await seed(); });

describe('closed circle + access control', () => {
  it('never shows another circle', async () => {
    await as('ayesha@example.com');
    const names = (await api.circleItems()).map((i) => i.name);
    expect(names).toContain('Philips Steam Iron');
    expect(names).not.toContain('Cricket Bat');
    expect(await err(api.getItem(await itemId('Cricket Bat')))).toBe('errOtherCircle');
    expect((await api.boardRequests()).map((r) => r.itemName)).not.toContain('Football');
  });
  it('hides room numbers until a request is accepted', async () => {
    await as('ayesha@example.com');
    expect((await api.publicUser(await id('zainab@example.com'))).room).toBeNull();
    expect((await api.publicUser(await id('waiz@example.com'))).room).toBe('House 107, Street 2, Sector E-1'); // active loan
  });
  it('members cannot use admin functions', async () => {
    await as('ayesha@example.com');
    expect(await err(api.issueStrike(await id('bilal@example.com'), 'test reason'))).toBe('errAdminOnly');
    expect(await err(api.adminStats())).toBe('errAdminOnly');
  });
  it('Lahore admin cannot touch Peshawar members', async () => {
    await as('ali.admin@example.com');
    expect(await err(api.issueStrike(await id('bilal@example.com'), 'test reason'))).toBe('errOtherCircle');
  });
});

describe('trust limits', () => {
  it('blocks items above the level value limit', async () => {
    await as('ayesha@example.com');
    const q = await api.borrowQuote(await itemId('Bosch Drill Machine'), 2);
    expect(q.blocker).toBe('errLimitValue');
    expect(q.deposit.amount).toBe(Math.round(12000 * (100 - q.trust) / 100));
  });
});

describe('full borrowing lifecycle with honest damage report', () => {
  let txId, reqId;
  it('request → deposit held → duplicate prevented', async () => {
    await as('ayesha@example.com');
    const sp = await itemId('Royal Ford Spatula');
    reqId = await api.requestBorrow(sp, 2, 'For iftar');
    const r = await api.getRequest(reqId);
    expect(r.deposit.status).toBe('held');
    expect(await err(api.requestBorrow(sp, 2))).toBe('errDuplicate');
  });
  it('only the lender can accept; accept opens chat and reveals room', async () => {
    expect(await err(api.acceptRequest(reqId))).toBe('errNoAccess');
    await as('waiz@example.com');
    txId = await api.acceptRequest(reqId);
    const tx = await api.getTx(txId);
    expect(tx.status).toBe('handover');
    expect(tx.borrower.room).toBe('House 214, Street 6, Sector E-3');
    expect((await db.items.get(tx.itemId)).status).toBe('borrowed');
  });
  it('handover needs photos + checklist from BOTH sides', async () => {
    expect(await err(api.confirmHandover(txId, ok))).toBe('errPhotoNeeded');
    await api.addConditionPhoto(txId, 'handover', 'data:image/png;base64,AAA');
    expect(await err(api.confirmHandover(txId, { ...ok, ckWorks: false }))).toBe('errChecklist');
    expect(await api.confirmHandover(txId, ok)).toBe(false);
    await as('ayesha@example.com');
    await api.addConditionPhoto(txId, 'handover', 'data:image/png;base64,BBB');
    expect(await err(api.confirmHandover(txId, ok))).toBe('errCodeAndPay');
    const real = (await db.borrowingTransactions.get(txId)).handoverCode;
    expect(await err(api.verifyHandoverCode(txId, real === '0000' ? '1111' : '0000'))).toBe('errCodeWrong');
    await api.verifyHandoverCode(txId, real);
    await api.payDeposit(txId, 'jazzcash');
    expect(await api.confirmHandover(txId, ok)).toBe(true);
    const tx = await api.getTx(txId);
    expect(tx.status).toBe('active');
    expect(tx.dueAt - tx.startedAt).toBe(2 * DAY);
  });
  it('chat keeps history', async () => {
    await api.sendMessage(txId, 'Thanks!');
    const { msgs } = await api.chatFor(txId);
    expect(msgs.some((m) => m.text === 'Thanks!')).toBe(true);
  });
  it('return needs both confirmations', async () => {
    await api.startReturn(txId);
    await api.addConditionPhoto(txId, 'return', 'data:image/png;base64,CCC');
    expect(await api.confirmReturn(txId, { condition: true })).toBe(false);
    await as('waiz@example.com');
    await api.addConditionPhoto(txId, 'return', 'data:image/png;base64,DDD');
    expect(await api.confirmReturn(txId, { condition: true })).toBe(true);
    expect((await api.getTx(txId)).status).toBe('returned');
  });
  it('borrower self-reports damage → honesty discount → pays from deposit', async () => {
    await as('ayesha@example.com');
    const ph = await api.addConditionPhoto(txId, 'damage', 'data:image/png;base64,EEE');
    const pid = await api.reportDamage(txId, { severity: 'minor', description: 'Small scratch on the handle.', photoIds: [ph] });
    const p = await api.getPenalty(pid);
    expect(p.selfReported).toBe(true);
    expect(p.calc.original).toBe(Math.round(600 * 0.2 * 0.9)); // value × 20% × (100−10×1)%
    expect(p.calc.final).toBe(Math.round(p.calc.original * 0.6));
    expect(await err(api.chooseResolution(pid, 'pay'))).toBe('errWrongStage'); // lender must confirm first
    await as('waiz@example.com');
    await api.respondDamage(pid, true);
    await as('ayesha@example.com');
    await api.chooseResolution(pid, 'pay');
    const tx = await api.getTx(txId);
    expect(tx.status).toBe('closed');
    expect(tx.deposit.deducted).toBe(p.calc.final);
    expect(tx.deposit.refunded).toBe(tx.deposit.amount - p.calc.final);
  });
  it('both can rate once', async () => {
    await api.rate(txId, 5, 'Great');
    expect(await err(api.rate(txId, 4))).toBe('errRated');
    await as('waiz@example.com');
    await api.rate(txId, 4, 'Honest about the scratch');
  });
});

describe('conflicting requests', () => {
  it('accepting one request auto-declines the other and refunds its deposit', async () => {
    await as('waiz@example.com');
    const inc = (await api.incomingRequests()).filter((r) => r.status === 'pending' && r.item.name === 'Philips Steam Iron');
    expect(inc).toHaveLength(2);
    await api.acceptRequest(inc[0].id);
    const other = await db.borrowRequests.get(inc[1].id);
    expect(other.status).toBe('declined');
    expect((await db.deposits.where({ requestId: other.id }).first()).status).toBe('refunded');
  });
});

describe('strikes and bans', () => {
  it('3 strikes bans the user and blocks login', async () => {
    await as('sana.admin@example.com');
    const b = await id('bilal@example.com');
    expect(await api.issueStrike(b, 'Hair dryer 3 days late')).toBe(2);
    expect(await api.issueStrike(b, 'Ignored admin warning')).toBe(3);
    expect((await db.users.get(b)).banned).toBe(true);
    expect(await err(api.login('bilal@example.com', 'saanjh123'))).toBe('errBannedLogin');
    await as('ayesha@example.com');
    expect((await api.circleItems()).map((i) => i.name)).not.toContain('Power Bank 20000mAh');
  });
});

describe('escalating reminders with the demo clock', () => {
  it('sends reminder, overdue, then escalates to admin', async () => {
    await as('ayesha@example.com');
    const charger = (await api.myTransactions()).find((t) => t.item.name.startsWith('Dell'));
    await setTimeOffset(0);
    await api.tick();
    let tx = await db.borrowingTransactions.get(charger.id);
    expect(tx.stagesSent).toContain('reminder');
    await setTimeOffset(3 * DAY);
    await api.tick();
    tx = await db.borrowingTransactions.get(charger.id);
    expect(tx.overdue).toBe(true);
    expect(tx.escalated).toBe(true);
    const sana = await id('sana.admin@example.com');
    expect(await db.notifications.where({ userId: sana }).filter((n) => n.type === 'escalated' && n.params.item.startsWith('Dell')).count()).toBe(1);
    await setTimeOffset(0);
  });
});

describe('disputes', () => {
  it('admin sees evidence and records a decision with reasoning', async () => {
    await as('sana.admin@example.com');
    const [d] = await api.adminDisputes();
    const ev = await api.disputeEvidence(d.id);
    expect(ev.chat.length).toBeGreaterThan(1);
    expect(ev.tx.photos.some((p) => p.phase === 'handover')).toBe(true);
    await api.setDisputeStatus(d.id, 'under_review');
    await api.decideDispute(d.id, { outcome: 'uphold', decision: 'Penalty upheld', reasoning: 'Handover photos show both rackets intact.' });
    const after = await db.disputes.get(d.id);
    expect(after.status).toBe('resolved');
    const pen = await db.penalties.where({ txId: d.txId }).first();
    expect(pen.status).toBe('accepted');
  });
  it('outsiders cannot read evidence', async () => {
    await as('ayesha@example.com');
    expect(await err(api.disputeEvidence(1))).toBe('errNoAccess');
  });
});

describe('sign up (Figma flow) + verification', () => {
  const details = { name: 'Test User', dob: '2001-03-02', circleId: 1, room: 'House 1, Street 1' };
  it('details → email OTP → CNIC front+back → verified straight away (no admin step)', async () => {
    await setSession(null);
    expect(await err(Promise.resolve().then(() => api.validateDetails({ ...details, dob: '' })))).toBe('errForm');
    expect(await err(api.sendOtp('not-an-email', 'signup'))).toBe('errUniEmail');
    const { code } = await api.sendOtp('test@example.com', 'signup');
    expect(await err(api.signUpWithCode(details, 'test@example.com', code === '0000' ? '1111' : '0000'))).toBe('errOtpWrong');
    await api.signUpWithCode(details, 'test@example.com', code);
    expect(await err(api.addItem({}))).toBe('errNotVerified');
    expect(await err(api.submitIdCard('data:image/png;base64,F', null))).toBe('errBothSides');
    await api.submitIdCard('data:image/png;base64,F', 'data:image/png;base64,B');
    const t = await id('test@example.com');
    expect((await db.users.get(t)).verification).toBe('verified');
  });
  it('logs in with email + code, no password', async () => {
    expect(await err(api.sendOtp('nobody@example.com', 'login'))).toBe('errNoAccount');
    const { code } = await api.sendOtp('test@example.com', 'login');
    expect((await api.loginWithCode('test@example.com', code)).email).toBe('test@example.com');
  });
});
