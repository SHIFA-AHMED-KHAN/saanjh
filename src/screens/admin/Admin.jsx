import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { Users, IdCard, Flag, AlertOctagon, Clock, Scale, Activity as ActivityIcon, Settings as SettingsIcon, ChevronRight, CheckCircle2, XCircle, Search as SearchIcon, ShieldAlert, Package } from 'lucide-react';
import { Screen, useApp, useT, useData, useAction, Avatar, ItemThumb, Money, Status, Empty, Loading, ErrorBox, Btn, Field, Alert, When, Tabs, Sheet } from '../../ui.jsx';
import { PenaltyCalc } from '../borrow/Borrow.jsx';
import * as api from '../../services/api.js';
import { levelFor } from '../../logic/rules.js';
import { now } from '../../db.js';
import { timeLeft } from '../../i18n/index.js';

function Stat({ n, label, to, alert }) {
  const nav = useNavigate();
  return (
    <button className="tile" style={{ border: 'none', textAlign: 'start', cursor: 'pointer', background: alert && n ? 'var(--danger-soft)' : 'var(--card)' }} onClick={() => nav(to)}>
      <div className="num" style={{ fontSize: 26, fontWeight: 700, color: alert && n ? 'var(--danger)' : 'var(--green)' }}>{n}</div>
      <div className="k">{label}</div>
    </button>
  );
}

export function Dashboard() {
  const t = useT();
  const nav = useNavigate();
  const s = useData(() => api.adminStats()).data;
  const links = [
    [Users, 'members', '/admin/members'], [Flag, 'reports', '/admin/reports'],
    [AlertOctagon, 'strikeManagement', '/admin/strikes'], [Clock, 'overdueBorrowing', '/admin/overdue'], [Scale, 'disputes', '/admin/disputes'],
    [ActivityIcon, 'activityMonitor', '/admin/activity'], [SettingsIcon, 'circleRules', '/admin/settings'],
  ];
  return (
    <Screen bell>
      <h1>{t('adminDashboard')}</h1>
      <p className="muted small">{s?.circle?.name}</p>
      {!s ? <Loading /> : (
        <div className="grid2">
          <Stat n={s.openDisputes} label={t('openDisputes')} to="/admin/disputes" alert />
          <Stat n={s.overdue} label={t('overdueItems')} to="/admin/overdue" alert />
          <Stat n={s.openReports} label={t('openReports')} to="/admin/reports" alert />
          <Stat n={s.activeLoans} label={t('activeLoans')} to="/admin/activity" />
          <Stat n={s.members} label={t('members')} to="/admin/members" />
          <Stat n={s.items} label={t('listedItems')} to="/admin/activity" />
          <Stat n={s.banned} label={t('bannedMembers')} to="/admin/members?f=banned" />
        </div>
      )}
      <div className="card mt" style={{ padding: '4px 14px' }}>
        {links.map(([I, k, to]) => (
          <button key={to} className="list-row" onClick={() => nav(to)}><I size={20} color="var(--green)" /><span className="grow">{t(k)}</span><ChevronRight size={18} className="flip-rtl" color="var(--muted)" /></button>
        ))}
      </div>
      <p className="tiny muted mt">{t('adminScope')}</p>
    </Screen>
  );
}

