// Lists every i18n key the code needs (static t('x') calls + AppError keys + dynamic families).
import fs from 'fs';
import path from 'path';
const files = [];
const walk = (d) => fs.readdirSync(d).forEach((f) => { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : /\.(jsx?|mjs)$/.test(f) && files.push(p); });
walk('src');
const keys = new Set();
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  for (const m of s.matchAll(/\bt\(\s*'([A-Za-z0-9_]+)'/g)) keys.add(m[1]);
  for (const m of s.matchAll(/AppError\('([A-Za-z0-9_]+)'/g)) keys.add(m[1]);
  for (const m of s.matchAll(/'(err[A-Z][A-Za-z0-9]+)'/g)) keys.add(m[1]);
  for (const m of s.matchAll(/successKey|run\([^;]*?,\s*'([A-Za-z0-9_]+)'\)/g)) if (m[1]) keys.add(m[1]);
  for (const m of s.matchAll(/\[\s*[A-Z][A-Za-z]+,\s*'([a-z][A-Za-z0-9]+)',\s*'([a-z][A-Za-z0-9]+)'\]/g)) { keys.add(m[1]); keys.add(m[2]); }
  for (const m of s.matchAll(/\['[a-z]+',\s*[A-Z][A-Za-z]+,\s*'([A-Za-z0-9]+)'(?:,\s*'([A-Za-z0-9]+)')?\]/g)) { keys.add(m[1]); if (m[2]) keys.add(m[2]); }
}
const fam = {
  cat_: ['electronics', 'kitchen', 'tools', 'study', 'laundry', 'sports', 'events', 'others'],
  st_: ['pending', 'accepted', 'declined', 'cancelled', 'handover', 'active', 'returning', 'returned', 'damage', 'disputed', 'closed', 'held', 'released', 'refunded', 'partially_deducted', 'fully_deducted', 'open', 'under_review', 'resolved', 'rejected', 'resolving', 'dismissed', 'upheld', 'available', 'borrowed', 'fulfilled', 'actioned', 'verified', 'unverified', 'email_verified', 'overdue'],
  lvl_: ['1', '2', '3', '4'],
  sev_: ['minor', 'moderate', 'severe', 'minor_d', 'moderate_d', 'severe_d'],
  tp_: ['base', 'verified', 'borrowHistory', 'lendHistory', 'ratings', 'late', 'damage', 'strikes'],
  step_: ['handover', 'active', 'returning', 'returned', 'closed'],
  ds_: ['open', 'under_review', 'decided'],
  oc_: ['uphold', 'dismiss', 'none', 'reject', 'uphold_d', 'dismiss_d', 'none_d', 'reject_d'],
  mf_: ['all', 'pending', 'strikes', 'banned'],
  stage_: ['reminder', 'strong', 'overdue', 'escalate'],
  ev_: ['held', 'released', 'refunded', 'deducted', 'balanceDue', 'partially_deducted', 'fully_deducted'],
  sys_: ['chatOpened', 'handoverDone', 'returnDone', 'disputeOpened', 'disputeDecided'],
  res_: ['repair', 'replace', 'pay', 'repair_confirm', 'replace_confirm', 'pay_confirm'],
  dr_: ['taken', 'lender', 'removed', 'banned'],
};
for (const [p, list] of Object.entries(fam)) list.forEach((k) => keys.add(p + k));
const ntypes = ['verifyNeeded', 'boardResponse', 'newRequest', 'requestSent', 'accepted', 'declined', 'cancelled', 'handoverDone', 'handoverWaiting', 'returnStarted', 'returnDone', 'returnWaiting', 'depositReleased', 'damageReported', 'damageConfirmed', 'damageRejected', 'damagePaid', 'damageRepair', 'damageReplace', 'rated', 'message', 'newReport', 'disputeOpened', 'disputeAdmin', 'disputeUpdate', 'disputeDecided', 'verified', 'verifyRejected', 'banned', 'strike1', 'strike2', 'reportResolved', 'dueSoon', 'dueNow', 'overdue', 'overdueLender', 'escalated', 'escalatedBorrower'];
ntypes.forEach((n) => { keys.add('n_' + n); keys.add('n_' + n + '_b'); });
['ckPowers', 'ckNoDamage', 'ckParts', 'ckWorks', 'ckCondition', 'rsNoReturn', 'rsDamage', 'rsHarass', 'rsFake', 'rsScam', 'rsOther', 'errGeneric', 'errPhoto', 'errGemini', 'errGeminiKey', 'errGeminiKeyBad'].forEach((k) => keys.add(k));
const lang = process.argv[2] || 'en';
const dict = (await import(path.resolve('src/i18n/' + lang + '.js'))).default;
const all = [...keys].sort();
const missing = all.filter((k) => !(k in dict));
const extra = Object.keys(dict).filter((k) => !keys.has(k));
console.log(`${lang}: ${all.length} keys needed, ${missing.length} missing, ${extra.length} unused`);
if (process.argv[3] === 'list') console.log(missing.join('\n'));
if (process.argv[3] === 'extra') console.log(extra.join('\n'));
