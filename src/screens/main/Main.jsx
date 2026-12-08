import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams, Link } from 'react-router-dom';
import { Search as SearchIcon, Plus, Sparkles, Package, ChevronRight, Inbox, Clock, Pencil, Trash2, MessageSquareReply, ClipboardList, Users, BadgeCheck, ShieldCheck } from 'lucide-react';
import {
  Screen, useApp, useT, useData, useAction, Avatar, ItemThumb, CatIcon, Money, Status, Empty, Loading, ErrorBox, Btn, Field,
  PhotoPicker, Alert, Toggle, When, SimTag,
} from '../../ui.jsx';
import * as api from '../../services/api.js';
import { searchItems, CATEGORY_KEYS } from '../../logic/search.js';
import { levelFor, karmaOf, karmaCostOf } from '../../logic/rules.js';
import { getTrust } from '../../services/core.js';
import { recognizeItem, getGeminiKey } from '../../services/gemini.js';
import { now } from '../../db.js';
import { ago } from '../../i18n/index.js';

export function ItemRow({ it, onClick, right }) {
  const t = useT();
  return (
    <button className="card tap row" style={{ width: '100%', border: 'none', textAlign: 'start' }} onClick={onClick}>
      <ItemThumb item={it} />
      <div className="grow">
        <h3 className="ellipsis">{it.name}</h3>
        <div className="small muted ellipsis">{it.ownerName ? t('lentBy', { name: it.ownerName }) : t('cat_' + it.category)}</div>
        <div className="small"><Money v={it.value} /> · <strong style={{ color: '#8a5a00' }}>{t('karmaN', { n: karmaCostOf(it) })}</strong></div>
      </div>
      {right ?? <Status s={it.status} />}
    </button>
  );
}

