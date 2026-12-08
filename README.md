# Saanjh — Borrow from neighbours you trust

**Course:** Applied Human-Computer Interaction (CS3014) · **Type:** Android application · **Date:** 8 December 2026

Saanjh is a closed-community lending app for neighbours. You choose where you live in Pakistan
(province → district → area, e.g. *Hayatabad Phase 1, Peshawar*) and only see verified people in that
area. Neighbours lend and borrow everyday items — an iron, a ladder, a charger — with photo checks,
a trust-based deposit, fair damage rules and an area admin who settles disputes.

---

## 1. Build the APK

The app is a **Capacitor Android project** (React UI + native Android shell). Data is stored in a
local on-device database, so it works without a server.

### Option A — Android Studio (easiest)
1. Install **Node.js 22** and **Android Studio** (it installs the Android SDK and Java).
2. Open a terminal in this folder and run:
   ```bash
   npm install
   npm run android:sync      # builds the web part and copies it into android/
   ```
3. In Android Studio: **File → Open →** choose the `android` folder. Wait for Gradle sync.
4. **Build → Build App Bundle(s) / APK(s) → Build APK(s)**.
   The APK is at `android/app/build/outputs/apk/debug/app-debug.apk`.
5. Or plug in your phone (USB debugging on) and press **Run ▶**.

### Option B — command line
```bash
npm install
npm run android:sync
cd android && ./gradlew assembleDebug        # Windows: gradlew.bat assembleDebug
```

### Option C — GitHub (no Android Studio needed)
Push the folder to a GitHub repository. The workflow in `.github/workflows/android.yml` builds the
APK automatically. Open **Actions → Build Saanjh APK → saanjh-debug-apk** to download it.

### Run it in a browser (for quick testing)
```bash
npm install
npm run dev        # open the printed link, then use your browser's phone view
npm test           # 36 automated tests for rules, permissions and workflows
```

---

## 2. Demo mode

On the welcome screen tap **Try the demo** (also in *Profile → Demo mode*). Tap an account to switch instantly. To log in normally, enter a demo email and use the code from the Demo inbox.


| Role | Account | What to show |
|---|---|---|
| Borrower | Ayesha Khan — `ayesha@example.com` | Search, request, deposit, handover, return, honest damage report, rating |
| Lender | Muhammad Waiz — `waiz@example.com` | Two requests for the same iron (conflict), accept/decline, handover, confirm return |
| Area Admin | Sana Javed — `sana.admin@example.com` | Verification queue, overdue loan, open dispute, report, strikes |

Other members cover the remaining states: **Fatima** (waiting for ID approval), **Bilal** (1 strike,
overdue item), **Usman / Ali** (DHA Phase 5, Lahore — proves Hayatabad users never see other areas).

**Demo clock:** *Demo mode → Demo clock* moves app time forward (+1h, +6h, +1d, +3d) so due-date
reminders, overdue escalation and the 24-hour damage window can be shown in class.
**Reset demo data** restores everything.

---

## 3. How the spec is covered

