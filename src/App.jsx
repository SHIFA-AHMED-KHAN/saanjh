import React, { useEffect, useState, useCallback } from 'react';
import { HashRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AppCtx, useData, ToastHost, ConfirmHost, useLangState, Loading } from './ui.jsx';
import { translate, applyDir, getLang } from './i18n/index.js';
import { db, loadClock } from './db.js';
import { restoreSession, onSession, sessionId, setNativeNotifier } from './services/core.js';
import { tick } from './services/api.js';
import { seedIfEmpty } from './seed.js';
import { initNative, nativeNotify } from './native.js';

import * as Auth from './screens/auth/Auth.jsx';
import * as Main from './screens/main/Main.jsx';
import * as Borrow from './screens/borrow/Borrow.jsx';
import * as Fin from './screens/finance/Finance.jsx';
import * as Comm from './screens/comm/Comm.jsx';
import * as Prof from './screens/profile/Profile.jsx';
import * as Admin from './screens/admin/Admin.jsx';

function Guard({ user, children, need = 'verified' }) {
  const loc = useLocation();
  const { sessionLoading } = React.useContext(AppCtx);
  if (!getLang()) return <Navigate to="/language" replace />;
  if (sessionLoading) return <div className="screen" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}><span className="spinner" /></div>;
  if (!user) return <Navigate to="/welcome" replace state={{ from: loc.pathname }} />;
  if (user.banned) return <Navigate to="/banned" replace />;
  if (need === 'any') return children;
  if (user.verification === 'unverified') return <Navigate to="/otp" replace />;
  if (user.verification === 'email_verified') return <Navigate to="/verify-id" replace />;
  if (user.verification === 'pending') return <Navigate to="/pending" replace />;
  if (need === 'admin' && user.role !== 'admin') return <Navigate to="/home" replace />;
  return children;
}