export function Home() {
  const t = useT();
  const nav = useNavigate();
  const { user, lang } = useApp();
  const trust = useData(() => getTrust(user.id), [user.id]).data;
  const items = useData(() => api.circleItems()).data;
  const board = useData(() => api.boardRequests()).data;
  const incoming = useData(() => api.incomingRequests()).data || [];
  const txs = useData(() => api.myTransactions()).data || [];
  const circle = useData(() => api.listCircles()).data?.find((c) => c.id === user.circleId);
  const pendingIn = incoming.filter((r) => r.status === 'pending').length;
  const live = txs.filter((x) => ['handover', 'active', 'returning'].includes(x.status));
  const T = now();
  return (
    <Screen bell>
      <div className="row between mt-s">
        <Link to="/profile" className="row" style={{ textDecoration: 'none', color: 'inherit' }}>
          <Avatar name={user.name} color={user.color} />
          <div><h3>{user.name}</h3><div className="small muted">{circle?.name}</div></div>
        </Link>
        <div className="col" style={{ gap: 6, alignItems: 'flex-end' }}>
          <span className="badge mustard" style={{ padding: '7px 12px' }}>★ {t('karmaPill', { n: karmaOf(user) })}</span>
          <Link to="/profile/trust" className="badge green" style={{ padding: '5px 10px', textDecoration: 'none' }}><ShieldCheck size={14} /> {t('trustShort', { n: trust?.score ?? '…' })}</Link>
        </div>
      </div>

      <form className="search mt" onSubmit={(e) => { e.preventDefault(); nav('/search?q=' + encodeURIComponent(e.target.q.value)); }}>
        <input name="q" placeholder={t('searchPh')} aria-label={t('search')} />
        <button className="icon-btn" aria-label={t('search')}><SearchIcon size={20} /></button>
      </form>

      <div className="cat-grid mt">
        {['electronics', 'kitchen', 'tools'].map((c) => (
          <button key={c} className="cat" onClick={() => nav('/search?cat=' + c)}><span className="ic"><CatIcon cat={c} /></span>{t('cat_' + c)}</button>
        ))}
        <button className="cat" onClick={() => nav('/categories')}><span className="ic"><CatIcon cat="others" /></span>{t('more')}</button>
      </div>

      {pendingIn > 0 && (
        <button className="card tap row mt" style={{ width: '100%', border: 'none', background: 'var(--mustard-soft)' }} onClick={() => nav('/incoming')}>
          <Inbox size={22} color="#8a5a00" /><div className="grow" style={{ textAlign: 'start' }}><strong>{t('incomingBanner', { n: pendingIn })}</strong></div><ChevronRight className="flip-rtl" size={18} />
        </button>
      )}
      {live.map((x) => (
        <button key={x.id} className="card tap row mt-s" style={{ width: '100%', border: 'none' }} onClick={() => nav('/tx/' + x.id)}>
          <ItemThumb item={x.item} />
          <div className="grow" style={{ textAlign: 'start' }}>
            <strong>{x.item.name}</strong>
            <div className="small muted">{x.myRole === 'borrower' ? t('youBorrowFrom', { name: x.otherName }) : t('youLendTo', { name: x.otherName })}</div>
            {x.dueAt && <div className="small" style={{ color: T > x.dueAt ? 'var(--danger)' : 'var(--green)' }}><Clock size={12} /> {t('dueOn')} <When ts={x.dueAt} /></div>}
          </div>
          <Status s={x.status} overdue={x.overdue && x.status === 'active'} />
        </button>
      ))}

      <div className="row between"><h2>{t('requestsNear')}</h2><Link to="/board" className="small">{t('seeAll')}</Link></div>
      {!board ? <Loading rows={2} /> : board.filter((r) => r.status === 'open' && r.userId !== user.id).slice(0, 3).map((r) => (
        <button key={r.id} className="card tap row" style={{ width: '100%', border: 'none' }} onClick={() => nav('/board/' + r.id)}>
          <div className="grow" style={{ textAlign: 'start' }}><h3>{r.itemName}</h3><div className="small muted">{r.userName} · {ago(r.createdAt, now(), t)}</div></div>
          <span className="badge mustard">{r.iResponded ? t('offered') : t('iHaveThis')}</span>
        </button>
      ))}
      {board && !board.some((r) => r.status === 'open' && r.userId !== user.id) && <p className="muted small">{t('noRequests')}</p>}

      <div className="row between"><h2>{t('availableNow')}</h2><Link to="/search" className="small">{t('seeAll')}</Link></div>
      {!items ? <Loading /> : items.filter((i) => i.status === 'available' && i.ownerId !== user.id).slice(0, 6).map((it) => <ItemRow key={it.id} it={it} onClick={() => nav('/item/' + it.id)} />)}
      <div className="row mt" style={{ gap: 10 }}>
        <button className="btn outline" onClick={() => nav('/add-item')}><Plus size={18} />{t('listItem')}</button>
      </div>
      <button className="btn fab" onClick={() => nav('/board/new')}><Plus size={18} />{t('request')}</button>
    </Screen>
  );
}

export function Search() {
  const t = useT();
  const nav = useNavigate();
  const { user } = useApp();
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState(sp.get('q') || '');
  const cat = sp.get('cat') || '';
  const avail = sp.get('avail') || 'all';
  const all = useData(() => api.circleItems()).data;
  const results = useMemo(() => {
    if (!all) return null;
    let list = all.filter((i) => i.ownerId !== user.id);
    if (cat) list = list.filter((i) => i.category === cat);
    if (avail !== 'all') list = list.filter((i) => i.status === avail);
    return searchItems(list, q, (c) => [t('cat_' + c)]);
  }, [all, q, cat, avail, t, user.id]);
  const setParam = (k, v) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n, { replace: true }); };
  useEffect(() => { const id = setTimeout(() => { if ((sp.get('q') || '') !== q) setParam('q', q); }, 250); return () => clearTimeout(id); }, [q]);
  // keep the box in sync when the URL changes from outside (e.g. tapping a link)
  useEffect(() => { setQ(sp.get('q') || ''); }, [sp.get('q')]);
  return (
    <Screen back bell>
      <h1>{cat ? t('cat_' + cat) : t('search')}</h1>
      <div className="search mt-s">
        <SearchIcon size={18} color="var(--muted)" />
        <input autoFocus={!cat} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchPh')} aria-label={t('search')} />
        {q && <button className="icon-btn" aria-label={t('clear')} onClick={() => setQ('')}>×</button>}
      </div>
      <p className="tiny muted mt-s">{t('searchTip')}</p>
      <div className="chips mt-s" role="group" aria-label={t('availability')}>
        {[['all', t('all')], ['available', t('st_available')], ['borrowed', t('st_borrowed')]].map(([k, l]) => (
          <button key={k} className={`chip ${avail === k ? 'on' : ''}`} onClick={() => setParam('avail', k === 'all' ? '' : k)}>{l}</button>
        ))}
      </div>
      <div className="chips mt-s" role="group" aria-label={t('categories')}>
        <button className={`chip ${!cat ? 'on' : ''}`} onClick={() => setParam('cat', '')}>{t('allCategories')}</button>
        {CATEGORY_KEYS.map((c) => <button key={c} className={`chip ${cat === c ? 'on' : ''}`} onClick={() => setParam('cat', c)}><CatIcon cat={c} size={14} />{t('cat_' + c)}</button>)}
      </div>
      <div className="mt">
        {!results ? <Loading /> : results.length === 0 ? (
          <Empty icon={SearchIcon} title={t('noResults')} text={t('noResultsSub')} action={<button className="btn small mt" onClick={() => nav('/board/new?item=' + encodeURIComponent(q))}>{t('postRequestInstead')}</button>} />
        ) : (
          <>
            <p className="small muted" aria-live="polite">{t('nResults', { n: results.length })}</p>
            {results.map((it) => <ItemRow key={it.id} it={it} onClick={() => nav('/item/' + it.id)} />)}
          </>
        )}
      </div>
    </Screen>
  );
}

