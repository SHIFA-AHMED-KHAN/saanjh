import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Send, MessageCircle, Bell, Lock, CheckCheck } from 'lucide-react';
import { Screen, useApp, useT, useData, useAction, Avatar, ItemThumb, Empty, Loading, ErrorBox, When } from '../../ui.jsx';
import * as api from '../../services/api.js';
import { now } from '../../db.js';
import { ago } from '../../i18n/index.js';

export function Chats() {
  const t = useT();
  const nav = useNavigate();
  const q = useData(() => api.myChats());
  return (
    <Screen back bell>
      <h1>{t('chats')}</h1>
      <p className="small muted">{t('chatsSub')}</p>
      {!q.data ? <Loading /> : q.data.length === 0 ? <Empty icon={MessageCircle} title={t('noChats')} text={t('noChatsSub')} /> : q.data.map((c) => (
        <button key={c.id} className="card tap row" style={{ width: '100%', border: 'none', textAlign: 'start' }} onClick={() => nav('/chat/' + c.id)}>
          <Avatar name={c.otherName} color={c.otherColor} />
          <div className="grow">
            <div className="row between"><h3 className="ellipsis">{c.otherName}</h3>{c.last && <span className="tiny muted">{ago(c.last.createdAt, now(), t)}</span>}</div>
            <div className="small muted ellipsis">{c.item.name} · {c.last ? (c.last.text || t('sys_' + c.last.system)) : ''}</div>
          </div>
        </button>
      ))}
    </Screen>
  );
}

export function Chat() {
  const t = useT();
  const nav = useNavigate();
  const { txId } = useParams();
  const { user } = useApp();
  const q = useData(() => api.chatFor(txId), [txId]);
  const [text, setText] = useState('');
  const [run, busy] = useAction();
  const end = useRef();
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [q.data?.msgs?.length]);
  if (q.error) return <Screen back><ErrorBox error={q.error} /></Screen>;
  if (!q.data) return <Screen back><Loading /></Screen>;
  const { tx, msgs } = q.data;
  const other = tx.myRole === 'borrower' ? tx.lender : tx.borrower;
  const canWrite = tx.myRole !== 'admin';
  const send = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    await run(() => api.sendMessage(tx.id, text));
    setText('');
  };
  return (
    <>
      <header className="topbar">
        <div className="slot"><button className="icon-btn" aria-label={t('back')} onClick={() => nav(-1)}>←</button></div>
        <button className="row grow" style={{ background: 'none', border: 'none', cursor: 'pointer' }} onClick={() => nav('/tx/' + tx.id)}>
          <Avatar name={other.name} color={other.color} size="sm" />
          <div style={{ textAlign: 'start' }}><strong>{tx.myRole === 'admin' ? `${tx.borrower.name} ↔ ${tx.lender.name}` : other.name}</strong><div className="tiny muted">{tx.item.name}</div></div>
        </button>
        <div className="slot"><ItemThumb item={tx.item} /></div>
      </header>
      <main className="screen no-nav" style={{ paddingBottom: 100 }}>
        <p className="tiny muted center"><Lock size={11} /> {t('chatEvidence')}</p>
        <div className="chat" role="log" aria-live="polite">
          {msgs.map((m) => m.senderId === 0 ? (
            <div key={m.id} className="msg sys">{t('sys_' + m.system)} · <When ts={m.createdAt} /></div>
          ) : (
            <div key={m.id} className={`msg ${m.senderId === user.id ? 'me' : ''}`}>
              {tx.myRole === 'admin' && <div className="tiny" style={{ fontWeight: 600 }}>{m.senderId === tx.borrower.id ? tx.borrower.name : tx.lender.name}</div>}
              <div>{m.text}</div>
              <div className="ts"><When ts={m.createdAt} /></div>
            </div>
          ))}
          <div ref={end} />
        </div>
      </main>
      {canWrite && (
        <form className="composer" onSubmit={send}>
          <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('typeMessage')} aria-label={t('typeMessage')} maxLength={1000} />
          <button className="btn" style={{ width: 52, padding: 0 }} disabled={busy || !text.trim()} aria-label={t('send')}><Send size={18} className="flip-rtl" /></button>
        </form>
      )}
    </>
  );
}

export function Notifications() {
  const t = useT();
  const nav = useNavigate();
  const q = useData(() => api.myNotifications());
  const [run] = useAction();
  const list = q.data || [];
  return (
    <Screen back logo={false} title={t('notifications')} nav={false}>
      <div className="row between">
        <h1>{t('notifications')}</h1>
        {list.some((n) => !n.read) && <button className="btn ghost" onClick={() => run(() => api.markAllRead())}><CheckCheck size={16} />{t('markAllRead')}</button>}
      </div>
      {!q.data ? <Loading /> : list.length === 0 ? <Empty icon={Bell} title={t('noNotifications')} /> : list.map((n) => (
        <button key={n.id} className="card tap" style={{ width: '100%', border: 'none', textAlign: 'start', background: n.read ? 'var(--card)' : 'var(--green-soft)' }}
          onClick={async () => { await api.markRead(n.id); if (n.link) nav(n.link); }}>
          <div className="row between"><strong>{t('n_' + n.type, n.params)}</strong>{!n.read && <span className="badge green">{t('new')}</span>}</div>
          <div className="small">{t('n_' + n.type + '_b', { ...n.params, outcome: n.params?.outcome ? t('st_' + n.params.outcome) : '', status: n.params?.status ? t('st_' + n.params.status) : '' })}</div>
          <div className="tiny muted">{ago(n.createdAt, now(), t)}</div>
        </button>
      ))}
    </Screen>
  );
}
