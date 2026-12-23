import React, { useState, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './main.jsx';
import { GuestWebsite } from './GuestWebsite.jsx';
const StaffApp = lazy(() => import('./StaffApp.jsx').then(module => ({ default: module.StaffApp })));

function Root() {
  const [mode, setMode] = useState('guest'); // 'guest' | 'demo' | 'staff'
  if (mode === 'staff') return <Suspense fallback={<div className="staff-center">Loading staff workspace…</div>}><StaffApp onBack={() => setMode('demo')} /></Suspense>;
  if (mode === 'demo') return <App onStaff={() => setMode('staff')} />;
  return <GuestWebsite onDemo={() => setMode('demo')} onStaff={() => setMode('staff')} />;
}
createRoot(document.getElementById('root')).render(<Root />);