export function Members() {
  const t = useT();
  const nav = useNavigate();
  const q = useData(() => api.adminMembers());
  const [f, setF] = useState(new URLSearchParams(window.location.hash.split('?')[1] || '').get('f') || 'all');
  const [s, setS] = useState('');
  const list = (q.data || []).filter((m) => (f === 'all' || (f === 'banned' && m.banned) || (f === 'pending' && m.verification !== 'verified') || (f === 'strikes' && m.strikes > 0)))
    .filter((m) => !s || (m.name + m.email).toLowerCase().includes(s.toLowerCase()));
  return (
    <Screen back="/admin" bell>
      <h1>{t('members')}</h1>
      <div className="search"><SearchIcon size={18} color="var(--muted)" /><input value={s} onChange={(e) => setS(e.target.value)} placeholder={t('searchMembers')} aria-label={t('searchMembers')} /></div>
      <div className="chips mt-s">
        {['all', 'pending', 'strikes', 'banned'].map((k) => <button key={k} className={`chip ${f === k ? 'on' : ''}`} onClick={() => setF(k)}>{t('mf_' + k)}</button>)}
      </div>
      <div className="mt">
        {!q.data ? <Loading /> : list.length === 0 ? <Empty icon={Users} title={t('noMembers')} /> : list.map((m) => (
          <button key={m.id} className="card tap row" style={{ width: '100%', border: 'none', textAlign: 'start' }} onClick={() => nav('/admin/members/' + m.id)}>
            <Avatar name={m.name} color={m.color} />
            <div className="grow"><h3>{m.name} {m.role === 'admin' && <span className="badge blue">{t('circleAdmin')}</span>}</h3><div className="small muted ellipsis">{m.email}</div>
              <div className="row small" style={{ gap: 6 }}><span>{t('trustShort', { n: m.trust })}</span>{m.strikes > 0 && <span className="badge red">{t('nStrikes', { n: m.strikes })}</span>}</div></div>
            {m.banned ? <span className="badge red">{t('banned')}</span> : <Status s={m.verification} />}
          </button>
        ))}
      </div>
    </Screen>
  );
}

function StrikeForm({ userId, onDone, source }) {
  const t = useT();
  const { confirm } = useApp();
  const [reason, setReason] = useState('');
  const [run, busy] = useAction();
  return (
    <div>
      <Field label={t('strikeReason')} hint={t('strikeReasonHint')} id="sr"><textarea id="sr" className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      <Btn className="danger" busy={busy} disabled={reason.trim().length < 5} onClick={async () => {
        if (!(await confirm({ title: t('issueStrikeQ'), body: t('issueStrikeBody'), ok: t('issueStrike'), danger: true }))) return;
        const n = await run(() => api.issueStrike(userId, reason, source));
        setReason('');
        onDone?.(n);
      }}>{t('issueStrike')}</Btn>
    </div>
  );
}

export function Member() {
  const t = useT();
  const nav = useNavigate();
  const { id } = useParams();
  const { user, toast, confirm } = useApp();
  const q = useData(() => api.adminMember(id), [id]);
  const [sheet, setSheet] = useState(false);
  const [run, busy] = useAction();
  if (q.error) return <Screen back><ErrorBox error={q.error} /></Screen>;
  const m = q.data;
  if (!m) return <Screen back><Loading /></Screen>;
  const active = m.strikes.filter((s) => s.active).length;
  return (
    <Screen back="/admin/members" bell>
      <div className="card row">
        <Avatar name={m.name} color={m.color} size="lg" />
        <div className="grow"><h2 style={{ margin: 0 }}>{m.name}</h2><div className="small muted">{m.email}</div><div className="small muted">{m.room}</div></div>
      </div>
      <div className="grid2 mt">
        <div className="tile"><div className="k">{t('trust')}</div><div className="v">{m.trust.score}% · {t('lvl_' + levelFor(m.trust.score).level)}</div></div>
        <div className="tile"><div className="k">{t('verification')}</div><div className="v"><Status s={m.verification} /></div></div>
        <div className="tile"><div className="k">{t('strikes')}</div><div className="v" style={{ color: active ? 'var(--danger)' : undefined }}>{active}/3</div></div>
        <div className="tile"><div className="k">{t('loans')}</div><div className="v">{m.txCount}</div></div>
      </div>
      {m.banned && <div className="mt"><Alert kind="red">{t('memberBanned')}</Alert></div>}
      {m.verification === 'pending' && <button className="btn mt" onClick={() => nav('/admin/verifications')}>{t('reviewVerification')}</button>}
      <h2>{t('strikeHistory')}</h2>
      {m.strikes.length === 0 ? <p className="small muted">{t('noStrikes')}</p> : m.strikes.map((s) => (
        <div key={s.id} className="card">
          <div className="row between"><span className="small"><When ts={s.createdAt} /> · {s.adminName}</span>{s.active ? <span className="badge red">{t('active')}</span> : <span className="badge grey">{t('revoked')}</span>}</div>
          <p className="small">{s.reason}</p>
          {s.active && <Btn className="small outline" busy={busy} onClick={async () => { if (await confirm({ title: t('revokeQ'), body: t('revokeBody') })) run(() => api.revokeStrike(s.id), 'strikeRevoked'); }}>{t('revoke')}</Btn>}
        </div>
      ))}
      {m.reports.length > 0 && <><h2>{t('reportsAbout')}</h2>{m.reports.map((r) => <div key={r.id} className="card small"><strong>{t(r.reason)}</strong> · <Status s={r.status} /><p>{r.details}</p></div>)}</>}
      {m.id !== user.id && !m.banned && <button className="btn danger-outline mt" onClick={() => setSheet(true)}><AlertOctagon size={18} />{t('issueStrike')}</button>}
      <Sheet open={sheet} onClose={() => setSheet(false)} label={t('issueStrike')}>
        <h2 style={{ marginTop: 0 }}>{t('issueStrikeTo', { name: m.name })}</h2>
        <Alert kind="mustard">{t('strikeNext', { n: active + 1 })}</Alert>
        <div className="mt"><StrikeForm userId={m.id} onDone={(n) => { setSheet(false); toast(t(n >= 3 ? 'userBanned' : 'strikeIssued'), 'success'); }} /></div>
      </Sheet>
    </Screen>
  );
}

