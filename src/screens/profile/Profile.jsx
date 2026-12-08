import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import {
  ShieldCheck, Star, AlertOctagon, UserX, Settings as SettingsIcon, LogOut, ChevronRight, Package, MessageCircle, Wallet, History as HistoryIcon,
  Scale, Globe, KeyRound, Clock, RotateCcw, Flag, Ban, CheckCircle2, Sparkles, FlaskConical, Info,
} from 'lucide-react';
import { Screen, useApp, useT, useData, useAction, Avatar, Money, Status, Empty, Loading, ErrorBox, Btn, Field, Alert, When, SimTag, Stars, Logo } from '../../ui.jsx';
import * as api from '../../services/api.js';
import { getTrust } from '../../services/core.js';
import { LEVELS, levelFor, nextLevel, HOUR, DAY } from '../../logic/rules.js';
import { LANG_LIST, getLang, translate } from '../../i18n/index.js';
import { getGeminiKey, setGeminiKey, GEMINI_MODEL } from '../../services/gemini.js';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, resetDemo } from '../../seed.js';
import { db, now, setTimeOffset, getTimeOffset } from '../../db.js';

function MenuRow({ icon: I, label, to, onClick, right, danger }) {
  const nav = useNavigate();
  return (
    <button className="list-row" onClick={onClick || (() => nav(to))} style={danger ? { color: 'var(--danger)' } : null}>
      <I size={20} color={danger ? 'var(--danger)' : 'var(--green)'} />
      <span className="grow">{label}</span>
      {right}
      {!danger && <ChevronRight size={18} className="flip-rtl" color="var(--muted)" />}
    </button>
  );
}

export function TrustLadder({ user, score }) {
  const t = useT();
  const steps = [
    ['ladEmail', user.verification !== 'unverified'],
    ['ladId', user.verification === 'verified'],
    ['ladL2', score >= LEVELS[1].min],
    ['ladL3', score >= LEVELS[2].min],
    ['ladL4', score >= LEVELS[3].min],
  ];
  return (
    <div className="ladder">
      {steps.map(([k, done]) => <div key={k} className={`st ${done ? 'done' : ''}`}><i>{done && <CheckCircle2 size={14} />}</i>{t(k)}</div>)}
    </div>
  );
}

export function Profile() {
  const t = useT();
  const nav = useNavigate();
  const { user, confirm } = useApp();
  const trust = useData(() => getTrust(user.id), [user.id]).data;
  const circle = useData(() => db.circles.get(user.circleId), [user.circleId]).data;
  const strikes = useData(() => api.myStrikes()).data || [];
  const s = trust?.stats;
  const onTime = s ? Math.round(((s.goodBorrows) / Math.max(1, s.goodBorrows + s.lateReturns)) * 100) : 0;
  const logout = async () => {
    if (await confirm({ title: t('logoutQ'), body: t('logoutBody'), ok: t('logout'), danger: true })) { await api.logout(); nav('/welcome', { replace: true }); }
  };
  return (
    <Screen bell right={null}>
      <div className="row between"><h1>{t('profileTrust')}</h1><button className="icon-btn" aria-label={t('settings')} onClick={() => nav('/settings')}><SettingsIcon size={20} /></button></div>
      <div className="card row">
        <Avatar name={user.name} color={user.color} size="lg" />
        <div className="grow"><h2 style={{ margin: 0 }}>{user.name}</h2><div className="small muted">{circle?.name}</div><div className="small muted">{user.room}</div></div>
        {user.role === 'admin' && <span className="badge blue">{t('circleAdmin')}</span>}
      </div>
      <div className="card mt">
        <div className="row between"><strong>{t('trustLadder')}</strong><span className="badge mustard">{t('trustShort', { n: trust?.score ?? '…' })}</span></div>
        {trust && <TrustLadder user={user} score={trust.score} />}
      </div>
      {s && (
        <div className="stats mt">
          <div><div className="n" style={{ color: 'var(--mustard)' }}>{user.karma ?? 40}</div><div className="l">{t('karma')}</div></div>
          <div><div className="n">{s.lends}</div><div className="l">{t('lent')}</div></div>
          <div><div className="n">{s.goodBorrows + s.lateReturns}</div><div className="l">{t('borrowed')}</div></div>
          <div><div className="n">{onTime}%</div><div className="l">{t('onTime')}</div></div>
        </div>
      )}
      {strikes.filter((x) => x.active).length > 0 && <div className="mt"><Alert kind="red">{t('youHaveStrikes', { n: strikes.filter((x) => x.active).length })}</Alert></div>}
      <div className="card mt" style={{ padding: '4px 14px' }}>
        <MenuRow icon={ShieldCheck} label={t('trustScore')} to="/profile/trust" />
        <MenuRow icon={Star} label={t('ratings')} to="/profile/ratings" right={s?.ratingCount ? <span className="small muted">{s.ratingAvg} ★</span> : null} />
        <MenuRow icon={AlertOctagon} label={t('strikes')} to="/profile/strikes" right={<span className="small muted">{strikes.filter((x) => x.active).length}/3</span>} />
        <MenuRow icon={Package} label={t('myListings')} to="/my-listings" />
        <MenuRow icon={MessageCircle} label={t('chats')} to="/chats" />
        <MenuRow icon={Wallet} label={t('escrow')} to="/escrow" />
        <MenuRow icon={HistoryIcon} label={t('borrowingHistory')} to="/history" />
        <MenuRow icon={Scale} label={t('myDisputes')} to="/disputes" />
        <MenuRow icon={UserX} label={t('blockedUsers')} to="/profile/blocked" />
        <MenuRow icon={SettingsIcon} label={t('settings')} to="/settings" />
        <MenuRow icon={FlaskConical} label={t('demoMode')} to="/demo" />
      </div>
      <button className="btn danger-outline mt" onClick={logout}><LogOut size={18} />{t('logout')}</button>
    </Screen>
  );
}