| Spec section | Where in the app |
|---|---|
| Roles (borrower, lender, admin) | Every member can borrow and lend; admins get the **Admin** tab. All checks are in `src/services/api.js` (`requireAdmin`, `assertSameCircle`, `assertParty`). |
| Sign up, login, logout | Figma flow: details (name, date of birth, province, district, area, address) → email → OTP. Login is email + one-time code, so there is no password to forget. |
| Email OTP | Any valid email. The code is shown in a clearly labelled **Demo inbox** (simulated email). |
| CNIC / Form-B (backup ID) | Front and back photos, as in the Figma screen. Only the area admin sees them; they are kept as a backup ID if an item is not returned. Admin approves or rejects with a reason. |
| Closed circles = areas | Sign-up picks province → district → area. Every query is filtered by that area; other areas return *errOtherCircle*. |
| House address hidden | Only shown to the two parties while a borrowing is accepted/active, and to the area admin. |
| Item listings | Photo, name, category, description, age, current value, Available/Borrowed |
| Smart Add (Gemini vision) | Suggests **name + category only**; the user must tap *Use these*. Age and value are always typed by the owner. Needs a Gemini API key (Settings). Without a key the feature says so — nothing is faked. |
| Multilingual search | `src/logic/search.js` — English, Urdu script and Roman Urdu with spelling tolerance (`istri`, `isteri`, `استری` → iron; `ketli` → kettle; `calculater` → calculator) |
| Request board | Post *"Does anyone have an iron?"*, others offer a listing or a message |
| Borrowing workflow | Request → approval → **pickup & handover** (both photos + shared checklist + both tap *Confirm it works*) → active → **return** (both photos + both confirm) → 24h damage window → ratings → history |
| Duplicate / conflicting requests | A second request for the same item is blocked; accepting one request auto-declines the others and refunds their deposits. |
| Deposit formula | `Deposit = Value × (100% − Trust%)`, shown with the numbers before sending |
| Simulated escrow | *Loans → Escrow*. Every screen marks it **Simulated**. |
| Penalty (depreciation-based) | `Penalty = Value × Severity% × Age allowance%`, age allowance = 100% − 10%/year (min 40%). Admin can change all percentages. |
| Honesty reward | Self-reported damage gets −40%; the screen shows original **and** adjusted penalty. It also costs less trust. |
| Damage resolution | Borrower chooses repair, replace or pay (paid from the deposit, with balance shown). |
| Trust score + levels | One score (0–95%) from ratings, borrowing history, lending history and strikes. Levels unlock dearer items, more active loans and lower deposits. *Profile → Trust score* shows the breakdown. |
| Strikes | Admin only. 1 = warning, 2 = serious warning, 3 = automatic ban. Revoking lifts the ban. |
| Block / report | From any member profile; reports go to the admin with a reason. |
| Chat | Opens when a request is accepted; timestamps; messages cannot be deleted (evidence). |
| Notifications | In-app inbox + Android system notifications for requests, acceptance, due dates, overdue, returns, damage, disputes. |
| Escalating reminders | 24h before due → at due → +6h overdue → +48h escalated to admin (stages editable in *Admin → Circle rules*). |
| Disputes | Statuses Open → Under review → Resolved / Rejected. Admin sees before/after photos, damage reports, full chat and related reports, then records a decision **and reasoning**. |
| Three languages | English, اردو (right-to-left) and Roman Urdu — every screen, button, notification and error. Choice is saved. |

### Honest about simulations
- **Escrow / payments:** no real money. Deposits are a simulated ledger.
- **Email OTP:** no email is sent; the code appears in the Demo inbox.
- **Gemini:** real API call (`gemini-2.5-flash`) when a key is saved; otherwise turned off.

---

## 4. Design system (from the Figma file)

| Token | Value |
|---|---|
| Background | `#F7F4EF` (cream) |
| Primary | `#1F6E5E` (deep green) — buttons, active tabs, icons |
| Accent | `#EDB151` (mustard) — trust pill, "I have this", Saanjh wordmark |
| Cards | white, 14px radius, soft shadow |
| Buttons | full-width pill, 48px tall (touch target) |
| Type | Inter (English / Roman Urdu), Noto Naskh Arabic (Urdu) |
| Logo | سانجھ in green with "Saanjh" in mustard, top-right — used in the header, splash and app icon |

Screens follow the Figma layouts (language picker, sign up, OTP, home with search + category tiles +
"Requests near you", item card with info tiles, post a request, "Request sent!", My Loans tabs,
Profile & Trust ladder, Circle, Settings, Log out confirmation). The CNIC screen from the Figma file
is kept (front + back) as a backup ID. Note: the written spec says not to collect CNIC — this was changed on purpose, the CNIC is seen only by the area admin.

### HCI principles applied
- **Visibility of system status:** progress ladders on every loan and dispute, status pills, live countdowns, loading skeletons.
- **Error prevention:** limits checked before sending, confirmation sheets for anything final, buttons disabled until checklists are complete.
- **User control:** cancel requests, revoke strikes, *Ignore* AI suggestions, change language anywhere.
- **Recognition over recall:** category icons, formulas shown with the user's own numbers, evidence attached automatically.
- **Clear feedback:** success screens and toasts after every action; errors in plain words in all three languages.
- **Accessibility:** 48px touch targets, labelled icon buttons, `aria-live` updates, right-to-left Urdu.

---

## 5. Project structure

```
src/
  logic/rules.js      trust, levels, deposit, penalty, reminders, validation (pure functions)
  logic/search.js     multilingual + fuzzy search
  db.js               local database (IndexedDB via Dexie): 25 tables matching the spec's entities
  services/api.js     every workflow, with access-control checks
  services/core.js    session, password hashing, notifications, trust recalculation
  services/gemini.js  Smart Add
  seed.js             demo data
  i18n/en|ur|ro.js    translations (~850 strings each)
  screens/…           auth, main, borrow, finance, comm, profile, admin (≈55 screens)
android/              native Android project (icons, splash, permissions)
tests/                unit + workflow tests (Vitest) and the phone-size end-to-end script
```
