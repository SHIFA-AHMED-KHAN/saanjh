import React, { useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { CheckCircle2, Clock, MessageCircle, Flag, Camera, ShieldCheck, Package, Inbox, AlertTriangle, Star, Wallet, History as HistoryIcon } from 'lucide-react';
import {
  Screen, useApp, useT, useData, useAction, Avatar, ItemThumb, Money, Status, Empty, Loading, ErrorBox, Btn, Field,
  PhotoPicker, Alert, When, SimTag, Stars, Tabs,
} from '../../ui.jsx';
import * as api from '../../services/api.js';
import { now } from '../../db.js';
import { DAY, HOUR, karmaCostOf } from '../../logic/rules.js';
import { timeLeft, money } from '../../i18n/index.js';

// ---------------------------------------------------------------- deposit breakdown (reused)
export function DepositBreakdown({ value, trust, amount }) {
  const t = useT();
  const { lang } = useApp();
  return (
    <div className="calc">
      <div className="row between"><strong>{t('depositBreakdown')}</strong><SimTag /></div>
      <div className="formula">{t('depositFormula')}</div>
      <div className="formula">{money(value, 'en')} × (100% − {trust}%) = {money(value, 'en')} × {100 - trust}% = <b>{money(amount, 'en')}</b></div>
      <div className="ln"><span>{t('currentValue')}</span><Money v={value} /></div>
      <div className="ln"><span>{t('yourTrust')}</span><span className="num">{trust}%</span></div>
      <div className="ln"><span>{t('depositRate')}</span><span className="num">{100 - trust}%</span></div>
      <div className="ln total"><span>{t('deposit')}</span><Money v={amount} /></div>
      <p className="tiny muted" style={{ margin: '6px 0 0' }}>{t('escrowNote')}</p>
    </div>
  );
}

export function BorrowRequest() {
  const t = useT();
  const nav = useNavigate();
  const { id } = useParams();
  const { confirm } = useApp();
  const [days, setDays] = useState(2);
  const [note, setNote] = useState('');
  const q = useData(() => api.borrowQuote(id, days), [id, days]);
  const [run, busy] = useAction();
  if (q.error) return <Screen back><ErrorBox error={q.error} /></Screen>;
  const d = q.data;
  if (!d) return <Screen back><Loading /></Screen>;
  const send = async () => {
    const ok = await confirm({ title: t('sendRequestQ'), body: t('sendRequestBody', { amount: d.deposit.amount, days }), ok: t('sendRequest') });
    if (!ok) return;
    const rid = await run(() => api.requestBorrow(d.item.id, days, note));
    nav('/request/' + rid + '?new=1', { replace: true });
  };
  return (
    <Screen back nav={false}>
      <h1>{t('borrowRequest')}</h1>
      <div className="card row"><ItemThumb item={d.item} /><div className="grow"><h3>{d.item.name}</h3><div className="small muted"><Money v={d.item.value} /></div></div></div>

      <h2>{t('howLong')}</h2>
      <div className="chips">
        {[1, 2, 3, 7].map((n) => <button key={n} className={`chip ${days === n ? 'on' : ''}`} onClick={() => setDays(n)}>{t('nDays', { n })}</button>)}
      </div>
      <div className="card row between mt-s">
        <div className="stepper">
          <button aria-label={t('fewerDays')} onClick={() => setDays(Math.max(1, days - 1))}>−</button>
          <strong className="num" style={{ minWidth: 60, textAlign: 'center' }}>{t('nDays', { n: days })}</strong>
          <button className="fill" aria-label={t('moreDays')} onClick={() => setDays(Math.min(14, days + 1))}>+</button>
        </div>
        <div className="small muted" style={{ textAlign: 'end' }}>{t('returnBy')}<br /><strong style={{ color: 'var(--text)' }}><When ts={now() + days * DAY} /></strong></div>
      </div>
      <p className="tiny muted">{t('dueStartsAtHandover')}</p>

      <h2>{t('karmaCost')}</h2>
      <div className="card row between" style={{ background: 'var(--mustard-soft)' }}>
        <div><div style={{ fontSize: 22, fontWeight: 700 }}>★ {t('karmaN', { n: d.karmaCost })}</div><div className="small muted">{t('lenderAsks', { name: d.item.ownerName || '' })}</div></div>
        <div className="small" style={{ textAlign: 'end' }}>{t('youHaveKarma', { n: d.karma })}<br /><strong>{t('afterKarma', { n: d.karma - d.karmaCost })}</strong></div>
      </div>
      <h2>{t('deposit')}</h2>
      <DepositBreakdown value={d.item.value} trust={d.trust} amount={d.deposit.amount} />
      <div className="tile mt-s small">{t('yourLevel', { level: t('lvl_' + d.level.level) })} · {t('levelLimits', { max: d.level.maxValue, count: d.level.maxActive })}</div>

      {d.blocker && <div className="mt"><Alert kind="red">{t(d.blocker, { max: d.level.maxValue, count: d.level.maxActive })}</Alert></div>}
      <Field label={t('noteToLender')} id="nl"><textarea id="nl" className="input mt" placeholder={t('noteToLenderPh')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} /></Field>
      <Btn busy={busy} disabled={!!d.blocker} onClick={send}>{t('sendRequest')}</Btn>
    </Screen>
  );
}

const REQ_STEPS = ['sent', 'decision', 'handover'];
export function RequestStatus() {
  const t = useT();
  const nav = useNavigate();
  const { id } = useParams();
  const { user, confirm } = useApp();
  const q = useData(() => api.getRequest(id), [id]);
  const [run, busy] = useAction();
  const isNew = window.location.hash.includes('new=1');
  if (q.error) return <Screen back><ErrorBox error={q.error} /></Screen>;
  const r = q.data;
  if (!r) return <Screen back><Loading /></Screen>;
  const mine = r.borrowerId === user.id;
  return (
    <Screen back="/loans" bell>
      {isNew && r.status === 'pending' && (
        <div className="center">
          <div className="hero-ic green"><CheckCircle2 size={44} /></div>
          <p className="muted small">{t('allDone')}</p>
          <h1>{t('requestSent')}</h1>
          <p className="muted">{t('requestSentSub', { name: r.lenderName })}</p>
        </div>
      )}
      {!isNew && <h1>{t('requestStatus')}</h1>}
      <div className="card row mt">
        <ItemThumb item={r.item} />
        <div className="grow"><h3>{r.item.name}</h3><div className="small muted">{t('nDays', { n: r.days })} · {mine ? t('fromName', { name: r.lenderName }) : t('byName', { name: r.borrowerName })}</div></div>
        <Status s={r.status} />
      </div>
      <div className="card mt">
        <div className="timeline">
          <div className="ev"><strong>{t('tlSent')}</strong><div className="small muted"><When ts={r.createdAt} /></div></div>
          <div className={`ev ${r.status === 'pending' ? 'todo' : ''}`}>
            <strong>{r.status === 'declined' ? t('tlDeclined') : r.status === 'cancelled' ? t('tlCancelled') : t('tlAccepted')}</strong>
            {r.status === 'pending' && <div className="small muted">{t('waitingFor', { name: r.lenderName })}</div>}
            {r.declineReason && <div className="small muted">{t('dr_' + r.declineReason)}</div>}
          </div>
          <div className={`ev ${r.status !== 'accepted' ? 'todo' : ''}`}><strong>{t('tlHandover')}</strong></div>
        </div>
      </div>
      <div className="calc mt">
        <div className="row between"><strong>{t('deposit')}</strong><SimTag /></div>
        <div className="ln"><span>{t('amount')}</span><Money v={r.deposit?.amount} /></div>
        <div className="ln"><span>{t('status')}</span><Status s={r.deposit?.status} /></div>
      </div>
      {r.note && <div className="card mt small"><strong>{t('note')}:</strong> {r.note}</div>}
      <div className="col mt">
        {r.status === 'accepted' && r.txId && <button className="btn" onClick={() => nav('/tx/' + r.txId)}>{t('openBorrowing')}</button>}
        {r.status === 'pending' && mine && (
          <Btn className="danger-outline" busy={busy} onClick={async () => { if (await confirm({ title: t('cancelRequestQ'), body: t('cancelRequestBody'), ok: t('cancelRequest'), danger: true })) run(() => api.cancelRequest(r.id), 'requestCancelled'); }}>{t('cancelRequest')}</Btn>
        )}
        <button className="btn outline" onClick={() => nav('/home')}>{t('backHome')}</button>
      </div>
    </Screen>
  );
}

export function Incoming() {
  const t = useT();
  const nav = useNavigate();
  const { confirm } = useApp();
  const q = useData(() => api.incomingRequests());
  const [run, busy] = useAction();
  const [tab, setTab] = useState('pending');
  const list = (q.data || []).filter((r) => (tab === 'pending' ? r.status === 'pending' : r.status !== 'pending'));
  return (
    <Screen back bell>
      <h1>{t('incomingRequests')}</h1>
      <Tabs tabs={[['pending', t('st_pending')], ['done', t('handled')]]} value={tab} onChange={setTab} />
      {!q.data ? <Loading /> : list.length === 0 ? <Empty icon={Inbox} title={t('noIncoming')} text={t('noIncomingSub')} /> : list.map((r) => (
        <div key={r.id} className="card">
          <div className="row">
            <ItemThumb item={r.item} />
            <div className="grow"><h3>{r.item.name}</h3><div className="small muted">{t('nDays', { n: r.days })} · <When ts={r.createdAt} /></div></div>
            <Status s={r.status} />
          </div>
          <Link to={'/user/' + r.borrowerId} className="row mt-s" style={{ textDecoration: 'none', color: 'inherit' }}>
            <Avatar name={r.borrowerName} color={r.borrowerColor} size="sm" />
            <span className="small"><strong>{r.borrowerName}</strong> · {t('trustShort', { n: r.borrowerTrust })}</span>
          </Link>
          {r.note && <p className="small" style={{ margin: '8px 0 0' }}>“{r.note}”</p>}
          <div className="small mt-s"><strong style={{ color: '#8a5a00' }}>★ {t('youEarnKarma', { n: r.karmaCost ?? karmaCostOf(r.item) })}</strong> · {t('depositHeld')}: <Money v={r.depositAmount} /> <SimTag /></div>
          {r.status === 'pending' && (
            <div className="btn-row mt">
              <Btn busy={busy} onClick={async () => {
                if (await confirm({ title: t('acceptQ'), body: t('acceptBody', { name: r.borrowerName }) })) { const tx = await run(() => api.acceptRequest(r.id), 'requestAccepted'); nav('/tx/' + tx); }
              }}>{t('accept')}</Btn>
              <Btn className="outline" busy={busy} onClick={async () => {
                if (await confirm({ title: t('declineQ'), body: t('declineBody'), ok: t('decline'), danger: true })) run(() => api.declineRequest(r.id, 'lender'), 'requestDeclined');
              }}>{t('decline')}</Btn>
            </div>
          )}
          {r.status === 'accepted' && r.txId && <button className="btn small outline mt-s" onClick={() => nav('/tx/' + r.txId)}>{t('openBorrowing')}</button>}
        </div>
      ))}
    </Screen>
  );
}

export function Loans() {
  const t = useT();
  const nav = useNavigate();
  const [tab, setTab] = useState('borrowed');
  const txs = useData(() => api.myTransactions());
  const out = useData(() => api.outgoingRequests());
  const incoming = useData(() => api.incomingRequests()).data || [];
  const live = (x) => !['closed'].includes(x.status);
  const T = now();
  let list = [];
  if (txs.data) {
    if (tab === 'borrowed') list = txs.data.filter((x) => x.myRole === 'borrower' && live(x));
    if (tab === 'lent') list = txs.data.filter((x) => x.myRole === 'lender' && live(x));
    if (tab === 'overdue') list = txs.data.filter((x) => ['active', 'returning'].includes(x.status) && x.dueAt && T > x.dueAt);
  }
  const pendingIn = incoming.filter((r) => r.status === 'pending').length;
  return (
    <Screen bell>
      <h1>{t('myLoans')}</h1>
      <Tabs tabs={[['borrowed', t('borrowed')], ['lent', t('lent')], ['requests', t('requests')], ['overdue', t('overdue')]]} value={tab} onChange={setTab} />
      {pendingIn > 0 && <button className="card tap row mb" style={{ width: '100%', border: 'none', background: 'var(--mustard-soft)' }} onClick={() => nav('/incoming')}><Inbox size={20} /><strong className="grow" style={{ textAlign: 'start' }}>{t('incomingBanner', { n: pendingIn })}</strong></button>}
      {tab === 'requests' ? (
        !out.data ? <Loading /> : out.data.length === 0 ? <Empty title={t('noRequestsSent')} /> : out.data.map((r) => (
          <button key={r.id} className="card tap row" style={{ width: '100%', border: 'none', textAlign: 'start' }} onClick={() => nav('/request/' + r.id)}>
            <ItemThumb item={r.item} /><div className="grow"><h3>{r.item.name}</h3><div className="small muted">{t('fromName', { name: r.lenderName })} · <When ts={r.createdAt} /></div></div><Status s={r.status} />
          </button>
        ))
      ) : !txs.data ? <Loading /> : list.length === 0 ? (
        <Empty icon={Package} title={t('noLoans')} text={t('noLoansSub')} action={<button className="btn mt" onClick={() => nav('/add-item')}>+ {t('listItem')}</button>} />
      ) : list.map((x) => (
        <button key={x.id} className="card tap row" style={{ width: '100%', border: 'none', textAlign: 'start' }} onClick={() => nav('/tx/' + x.id)}>
          <ItemThumb item={x.item} />
          <div className="grow">
            <h3>{x.item.name}</h3>
            <div className="small muted">{x.myRole === 'borrower' ? t('fromName', { name: x.otherName }) : t('toName', { name: x.otherName })}</div>
            {x.dueAt && ['active', 'returning'].includes(x.status) && <div className="small" style={{ color: T > x.dueAt ? 'var(--danger)' : 'var(--green)' }}>{timeLeft(x.dueAt - T, t)}</div>}
          </div>
          <Status s={x.status} overdue={x.dueAt && T > x.dueAt && ['active', 'returning'].includes(x.status)} />
        </button>
      ))}
      <div className="row mt" style={{ gap: 10 }}>
        <button className="btn outline small grow" onClick={() => nav('/history')}><HistoryIcon size={16} />{t('borrowingHistory')}</button>
        <button className="btn outline small grow" onClick={() => nav('/escrow')}><Wallet size={16} />{t('escrow')}</button>
      </div>
    </Screen>
  );
}

// ---------------------------------------------------------------- active borrowing
const TX_STEPS = ['handover', 'active', 'returning', 'returned', 'closed'];
export function ActiveBorrowing() {
  const t = useT();
  const nav = useNavigate();
  const { id } = useParams();
  const { confirm } = useApp();
  const q = useData(() => api.getTx(id), [id]);
  const [run, busy] = useAction();
  if (q.error) return <Screen back><ErrorBox error={q.error} /></Screen>;
  const x = q.data;
  if (!x) return <Screen back><Loading /></Screen>;
  const T = now();
  const isB = x.myRole === 'borrower';
  const other = isB ? x.lender : x.borrower;
  const rated = x.ratings.some((r) => r.fromId === (isB ? x.borrower.id : x.lender.id));
  const openPenalty = x.penalties.find((p) => ['pending', 'accepted', 'resolving', 'rejected'].includes(p.status));
  const stepIdx = Math.max(0, TX_STEPS.indexOf(['damage', 'disputed'].includes(x.status) ? 'returned' : x.status));
  const overdue = x.dueAt && T > x.dueAt && ['active', 'returning'].includes(x.status);
  const inWindow = x.status === 'returned' && T < x.damageWindowEnds;
  return (
    <Screen back="/loans" bell>
      <div className="row between"><h1>{isB ? t('youBorrowed') : t('youLent')}</h1><Status s={x.status} overdue={overdue} /></div>
      <div className="card row"><ItemThumb item={x.item} /><div className="grow"><h3>{x.item.name}</h3><div className="small muted"><Money v={x.item.value} /></div></div></div>

      <div className="ladder" aria-label={t('progress')}>
        {TX_STEPS.map((s, i) => <div key={s} className={`st ${i <= stepIdx ? 'done' : ''}`}><i>{i <= stepIdx && <CheckCircle2 size={14} />}</i>{t('step_' + s)}</div>)}
      </div>

      {overdue && <Alert kind="red">{t('overdueAlert', { time: timeLeft(x.dueAt - T, t) })}{x.escalated ? ' ' + t('escalatedNote') : ''}</Alert>}

      <div className="grid2 mt">
        <div className="tile"><div className="k">{t('lender')}</div><div className="v">{x.lender.name}</div>{x.lender.room && <div className="tiny muted">{x.lender.room}</div>}</div>
        <div className="tile"><div className="k">{t('borrower')}</div><div className="v">{x.borrower.name}</div>{x.borrower.room && <div className="tiny muted">{x.borrower.room}</div>}</div>
        <div className="tile"><div className="k">{t('dueDate')}</div><div className="v">{x.dueAt ? <When ts={x.dueAt} /> : t('afterHandover')}</div></div>
        <div className="tile"><div className="k">{t('timeLeft')}</div><div className="v" style={{ color: overdue ? 'var(--danger)' : undefined }}>{x.dueAt && !x.returnedAt ? timeLeft(x.dueAt - T, t) : x.returnedAt ? t('returnedOn') : '—'}</div></div>
        <div className="tile"><div className="k">{t('deposit')} <SimTag /></div><div className="v"><Money v={x.deposit?.amount} /></div></div>
        <div className="tile"><div className="k">{t('depositStatus')}</div><div className="v"><Status s={x.deposit?.status} /></div></div>
      </div>
      {x.lender.room && ['handover', 'active', 'returning'].includes(x.status) && <p className="tiny muted">{t('roomUnlocked')}</p>}

      <div className="col mt">
        {x.status === 'handover' && <button className="btn" onClick={() => nav(`/tx/${x.id}/handover`)}><Camera size={18} />{t('goHandover')}</button>}
        {x.status === 'active' && <Btn busy={busy} onClick={async () => { if (await confirm({ title: t('startReturnQ'), body: t('startReturnBody') })) { await run(() => api.startReturn(x.id)); nav(`/tx/${x.id}/return`); } }}>{t('startReturn')}</Btn>}
        {x.status === 'returning' && <button className="btn" onClick={() => nav(`/tx/${x.id}/return`)}><Camera size={18} />{t('goReturn')}</button>}
        {inWindow && (
          <Alert kind="mustard">{t('damageWindow', { time: timeLeft(x.damageWindowEnds - T, t) })}</Alert>
        )}
        {(inWindow || x.status === 'returning') && !openPenalty && (
          <button className="btn outline" onClick={() => nav(`/tx/${x.id}/damage`)}><AlertTriangle size={18} />{isB ? t('reportDamageHonest') : t('reportDamage')}</button>
        )}
        {x.status === 'returned' && !isB && <Btn busy={busy} className="outline" onClick={async () => { if (await confirm({ title: t('releaseQ'), body: t('releaseBody') })) run(() => api.releaseDeposit(x.id), 'depositReleasedToast'); }}><ShieldCheck size={18} />{t('itemFineRelease')}</Btn>}
        {openPenalty && <button className="btn mustard" onClick={() => nav('/damage/' + openPenalty.id)}>{t('viewDamageCase')}</button>}
        {x.penalties.filter((p) => !['pending', 'accepted', 'resolving', 'rejected'].includes(p.status)).map((p) => <button key={p.id} className="btn outline small" onClick={() => nav('/damage/' + p.id)}>{t('damageCase')} · {t('st_' + p.status)}</button>)}
        {x.dispute && <button className="btn outline" onClick={() => nav('/dispute/' + x.dispute.id)}>{t('viewDispute')} · {t('st_' + x.dispute.status)}</button>}
        {['returned', 'damage', 'closed', 'disputed'].includes(x.status) && !rated && <button className="btn mustard" onClick={() => nav(`/tx/${x.id}/rate`)}><Star size={18} />{t('rateName', { name: other.name })}</button>}
        {x.myRole !== 'admin' && <button className="btn outline" onClick={() => nav('/chat/' + x.id)}><MessageCircle size={18} />{t('chatWith', { name: other.name })}</button>}
        {x.myRole !== 'admin' && !['handover', 'closed'].includes(x.status) && !x.dispute?.status?.match(/open|under_review/) && (
          <button className="btn ghost" style={{ width: '100%' }} onClick={() => nav('/dispute/new/' + x.id)}><Flag size={16} />{t('openDispute')}</button>
        )}
      </div>
    </Screen>
  );
}

// ---------------------------------------------------------------- handover & return checks
export function Handover({ phase }) {
  const t = useT();
  const nav = useNavigate();
  const { id } = useParams();
  const { user, confirm } = useApp();
  const q = useData(() => api.getTx(id), [id]);
  const [ck, setCk] = useState({});
  const [code, setCode] = useState('');
  const [codeErr, setCodeErr] = useState(null);
  const [method, setMethod] = useState('jazzcash');
  const [run, busy] = useAction();
  if (q.error) return <Screen back><ErrorBox error={q.error} /></Screen>;
  const x = q.data;
  if (!x) return <Screen back><Loading /></Screen>;
  const isHand = phase === 'handover';
  const needBorrowerSteps = isHand && x.myRole === 'borrower' && (!x.codeOk || !x.depositPaid);
  const records = isHand ? x.handovers : x.returns;
  const myPhotos = x.photos.filter((p) => p.phase === phase && p.userId === user.id);
  const otherId = x.myRole === 'borrower' ? x.lender.id : x.borrower.id;
  const otherName = x.myRole === 'borrower' ? x.lender.name : x.borrower.name;
  const otherPhotos = x.photos.filter((p) => p.phase === phase && p.userId === otherId);
  const before = !isHand ? x.photos.filter((p) => p.phase === 'handover') : [];
  const iConfirmed = records.some((r) => r.userId === user.id);
  const theyConfirmed = records.some((r) => r.userId === otherId);
  const items = isHand ? api.CHECKLIST : ['condition'];
  const allTicked = items.every((k) => ck[k]);
  const finished = isHand ? !['handover'].includes(x.status) : ['returned', 'damage', 'closed', 'disputed'].includes(x.status);

  if (finished) {
    return (
      <Screen back={'/tx/' + x.id} nav={false}>
        <div className="center" style={{ marginTop: 20 }}>
          <div className="hero-ic green"><CheckCircle2 size={44} /></div>
          <h1>{isHand ? t('handoverComplete') : t('returnComplete')}</h1>
          <p className="muted">{isHand ? t('handoverCompleteSub', { item: x.item.name }) : t('returnCompleteSub')}</p>
        </div>
        {isHand && x.dueAt && <div className="card mt"><div className="small muted">{t('returnBy')}</div><strong><When ts={x.dueAt} /></strong><div className="ln small mt-s">{t('deposit')}: <Money v={x.deposit.amount} /> <SimTag /></div></div>}
        {!isHand && <Alert kind="mustard">{t('damageWindowExplain')}</Alert>}
        <div className="col mt">
          <button className="btn" onClick={() => nav('/tx/' + x.id, { replace: true })}>{t('openBorrowing')}</button>
          <button className="btn outline" onClick={() => nav('/home', { replace: true })}>{t('backHome')}</button>
        </div>
      </Screen>
    );
  }
  if (!isHand && x.status === 'active') {
    return <Screen back><Alert kind="blue">{t('startReturnFirst')}</Alert><button className="btn mt" onClick={() => run(() => api.startReturn(x.id))}>{t('startReturn')}</button></Screen>;
  }
  return (
    <Screen back={'/tx/' + x.id} nav={false}>
      <h1>{isHand ? t('pickupHandover') : t('returnCheck')}</h1>
      <p className="muted small">{isHand ? t('handoverSub') : t('returnSub')}</p>

      {isHand && (() => {
        const o = x.myRole === 'borrower' ? x.lender : x.borrower;
        const age = o.dob ? Math.floor((now() - new Date(o.dob).getTime()) / (365.25 * DAY)) : null;
        return (
          <div className="card mb" style={{ background: 'var(--mustard-soft)' }}>
            <h3>{t('meetingWho')}</h3>
            <div className="row mt-s"><Avatar name={o.name} color={o.color} /><div><strong>{o.name}</strong><div className="small">{age ? t('ageN', { n: age }) + ' · ' : ''}{o.room}</div></div></div>
            <p className="tiny muted" style={{ margin: '8px 0 0' }}>{t('meetingWhoSub')}</p>
          </div>
        );
      })()}
      {/* Lender: show the 4-digit handover code + whether the deposit is paid */}
      {isHand && x.myRole === 'lender' && (
        <div className="card mb center">
          <div className="small muted">{t('yourHandoverCode')}</div>
          <div className="otp mt-s" aria-label={t('yourHandoverCode')}>{String(x.handoverCode || '----').split('').map((d, i) => <input key={i} readOnly value={d} tabIndex={-1} />)}</div>
          <p className="small" style={{ margin: '8px 0' }}>{x.codeOk ? <span style={{ color: 'var(--green)' }}>✓ {t('codeMatched', { name: x.borrower.name })}</span> : t('showCodeTo', { name: x.borrower.name })}</p>
          {!x.codeOk && x.codeTries >= 3 && <button className="btn small outline" onClick={() => run(() => api.newHandoverCode(x.id))}>{t('newCode')}</button>}
          <div className={`alert ${x.depositPaid ? 'green' : 'mustard'} mt-s`} style={{ textAlign: 'start' }}>{x.depositPaid ? t('depositPaidLender', { name: x.borrower.name, amount: x.deposit.amount }) : t('waitingDepositPay', { name: x.borrower.name })}</div>
        </div>
      )}
      {/* Borrower: pay deposit (simulated) + enter the lender's code */}
      {isHand && x.myRole === 'borrower' && (
        <>
          <div className="card mb">
            <div className="row between"><h3>{t('payDeposit')}</h3><SimTag /></div>
            {x.depositPaid ? <Alert kind="green">{t('paidVia', { amount: x.deposit.amount, method: t('pm_' + (x.payMethod || 'jazzcash')) })}</Alert> : (
              <>
                <div style={{ fontSize: 26, fontWeight: 700 }} className="num">Rs. {Number(x.deposit.amount).toLocaleString('en-PK')}</div>
                <p className="small muted" style={{ margin: '4px 0 8px' }}>{t('payDepositSub')}</p>
                <div className="chips">{api.PAY_METHODS.map((m) => <button key={m} className={`chip ${method === m ? 'on' : ''}`} onClick={() => setMethod(m)}>{t('pm_' + m)}</button>)}</div>
                <Btn className="mt-s" busy={busy} onClick={() => run(() => api.payDeposit(x.id, method), 'paymentDone')}>{t('payNow', { amount: x.deposit.amount })}</Btn>
              </>
            )}
          </div>
          <div className="card mb">
            <h3>{t('confirmHandoverCode')}</h3>
            {x.codeOk ? <Alert kind="green">{t('codeCorrect')}</Alert> : (
              <>
                <p className="small muted" style={{ marginTop: 0 }}>{t('enterCodeSub', { name: x.lender.name })}</p>
                <div className={`otp ${codeErr ? 'bad' : ''}`}>{[0, 1, 2, 3].map((i) => (
                  <input key={i} id={'hc' + i} inputMode="numeric" maxLength={1} aria-label={t('digitN', { n: i + 1 })} value={code[i] || ''}
                    onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(-1); const a = code.padEnd(4, ' ').split(''); a[i] = v || ' '; setCode(a.join('').trimEnd()); setCodeErr(null); if (v && i < 3) document.getElementById('hc' + (i + 1))?.focus(); }} />
                ))}</div>
                {codeErr && <div className="mt-s"><Alert kind="red"><strong>{t('wrongCode')}</strong><br />{t(codeErr.key, { ...codeErr.params, name: x.lender.name })}</Alert></div>}
                <Btn className="mt-s" busy={busy} disabled={code.replace(/\s/g, '').length !== 4} onClick={async () => { setCodeErr(null); try { await run(() => api.verifyHandoverCode(x.id, code.replace(/\s/g, ''))); } catch (e) { setCodeErr(e); setCode(''); } }}>{t('confirm')}</Btn>
              </>
            )}
          </div>
        </>
      )}
      <div className="card">
        <div className="row between"><h3>{t('step1Photos')}</h3>{myPhotos.length > 0 && <CheckCircle2 size={18} color="var(--green)" />}</div>
        <PhotoPicker photos={myPhotos} max={4} onAdd={(d) => run(() => api.addConditionPhoto(x.id, phase, d))} onRemove={iConfirmed ? null : (p) => run(() => api.removeConditionPhoto(p.id))} />
      </div>

      <div className="card mt">
        <h3>{t('step2Review')}</h3>
        {!isHand && before.length > 0 && <><div className="small muted">{t('photosAtHandover')}</div><div className="photo-grid mt-s mb">{before.map((p) => <div className="ph" key={p.id}><img src={p.data} alt="" /></div>)}</div></>}
        <div className="small muted">{t('photosByName', { name: otherName })}</div>
        {otherPhotos.length ? <div className="photo-grid mt-s">{otherPhotos.map((p) => <div className="ph" key={p.id}><img src={p.data} alt="" /></div>)}</div> : <p className="small muted">{t('waitingPhotos', { name: otherName })}</p>}
      </div>

      <div className="card mt">
        <h3>{isHand ? t('step3Checklist') : t('step3Condition')}</h3>
        {items.map((k) => (
          <label key={k} className="check"><input type="checkbox" disabled={iConfirmed} checked={iConfirmed || !!ck[k]} onChange={(e) => setCk({ ...ck, [k]: e.target.checked })} /><span>{t(k === 'condition' ? 'ckCondition' : k)}</span></label>
        ))}
        {!isHand && x.myRole === 'borrower' && <p className="tiny muted">{t('honestHint')} <Link to={`/tx/${x.id}/damage`}>{t('reportDamageHonest')}</Link></p>}
      </div>

      <div className="card mt">
        <div className="row between"><span>{t('you')}</span>{iConfirmed ? <span className="badge green">{t('confirmed')}</span> : <span className="badge grey">{t('notYet')}</span>}</div>
        <div className="row between mt-s"><span>{otherName}</span>{theyConfirmed ? <span className="badge green">{t('confirmed')}</span> : <span className="badge grey">{t('notYet')}</span>}</div>
      </div>

      <div className="mt">
        {iConfirmed ? (
          <Alert kind="green">{t('waitingConfirm', { name: otherName })}</Alert>
        ) : (
          <>
            {!myPhotos.length && <p className="small" style={{ color: 'var(--danger)' }}>{t('needPhoto')}</p>}
            {needBorrowerSteps && <p className="small" style={{ color: 'var(--danger)' }}>{t('errCodeAndPay')}</p>}
            <Btn busy={busy} disabled={!allTicked || !myPhotos.length || needBorrowerSteps} onClick={async () => {
              if (!(await confirm({ title: isHand ? t('confirmWorksQ') : t('confirmReturnQ'), body: t('confirmFinal') }))) return;
              await run(() => (isHand ? api.confirmHandover(x.id, ck) : api.confirmReturn(x.id, ck)));
            }}>{isHand ? t('confirmItWorks') : t('confirmReturn')}</Btn>
          </>
        )}
      </div>
    </Screen>
  );
}