export function Verifications() {
  const t = useT();
  const q = useData(() => api.adminPendingVerifications());
  const [reject, setReject] = useState(null);
  const [reason, setReason] = useState('');
  const [run, busy] = useAction();
  return (
    <Screen back="/admin" bell>
      <h1>{t('verifications')}</h1>
      <p className="small muted">{t('verificationsSub')}</p>
      {!q.data ? <Loading /> : q.data.length === 0 ? <Empty icon={CheckCircle2} title={t('noPendingVerifications')} /> : q.data.map((u) => (
        <div key={u.id} className="card">
          <div className="row"><Avatar name={u.name} color={u.color} /><div className="grow"><h3>{u.name}</h3><div className="small muted">{u.email}</div><div className="tiny muted">{t('submitted')} <When ts={u.idSubmittedAt} /></div></div></div>
          <div className="small mt-s">✓ {t('emailVerified')} · {t('room')}: {u.room}</div>
          {u.dob && <div className="small">{t('dob')}: {u.dob}</div>}
          {u.idCardPhoto && <><div className="small mt-s">{t('idFront')}</div><img src={u.idCardPhoto} alt={t('idFront')} style={{ width: '100%', borderRadius: 12, marginTop: 6, border: '1px solid var(--line)' }} /></>}
          {u.idCardBack && <><div className="small mt-s">{t('idBack')}</div><img src={u.idCardBack} alt={t('idBack')} style={{ width: '100%', borderRadius: 12, marginTop: 6, border: '1px solid var(--line)' }} /></>}
          <div className="btn-row mt">
            <Btn busy={busy} onClick={() => run(() => api.approveVerification(u.id), 'approved')}><CheckCircle2 size={18} />{t('approve')}</Btn>
            <Btn className="danger-outline" busy={busy} onClick={() => { setReject(u); setReason(''); }}><XCircle size={18} />{t('reject')}</Btn>
          </div>
        </div>
      ))}
      <Sheet open={!!reject} onClose={() => setReject(null)} label={t('reject')}>
        <h2 style={{ marginTop: 0 }}>{t('rejectName', { name: reject?.name })}</h2>
        <Field label={t('rejectReason')} hint={t('rejectReasonHint')} id="rr"><textarea id="rr" className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <Btn className="danger" busy={busy} disabled={reason.trim().length < 5} onClick={async () => { await run(() => api.rejectVerification(reject.id, reason), 'rejected'); setReject(null); }}>{t('reject')}</Btn>
      </Sheet>
    </Screen>
  );
}