export function Trust() {
  const t = useT();
  const { user } = useApp();
  const tr = useData(() => getTrust(user.id), [user.id]).data;
  if (!tr) return <Screen back><Loading /></Screen>;
  const lvl = levelFor(tr.score);
  const nx = nextLevel(tr.score);
  return (
    <Screen back bell>
      <h1>{t('trustScore')}</h1>
      <div className="card center">
        <div style={{ fontSize: 44, fontWeight: 700, color: 'var(--green)' }} className="num">{tr.score}%</div>
        <span className="badge green">{t('lvl_' + lvl.level)}</span>
        <div className="bar mt"><div style={{ width: tr.score + '%' }} /></div>
        {nx && <p className="small muted">{t('toNextLevel', { n: nx.min - tr.score, level: t('lvl_' + nx.level) })}</p>}
      </div>
      <h2>{t('howBuilt')}</h2>
      <div className="calc">
        {tr.parts.map((p) => (
          <div className="ln" key={p.key}><span>{t('tp_' + p.key, { n: p.n, avg: p.avg })}</span><span className="num" style={{ color: p.pts < 0 ? 'var(--danger)' : 'var(--green)' }}>{p.pts > 0 ? '+' : ''}{p.pts}</span></div>
        ))}
        <div className="ln total"><span>{t('trust')}</span><span className="num">{tr.score}%</span></div>
      </div>
      <h2>{t('trustLevels')}</h2>
      {LEVELS.map((l) => (
        <div key={l.level} className="card row" style={l.level === lvl.level ? { outline: '2px solid var(--green)' } : null}>
          <div className="grow"><strong>{t('lvl_' + l.level)}</strong> <span className="small muted">({t('fromPct', { n: l.min })})</span>
            <div className="small">{t('levelLimits', { max: l.maxValue, count: l.maxActive })}</div>
            <div className="tiny muted">{t('depositAtLevel', { n: 100 - l.min })}</div>
          </div>
          {l.level === lvl.level && <span className="badge green">{t('you')}</span>}
        </div>
      ))}
    </Screen>
  );
}

export function RatingsList({ ratings }) {
  const t = useT();
  if (!ratings.length) return <Empty icon={Star} title={t('noRatings')} />;
  return ratings.map((r) => (
    <div key={r.id} className="card">
      <div className="row between"><strong>{r.fromName}</strong><Stars value={r.stars} size={16} /></div>
      {r.comment && <p className="small" style={{ margin: '6px 0 0' }}>{r.comment}</p>}
      <div className="tiny muted"><When ts={r.createdAt} time={false} /></div>
    </div>
  ));
}