// ---------------------------------------------------------------- damage report
export function DamageReport() {
  const t = useT();
  const nav = useNavigate();
  const { id } = useParams();
  const { user, confirm } = useApp();
  const q = useData(() => api.getTx(id), [id]);
  const [sev, setSev] = useState('minor');
  const [desc, setDesc] = useState('');
  const [photoIds, setPhotoIds] = useState([]);
  const isB = q.data?.myRole === 'borrower';
  const prev = useData(() => (q.data ? api.previewPenalty(id, sev, isB) : Promise.resolve(null)), [id, sev, isB, !!q.data]).data;
  const photos = (q.data?.photos || []).filter((p) => photoIds.includes(p.id));
  const [run, busy] = useAction();
  if (q.error) return <Screen back><ErrorBox error={q.error} /></Screen>;
  if (!q.data) return <Screen back><Loading /></Screen>;
  return (
    <Screen back nav={false}>
      <h1>{t('damageReport')}</h1>
      {isB ? <Alert kind="green">{t('honestyExplain')}</Alert> : <Alert kind="blue">{t('lenderDamageExplain')}</Alert>}
      <h2>{t('howBad')}</h2>
      {['minor', 'moderate', 'severe'].map((s) => (
        <label key={s} className="card check" style={{ marginTop: 8 }}>
          <input type="radio" name="sev" checked={sev === s} onChange={() => setSev(s)} />
          <div><strong>{t('sev_' + s)}</strong><div className="small muted">{t('sev_' + s + '_d')}</div></div>
        </label>
      ))}
      <Field label={t('whatHappened')} id="dd"><textarea id="dd" className="input mt" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={t('damagePh')} /></Field>
      <PhotoPicker label={t('damagePhotos')} photos={photos} max={4} onAdd={async (d) => { const pid = await run(() => api.addConditionPhoto(id, 'damage', d)); setPhotoIds((x) => [...x, pid]); }} onRemove={(p) => setPhotoIds((x) => x.filter((i) => i !== p.id))} />
      {prev && <div className="mt"><PenaltyCalc c={prev} /></div>}
      <div className="mt">
        <Btn busy={busy} disabled={desc.trim().length < 10 || !photoIds.length} onClick={async () => {
          if (!(await confirm({ title: t('submitDamageQ'), body: t('submitDamageBody') }))) return;
          const pid = await run(() => api.reportDamage(id, { severity: sev, description: desc, photoIds }), 'damageSubmitted');
          nav('/damage/' + pid, { replace: true });
        }}>{t('submitReport')}</Btn>
      </div>
    </Screen>
  );
}