export function Reports() {
  const t = useT();
  const nav = useNavigate();
  const q = useData(() => api.adminReports());
  const [tab, setTab] = useState('open');
  const [act, setAct] = useState(null);
  const [note, setNote] = useState('');
  const [run, busy] = useAction();
  const list = (q.data || []).filter((r) => (tab === 'open' ? r.status === 'open' : r.status !== 'open'));
  return (
    <Screen back="/admin" bell>
      <h1>{t('reports')}</h1>
      <Tabs tabs={[['open', t('st_open')], ['done', t('handled')]]} value={tab} onChange={setTab} />
      {!q.data ? <Loading /> : list.length === 0 ? <Empty icon={Flag} title={t('noReports')} /> : list.map((r) => (
        <div key={r.id} className="card">
          <div className="row between"><strong>{t(r.reason)}</strong><Status s={r.status} /></div>
          <div className="small muted">{t('reportLine', { a: r.reporterName, b: r.reportedName })} · <When ts={r.createdAt} /></div>
          <p className="small">{r.details}</p>
          {r.adminNote && <p className="small"><strong>{t('adminNote')}:</strong> {r.adminNote}</p>}
          {r.status === 'open' && (
            <div className="btn-row">
              <button className="btn small" onClick={() => { setAct(r); setNote(''); }}>{t('review')}</button>
              <button className="btn small outline" onClick={() => nav('/admin/members/' + r.reportedId)}>{t('viewMember')}</button>
            </div>
          )}
        </div>
      ))}
      <Sheet open={!!act} onClose={() => setAct(null)} label={t('review')}>
        <h2 style={{ marginTop: 0 }}>{t('reviewReport')}</h2>
        <p className="small">{act?.details}</p>
        <Field label={t('adminNote')} id="an"><textarea id="an" className="input" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <div className="col">
          <Btn busy={busy} onClick={async () => { await run(() => api.resolveReport(act.id, 'actioned', note), 'saved'); const id = act.reportedId; setAct(null); nav('/admin/members/' + id); }}>{t('actionAndStrike')}</Btn>
          <Btn className="outline" busy={busy} onClick={async () => { await run(() => api.resolveReport(act.id, 'dismissed', note), 'saved'); setAct(null); }}>{t('dismiss')}</Btn>
        </div>
      </Sheet>
    </Screen>
  );
}

export function Strikes() {
  const t = useT();
  const nav = useNavigate();
  const q = useData(() => api.adminStrikes());
  return (
    <Screen back="/admin" bell>
      <h1>{t('strikeManagement')}</h1>
      <Alert kind="blue">{t('strikePolicy')}</Alert>
      <div className="mt">
        {!q.data ? <Loading /> : q.data.length === 0 ? <Empty icon={AlertOctagon} title={t('noStrikes')} /> : q.data.map((s) => (
          <button key={s.id} className="card tap" style={{ width: '100%', border: 'none', textAlign: 'start' }} onClick={() => nav('/admin/members/' + s.userId)}>
            <div className="row between"><strong>{s.userName}</strong>{s.active ? <span className="badge red">{t('active')}</span> : <span className="badge grey">{t('revoked')}</span>}</div>
            <p className="small" style={{ margin: '6px 0' }}>{s.reason}</p>
            <div className="tiny muted">{t('issuedBy', { name: s.adminName })} · <When ts={s.createdAt} /></div>
          </button>
        ))}
      </div>
    </Screen>
  );
}

export function Overdue() {
  const t = useT();
  const nav = useNavigate();
  const q = useData(() => api.adminOverdue());
  const T = now();
  return (
    <Screen back="/admin" bell>
      <h1>{t('overdueBorrowing')}</h1>
      <p className="small muted">{t('overdueSub')}</p>
      {!q.data ? <Loading /> : q.data.length === 0 ? <Empty icon={CheckCircle2} title={t('noOverdue')} /> : q.data.map((x) => (
        <div key={x.id} className="card">
          <div className="row"><ItemThumb item={x.item} /><div className="grow"><h3>{x.item.name}</h3><div className="small muted">{t('borrowerLender', { b: x.borrowerName, l: x.lenderName })}</div></div>{x.escalated ? <span className="badge red">{t('escalated')}</span> : <span className="badge soft">{t('st_overdue')}</span>}</div>
          <div className="small mt-s" style={{ color: 'var(--danger)' }}>{timeLeft(x.dueAt - T, t)} · {t('dueOn')} <When ts={x.dueAt} /></div>
          <div className="tiny muted">{t('remindersSent')}: {(x.stagesSent || []).map((s) => t('stage_' + s)).join(' → ') || '—'}</div>
          <div className="btn-row mt-s">
            <button className="btn small outline" onClick={() => nav('/tx/' + x.id)}>{t('viewLoan')}</button>
            <button className="btn small danger-outline" onClick={() => nav('/admin/members/' + x.borrowerId)}>{t('issueStrike')}</button>
          </div>
        </div>
      ))}
    </Screen>
  );
}

