import { describe, it, expect } from 'vitest';
import { computeDeposit, computePenalty, computeTrust, levelFor, dueStages, HOUR, DEFAULT_REMINDER_STAGES, isUniEmail, settleAgainstDeposit } from '../src/logic/rules.js';
import { searchItems, expandQuery } from '../src/logic/search.js';

describe('deposit formula', () => {
  it('matches the spec example: 5000 × (100% − 80%) = 1000', () => {
    expect(computeDeposit(5000, 80).amount).toBe(1000);
  });
  it('new user with trust 30 pays 70%', () => { expect(computeDeposit(3000, 30).amount).toBe(2100); });
});

describe('penalty', () => {
  it('is depreciation based and shows the honesty discount', () => {
    const p = computePenalty({ value: 4000, ageYears: 2, severity: 'moderate', selfReported: true });
    expect(p.ageFactorPct).toBe(80);          // 100 − 10×2
    expect(p.original).toBe(1600);            // 4000 × 50% × 80%
    expect(p.final).toBe(960);                // 40% honesty discount
    expect(p.saved).toBe(640);
  });
  it('never goes below the minimum factor for old items', () => {
    expect(computePenalty({ value: 1000, ageYears: 20, severity: 'severe' }).ageFactorPct).toBe(40);
  });
  it('settles against the deposit', () => {
    expect(settleAgainstDeposit(1000, 1600)).toEqual({ deducted: 1000, refund: 0, balanceDue: 600 });
    expect(settleAgainstDeposit(1000, 300)).toEqual({ deducted: 300, refund: 700, balanceDue: 0 });
  });
});

describe('trust', () => {
  it('starts new users at 30 and strikes lower it', () => {
    expect(computeTrust({}).score).toBe(30);
    expect(computeTrust({ verified: true, strikes: 1 }).score).toBe(25);
    expect(levelFor(30).level).toBe(1);
    expect(levelFor(70).level).toBe(3);
  });
  it('is capped at 95', () => {
    expect(computeTrust({ verified: true, goodBorrows: 50, lends: 50, ratingCount: 10, ratingAvg: 5 }).score).toBe(95);
  });
});

describe('reminders', () => {
  it('fires stages in order as time passes', () => {
    const due = 100 * HOUR;
    expect(dueStages(due, due - 25 * HOUR, DEFAULT_REMINDER_STAGES)).toEqual([]);
    expect(dueStages(due, due - 23 * HOUR, DEFAULT_REMINDER_STAGES)).toEqual(['reminder']);
    expect(dueStages(due, due + 7 * HOUR, DEFAULT_REMINDER_STAGES, ['reminder'])).toEqual(['strong', 'overdue']);
    expect(dueStages(due, due + 49 * HOUR, DEFAULT_REMINDER_STAGES)).toHaveLength(4);
  });
});

describe('email', () => {
  it('accepts any valid email, rejects junk', () => {
    expect(isUniEmail('a.b@gmail.com')).toBe(true);
    expect(isUniEmail('ali@yahoo.com.pk')).toBe(true);
    expect(isUniEmail('not-an-email')).toBe(false);
    expect(isUniEmail('a@b')).toBe(false);
  });
});

describe('multilingual search', () => {
  const items = [
    { name: 'Philips Steam Iron', description: 'steam iron', category: 'laundry' },
    { name: 'Casio Calculator', description: 'scientific', category: 'study' },
    { name: 'Electric Kettle', description: '', category: 'kitchen' },
    { name: 'Large Umbrella', description: '', category: 'others' },
  ];
  const s = (q) => searchItems(items, q).map((i) => i.name);
  it('istri finds iron (Roman Urdu)', () => expect(s('istri')).toEqual(['Philips Steam Iron']));
  it('isteri and estri spellings too', () => { expect(s('isteri')[0]).toBe('Philips Steam Iron'); expect(s('estri')[0]).toBe('Philips Steam Iron'); });
  it('Urdu script استری finds iron', () => expect(s('استری')).toEqual(['Philips Steam Iron']));
  it('typo calculater finds calculator', () => expect(s('calculater')).toEqual(['Casio Calculator']));
  it('ketli and chatri', () => { expect(s('ketli')).toEqual(['Electric Kettle']); expect(s('chhatri')).toEqual(['Large Umbrella']); });
  it('category word kitchen in Urdu کچن', () => expect(s('کچن')).toEqual(['Electric Kettle']));
  it('nonsense finds nothing', () => expect(s('xyzzy')).toEqual([]));
  it('expands query', () => expect(expandQuery('istri')).toContain('iron'));
});
