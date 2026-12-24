import React, { useState, useEffect, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './main.jsx';
import { GuestWebsite } from './GuestWebsite.jsx';
const StaffApp = lazy(() => import('./StaffApp.jsx').then(module => ({ default: module.StaffApp })));

// Real URLs so refresh and the browser back button work: / · /search · /manage · /demo · /staff
const modeFromPath = () => {
  const p = window.location.pathname;
  if (p.startsWith('/demo')) return 'demo';
  if (p.startsWith('/staff')) return 'staff';
  return 'guest';
};

function Root() {
  const [mode, setMode] = useState(modeFromPath);
  useEffect(() => {
    const onPop = () => setMode(modeFromPath());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const go = m => {
    setMode(m);
    const path = m === 'guest' ? '/' : `/${m}`;
    if (window.location.pathname !== path) window.history.pushState({ mode: m }, '', path);
  };
  if (mode === 'staff') return <Suspense fallback={<div className="staff-center">Loading staff workspace…</div>}><StaffApp onBack={() => go('guest')} /></Suspense>;
  if (mode === 'demo') return <App onStaff={() => go('staff')} onGuest={() => go('guest')} />;
  return <GuestWebsite />;
}
createRoot(document.getElementById('root')).render(<Root />);
