import React, { useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { Wallet, Wrench, RefreshCw, Banknote, AlertTriangle, CheckCircle2, Scale } from 'lucide-react';
import { Screen, useApp, useT, useData, useAction, ItemThumb, Money, Status, Empty, Loading, ErrorBox, Btn, Alert, When, SimTag } from '../../ui.jsx';
import { PenaltyCalc } from '../borrow/Borrow.jsx';
import * as api from '../../services/api.js';
import { settleAgainstDeposit, DEFAULT_PENALTY_CONFIG, computePenalty } from '../../logic/rules.js';
import { money } from '../../i18n/index.js';

export function Escrow() {
  const t = useT();
  const nav = useNavigate();
  const q = useData(() => api.myDeposits());
  const held = (q.data || []).filter((d) => d.status === 'held').reduce((a, d) => a + d.amount, 0);
  return (
    <Screen back bell>
      <h1>{t('escrow')}</h1>
      <Alert kind="mustard">{t('escrowDisclaimer')}</Alert>
      <div className="card mt row between" style={{ background: 'var(--green)', color: '#fff' }}>
        <div><div className="small" style={{ opacity: 0.85 }}>{t('heldNow')}</div><div style={{ fontSize: 26, fontWeight: 700 }}><Money v={held} /></div></div>
        <Wallet size={36} />
      </div>
      <h2>{t('depositHistory')}</h2>
      {!q.data ? <Loading /> : q.data.length === 0 ? <Empty icon={Wallet} title={t('noDeposits')} /> : q.data.map((d) => (
        <div key={d.id} className="card">
          <div className="row"><ItemThumb item={d.item} /><div className="grow"><h3>{d.item.name}</h3><div className="small muted">{t('fromName', { name: d.lenderName })}</div></div><Status s={d.status} /></div>
          <div className="calc mt-s" style={{ boxShadow: 'none', padding: 0 }}>
            {d.history.map((h, i) => (
              <div key={i} className="ln small"><span>{t('ev_' + h.ev)} · <When ts={h.at} /></span><Money v={h.amount} /></div>
            ))}
          </div>
          {d.txId && <button className="btn small outline mt-s" onClick={() => nav('/tx/' + d.txId)}>{t('openBorrowing')}</button>}
        </div>
      ))}
    </Screen>
  );
}

export function Penalty() {
  const t = useT();
  const nav = useNavigate();
  const { id } = useParams();
  const { user, confirm } = useApp();
  const q = useData(() => api.getPenalty(id), [id]);
  const [choice, setChoice] = useState('');
  const [run, busy] = useAction();
  if (q.error) return <Screen back><ErrorBox error={q.error} /></Screen>;
  const p = q.data;
  if (!p) return <Screen back><Loading /></Screen>;
  const tx = p.tx;
  const isB = tx.borrower.id === user.id;
  const isL = tx.lender.id === user.id;
  const responder = p.selfReported ? tx.lender.id : tx.borrower.id;
  const reporterName = p.reporterId === tx.borrower.id ? tx.borrower.name : tx.lender.name;
  const depLeft = tx.deposit.amount - tx.deposit.deducted;
  const settle = settleAgainstDeposit(depLeft, p.amount);
  return (
    <Screen back={'/tx/' + tx.id} bell>
      <div className="row between"><h1>{t('damageCase')}</h1><Status s={p.status} /></div>
      <div className="card row"><ItemThumb item={tx.item} /><div className="grow"><h3>{tx.item.name}</h3><div className="small muted">{t('reportedBy', { name: reporterName })} · <When ts={p.createdAt} /></div></div></div>
      {p.selfReported && <div className="mt-s"><Alert kind="green">{t('selfReportedBadge')}</Alert></div>}
      <div className="card mt">
        <div className="row between"><strong>{t('sev_' + p.severity)}</strong></div>
        <p className="small">{p.description}</p>
        <div className="photo-grid">{p.photos.map((ph) => <div className="ph" key={ph.id}><img src={ph.data} alt={t('damagePhotos')} /></div>)}</div>
      </div>
      <div className="mt"><PenaltyCalc c={p.calc} /></div>

      {/* Step: other party confirms */}
      {p.status === 'pending' && user.id === responder && (
        <div className="card mt">
          <h3>{t('doYouAgree')}</h3>
          <p className="small muted">{t('doYouAgreeSub')}</p>
          <div className="btn-row">
            <Btn busy={busy} onClick={async () => { if (await confirm({ title: t('acceptDamageQ') })) run(() => api.respondDamage(p.id, true), 'saved'); }}>{t('agree')}</Btn>
            <Btn busy={busy} className="danger-outline" onClick={async () => { if (await confirm({ title: t('rejectDamageQ'), body: t('rejectDamageBody'), danger: true })) run(() => api.respondDamage(p.id, false), 'saved'); }}>{t('disagree')}</Btn>
          </div>
        </div>
      )}
      {p.status === 'pending' && user.id !== responder && <div className="mt"><Alert kind="blue">{t('waitingOtherParty')}</Alert></div>}
      {p.status === 'rejected' && (
        <div className="mt col">
          <Alert kind="red">{t('damageRejectedNote')}</Alert>
          {!tx.dispute || !['open', 'under_review'].includes(tx.dispute.status) ? <button className="btn" onClick={() => nav('/dispute/new/' + tx.id)}><Scale size={18} />{t('openDispute')}</button> : <button className="btn outline" onClick={() => nav('/dispute/' + tx.dispute.id)}>{t('viewDispute')}</button>}
        </div>
      )}

      {/* Step: borrower chooses a resolution */}
      {p.status === 'accepted' && isB && (
        <div className="mt">
          <h2>{t('chooseResolution')}</h2>
          {[['repair', Wrench, 'resRepair', 'resRepairD'], ['replace', RefreshCw, 'resReplace', 'resReplaceD'], ['pay', Banknote, 'resPay', 'resPayD']].map(([k, I, title, d]) => (
            <label key={k} className="card check" style={{ marginTop: 8, alignItems: 'flex-start' }}>
              <input type="radio" name="res" checked={choice === k} onChange={() => setChoice(k)} />
              <I size={20} color="var(--green)" />
              <div><strong>{t(title)}</strong><div className="small muted">{t(d, { amount: p.amount })}</div></div>
            </label>
          ))}
          {choice === 'pay' && (
            <div className="calc mt-s">
              <div className="row between"><strong>{t('settlement')}</strong><SimTag /></div>
              <div className="ln"><span>{t('depositAvailable')}</span><Money v={depLeft} /></div>
              <div className="ln"><span>{t('deductedFromDeposit')}</span><Money v={settle.deducted} /></div>
              <div className="ln"><span>{t('refundToYou')}</span><Money v={settle.refund} /></div>
              {settle.balanceDue > 0 && <div className="ln" style={{ color: 'var(--danger)' }}><span>{t('balanceDue')}</span><Money v={settle.balanceDue} /></div>}
            </div>
          )}
          <div className="mt"><Btn busy={busy} disabled={!choice} onClick={async () => { if (await confirm({ title: t('confirmResolutionQ'), body: t('res_' + choice + '_confirm', { amount: p.amount }) })) run(() => api.chooseResolution(p.id, choice), 'saved'); }}>{t('confirm')}</Btn></div>
        </div>
      )}
      {p.status === 'accepted' && isL && <div className="mt"><Alert kind="blue">{t('waitingBorrowerChoice')}</Alert></div>}
      {p.status === 'resolving' && (
        <div className="mt col">
          <Alert kind="blue">{t(p.resolution === 'repair' ? 'borrowerRepairing' : 'borrowerReplacing')}</Alert>
          {isL && <Btn busy={busy} onClick={async () => { if (await confirm({ title: t('confirmFixedQ') })) run(() => api.confirmFixed(p.id), 'saved'); }}><CheckCircle2 size={18} />{t(p.resolution === 'repair' ? 'confirmRepaired' : 'confirmReplaced')}</Btn>}
        </div>
      )}
      {p.status === 'resolved' && (
        <div className="mt"><Alert kind="green">{t('resolvedVia', { how: t('res_' + p.resolution) })}{p.settlement ? ' ' + t('settledNote', { deducted: money(p.settlement.deducted, 'en'), refund: money(p.settlement.refund, 'en') }) : ''}</Alert></div>
      )}
      {p.status === 'dismissed' && <div className="mt"><Alert kind="green">{t('penaltyDismissed')}</Alert></div>}
    </Screen>
  );
}

export function PenaltyRules() {
  const t = useT();
  const cfg = useData(() => api.penaltyConfig()).data || DEFAULT_PENALTY_CONFIG;
  const ex = computePenalty({ value: 5000, ageYears: 2, severity: 'moderate', selfReported: false }, cfg);
  const exH = computePenalty({ value: 5000, ageYears: 2, severity: 'moderate', selfReported: true }, cfg);
  return (
    <Screen back bell>
      <h1>{t('penaltyRules')}</h1>
      <p className="muted small">{t('penaltyRulesSub')}</p>
      <div className="calc">
        <div className="formula">{t('penaltyFormula')}</div>
        <div className="ln"><span>{t('sev_minor')}</span><span className="num">{cfg.severity.minor}%</span></div>
        <div className="ln"><span>{t('sev_moderate')}</span><span className="num">{cfg.severity.moderate}%</span></div>
        <div className="ln"><span>{t('sev_severe')}</span><span className="num">{cfg.severity.severe}%</span></div>
        <div className="ln"><span>{t('wearPerYear')}</span><span className="num">{cfg.wearPerYear}%</span></div>
        <div className="ln"><span>{t('minFactor')}</span><span className="num">{cfg.minFactor}%</span></div>
        <div className="ln"><span>{t('honestyDiscountLbl')}</span><span className="num">{cfg.honestyDiscount}%</span></div>
      </div>
      <h2>{t('example')}</h2>
      <p className="small">{t('exampleText')}</p>
      <PenaltyCalc c={ex} />
      <div className="mt"><PenaltyCalc c={exH} /></div>
      <p className="tiny muted mt">{t('rulesSetByAdmin')}</p>
    </Screen>
  );
}