export function Disputes() {
  const t = useT();
  const nav = useNavigate();
  const q = useData(() => api.adminDisputes());
  const [tab, setTab] = useState('open');
  const list = (q.data || []).filter((d) => (tab === 'open' ? ['open', 'under_review'].includes(d.status) : !['open', 'under_review'].includes(d.status)));
  return (
    <Screen back="/admin" bell>
      <h1>{t('disputes')}</h1>
      <Tabs tabs={[['open', t('active')], ['done', t('closedTab')]]} value={tab} onChange={setTab} />
      {!q.data ? <Loading /> : list.length === 0 ? <Empty icon={Scale} title={t('noDisputes')} /> : list.map((d) => (
        <button key={d.id} className="card tap" style={{ width: '100%', border: 'none', textAlign: 'start' }} onClick={() => nav('/admin/disputes/' + d.id)}>
          <div className="row between"><strong>{d.item.name}</strong><Status s={d.status} /></div>
          <div className="small muted">{t('disputeLine', { a: d.raisedByName, b: d.againstName })} · <When ts={d.createdAt} /></div>
          <p className="small ellipsis" style={{ margin: '6px 0 0' }}>{d.description}</p>
        </button>
      ))}
    </Screen>
  );
}

function PhotoRow({ title, photos, names }) {
  const t = useT();
  return (
    <div className="mt-s">
      <div className="small" style={{ fontWeight: 600 }}>{title} ({photos.length})</div>
      {photos.length ? <div className="photo-grid mt-s">{photos.map((p) => <div className="ph" key={p.id} title={names[p.userId]}><img src={p.data} alt={title} /></div>)}</div> : <div className="tiny muted">{t('none')}</div>}
    </div>
  );
}