function Routed({ user }) {
  const G = (el, need) => <Guard user={user} need={need}>{el}</Guard>;
  const nav = useNavigate();
  useEffect(() => initNative(nav), [nav]);
  return (
    <Routes>
      <Route path="/" element={<Auth.Splash user={user} />} />
      <Route path="/language" element={<Auth.LanguagePick />} />
      <Route path="/welcome" element={<Auth.Onboarding />} />
      <Route path="/login" element={<Auth.Login />} />
      <Route path="/signup" element={<Auth.SignUp />} />
      <Route path="/forgot" element={<Navigate to="/login" replace />} />
      <Route path="/otp" element={G(<Auth.OtpVerify />, 'any')} />
      <Route path="/verify-id" element={G(<Auth.IdVerify />, 'any')} />
      <Route path="/pending" element={G(<Auth.Pending />, 'any')} />
      <Route path="/banned" element={<Auth.Banned />} />

      <Route path="/home" element={G(<Main.Home />)} />
      <Route path="/search" element={G(<Main.Search />)} />
      <Route path="/categories" element={G(<Main.Categories />)} />
      <Route path="/item/:id" element={G(<Main.ItemDetails />)} />
      <Route path="/add-item" element={G(<Main.ItemForm />)} />
      <Route path="/item/:id/edit" element={G(<Main.ItemForm />)} />
      <Route path="/my-listings" element={G(<Main.MyListings />)} />
      <Route path="/board" element={G(<Main.Board />)} />
      <Route path="/board/new" element={G(<Main.BoardNew />)} />
      <Route path="/board/:id" element={G(<Main.BoardPost />)} />
      <Route path="/circle" element={G(<Main.Circle />)} />

      <Route path="/item/:id/borrow" element={G(<Borrow.BorrowRequest />)} />
      <Route path="/request/:id" element={G(<Borrow.RequestStatus />)} />
      <Route path="/incoming" element={G(<Borrow.Incoming />)} />
      <Route path="/loans" element={G(<Borrow.Loans />)} />
      <Route path="/tx/:id" element={G(<Borrow.ActiveBorrowing />)} />
      <Route path="/tx/:id/handover" element={G(<Borrow.Handover phase="handover" />)} />
      <Route path="/tx/:id/return" element={G(<Borrow.Handover phase="return" />)} />
      <Route path="/tx/:id/damage" element={G(<Borrow.DamageReport />)} />
      <Route path="/tx/:id/rate" element={G(<Borrow.Rate />)} />
      <Route path="/history" element={G(<Borrow.History />)} />

      <Route path="/escrow" element={G(<Fin.Escrow />)} />
      <Route path="/damage/:id" element={G(<Fin.Penalty />)} />
      <Route path="/penalty-rules" element={G(<Fin.PenaltyRules />)} />

      <Route path="/chats" element={G(<Comm.Chats />)} />
      <Route path="/chat/:txId" element={G(<Comm.Chat />)} />
      <Route path="/notifications" element={G(<Comm.Notifications />, 'any')} />

      <Route path="/profile" element={G(<Prof.Profile />)} />
      <Route path="/profile/trust" element={G(<Prof.Trust />)} />
      <Route path="/profile/ratings" element={G(<Prof.Ratings />)} />
      <Route path="/profile/strikes" element={G(<Prof.Strikes />, 'any')} />
      <Route path="/profile/blocked" element={G(<Prof.Blocked />)} />
      <Route path="/settings" element={G(<Prof.Settings />, 'any')} />
      <Route path="/settings/language" element={<Prof.LanguageSettings />} />
      <Route path="/user/:id" element={G(<Prof.PublicProfile />)} />
      <Route path="/report/:userId" element={G(<Prof.ReportUser />)} />
      <Route path="/dispute/new/:txId" element={G(<Prof.DisputeNew />)} />
      <Route path="/dispute/:id" element={G(<Prof.DisputeView />)} />
      <Route path="/disputes" element={G(<Prof.MyDisputes />)} />
      <Route path="/demo" element={G(<Prof.DemoPanel />, 'any')} />

      <Route path="/admin" element={G(<Admin.Dashboard />, 'admin')} />
      <Route path="/admin/members" element={G(<Admin.Members />, 'admin')} />
      <Route path="/admin/members/:id" element={G(<Admin.Member />, 'admin')} />
      <Route path="/admin/verifications" element={G(<Admin.Verifications />, 'admin')} />
      <Route path="/admin/reports" element={G(<Admin.Reports />, 'admin')} />
      <Route path="/admin/strikes" element={G(<Admin.Strikes />, 'admin')} />
      <Route path="/admin/overdue" element={G(<Admin.Overdue />, 'admin')} />
      <Route path="/admin/disputes" element={G(<Admin.Disputes />, 'admin')} />
      <Route path="/admin/disputes/:id" element={G(<Admin.DisputeReview />, 'admin')} />
      <Route path="/admin/activity" element={G(<Admin.Activity />, 'admin')} />
      <Route path="/admin/settings" element={G(<Admin.AdminSettings />, 'admin')} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [sid, setSid] = useState(null);
  const [lang, setLang] = useLangState();
  const [toastState, setToast] = useState(null);
  const [confirmReq, setConfirmReq] = useState(null);

  useEffect(() => { applyDir(lang); }, [lang]);
  useEffect(() => {
    (async () => {
      await seedIfEmpty();
      await loadClock();
      setSid(await restoreSession());
      await tick();
      setReady(true);
    })().catch((e) => { console.error(e); setReady(true); });
    const off = onSession(setSid);
    const iv = setInterval(() => tick().catch(console.error), 30000);
    setNativeNotifier((n) => nativeNotify(n, (k, p) => translate(getLang() || 'en', k, p)));
    return () => { off(); clearInterval(iv); };
  }, []);

  const userQ = useData(async () => (sid ? db.users.get(sid) : null), [sid]);
  const user = userQ.data && userQ.data.id === sid ? userQ.data : null;
  const sessionLoading = !!sid && !user;

  const toast = useCallback((msg, kind = 'info') => {
    setToast({ msg, kind, id: Date.now() });
    clearTimeout(toast.t);
    toast.t = setTimeout(() => setToast(null), 2800);
  }, []);
  const confirm = useCallback((req) => new Promise((resolve) => setConfirmReq({ ...req, resolve })), []);
  const t = useCallback((k, p) => translate(lang, k, p), [lang]);

  if (!ready) {
    return <div className="app"><div className="screen" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}><span className="spinner" /></div></div>;
  }
  return (
    <AppCtx.Provider value={{ user, lang, setLang, toast, confirm, t, sessionId, sessionLoading }}>
      <HashRouter>
        <div className="app">
          <Routed user={user} />
        </div>
      </HashRouter>
      <ToastHost toast={toastState} />
      <ConfirmHost req={confirmReq} done={(v) => { confirmReq.resolve(v); setConfirmReq(null); }} />
    </AppCtx.Provider>
  );
}