export function PenaltyCalc({ c }) {
  const t = useT();
  return (
    <div className="calc">
      <div className="row between"><strong>{t('penaltyCalc')}</strong><Link to="/penalty-rules" className="small">{t('howCalculated')}</Link></div>
      <div className="formula">{t('penaltyFormula')}</div>
      <div className="formula">{money(c.value, 'en')} × {c.sevPct}% × {c.ageFactorPct}% = {money(c.original, 'en')}</div>
      <div className="ln"><span>{t('currentValue')}</span><Money v={c.value} /></div>
      <div className="ln"><span>{t('severityShare')}</span><span className="num">{c.sevPct}%</span></div>
      <div className="ln"><span>{t('ageAllowance', { n: c.ageYears })}</span><span className="num">{c.ageFactorPct}%</span></div>
      <div className="ln"><span>{t('originalPenalty')}</span><span className={c.honestyPct ? 'strike-through' : ''}><Money v={c.original} /></span></div>
      {c.honestyPct > 0 && <div className="ln" style={{ color: 'var(--green)' }}><span>{t('honestyDiscount', { n: c.honestyPct })}</span><span className="num">− {money(c.saved, 'en')}</span></div>}
      <div className="ln total"><span>{c.honestyPct ? t('honestyPenalty') : t('penalty')}</span><Money v={c.final} /></div>
    </div>
  );
}

