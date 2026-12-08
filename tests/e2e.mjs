// End-to-end walk through every role at phone size. Run with the dev server on :5173.
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('/opt/npm-tools/node_modules/playwright');

const BASE = process.env.BASE || 'http://localhost:5173/';
const SHOTS = '/home/claude/shots/';
const IMG = '/home/claude/shots/item.jpg';
const problems = [];
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error' || m.text().includes('missing i18n')) problems.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => problems.push('[pageerror] ' + e.message));

let n = 0;
const shot = async (name) => { await page.waitForTimeout(350); await page.screenshot({ path: `${SHOTS}${String(++n).padStart(2, '0')}-${name}.png` }); };
const click = async (text, opts = {}) => { await page.getByText(text, { exact: opts.exact ?? false }).first().click(); await page.waitForTimeout(opts.wait ?? 300); };
const btn = async (name) => { await page.getByRole('button', { name, exact: false }).first().click(); await page.waitForTimeout(300); };
const go = async (hash) => { await page.goto(BASE + '#' + hash); await page.waitForTimeout(500); };
const confirmSheet = async () => { await page.locator('.sheet').last().locator('.btn').first().click(); await page.waitForTimeout(400); };
const asUser = async (email) => {
  await go('/login');
  await page.locator('#email').fill(email);
  await btn('Send code');
  await page.waitForTimeout(400);
  const c = (await page.locator('.alert.mustard .num').innerText()).trim();
  for (let i = 0; i < 4; i++) await page.locator('.otp input').nth(i).fill(c[i]);
  await btn('Verify OTP');
  await page.waitForTimeout(700);
};
const expectText = async (text) => { const ok = await page.getByText(text, { exact: false }).first().isVisible().catch(() => false); if (!ok) problems.push(`[assert] "${text}" not visible on ${page.url()}`); return ok; };
const addPhoto = async () => { await page.locator('input[type=file][capture]').first().setInputFiles(IMG); await page.waitForTimeout(700); };

