// Pure business rules for Saanjh. No database access here, so every formula is unit-testable.

export const HOUR = 3600 * 1000;
export const DAY = 24 * HOUR;

// ---------- Trust ----------
// One trust score per user, 0–95 %. Built from four inputs the spec names:
// ratings received, borrowing history, lending history and admin strikes.
export const TRUST_RULES = {
  base: 30,            // every new member starts here
  verifiedBonus: 10,   // email verified + utility bill approved by the area admin
  perGoodBorrow: 2,    // returned on time, no confirmed damage
  maxBorrowPts: 20,
  perLend: 2,          // completed lend
  maxLendPts: 20,
  perLateReturn: -5,
  perConfirmedDamage: -4,
  perHonestDamage: -2,  // borrower reported it first: half the trust loss (honesty reward)
  ratingWeight: 10,    // (avg - 3) × 10, scaled up to full weight after 5 ratings
  perStrike: -15,
  min: 0,
  max: 95,
};

export function computeTrust(s) {
  const R = TRUST_RULES;
  const parts = [];
  parts.push({ key: 'base', pts: R.base });
  if (s.verified) parts.push({ key: 'verified', pts: R.verifiedBonus });
  const borrowPts = Math.min(R.maxBorrowPts, (s.goodBorrows || 0) * R.perGoodBorrow);
  if (borrowPts) parts.push({ key: 'borrowHistory', pts: borrowPts, n: s.goodBorrows });
  const lendPts = Math.min(R.maxLendPts, (s.lends || 0) * R.perLend);
  if (lendPts) parts.push({ key: 'lendHistory', pts: lendPts, n: s.lends });
  if (s.ratingCount > 0) {
    const weight = Math.min(1, s.ratingCount / 5);
    const pts = Math.round((s.ratingAvg - 3) * R.ratingWeight * weight);
    parts.push({ key: 'ratings', pts, n: s.ratingCount, avg: s.ratingAvg });
  }
  if (s.lateReturns) parts.push({ key: 'late', pts: s.lateReturns * R.perLateReturn, n: s.lateReturns });
  if (s.confirmedDamages) parts.push({ key: 'damage', pts: s.confirmedDamages * R.perConfirmedDamage, n: s.confirmedDamages });
  if (s.honestDamages) parts.push({ key: 'honestDamage', pts: s.honestDamages * R.perHonestDamage, n: s.honestDamages });
  if (s.strikes) parts.push({ key: 'strikes', pts: s.strikes * R.perStrike, n: s.strikes });
  const raw = parts.reduce((a, p) => a + p.pts, 0);
  const score = Math.max(R.min, Math.min(R.max, raw));
  return { score, parts };
}

// Trust levels: higher trust unlocks dearer items, more active borrows and lower deposits.
export const LEVELS = [
  { level: 1, key: 'lvlNew', min: 0, maxValue: 3000, maxActive: 1 },
  { level: 2, key: 'lvlTrusted', min: 40, maxValue: 10000, maxActive: 2 },
  { level: 3, key: 'lvlReliable', min: 65, maxValue: 30000, maxActive: 3 },
  { level: 4, key: 'lvlPillar', min: 85, maxValue: 80000, maxActive: 5 },
];

export function levelFor(score) {
  let l = LEVELS[0];
  for (const x of LEVELS) if (score >= x.min) l = x;
  return l;
}
export function nextLevel(score) {
  return LEVELS.find((x) => x.min > score) || null;
}

// ---------- Deposit ----------
// Deposit = Current Item Value × (100% − Trust %)
export function computeDeposit(value, trust) {
  const v = Math.max(0, Number(value) || 0);
  const t = Math.max(0, Math.min(100, Number(trust) || 0));
  const exact = (v * (100 - t)) / 100;
  return { value: v, trust: t, rate: 100 - t, exact, amount: Math.round(exact) };
}