export function Ratings() {
  const t = useT();
  const { user } = useApp();
  const q = useData(() => db.ratings.where({ toId: user.id }).reverse().sortBy('createdAt'), [user.id]);
  const avg = q.data?.length ? (q.data.reduce((a, r) => a + r.stars, 0) / q.data.length).toFixed(1) : '—';
  return (
    <Screen back bell>
      <h1>{t('ratings')}</h1>
      <div className="card row between"><div><div className="small muted">{t('average')}</div><div style={{ fontSize: 28, fontWeight: 700 }} className="num">{avg}</div></div><div className="small muted">{t('nRatings', { n: q.data?.length || 0 })}</div></div>
      <div className="mt">{q.data ? <RatingsList ratings={q.data} /> : <Loading />}</div>
    </Screen>
  );
}

export function Strikes() {
  const t = useT();
  const q = useData(() => api.myStrikes());
  const active = (q.data || []).filter((s) => s.active).length;
  return (
    <Screen back bell>
      <h1>{t('strikes')}</h1>
      <div className="card">
        <div className="row between"><strong>{t('activeStrikes')}</strong><span className={`badge ${active ? 'red' : 'green'}`}>{active}/3</span></div>
        <div className="small mt-s">{t('strikePolicy')}</div>
      </div>
      <h2>{t('strikeHistory')}</h2>
      {!q.data ? <Loading /> : q.data.length === 0 ? <Empty icon={CheckCircle2} title={t('noStrikes')} text={t('noStrikesSub')} /> : q.data.map((s, i) => (
        <div key={s.id} className="card">
          <div className="row between"><strong>{t('strikeN', { n: q.data.length - i })}</strong>{s.active ? <span className="badge red">{t('active')}</span> : <span className="badge grey">{t('revoked')}</span>}</div>
          <p className="small">{s.reason}</p>
          <div className="tiny muted">{t('issuedBy', { name: s.adminName })} · <When ts={s.createdAt} /></div>
        </div>
      ))}
    </Screen>
  );
}

export function Blocked() {
  const t = useT();
  const q = useData(() => api.myBlocks());
  const [run, busy] = useAction();
  return (
    <Screen back bell>
      <h1>{t('blockedUsers')}</h1>
      <p className="small muted">{t('blockedSub')}</p>
      {!q.data ? <Loading /> : q.data.length === 0 ? <Empty icon={UserX} title={t('noBlocked')} /> : q.data.map((b) => (
        <div key={b.id} className="card row"><Avatar name={b.user.name} color={b.user.color} /><strong className="grow">{b.user.name}</strong><Btn className="small outline" busy={busy} onClick={() => run(() => api.unblockUser(b.blockedId), 'unblocked')}>{t('unblock')}</Btn></div>
      ))}
    </Screen>
  );
}

export function LanguageSettings() {
  const t = useT();
  const nav = useNavigate();
  const { lang, setLang, toast } = useApp();
  return (
    <Screen back nav={false}>
      <h1>{t('language')}</h1>
      <p className="small muted">{t('languageSub')}</p>
      {LANG_LIST.map((l) => (
        <label key={l.code} className="card check" style={{ marginTop: 8 }}>
          <input type="radio" name="lang" checked={lang === l.code} onChange={() => { setLang(l.code); toast(translate(l.code, 'saved'), 'success'); }} />
          <div><strong lang={l.code === 'ur' ? 'ur' : 'en'}>{l.native}</strong><div className="small muted">{l.label}</div></div>
        </label>
      ))}
      <button className="btn mt" onClick={() => nav(-1)}>{t('done')}</button>
    </Screen>
  );
}

