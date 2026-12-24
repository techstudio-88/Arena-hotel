import React, { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { Hotel, Search, CalendarDays, Users, CheckCircle2, Phone, ArrowLeft, KeyRound, Tag } from 'lucide-react';

// Publishable key only. Everything public here goes through security-definer RPCs
// that validate on the server; no table is readable directly from this page.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://ypqzwkbiwnhefqqtqgog.supabase.co';
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_XrVuEft3fdMqIi9o2_ci5Q_Acmwglz-';
const supabase = createClient(url, key);
const money = n => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const nightsBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
const friendlyError = (error) => {
  const msg = String(error?.message || error || '');
  if (error?.code === 'PGRST202' || /could not find the function/i.test(msg)) return 'Online booking is not connected yet. Please call the hotel to reserve a room.';
  return msg || 'Something went wrong. Please try again.';
};
// Real URLs: / = home, /search = results, /manage = manage booking (refresh- and back-button-safe).
const viewFromPath = p => (p.startsWith('/manage') ? 'manage' : p.startsWith('/search') ? 'results' : 'home');
const pathForView = v => (v === 'manage' ? '/manage' : v === 'results' ? '/search' : '/');

export function GuestWebsite() {
  const [settings, setSettings] = useState({});
  const [view, setView] = useState(() => viewFromPath(window.location.pathname));
  const [form, setForm] = useState({ check_in: day(1), check_out: day(2), guests: 2 });
  const [results, setResults] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [noticeOut, setNoticeOut] = useState(false);
  useEffect(() => {
    if (!notice || error) return;
    setNoticeOut(false);
    const t1 = setTimeout(() => setNoticeOut(true), 4200);
    const t2 = setTimeout(() => { setNotice(''); setNoticeOut(false); }, 4520);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [notice, error]);
  const [selected, setSelected] = useState(null);
  const [booking, setBooking] = useState({ name: '', phone: '', email: '', promo: '', requests: '' });
  const [confirmed, setConfirmed] = useState(null);
  const [lookup, setLookup] = useState({ reference: '', phone: '' });
  const [myBooking, setMyBooking] = useState(null);
  const [reqForm, setReqForm] = useState({ kind: 'cancellation', reason: '', amount: '' });

  useEffect(() => { let alive = true; supabase.rpc('arena_public_settings').then(({ data }) => { if (alive && data && typeof data === 'object') setSettings(data); }).catch(() => {}); return () => { alive = false; }; }, []);
  useEffect(() => {
    const els = [...document.querySelectorAll('.guest-shell [data-reveal]')];
    if (!els.length) return;
    if (typeof window.IntersectionObserver === 'undefined') { els.forEach(el => el.classList.add('in')); return; }
    const io = new IntersectionObserver(entries => entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { threshold: 0.12 });
    els.forEach(el => io.observe(el));
    return () => io.disconnect();
  }, [view]);

  // Browser back/forward moves between home → results → manage instead of leaving the site.
  useEffect(() => {
    const onPop = () => { setView(viewFromPath(window.location.pathname)); setSelected(null); };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const go = v => {
    setView(v);
    const path = pathForView(v);
    if (window.location.pathname !== path) window.history.pushState({ view: v }, '', path);
  };
  const goHome = () => { setConfirmed(null); go('home'); };
  const goManage = () => { setConfirmed(null); setMyBooking(null); go('manage'); };

  async function search(e) {
    e?.preventDefault(); setBusy(true); setError(''); setNotice(''); setResults(null); go('results');
    try {
      const { data, error } = await supabase.rpc('arena_search_availability', { p_check_in: form.check_in, p_check_out: form.check_out, p_guests: Number(form.guests) });
      if (error) throw error;
      setResults(data || []);
    } catch (err) { setError(friendlyError(err)); go('home'); } finally { setBusy(false); }
  }

  async function submitBooking(e) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const { data, error } = await supabase.rpc('arena_create_website_booking', {
        p_room_type: selected.room_type, p_check_in: form.check_in, p_check_out: form.check_out, p_guests: Number(form.guests),
        p_name: booking.name, p_phone: booking.phone, p_email: booking.email, p_promo: booking.promo, p_requests: booking.requests,
      });
      if (error) throw error;
      if (!data || !data.length || !data[0].reference) throw new Error('The booking could not be confirmed. Please try again.');
      setConfirmed(data[0]); setSelected(null); go('home');
      setLookup({ reference: data[0].reference, phone: booking.phone });
    } catch (err) { setError(friendlyError(err)); } finally { setBusy(false); }
  }

  async function lookupBooking(e) {
    e.preventDefault(); setBusy(true); setError(''); setNotice(''); setMyBooking(null);
    try {
      const { data, error } = await supabase.rpc('arena_lookup_booking', { p_reference: lookup.reference, p_phone: lookup.phone });
      if (error) throw error;
      if (!data) { setError('No booking matched that reference and phone number.'); return; }
      setMyBooking(data); setReqForm({ kind: 'cancellation', reason: '', amount: '' });
    } catch (err) { setError(friendlyError(err)); } finally { setBusy(false); }
  }

  async function submitRequest(e) {
    e.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const { error } = await supabase.rpc('arena_submit_guest_request', {
        p_reference: myBooking.reference, p_phone: lookup.phone.trim(), p_kind: reqForm.kind,
        p_reason: reqForm.reason, p_amount: reqForm.kind === 'refund' && reqForm.amount ? Number(reqForm.amount) : null,
      });
      if (error) throw error;
      setNotice(reqForm.kind === 'cancellation' ? 'Cancellation request sent to the hotel. You will see the decision here.' : 'Refund request sent to the hotel. You will see the decision here.');
      const { data } = await supabase.rpc('arena_lookup_booking', { p_reference: myBooking.reference, p_phone: lookup.phone.trim() });
      if (data) setMyBooking(data);
      setReqForm({ kind: 'cancellation', reason: '', amount: '' });
    } catch (err) { setError(friendlyError(err)); } finally { setBusy(false); }
  }

  const nights = nightsBetween(form.check_in, form.check_out);
  const estimated = selected && nights > 0 ? nights * Number(selected.from_rate) : 0;
  const cancelPolicy = settings.cancellation_policy || 'Free cancellation until 24 hours before check-in. Refunds are returned to the original payment method.';
  const refundPolicy = settings.refund_policy || 'Approved refunds are processed back to the original payment method by the hotel.';

  return (
    <div className="guest-shell">
      <header className="guest-header">
        <button className="guest-brand" onClick={goHome}><span><Hotel size={19} /></span><b>{settings.hotel_name || 'Arena Hotel'}</b></button>
        <nav className="guest-nav">
          <button className={view === 'home' || view === 'results' ? 'selected' : ''} onClick={goHome}><Search size={15} /> Find a room</button>
          <button className={view === 'manage' ? 'selected' : ''} onClick={goManage}><KeyRound size={15} /> Manage booking</button>
        </nav>
      </header>

      {(error || notice) && <div className={error ? 'guest-banner error' : `guest-banner${noticeOut ? ' g-out' : ''}`} role="status">{error || notice}</div>}

      {view === 'home' && !confirmed && (
        <section className="guest-hero">
          <div className="guest-hero-copy">
            <div className="section-kicker">DIRECT BOOKING · BEST ROOM RATES</div>
            <h1>{settings.tagline || 'Your hotel, in harmony.'}</h1>
            <p>Search live availability, book in under a minute, and manage your stay with your reference number. No account needed.</p>
            {settings.address && <p className="guest-contact"><Phone size={14} /> {settings.address}{settings.phone ? ` · ${settings.phone}` : ''}</p>}
          </div>
          <form className="guest-search-card" onSubmit={search}>
            <h2>Check availability</h2>
            <div className="guest-search-grid">
              <label><CalendarDays size={15} /> Check-in
                <input type="date" aria-label="Check-in date" min={day(0)} value={form.check_in} onChange={e => setForm({ ...form, check_in: e.target.value })} required />
              </label>
              <label><CalendarDays size={15} /> Check-out
                <input type="date" aria-label="Check-out date" min={form.check_in} value={form.check_out} onChange={e => setForm({ ...form, check_out: e.target.value })} required />
              </label>
              <label><Users size={15} /> Guests
                <select aria-label="Guests" value={form.guests} onChange={e => setForm({ ...form, guests: e.target.value })}>
                  {[1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n} {n === 1 ? 'guest' : 'guests'}</option>)}
                </select>
              </label>
            </div>
            <button className="btn guest-search-btn" disabled={busy}>{busy ? 'Searching…' : 'Search rooms'}</button>
            {settings.checkin_time && <small>Check-in from {settings.checkin_time}{settings.checkout_time ? ` · Check-out by ${settings.checkout_time}` : ''}</small>}
          </form>
        </section>
      )}

      {view === 'home' && confirmed && (
        <section className="guest-confirm" data-reveal>
          <CheckCircle2 size={46} className="guest-confirm-icon" />
          <h1>Booking confirmed</h1>
          <p>Present this reference at the front desk. A copy of your details is below.</p>
          <div className="guest-reference"><span>Booking reference</span><strong>{confirmed.reference}</strong></div>
          <div className="guest-confirm-grid">
            <div><span>Stay</span><b>{form.check_in} → {form.check_out}</b></div>
            <div><span>Nights</span><b>{confirmed.nights}</b></div>
            <div><span>Rate per night</span><b>{money(confirmed.nightly_rate)}</b></div>
            {Number(confirmed.discount) > 0 && <div><span>Promo discount</span><b>−{money(confirmed.discount)}</b></div>}
            <div><span>Total to pay at hotel</span><b>{money(confirmed.total)}</b></div>
          </div>
          <div className="guest-confirm-actions">
            <button className="btn" onClick={goManage}>Manage this booking</button>
            <button className="btn secondary" onClick={() => { setConfirmed(null); setBooking({ name: '', phone: '', email: '', promo: '', requests: '' }); }}>Book another room</button>
          </div>
        </section>
      )}

      {view === 'results' && (
        <section className="guest-results" data-reveal>
          <button className="guest-back" onClick={goHome}><ArrowLeft size={15} /> New search</button>
          <h1>Available rooms <span>{form.check_in} → {form.check_out} · {form.guests} guests</span></h1>
          {busy ? (
            <div className="guest-skeleton-grid" aria-hidden="true">
              {[0, 1, 2].map(i => <div className="guest-skeleton-card" key={i}><div className="sk-img" /><div className="sk-line" /><div className="sk-line sk-short" /></div>)}
            </div>
          ) : !results?.length ? (
            <div className="guest-empty"><p>No rooms match these dates and guest count.</p><button className="btn secondary" onClick={goHome}>Change dates</button></div>
          ) : (
            <div className="guest-room-grid">{results.map(r => (
              <article className="guest-room-card" key={r.room_type}>
                <img src={r.photo_url || '/hotel.jpg'} alt={r.room_type} />
                <div className="guest-room-body">
                  <div className="guest-room-title"><h3>{r.room_type}</h3><span className="badge green">{r.available_count} left</span></div>
                  <p className="guest-room-meta"><Users size={14} /> Up to {r.capacity} guests</p>
                  {r.amenities && <p className="guest-room-amenities">{r.amenities}</p>}
                  <div className="guest-room-foot"><div><strong>{money(r.from_rate)}</strong><span>/ night</span></div>
                    <button className="btn" onClick={() => { setSelected(r); setError(''); }}>Book</button></div>
                </div>
              </article>
            ))}</div>
          )}
        </section>
      )}

      {view === 'manage' && (
        <section className="guest-manage" data-reveal>
          <h1>Manage your booking</h1>
          <p>Enter the reference from your confirmation and the phone number used to book.</p>
          <form className="guest-lookup" onSubmit={lookupBooking}>
            <label>Booking reference<input aria-label="Booking reference" placeholder="AH-XXXXXXXX" value={lookup.reference} onChange={e => setLookup({ ...lookup, reference: e.target.value })} required /></label>
            <label>Phone number<input aria-label="Booking phone number" placeholder="Phone number used to book" value={lookup.phone} onChange={e => setLookup({ ...lookup, phone: e.target.value })} required /></label>
            <button className="btn" disabled={busy}>{busy ? 'Checking…' : 'Find booking'}</button>
          </form>

          {myBooking && (
            <article className="guest-booking-card">
              <div className="guest-booking-head">
                <div><span>Reference</span><strong>{myBooking.reference}</strong></div>
                <span className={'badge ' + (myBooking.status === 'cancelled' ? 'amber' : 'green')}>{String(myBooking.status || '').replaceAll('_', ' ')}</span>
              </div>
              <div className="guest-confirm-grid">
                <div><span>Guest</span><b>{myBooking.guest_name}</b></div>
                <div><span>Room</span><b>{myBooking.room_number || '—'} · {myBooking.room_type}</b></div>
                <div><span>Stay</span><b>{myBooking.check_in} → {myBooking.check_out}</b></div>
                <div><span>Guests</span><b>{myBooking.guests}</b></div>
                <div><span>Total</span><b>{money(myBooking.total)}</b></div>
                <div><span>Paid</span><b>{money(myBooking.net_paid)}</b></div>
                <div><span>Balance</span><b>{money(myBooking.balance)}</b></div>
              </div>
              {myBooking.requests && <p className="guest-special"><b>Special requests:</b> {myBooking.requests}</p>}

              {Array.isArray(myBooking.guest_requests) && myBooking.guest_requests.length > 0 && (
                <div className="guest-requests-list">
                  <h3>Your requests</h3>
                  {myBooking.guest_requests.map((r, i) => (
                    <div className="guest-request-row" key={i}>
                      <span className={'badge ' + (r.status === 'approved' ? 'green' : r.status === 'rejected' ? 'amber' : 'blue')}>{r.status}</span>
                      <div><strong>{r.kind === 'cancellation' ? 'Cancellation' : 'Refund'} request</strong>
                        <small>{new Date(r.created_at).toLocaleDateString('en-IN')}{r.amount ? ` · ${money(r.amount)}` : ''}</small>
                        {r.staff_note && <em>Hotel: {r.staff_note}</em>}</div>
                    </div>
                  ))}
                </div>
              )}

              {['confirmed', 'checked_in'].includes(myBooking.status) && (
                <form className="guest-request-form" onSubmit={submitRequest}>
                  <h3>Need to change plans?</h3>
                  <label>Request
                    <select aria-label="Request type" value={reqForm.kind} onChange={e => setReqForm({ ...reqForm, kind: e.target.value })}>
                      <option value="cancellation">Cancel this booking</option>
                      <option value="refund">Refund request</option>
                    </select>
                  </label>
                  {reqForm.kind === 'refund' && <label>Amount (₹)
                    <input aria-label="Refund amount" type="number" min="1" step="0.01" placeholder="Requested refund amount" value={reqForm.amount} onChange={e => setReqForm({ ...reqForm, amount: e.target.value })} />
                  </label>}
                  <label>Reason
                    <textarea aria-label="Request reason" minLength={10} maxLength={500} placeholder="Tell the hotel why (at least 10 characters)" value={reqForm.reason} onChange={e => setReqForm({ ...reqForm, reason: e.target.value })} required />
                  </label>
                  <p className="guest-policy-note"><b>Cancellation policy:</b> {cancelPolicy} <b>Refunds:</b> {refundPolicy}</p>
                  <button className="btn secondary" disabled={busy}>{busy ? 'Sending…' : 'Send request to hotel'}</button>
                </form>
              )}
            </article>
          )}
        </section>
      )}

      {selected && view === 'results' && (
        <div className="guest-modal" role="dialog" aria-modal="true" aria-label="Confirm booking">
          <form className="guest-modal-card" onSubmit={submitBooking}>
            <h2>Confirm your stay</h2>
            <div className="guest-modal-summary">
              <span>{selected.room_type} · {form.check_in} → {form.check_out} · {nights} nights</span>
              <strong>{money(estimated)}{booking.promo ? ' (before promo)' : ''}</strong>
            </div>
            <label>Your name<input aria-label="Guest name" value={booking.name} onChange={e => setBooking({ ...booking, name: e.target.value })} required minLength={2} /></label>
            <label>Phone number<input aria-label="Phone number" inputMode="tel" value={booking.phone} onChange={e => setBooking({ ...booking, phone: e.target.value })} required /></label>
            <label>Email (optional)<input aria-label="Email" type="email" value={booking.email} onChange={e => setBooking({ ...booking, email: e.target.value })} /></label>
            <label><Tag size={14} /> Promo code (optional)<input aria-label="Promo code" placeholder="e.g. WELCOME10" value={booking.promo} onChange={e => setBooking({ ...booking, promo: e.target.value })} /></label>
            <label>Special requests (optional)<textarea aria-label="Special requests" maxLength={500} placeholder="Early arrival, extra pillows…" value={booking.requests} onChange={e => setBooking({ ...booking, requests: e.target.value })} /></label>
            <p className="guest-policy-note">Payment is collected at the hotel. {cancelPolicy}</p>
            <div className="guest-modal-actions">
              <button type="button" className="btn secondary" onClick={() => setSelected(null)}>Back</button>
              <button className="btn" disabled={busy}>{busy ? 'Booking…' : 'Confirm booking'}</button>
            </div>
          </form>
        </div>
      )}

      <footer className="guest-footer" data-reveal>
        <div><b>{settings.hotel_name || 'Arena Hotel'}</b>{settings.address && <span>{settings.address}</span>}{settings.phone && <span>{settings.phone}</span>}{settings.email && <span>{settings.email}</span>}</div>
        <small>Website bookings are requests confirmed instantly by the hotel's live room list. No card is charged online.</small>
        <div className="guest-footer-links">
          <a href="/staff">Staff login</a>
          <a href="/demo">Demo workspace</a>
        </div>
      </footer>
    </div>
  );
}