export function DisputeReview() {
  const t = useT();
  const nav = useNavigate();
  const { id } = useParams();
  const { confirm, toast } = useApp();
  const q = useData(() => api.disputeEvidence(id), [id]);
  const [f, setF] = useState({ outcome: '', decision: '', reasoning: '' });
  const [strike, setStrike] = useState(false);
  const [run, busy] = useAction();
  if (q.error) return <Screen back><ErrorBox error={q.error} /></Screen>;
  const d = q.data;
  if (!d) return <Screen back><Loading /></Screen>;
  const x = d.tx;
  const names = { [x.borrower.id]: x.borrower.name, [x.lender.id]: x.lender.name };
  const open = ['open', 'under_review'].includes(d.status);
  const ph = (phase) => x.photos.filter((p) => p.phase === phase);
  return (
    <Screen back="/admin/disputes" bell>
      <div className="row between"><h1>{t('disputeReview')}</h1><Status s={d.status} /></div>
      <div className="card">
        <div className="row"><ItemThumb item={x.item} /><div className="grow"><h3>{x.item.name}</h3><div className="small muted">{t('borrowerLender', { b: x.borrower.name, l: x.lender.name })}</div></div></div>
        <div className="divider" />
        <div className="small muted">{t('raisedBy', { name: d.raisedByName })} · <When ts={d.createdAt} /></div>
        <p>{d.description}</p>
      </div>

      <h2>{t('evidence')}</h2>
      <div className="card">
        <PhotoRow title={t('beforePhotos')} photos={ph('handover')} names={names} />
        <PhotoRow title={t('afterPhotos')} photos={ph('return')} names={names} />
        <PhotoRow title={t('damagePhotos')} photos={ph('damage')} names={names} />
        <div className="small mt-s">{t('handoverConfirmedBy')}: {x.handovers.map((h) => names[h.userId]).join(', ') || '—'}</div>
        <div className="small">{t('returnConfirmedBy')}: {x.returns.map((h) => names[h.userId]).join(', ') || '—'}</div>
        <div className="small">{t('dueDate')}: <When ts={x.dueAt} /> · {t('returnedOn')}: <When ts={x.returnedAt} /></div>
      </div>
      {x.penalties.map((p) => (
        <div key={p.id} className="card mt">
          <div className="row between"><strong>{t('damageReport')} · {t('sev_' + p.severity)}</strong><Status s={p.status} /></div>
          <p className="small">{p.description}</p>
          <div className="tiny muted">{t('reportedBy', { name: names[p.reporterId] })}{p.selfReported ? ' · ' + t('selfReported') : ''}</div>
          <div className="mt-s"><PenaltyCalc c={p.calc} /></div>
        </div>
      ))}
      <h2>{t('chatHistory')} ({d.chat.filter((m) => m.senderId).length})</h2>
      <div className="card" style={{ maxHeight: 280, overflowY: 'auto' }}>
        {d.chat.map((m) => (
          <div key={m.id} className="small" style={{ padding: '4px 0', borderBottom: '1px solid var(--line)' }}>
            <span className="tiny muted"><When ts={m.createdAt} /></span> — {m.senderId ? <><strong>{names[m.senderId]}:</strong> {m.text}</> : <em>{t('sys_' + m.system)}</em>}
          </div>
        ))}
      </div>
      {d.reports.length > 0 && <><h2>{t('relatedReports')}</h2>{d.reports.map((r) => <div key={r.id} className="card small"><strong>{t(r.reason)}</strong> — {r.details}</div>)}</>}

      {d.decision && (
        <div className="card mt" style={{ borderInlineStart: '4px solid var(--green)' }}>
          <h3>{t('adminDecision')}</h3><p><strong>{d.decision}</strong></p><p className="small"><strong>{t('reasoning')}:</strong> {d.reasoning}</p>
          <div className="tiny muted">{d.decidedByName} · <When ts={d.decidedAt} /></div>
        </div>
      )}

      {open && (
        <>
          {d.status === 'open' && <Btn className="outline mt" busy={busy} onClick={() => run(() => api.setDisputeStatus(d.id, 'under_review'), 'saved')}>{t('markUnderReview')}</Btn>}
          <h2>{t('recordDecision')}</h2>
          {['uphold', 'dismiss', 'none', 'reject'].map((o) => (
            <label key={o} className="card check" style={{ marginTop: 8 }}><input type="radio" name="oc" checked={f.outcome === o} onChange={() => setF({ ...f, outcome: o })} /><div><strong>{t('oc_' + o)}</strong><div className="small muted">{t('oc_' + o + '_d')}</div></div></label>
          ))}
          <Field label={t('decision')} id="dc"><input id="dc" className="input mt" value={f.decision} onChange={(e) => setF({ ...f, decision: e.target.value })} placeholder={t('decisionPh')} /></Field>
          <Field label={t('reasoning')} hint={t('reasoningHint')} id="rs"><textarea id="rs" className="input" value={f.reasoning} onChange={(e) => setF({ ...f, reasoning: e.target.value })} /></Field>
          <Btn busy={busy} disabled={!f.outcome || f.decision.trim().length < 5 || f.reasoning.trim().length < 10} onClick={async () => {
            if (await confirm({ title: t('finalDecisionQ'), body: t('finalDecisionBody') })) await run(() => api.decideDispute(d.id, f), 'decisionSaved');
          }}>{t('saveDecision')}</Btn>
        </>
      )}
      <div className="btn-row mt">
        <button className="btn outline small" onClick={() => nav('/admin/members/' + x.borrower.id)}>{x.borrower.name}</button>
        <button className="btn outline small" onClick={() => nav('/admin/members/' + x.lender.id)}>{x.lender.name}</button>
      </div>
    </Screen>
  );
}