export function Settings() {
  const t = useT();
  const nav = useNavigate();
  const { user, lang, confirm } = useApp();
  const [key, setKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [prof, setProf] = useState({ name: user.name, room: user.room });
  const [run, busy] = useAction();
  useEffect(() => { getGeminiKey().then(setKey); }, []);
  return (
    <Screen back nav={false}>
      <h1>{t('settings')}</h1>
      <div className="card" style={{ padding: '4px 14px' }}>
        <MenuRow icon={Globe} label={t('language')} to="/settings/language" right={<span className="small muted">{LANG_LIST.find((l) => l.code === lang)?.native}</span>} />
        <MenuRow icon={Info} label={t('penaltyRules')} to="/penalty-rules" />
        <MenuRow icon={FlaskConical} label={t('demoMode')} to="/demo" />
      </div>
      <h2>{t('editProfile')}</h2>
      <div className="card">
        <Field label={t('fullName')} id="pn"><input id="pn" className="input" value={prof.name} onChange={(e) => setProf({ ...prof, name: e.target.value })} /></Field>
        <Field label={t('roomNumber')} hint={t('roomHint')} id="pr"><input id="pr" className="input" value={prof.room} onChange={(e) => setProf({ ...prof, room: e.target.value })} /></Field>
        <Btn busy={busy} onClick={() => run(() => api.updateProfile(prof), 'saved')}>{t('saveChanges')}</Btn>
      </div>
      <h2><Sparkles size={18} /> {t('smartAdd')}</h2>
      <div className="card">
        <p className="small">{t('geminiKeyExplain', { model: GEMINI_MODEL })}</p>
        <Field label={t('geminiKey')} id="gk">
          <div className="row"><input id="gk" className="input" type={showKey ? 'text' : 'password'} value={key} onChange={(e) => setKey(e.target.value)} placeholder="AIza…" dir="ltr" autoComplete="off" />
            <button className="btn small outline" onClick={() => setShowKey(!showKey)}>{showKey ? t('hide') : t('show')}</button></div>
        </Field>
        <p className="tiny muted">{t('geminiKeyLocal')}</p>
        <div className="btn-row">
          <Btn busy={busy} onClick={() => run(() => setGeminiKey(key), 'saved')}>{t('save')}</Btn>
          {key && <Btn className="outline" busy={busy} onClick={() => run(async () => { await setGeminiKey(''); setKey(''); }, 'saved')}>{t('remove')}</Btn>}
        </div>
      </div>
      <h2>{t('privacy')}</h2>
      <div className="card small">
        <p style={{ marginTop: 0 }}>{t('privacyText')}</p>
      </div>
      <button className="btn danger-outline mt" onClick={async () => { if (await confirm({ title: t('logoutQ'), body: t('logoutBody'), ok: t('logout'), danger: true })) { await api.logout(); nav('/welcome', { replace: true }); } }}><LogOut size={18} />{t('logout')}</button>
    </Screen>
  );
}

export function PublicProfile() {
  const t = useT();
  const nav = useNavigate();
  const { id } = useParams();
  const { user, confirm } = useApp();
  const q = useData(() => api.publicUser(Number(id)), [id]);
  const blocked = useData(() => api.isBlockedByMe(id), [id]).data;
  const [run, busy] = useAction();
  if (q.error) return <Screen back><ErrorBox error={q.error} /></Screen>;
  const p = q.data;
  if (!p) return <Screen back><Loading /></Screen>;
  const me = p.id === user.id;
  return (
    <Screen back bell>
      <div className="card center">
        <Avatar name={p.name} color={p.color} size="lg" />
        <h2 style={{ marginBottom: 4 }}>{p.name}</h2>
        <div className="row" style={{ justifyContent: 'center' }}>
          <span className="badge green">{t('lvl_' + levelFor(p.trust.score).level)}</span>
          <span className="badge mustard">{t('trustShort', { n: p.trust.score })}</span>
          {p.verification === 'verified' && <span className="badge blue"><CheckCircle2 size={12} />{t('verified')}</span>}
        </div>
        <div className="small muted mt-s">{p.room ? <>{t('room')}: {p.room}</> : t('roomHidden')}</div>
        <div className="tiny muted">{t('memberSince')} <When ts={p.createdAt} time={false} /></div>
      </div>
      <h2>{t('ratings')}</h2>
      <RatingsList ratings={p.ratings} />
      {!me && (
        <div className="col mt">
          {blocked ? (
            <Btn className="outline" busy={busy} onClick={() => run(() => api.unblockUser(p.id), 'unblocked')}>{t('unblock')}</Btn>
          ) : (
            <Btn className="outline" busy={busy} onClick={async () => { if (await confirm({ title: t('blockQ', { name: p.name }), body: t('blockBody'), ok: t('block'), danger: true })) run(() => api.blockUser(p.id), 'blockedToast'); }}><Ban size={18} />{t('block')}</Btn>
          )}
          <button className="btn danger-outline" onClick={() => nav('/report/' + p.id)}><Flag size={18} />{t('report')}</button>
        </div>
      )}
    </Screen>
  );
}

export function ReportUser() {
  const t = useT();
  const nav = useNavigate();
  const { userId } = useParams();
  const p = useData(() => api.publicUser(Number(userId)), [userId]).data;
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [run, busy] = useAction();
  return (
    <Screen back nav={false}>
      <h1>{t('reportName', { name: p?.name || '' })}</h1>
      <p className="small muted">{t('reportSub')}</p>
      {api.REPORT_REASONS.map((r) => (
        <label key={r} className="card check" style={{ marginTop: 8 }}><input type="radio" name="rr" checked={reason === r} onChange={() => setReason(r)} /><span>{t(r)}</span></label>
      ))}
      <Field label={t('details')} hint={t('min10')} id="rd"><textarea id="rd" className="input mt" value={details} onChange={(e) => setDetails(e.target.value)} /></Field>
      <Btn busy={busy} disabled={!reason || details.trim().length < 10} onClick={async () => { await run(() => api.reportUser(Number(userId), reason, details), 'reportSent'); nav(-1); }}>{t('sendReport')}</Btn>
    </Screen>
  );
}

export function DisputeNew() {
  const t = useT();
  const nav = useNavigate();
  const { txId } = useParams();
  const q = useData(() => api.getTx(txId), [txId]);
  const chat = useData(() => api.chatFor(txId), [txId]).data;
  const [desc, setDesc] = useState('');
  const [run, busy] = useAction();
  const { confirm } = useApp();
  if (!q.data) return <Screen back><Loading /></Screen>;
  const x = q.data;
  const count = (ph) => x.photos.filter((p) => p.phase === ph).length;
  return (
    <Screen back nav={false}>
      <h1>{t('openDispute')}</h1>
      <p className="small muted">{t('disputeSub')}</p>
      <Field label={t('describeProblem')} hint={t('min15')} id="dp"><textarea id="dp" className="input" value={desc} onChange={(e) => setDesc(e.target.value)} /></Field>
      <div className="card">
        <h3>{t('evidenceAttached')}</h3>
        <div className="small">✓ {t('evBefore', { n: count('handover') })}</div>
        <div className="small">✓ {t('evAfter', { n: count('return') })}</div>
        <div className="small">✓ {t('evDamage', { n: x.penalties.length })}</div>
        <div className="small">✓ {t('evChat', { n: chat?.msgs.filter((m) => m.senderId).length || 0 })}</div>
        <div className="small">✓ {t('evReports')}</div>
      </div>
      <div className="mt"><Btn busy={busy} disabled={desc.trim().length < 15} onClick={async () => {
        if (!(await confirm({ title: t('openDisputeQ'), body: t('openDisputeBody') }))) return;
        const id = await run(() => api.openDispute(txId, desc), 'disputeOpenedToast');
        nav('/dispute/' + id, { replace: true });
      }}>{t('submitDispute')}</Btn></div>
    </Screen>
  );
}

const DSTEPS = ['open', 'under_review', 'decided'];
export function DisputeView() {
  const t = useT();
  const nav = useNavigate();
  const { id } = useParams();
  const q = useData(() => api.disputeEvidence(id), [id]);
  if (q.error) return <Screen back><ErrorBox error={q.error} /></Screen>;
  const d = q.data;
  if (!d) return <Screen back><Loading /></Screen>;
  const idx = d.status === 'open' ? 0 : d.status === 'under_review' ? 1 : 2;
  return (
    <Screen back bell>
      <div className="row between"><h1>{t('dispute')}</h1><Status s={d.status} /></div>
      <div className="ladder">{DSTEPS.map((s, i) => <div key={s} className={`st ${i <= idx ? 'done' : ''}`}><i>{i <= idx && <CheckCircle2 size={14} />}</i>{t('ds_' + s)}</div>)}</div>
      <div className="card"><strong>{d.tx.item.name}</strong><div className="small muted">{t('raisedBy', { name: d.raisedByName })} · <When ts={d.createdAt} /></div><p className="small">{d.description}</p></div>
      {d.decision && (
        <div className="card mt" style={{ borderInlineStart: '4px solid var(--green)' }}>
          <h3>{t('adminDecision')}</h3>
          <p><strong>{d.decision}</strong></p>
          <p className="small"><strong>{t('reasoning')}:</strong> {d.reasoning}</p>
          <div className="tiny muted">{d.decidedByName} · <When ts={d.decidedAt} /></div>
        </div>
      )}
      {!d.decision && <div className="mt"><Alert kind="blue">{t('adminWillReview')}</Alert></div>}
      <button className="btn outline mt" onClick={() => nav('/tx/' + d.txId)}>{t('openBorrowing')}</button>
    </Screen>
  );
}

export function MyDisputes() {
  const t = useT();
  const nav = useNavigate();
  const q = useData(() => api.myDisputes());
  return (
    <Screen back bell>
      <h1>{t('myDisputes')}</h1>
      {!q.data ? <Loading /> : q.data.length === 0 ? <Empty icon={Scale} title={t('noDisputes')} /> : q.data.map((d) => (
        <button key={d.id} className="card tap row" style={{ width: '100%', border: 'none', textAlign: 'start' }} onClick={() => nav('/dispute/' + d.id)}>
          <div className="grow"><h3>{d.item.name}</h3><div className="small muted"><When ts={d.createdAt} /></div></div><Status s={d.status} />
        </button>
      ))}
    </Screen>
  );
}

// Demo controls: quick accounts and a clock to fast-forward due dates, reminders and windows.
export function DemoPanel() {
  const t = useT();
  const nav = useNavigate();
  const { user, confirm, toast } = useApp();
  const [run, busy] = useAction();
  const [off, setOff] = useState(getTimeOffset());
  const users = useData(() => db.users.toArray()).data || [];
  const circles = useData(() => db.circles.toArray()).data || [];
  const shift = async (ms) => { const v = ms === null ? 0 : off + ms; await setTimeOffset(v); setOff(v); await api.tick(); toast(t('clockMoved'), 'success'); };
  const login = async (email) => { const u = await run(() => api.demoLogin(email)); nav(u.role === 'admin' ? '/admin' : '/home', { replace: true }); };
  const roleLabel = { borrower: 'demoBorrower', lender: 'demoLender', admin: 'demoAdmin' };
  return (
    <Screen back nav={false}>
      <div className="row between"><h1>{t('demoMode')}</h1><SimTag /></div>
      <p className="small muted">{t('demoSub')}</p>
      <h2><Clock size={18} /> {t('demoClock')}</h2>
      <div className="card">
        <p className="small" style={{ marginTop: 0 }}>{t('demoClockSub')}</p>
        <div className="small">{t('appTime')}: <strong><When ts={now()} /></strong> {off ? <span className="badge soft">+{Math.round(off / HOUR)}h</span> : null}</div>
        <div className="row wrap mt-s">
          {[[HOUR, '+1h'], [6 * HOUR, '+6h'], [DAY, '+1d'], [3 * DAY, '+3d']].map(([ms, l]) => <button key={l} className="btn small outline" onClick={() => shift(ms)}>{l}</button>)}
          <button className="btn small" onClick={() => shift(null)}><RotateCcw size={14} />{t('resetClock')}</button>
        </div>
      </div>

      <h2>{t('resetDemo')}</h2>
      <Btn className="danger-outline" busy={busy} onClick={async () => {
        if (!(await confirm({ title: t('resetDemoQ'), body: t('resetDemoBody'), ok: t('reset'), danger: true }))) return;
        await run(async () => { await api.logout(); await setTimeOffset(0); await resetDemo(); });
        window.location.hash = '#/welcome';
        window.location.reload();
      }}>{t('resetDemo')}</Btn>
    </Screen>
  );
}