export function Rate() {
  const t = useT();
  const nav = useNavigate();
  const { id } = useParams();
  const q = useData(() => api.getTx(id), [id]);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [run, busy] = useAction();
  if (!q.data) return <Screen back><Loading /></Screen>;
  const other = q.data.myRole === 'borrower' ? q.data.lender : q.data.borrower;
  return (
    <Screen back nav={false}>
      <div className="center">
        <Avatar name={other.name} color={other.color} size="lg" />
        <h1>{t('rateName', { name: other.name })}</h1>
        <p className="muted">{q.data.myRole === 'borrower' ? t('rateLenderQ') : t('rateBorrowerQ')}</p>
        <Stars value={stars} onChange={setStars} size={40} />
      </div>
      <Field label={t('commentOptional')} id="rc"><textarea id="rc" className="input mt" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={300} /></Field>
      <p className="tiny muted">{t('rateAffectsTrust')}</p>
      <Btn busy={busy} disabled={!stars} onClick={async () => { await run(() => api.rate(id, stars, comment), 'thanksRating'); nav('/tx/' + id, { replace: true }); }}>{t('submitRating')}</Btn>
    </Screen>
  );
}

export function History() {
  const t = useT();
  const nav = useNavigate();
  const q = useData(() => api.myTransactions());
  const [tab, setTab] = useState('all');
  const list = (q.data || []).filter((x) => tab === 'all' || x.myRole === tab);
  return (
    <Screen back bell>
      <h1>{t('borrowingHistory')}</h1>
      <Tabs tabs={[['all', t('all')], ['borrower', t('borrowed')], ['lender', t('lent')]]} value={tab} onChange={setTab} />
      {!q.data ? <Loading /> : list.length === 0 ? <Empty icon={HistoryIcon} title={t('noHistory')} /> : list.map((x) => (
        <button key={x.id} className="card tap row" style={{ width: '100%', border: 'none', textAlign: 'start' }} onClick={() => nav('/tx/' + x.id)}>
          <ItemThumb item={x.item} />
          <div className="grow"><h3>{x.item.name}</h3><div className="small muted">{x.myRole === 'borrower' ? t('fromName', { name: x.otherName }) : t('toName', { name: x.otherName })}</div><div className="tiny muted"><When ts={x.startedAt || x.acceptedAt} time={false} />{x.returnedAt && <> → <When ts={x.returnedAt} time={false} /></>}{x.late && <> · <span style={{ color: 'var(--danger)' }}>{t('late')}</span></>}</div></div>
          <Status s={x.status} />
        </button>
      ))}
    </Screen>
  );
}