export function Activity() {
  const t = useT();
  const nav = useNavigate();
  const q = useData(() => api.adminActivity());
  const [tab, setTab] = useState('live');
  const T = now();
  const tx = q.data?.tx || [];
  const list = tab === 'live' ? tx.filter((x) => ['handover', 'active', 'returning', 'returned', 'damage', 'disputed'].includes(x.status)) : tab === 'closed' ? tx.filter((x) => x.status === 'closed') : [];
  return (
    <Screen back="/admin" bell>
      <h1>{t('activityMonitor')}</h1>
      <Tabs tabs={[['live', t('inProgress')], ['pending', t('requests')], ['closed', t('closedTab')]]} value={tab} onChange={setTab} />
      {!q.data ? <Loading /> : tab === 'pending' ? (
        q.data.pending.length === 0 ? <Empty title={t('noRequests')} /> : q.data.pending.map((r) => (
          <div key={r.id} className="card row"><ItemThumb item={r.item} /><div className="grow"><h3>{r.item.name}</h3><div className="small muted">{t('borrowerLender', { b: r.borrowerName, l: r.lenderName })}</div><div className="tiny muted"><When ts={r.createdAt} /></div></div><Status s="pending" /></div>
        ))
      ) : list.length === 0 ? <Empty icon={Package} title={t('nothingHere')} /> : list.map((x) => (
        <button key={x.id} className="card tap row" style={{ width: '100%', border: 'none', textAlign: 'start' }} onClick={() => nav('/tx/' + x.id)}>
          <ItemThumb item={x.item} />
          <div className="grow"><h3>{x.item.name}</h3><div className="small muted">{t('borrowerLender', { b: x.borrowerName, l: x.lenderName })}</div>{x.dueAt && <div className="tiny muted">{t('dueOn')} <When ts={x.dueAt} /></div>}</div>
          <Status s={x.status} overdue={x.dueAt && T > x.dueAt && ['active', 'returning'].includes(x.status)} />
        </button>
      ))}
    </Screen>
  );
}

export function AdminSettings() {
  const t = useT();
  const nav = useNavigate();
  const q = useData(() => api.adminSettings());
  const [f, setF] = useState(null);
  const [run, busy] = useAction();
  useEffect(() => { if (q.data && !f) setF(JSON.parse(JSON.stringify(q.data))); }, [q.data]);
  if (!f) return <Screen back><Loading /></Screen>;
  const num = (path, v) => {
    const n = JSON.parse(JSON.stringify(f));
    if (path.length === 2) n.penalty[path[1]] = v; else n.penalty.severity[path[2]] = v;
    setF(n);
  };
  const P = ({ label, path, val }) => (
    <div className="row between" style={{ padding: '6px 0' }}><span className="small">{label}</span><input className="input" style={{ width: 90 }} type="number" min="0" max="100" value={val} onChange={(e) => num(path, e.target.value)} aria-label={label} /></div>
  );
  return (
    <Screen back="/admin" nav={false}>
      <h1>{t('circleRules')}</h1>
      <h2>{t('penaltyRules')}</h2>
      <div className="card">
        {P({ label: t('sev_minor') + ' %', path: ['penalty', 'severity', 'minor'], val: f.penalty.severity.minor })}
        {P({ label: t('sev_moderate') + ' %', path: ['penalty', 'severity', 'moderate'], val: f.penalty.severity.moderate })}
        {P({ label: t('sev_severe') + ' %', path: ['penalty', 'severity', 'severe'], val: f.penalty.severity.severe })}
        {P({ label: t('wearPerYear') + ' %', path: ['penalty', 'wearPerYear'], val: f.penalty.wearPerYear })}
        {P({ label: t('minFactor') + ' %', path: ['penalty', 'minFactor'], val: f.penalty.minFactor })}
        {P({ label: t('honestyDiscountLbl') + ' %', path: ['penalty', 'honestyDiscount'], val: f.penalty.honestyDiscount })}
      </div>
      <h2>{t('reminderStages')}</h2>
      <div className="card">
        <p className="small muted" style={{ marginTop: 0 }}>{t('reminderStagesSub')}</p>
        {f.reminders.map((r, i) => (
          <div key={r.key} className="row between" style={{ padding: '6px 0' }}>
            <span className="small">{i + 1}. {t('stage_' + r.key)}</span>
            <input className="input" style={{ width: 90 }} type="number" value={r.hours} aria-label={t('stage_' + r.key)} onChange={(e) => { const n = JSON.parse(JSON.stringify(f)); n.reminders[i].hours = e.target.value; setF(n); }} />
          </div>
        ))}
      </div>
      <div className="mt"><Btn busy={busy} onClick={() => run(() => api.saveAdminSettings(f), 'saved')}>{t('saveChanges')}</Btn></div>
      <button className="btn outline mt" onClick={() => nav('/demo')}>{t('demoClock')}</button>
    </Screen>
  );
}