// ---------- Damage penalty ----------
// Configurable, depreciation-based. Older items carry a wear allowance, so the
// borrower pays less for an old item than a new one of the same value.
export const DEFAULT_PENALTY_CONFIG = {
  wearPerYear: 10,     // % of penalty forgiven per year of item age
  minFactor: 40,       // never go below 40 % of the severity amount
  severity: { minor: 20, moderate: 50, severe: 100 }, // % of current value
  honestyDiscount: 40, // % off when the borrower reports the damage first
};

export function computePenalty({ value, ageYears, severity, selfReported }, cfg = DEFAULT_PENALTY_CONFIG) {
  const v = Math.max(0, Number(value) || 0);
  const age = Math.max(0, Number(ageYears) || 0);
  const sevPct = cfg.severity[severity] ?? 0;
  const ageFactorPct = Math.max(cfg.minFactor, 100 - cfg.wearPerYear * age);
  const original = Math.round((v * sevPct * ageFactorPct) / 10000);
  const honestyPct = selfReported ? cfg.honestyDiscount : 0;
  const final = Math.round((original * (100 - honestyPct)) / 100);
  return { value: v, ageYears: age, sevPct, ageFactorPct, original, honestyPct, final, saved: original - final };
}

// Settle a confirmed penalty against the escrow deposit.
export function settleAgainstDeposit(deposit, penalty) {
  const deducted = Math.min(deposit, penalty);
  return { deducted, refund: deposit - deducted, balanceDue: Math.max(0, penalty - deposit) };
}

// ---------- Escalating reminders ----------
export const DEFAULT_REMINDER_STAGES = [
  { key: 'reminder', hours: -24 },  // 24 h before due
  { key: 'strong', hours: 0 },      // at the due time
  { key: 'overdue', hours: 6 },     // 6 h late: marked overdue
  { key: 'escalate', hours: 48 },   // 48 h late: sent to circle admin
];

// Which stages are due now for a borrowing, given the stages already sent.
export function dueStages(dueAt, now, stages, sent = []) {
  return stages.filter((s) => !sent.includes(s.key) && now >= dueAt + s.hours * HOUR).map((s) => s.key);
}

export const DAMAGE_WINDOW_HOURS = 24;

// ---------- Validation ----------
// Any valid email address can join; the utility bill proves the person lives in the area.
export function isValidEmail(email) {
  const e = String(email || '').trim().toLowerCase();
  return /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(e);
}
export const isUniEmail = isValidEmail; // old name kept for compatibility
export function passwordIssue(p) {
  if (!p || p.length < 8) return 'errPassShort';
  if (!/[0-9]/.test(p) || !/[a-zA-Z]/.test(p)) return 'errPassMix';
  return null;
}

// Pre-request checks. Returns the first blocking reason key or null.
export function borrowBlocker({ user, item, owner, activeCount, hasPending, blocked, trust }) {
  if (!user || user.banned) return 'errBanned';
  if (user.verification !== 'verified') return 'errNotVerified';
  if (!item || item.status !== 'available') return 'errNotAvailable';
  if (item.ownerId === user.id) return 'errOwnItem';
  if (owner && owner.circleId !== user.circleId) return 'errOtherCircle';
  if (item.circleId !== user.circleId) return 'errOtherCircle';
  if (blocked) return 'errBlocked';
  if (hasPending) return 'errDuplicate';
  const lvl = levelFor(trust);
  if (activeCount >= lvl.maxActive) return 'errLimitCount';
  if (item.value > lvl.maxValue) return 'errLimitValue';
  return null;
}

// ---------- Karma (credits) ----------
// Every member starts with 40 karma. The lender sets a karma price per item;
// it moves from borrower to lender when the handover is confirmed.
export const START_KARMA = 40;
export const karmaOf = (u) => (u && Number.isFinite(u.karma) ? u.karma : START_KARMA);
export const karmaCostOf = (it) => (it && Number.isFinite(Number(it.karmaCost)) && it.karmaCost !== '' ? Number(it.karmaCost) : Math.max(1, Math.min(20, Math.round((it?.value || 0) / 100))));