export function Categories() {
  const t = useT();
  const nav = useNavigate();
  const items = useData(() => api.circleItems()).data || [];
  return (
    <Screen back bell>
      <h1>{t('categories')}</h1>
      <div className="grid2 mt">
        {CATEGORY_KEYS.map((c) => {
          const n = items.filter((i) => i.category === c).length;
          return (
            <button key={c} className="card tap" style={{ border: 'none', textAlign: 'start' }} onClick={() => nav('/search?cat=' + c)}>
              <span className="thumb" style={{ width: 44, height: 44 }}><CatIcon cat={c} /></span>
              <h3 className="mt-s">{t('cat_' + c)}</h3>
              <div className="small muted">{t('nItems', { n })}</div>
            </button>
          );
        })}
      </div>
    </Screen>
  );
}

export function ItemDetails() {
  const t = useT();
  const nav = useNavigate();
  const { id } = useParams();
  const { user, confirm } = useApp();
  const q = useData(() => api.getItem(id), [id]);
  const [run, busy] = useAction();
  if (q.error) return <Screen back><ErrorBox error={q.error} /></Screen>;
  const it = q.data;
  if (!it) return <Screen back><Loading /></Screen>;
  const mine = it.ownerId === user.id;
  const lvl = levelFor(it.ownerTrust);
  return (
    <Screen back bell>
      <div className="card">
        <ItemThumb item={it} big />
        <div className="row between mt">
          <h1 style={{ margin: 0 }}>{it.name}</h1>
          <Status s={it.status} />
        </div>
        <p className="muted">{it.description}</p>
        <Link to={'/user/' + it.ownerId} className="row" style={{ textDecoration: 'none', color: 'inherit' }}>
          <Avatar name={it.ownerName} color={it.ownerColor} size="sm" />
          <span className="small">{t('lentBy', { name: mine ? t('you') : it.ownerName })} · <span className="badge green">{t('lvl_' + lvl.level)}</span></span>
        </Link>
        {it.aiSuggested && <div className="tiny muted mt-s"><Sparkles size={12} /> {t('aiNamed')}</div>}
      </div>
      <div className="grid2 mt">
        <div className="tile"><div className="k">{t('category')}</div><div className="v">{t('cat_' + it.category)}</div></div>
        <div className="tile"><div className="k">{t('itemAge')}</div><div className="v">{t('years', { n: it.ageYears })}</div></div>
        <div className="tile"><div className="k">{t('currentValue')}</div><div className="v"><Money v={it.value} /></div></div>
        <div className="tile" style={{ background: 'var(--mustard-soft)' }}><div className="k">{t('karmaCost')}</div><div className="v">{t('karmaN', { n: it.karmaCost })}</div></div>
      </div>
      <div className="mt">
        {mine ? (
          <div className="btn-row">
            <button className="btn outline" onClick={() => nav(`/item/${it.id}/edit`)}><Pencil size={16} />{t('edit')}</button>
            <Btn className="danger-outline" busy={busy} onClick={async () => {
              if (await confirm({ title: t('deleteItemQ'), body: t('deleteItemBody'), ok: t('delete'), danger: true })) { await run(() => api.deleteItem(it.id), 'itemDeleted'); nav('/my-listings', { replace: true }); }
            }}><Trash2 size={16} />{t('delete')}</Btn>
          </div>
        ) : it.status === 'available' ? (
          <button className="btn" onClick={() => nav(`/item/${it.id}/borrow`)}>{t('requestToBorrow')}</button>
        ) : (
          <Alert kind="mustard">{t('currentlyBorrowed')}</Alert>
        )}
      </div>
    </Screen>
  );
}