try {
  // ---- first run: language → onboarding → demo
  await page.goto(BASE);
  await page.waitForTimeout(1500);
  await shot('language-picker');
  await click('English', { exact: true });
  await shot('onboarding');
  await btn('Skip');
  await shot('onboarding-last');
  await btn('Log in');
  await shot('login');

  // ---- borrower: Ayesha
  await asUser('ayesha@example.com');
  await shot('home-borrower');
  await expectText('Requests near you');
  await go('/search?q=istri');
  await page.waitForTimeout(600);
  await expectText('Philips Steam Iron');
  await shot('search-istri');
  await go('/search?q=' + encodeURIComponent('کیتلی'));
  await page.waitForTimeout(600);
  await expectText('Electric Kettle');
  await go('/categories');
  await shot('categories');
  // dearer than level allows
  await go('/search?q=drill');
  await click('Bosch Drill Machine');
  await btn('Request to borrow');
  await expectText('allows items up to');
  await shot('borrow-blocked-limit');
  // spatula request
  await go('/search?q=spatula');
  await click('Royal Ford Spatula');
  await shot('item-details');
  await btn('Request to borrow');
  await page.getByRole('button', { name: '3 days' }).click();
  await shot('borrow-request-deposit');
  await page.locator('textarea').fill('Need it for iftar tonight');
  await btn('Send request');
  await confirmSheet();
  await expectText('Request sent!');
  await shot('request-sent');

  // ---- lender: Waiz accepts
  await asUser('waiz@example.com');
  await go('/incoming');
  await shot('incoming-requests');
  const card = page.locator('.card', { hasText: 'Royal Ford Spatula' }).first();
  await card.getByRole('button', { name: 'Accept' }).click();
  await page.waitForTimeout(300);
  await confirmSheet();
  await page.waitForTimeout(600);
  await shot('tx-handover-stage');
  await btn('Go to pickup & handover');
  const hcode = (await page.locator('.otp input').evaluateAll((els) => els.map((e) => e.value).join('')));
  await addPhoto();
  for (const cb of await page.locator('input[type=checkbox]').all()) await cb.check();
  await shot('handover-lender');
  await btn('Confirm it works');
  await confirmSheet();
  await expectText('Waiting for Ayesha');

  // ---- borrower confirms handover
  await asUser('ayesha@example.com');
  await go('/loans');
  await click('Royal Ford Spatula');
  await btn('Go to pickup & handover');
  await page.getByRole('button', { name: /^Pay Rs/ }).click(); await page.waitForTimeout(500);
  for (let i = 0; i < 4; i++) await page.locator('#hc' + i).fill(hcode[i]);
  await shot('handover-borrower-pay-code');
  await page.locator('.card', { hasText: 'Confirm handover' }).getByRole('button', { name: 'Confirm' }).click(); await page.waitForTimeout(500);
  await addPhoto();
  for (const cb of await page.locator('input[type=checkbox]').all()) await cb.check();
  await btn('Confirm it works');
  await confirmSheet();
  await page.waitForTimeout(500);
  await expectText('Handover complete!');
  await shot('handover-complete');
  await btn('Open borrowing');
  await shot('active-borrowing');
  // chat
  await btn('Chat with');
  await page.locator('.composer input').fill('Got it, thanks! Will return Friday.');
  await page.locator('.composer button').click();
  await page.waitForTimeout(400);
  await shot('chat');
  await page.goBack();
  await page.waitForTimeout(400);
  // start return
  await btn('Start return');
  await confirmSheet();
  await page.waitForTimeout(500);
  await addPhoto();
  await page.locator('input[type=checkbox]').first().check();
  await shot('return-check');
  await btn('Confirm return');
  await confirmSheet();

  // ---- lender confirms return
  await asUser('waiz@example.com');
  await go('/loans');
  await page.getByRole('tab', { name: 'Lent' }).click(); await page.waitForTimeout(300);
  await click('Royal Ford Spatula');
  await btn('Go to return check');
  await addPhoto();
  await page.locator('input[type=checkbox]').first().check();
  await btn('Confirm return');
  await confirmSheet();
  await expectText('Return confirmed!');

  // ---- borrower reports hidden damage honestly
  await asUser('ayesha@example.com');
  await go('/loans');
  await click('Royal Ford Spatula');
  await expectText('Hidden damage can still be reported');
  await btn('Report damage honestly');
  await page.getByText('Moderate', { exact: true }).click();
  await page.locator('textarea').fill('The handle got a crack when I washed it.');
  await addPhoto();
  await shot('damage-report-honest');
  await btn('Submit report');
  await confirmSheet();
  await page.waitForTimeout(500);
  await shot('penalty-pending');

  // ---- lender agrees
  await asUser('waiz@example.com');
  await go('/notifications');
  await shot('notifications-lender');
  await click('Damage reported');
  await btn('Agree');
  await confirmSheet();

  // ---- borrower pays from deposit
  await asUser('ayesha@example.com');
  await go('/notifications');
  await click('Damage confirmed');
  await page.getByText('Pay the amount').click();
  await shot('damage-resolution-pay');
  await btn('Confirm');
  await confirmSheet();
  await page.waitForTimeout(500);
  await expectText('Resolved by payment');
  await shot('penalty-resolved');
  await go('/escrow');
  await shot('escrow');
  await go('/loans');
  await btn('Borrowing history');
  await click('Royal Ford Spatula');
  await btn('Rate');
  await page.getByRole('button', { name: '5 stars' }).click();
  await btn('Submit rating');
  await go('/profile');
  await shot('profile');
  await go('/profile/trust');
  await shot('trust-score');

  // ---- request board
  await go('/board');
  await shot('board');
  await go('/board/new');
  await page.locator('#bi').fill('Extension cord');
  await page.locator('#bc').selectOption('electronics');
  await btn('Go');
  await expectText('Request posted!');

  // ---- add item (no Gemini key → manual)
  await go('/add-item');
  await addPhoto();
  await page.locator('#in').fill('Desk Lamp');
  await page.locator('#ic').selectOption('electronics');
  await page.locator('#id').fill('LED desk lamp with 3 brightness levels.');
  await page.locator('#ia').fill('1');
  await page.locator('#iv').fill('2200');
  await shot('add-item');
  await btn('List an item');
  await page.waitForTimeout(500);
  await expectText('Desk Lamp');

  // ---- report a user + block
  await go('/circle');
  await shot('circle');

  // ---- admin
  await asUser('sana.admin@example.com');
  await shot('admin-dashboard');
  await go('/admin/overdue');
  await shot('admin-overdue');
  await go('/admin/disputes');
  await click('Badminton');
  await shot('admin-dispute-review');
  await page.getByText('Uphold the damage penalty').click();
  await page.locator('#dc').fill('Penalty upheld');
  await page.locator('#rs').fill('Handover photos show both rackets intact; chat confirms string snapped during use.');
  await btn('Save decision');
  await confirmSheet();
  await expectText('Admin decision');
  await go('/admin/members');
  await click('Bilal Ahmed');
  await btn('Issue strike');
  await page.locator('#sr').fill('Hair dryer 3 days overdue, ignoring messages.');
  await page.locator('.sheet .btn.danger').click();
  await page.waitForTimeout(300);
  await confirmSheet();
  await page.waitForTimeout(500);
  await shot('admin-member-strike');
  await go('/admin/reports');
  await shot('admin-reports');
  await go('/admin/settings');
  await shot('admin-settings');

  // ---- demo clock: overdue escalation
  await asUser('ayesha@example.com');
  await go('/demo');
  await btn('+3d');
  await go('/home');
  await shot('home-overdue');

  // ---- Urdu (RTL) and Roman Urdu
  await go('/settings/language');
  await page.locator('input[name=lang]').nth(1).check();
  await go('/home');
  await shot('home-urdu');
  await go('/loans');
  await shot('loans-urdu');
  await go('/profile/trust');
  await shot('trust-urdu');
  await go('/settings/language');
  await page.locator('input[name=lang]').nth(2).check();
  await go('/home');
  await shot('home-roman');
  const dir = await page.evaluate(() => document.documentElement.dir);
  if (dir !== 'ltr') problems.push('Roman Urdu should be LTR');
  await go('/settings/language');
  await page.locator('input[name=lang]').nth(0).check();
  await go('/demo');
  await btn('Real time');

  // ---- signup flow
  await go('/profile');
  await page.evaluate(() => { localStorage.setItem('saanjh.lang', 'en'); });
  await btn('Log out');
  await confirmSheet();
  await go('/signup');
  await btn('Go');
  await shot('signup-errors');
  await page.locator('#nm').fill('Sara Khan');
  await page.locator('#db').fill('2003-04-10');
  await page.locator('#pv').selectOption('Khyber Pakhtunkhwa');
  await page.locator('#ds').selectOption('Peshawar');
  await page.locator('#cr').selectOption({ label: 'Hayatabad Phase 1' });
  await page.locator('#rm').fill('House 9, Street 5, Sector E-3');
  await shot('signup-details');
  await btn('Go');
  await page.locator('#em').fill('sara.khan@example.com');
  await shot('signup-email');
  await btn('Send code');
  await page.waitForTimeout(500);
  const code = (await page.locator('.alert.mustard .num').innerText()).trim();
  for (let i = 0; i < 4; i++) await page.locator('.otp input').nth(i).fill(code[i]);
  await shot('otp');
  await btn('Verify OTP');
  await page.waitForTimeout(600);
  await page.locator('input[type=file][capture]').nth(0).setInputFiles(IMG); await page.waitForTimeout(600);
  await page.locator('input[type=file][capture]').nth(1).setInputFiles(IMG); await page.waitForTimeout(600);
  await shot('cnic-upload');
  await btn('Continue');
  await page.waitForTimeout(500);
  await expectText('Sara Khan');
  await shot('home-after-signup');
  // log back in with email + code
  await go('/profile');
  await btn('Log out');
  await confirmSheet();
  await go('/login');
  await page.locator('#email').fill('waiz@example.com');
  await btn('Send code');
  await page.waitForTimeout(500);
  const c2 = (await page.locator('.alert.mustard .num').innerText()).trim();
  for (let i = 0; i < 4; i++) await page.locator('.otp input').nth(i).fill(c2[i]);
  await btn('Verify OTP');
  await page.waitForTimeout(700);
  await expectText('Muhammad Waiz');
  await shot('login-code-home');
} catch (e) {
  problems.push('[script] ' + e.message.split('\n')[0] + ' @ ' + page.url());
  await page.screenshot({ path: SHOTS + 'zz-failure.png' });
}
await browser.close();
console.log(problems.length ? problems.join('\n') : 'NO PROBLEMS');