export function ItemForm() {
  const t = useT();
  const nav = useNavigate();
  const { id } = useParams();
  const editing = !!id;
  const existing = useData(() => (editing ? api.getItem(id) : Promise.resolve(null)), [id]).data;
  const [f, setF] = useState({ photo: null, name: '', category: '', description: '', ageYears: '', value: '', aiSuggested: false });
  const [errs, setErrs] = useState({});
  const [ai, setAi] = useState({ state: 'idle' });
  const [key, setKey] = useState('');
  const [run, busy] = useAction();
  useEffect(() => { getGeminiKey().then(setKey); }, []);
  useEffect(() => { if (existing) setF({ photo: existing.photo, name: existing.name, category: existing.category, description: existing.description, ageYears: existing.ageYears, value: existing.value, aiSuggested: existing.aiSuggested, karmaCost: existing.karmaCost }); }, [existing?.id]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const askGemini = async (photo) => {
    if (!key) return;
    setAi({ state: 'loading' });
    try { setAi({ state: 'done', ...(await recognizeItem(photo, key)) }); } catch (e) { setAi({ state: 'error', key: e.key || 'errGemini' }); }
  };
  const save = async () => {
    try {
      if (editing) await run(() => api.updateItem(Number(id), f), 'itemSaved');
      else { const nid = await run(() => api.addItem(f), 'itemListed'); nav('/item/' + nid, { replace: true }); return; }
      nav(-1);
    } catch (e) { setErrs(e.fields || {}); }
  };
  return (
    <Screen back nav={false}>
      <h1>{editing ? t('editItem') : t('listAnItem')}</h1>
      <PhotoPicker error={errs.photo} photos={f.photo ? [{ id: 1, data: f.photo }] : []} max={1} label={t('itemPhoto')}
        onAdd={async (d) => { setF((x) => ({ ...x, photo: d })); setAi({ state: 'idle' }); if (!editing) askGemini(d); }} onRemove={() => { setF({ ...f, photo: null }); setAi({ state: 'idle' }); }} />

      <div className="card mt" style={{ background: 'var(--green-soft)' }}>
        <div className="row"><Sparkles size={18} color="var(--green)" /><strong>{t('smartAdd')}</strong></div>
        {!key ? (
          <p className="small">{t('smartAddNoKey')} <Link to="/settings">{t('settings')}</Link></p>
        ) : ai.state === 'idle' ? (
          <div className="row between"><p className="small" style={{ margin: 0 }}>{t('smartAddHint')}</p>{f.photo && <button className="btn small" onClick={() => askGemini(f.photo)}>{t('recognize')}</button>}</div>
        ) : ai.state === 'loading' ? (
          <div className="row small"><span className="spinner" />{t('recognizing')}</div>
        ) : ai.state === 'error' ? (
          <p className="small" style={{ color: 'var(--danger)' }}>{t(ai.key)}</p>
        ) : (
          <div>
            <p className="small" style={{ margin: '6px 0' }}>{t('geminiSuggests')}</p>
            <div className="row wrap"><span className="badge green">{ai.name}</span><span className="badge green">{t('cat_' + ai.category)}</span></div>
            <p className="tiny muted">{t('reviewAi')}</p>
            <div className="btn-row mt-s">
              <button className="btn small" onClick={() => { setF({ ...f, name: ai.name, category: ai.category, aiSuggested: true }); setAi({ state: 'idle' }); }}>{t('useSuggestion')}</button>
              <button className="btn small outline" onClick={() => setAi({ state: 'idle' })}>{t('ignore')}</button>
            </div>
          </div>
        )}
      </div>

      <div className="mt">
        <Field label={t('itemName')} error={errs.name} id="in"><input id="in" className={`input ${errs.name ? 'err' : ''}`} placeholder={t('itemNamePh')} value={f.name} onChange={set('name')} /></Field>
        <Field label={t('category')} error={errs.category} id="ic">
          <select id="ic" className={`input ${errs.category ? 'err' : ''}`} value={f.category} onChange={set('category')}>
            <option value="">{t('selectCategory')}</option>
            {CATEGORY_KEYS.map((c) => <option key={c} value={c}>{t('cat_' + c)}</option>)}
          </select>
        </Field>
        <Field label={t('description')} error={errs.description} id="id"><textarea id="id" className={`input ${errs.description ? 'err' : ''}`} placeholder={t('descriptionPh')} value={f.description} onChange={set('description')} /></Field>
        <div className="grid2">
          <Field label={t('itemAgeYears')} error={errs.ageYears} id="ia"><input id="ia" className={`input ${errs.ageYears ? 'err' : ''}`} type="number" inputMode="decimal" min="0" step="0.5" value={f.ageYears} onChange={set('ageYears')} /></Field>
          <Field label={t('currentValueRs')} error={errs.value} id="iv"><input id="iv" className={`input ${errs.value ? 'err' : ''}`} type="number" inputMode="numeric" min="0" value={f.value} onChange={set('value')} /></Field>
        </div>
        <Field label={t('karmaCost')} hint={t('karmaCostHint')} error={errs.karmaCost} id="ik">
          <div className="stepper">
            <button type="button" aria-label="−" onClick={() => setF({ ...f, karmaCost: Math.max(1, (Number(f.karmaCost) || karmaCostOf(f)) - 1) })}>−</button>
            <strong className="num" style={{ minWidth: 70, textAlign: 'center' }}>{t('karmaN', { n: f.karmaCost || karmaCostOf(f) })}</strong>
            <button type="button" className="fill" aria-label="+" onClick={() => setF({ ...f, karmaCost: Math.min(50, (Number(f.karmaCost) || karmaCostOf(f)) + 1) })}>+</button>
          </div>
        </Field>
        <p className="tiny muted">{t('ageValueYou')}</p>
        <Btn busy={busy} onClick={save}>{editing ? t('saveChanges') : t('listItem')}</Btn>
      </div>
    </Screen>
  );
}

export function MyListings() {
  const t = useT();
  const nav = useNavigate();
  const q = useData(() => api.myItems());
  return (
    <Screen back bell>
      <div className="row between"><h1>{t('myListings')}</h1><button className="btn small" onClick={() => nav('/add-item')}><Plus size={16} />{t('add')}</button></div>
      {!q.data ? <Loading /> : q.data.length === 0 ? <Empty title={t('noListings')} text={t('noListingsSub')} action={<button className="btn small mt" onClick={() => nav('/add-item')}>{t('listItem')}</button>} /> :
        q.data.map((it) => <ItemRow key={it.id} it={it} onClick={() => nav('/item/' + it.id)} />)}
    </Screen>
  );
}

// ---------------------------------------------------------------- request board
export function Board() {
  const t = useT();
  const nav = useNavigate();
  const { user } = useApp();
  const [tab, setTab] = useState('open');
  const q = useData(() => api.boardRequests());
  const list = (q.data || []).filter((r) => (tab === 'mine' ? r.userId === user.id : r.status === 'open'));
  return (
    <Screen bell>
      <h1>{t('requestBoard')}</h1>
      <p className="muted small">{t('boardSub')}</p>
      <div className="tabs" role="tablist">
        <button className={tab === 'open' ? 'on' : ''} onClick={() => setTab('open')}>{t('openRequests')}</button>
        <button className={tab === 'mine' ? 'on' : ''} onClick={() => setTab('mine')}>{t('myRequests')}</button>
      </div>
      {!q.data ? <Loading /> : list.length === 0 ? <Empty icon={ClipboardList} title={t('noRequests')} text={t('noRequestsSub')} /> : list.map((r) => (
        <button key={r.id} className="card tap" style={{ width: '100%', border: 'none', textAlign: 'start' }} onClick={() => nav('/board/' + r.id)}>
          <div className="row between">
            <div className="row"><span className="thumb" style={{ width: 40, height: 40 }}><CatIcon cat={r.category} size={20} /></span><div><h3>{r.itemName}</h3><div className="small muted">{r.userName} · {ago(r.createdAt, now(), t)}</div></div></div>
            <Status s={r.status} />
          </div>
          {r.description && <p className="small" style={{ margin: '8px 0 0' }}>{r.description}</p>}
          <div className="row between mt-s"><span className="small muted">{t('nResponses', { n: r.responses })}</span>{r.userId !== user.id && r.status === 'open' && <span className="badge mustard">{r.iResponded ? t('offered') : t('iHaveThis')}</span>}</div>
        </button>
      ))}
      <button className="btn fab" onClick={() => nav('/board/new')}><Plus size={18} />{t('request')}</button>
    </Screen>
  );
}

export function BoardNew() {
  const t = useT();
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const [f, setF] = useState({ itemName: sp.get('item') || '', category: '', description: '', urgent: true, neededBy: '' });
  const [errs, setErrs] = useState({});
  const [done, setDone] = useState(null);
  const [run, busy] = useAction();
  if (done) {
    return (
      <Screen nav={false} back="/board">
        <div className="center" style={{ marginTop: 30 }}>
          <div className="hero-ic green"><BadgeCheck size={44} /></div>
          <p className="muted small">{t('allDone')}</p>
          <h1>{t('requestPosted')}</h1>
          <p className="muted">{t('requestPostedSub')}</p>
        </div>
        <div className="card row mt"><span className="thumb"><CatIcon cat={f.category} /></span><div><strong>{f.itemName}</strong><div className="small muted">{t('cat_' + f.category)}</div></div></div>
        <div className="col mt">
          <button className="btn" onClick={() => nav('/board/' + done, { replace: true })}>{t('viewRequest')}</button>
          <button className="btn outline" onClick={() => nav('/home', { replace: true })}>{t('backHome')}</button>
        </div>
      </Screen>
    );
  }
  return (
    <Screen back nav={false}>
      <h1>{t('postRequest')}</h1>
      <div className="chips mb">
        <button className={`chip ${f.urgent ? 'on' : ''}`} onClick={() => setF({ ...f, urgent: true })}>{t('urgent')}</button>
        <button className={`chip ${!f.urgent ? 'on' : ''}`} onClick={() => setF({ ...f, urgent: false })}>{t('scheduled')}</button>
      </div>
      <Field label={t('item')} error={errs.itemName} id="bi"><input id="bi" className={`input ${errs.itemName ? 'err' : ''}`} placeholder={t('itemReqPh')} value={f.itemName} onChange={(e) => setF({ ...f, itemName: e.target.value })} /></Field>
      <Field label={t('category')} error={errs.category} id="bc">
        <select id="bc" className={`input ${errs.category ? 'err' : ''}`} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
          <option value="">{t('selectCategory')}</option>
          {CATEGORY_KEYS.map((c) => <option key={c} value={c}>{t('cat_' + c)}</option>)}
        </select>
      </Field>
      {!f.urgent && <Field label={t('neededBy')} id="bn"><input id="bn" className="input" type="datetime-local" value={f.neededBy} onChange={(e) => setF({ ...f, neededBy: e.target.value })} /></Field>}
      <Field label={t('noteOptional')} id="bd"><textarea id="bd" className="input" placeholder={t('notePh')} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
      <Btn busy={busy} onClick={async () => {
        try { setDone(await run(() => api.postItemRequest({ ...f, neededBy: f.urgent ? null : f.neededBy ? new Date(f.neededBy).getTime() : null }))); } catch (e) { setErrs(e.fields || {}); }
      }}>{t('go')}</Btn>
    </Screen>
  );
}

export function BoardPost() {
  const t = useT();
  const nav = useNavigate();
  const { id } = useParams();
  const { user, confirm } = useApp();
  const q = useData(() => api.getItemRequest(id), [id]);
  const mine = useData(() => api.myItems()).data || [];
  const [itemId, setItemId] = useState('');
  const [msg, setMsg] = useState('');
  const [run, busy] = useAction();
  if (q.error) return <Screen back><ErrorBox error={q.error} /></Screen>;
  const r = q.data;
  if (!r) return <Screen back><Loading /></Screen>;
  const isMine = r.userId === user.id;
  const responded = r.responses.some((x) => x.userId === user.id);
  return (
    <Screen back bell>
      <div className="card">
        <div className="row between"><div className="row"><span className="thumb"><CatIcon cat={r.category} /></span><div><h2 style={{ margin: 0 }}>{r.itemName}</h2><div className="small muted">{t('cat_' + r.category)}</div></div></div><Status s={r.status} /></div>
        {r.description && <p>{r.description}</p>}
        <div className="small muted">{t('postedBy', { name: isMine ? t('you') : r.userName })} · <When ts={r.createdAt} /></div>
        {r.neededBy && <div className="small"><Clock size={12} /> {t('neededBy')}: <When ts={r.neededBy} /></div>}
      </div>

      <h2>{t('responses')} ({r.responses.length})</h2>
      {r.responses.length === 0 && <p className="muted small">{t('noResponses')}</p>}
      {r.responses.map((x) => (
        <div key={x.id} className="card">
          <div className="row"><Avatar name={x.userName} color={x.userColor} size="sm" /><strong className="grow">{x.userName}</strong><span className="tiny muted">{ago(x.createdAt, now(), t)}</span></div>
          {x.message && <p className="small">{x.message}</p>}
          {x.item && x.item.status !== 'removed' && <button className="btn small mt-s" onClick={() => nav('/item/' + x.item.id)}>{t('viewOfferedItem', { item: x.item.name })}</button>}
        </div>
      ))}

      {isMine ? (
        r.status === 'open' && (
          <div className="btn-row mt">
            <Btn busy={busy} onClick={async () => { if (await confirm({ title: t('markFulfilledQ') })) run(() => api.closeItemRequest(r.id, 'fulfilled'), 'saved'); }}>{t('markFulfilled')}</Btn>
            <Btn className="outline" busy={busy} onClick={async () => { if (await confirm({ title: t('closeRequestQ'), danger: true })) run(() => api.closeItemRequest(r.id, 'closed'), 'saved'); }}>{t('closeRequest')}</Btn>
          </div>
        )
      ) : r.status === 'open' && !responded ? (
        <div className="card mt">
          <h3><MessageSquareReply size={16} /> {t('iHaveThis')}</h3>
          <Field label={t('offerListing')} id="ol">
            <select id="ol" className="input" value={itemId} onChange={(e) => setItemId(e.target.value)}>
              <option value="">{t('notListedYet')}</option>
              {mine.filter((i) => i.status === 'available').map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
            </select>
          </Field>
          <Field label={t('message')} id="om"><textarea id="om" className="input" placeholder={t('offerMsgPh')} value={msg} onChange={(e) => setMsg(e.target.value)} /></Field>
          <Btn busy={busy} disabled={!itemId && msg.trim().length < 2} onClick={() => run(() => api.respondToRequest(r.id, { itemId: itemId || null, message: msg }), 'offerSent')}>{t('sendOffer')}</Btn>
        </div>
      ) : responded ? <Alert kind="green">{t('youOffered')}</Alert> : null}
    </Screen>
  );
}

export function Circle() {
  const t = useT();
  const nav = useNavigate();
  const { user } = useApp();
  const q = useData(async () => {
    const all = await api.adminMembersSafe();
    return all;
  });
  return (
    <Screen bell>
      <h1>{t('circleTitle')}</h1>
      <p className="muted small">{t('circleSub')}</p>
      {!q.data ? <Loading /> : q.data.filter((m) => m.id !== user.id).map((m) => (
        <button key={m.id} className="card tap row" style={{ width: '100%', border: 'none', textAlign: 'start' }} onClick={() => nav('/user/' + m.id)}>
          <Avatar name={m.name} color={m.color} />
          <div className="grow"><h3>{m.name} {m.role === 'admin' && <span className="badge blue">{t('circleAdmin')}</span>}</h3><div className="small muted">{t('trustShort', { n: m.trust })}</div></div>
          <span className="badge green">{t('lvl_' + levelFor(m.trust).level)}</span>
        </button>
      ))}
    </Screen>
  );
}
