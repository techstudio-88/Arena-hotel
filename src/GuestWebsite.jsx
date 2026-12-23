import React, { useEffect, useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import {
  Hotel, Search, KeyRound, Phone, MessageCircle, MapPin, ShieldCheck, LayoutGrid,
  CalendarDays, Users, Clock, Sparkles, ArrowLeft, BedDouble, ChevronRight, Tag, Star, Zap,
} from 'lucide-react';
import './guest-theme.css';

// Publishable key only. Everything public here goes through security-definer RPCs
// that validate on the server; no table is readable directly from this page.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://kmstqmuhphtxiguinywh.supabase.co';
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_vNjbezseWHFTyIbzXigaxg_P0Y-3e0H';
const supabase = createClient(url, key);
const money = n => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const nightsBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
const friendlyError = (error) => {
  const msg = String(error?.message || error || '');
  if (error?.code === 'PGRST202' || /could not find the function/i.test(msg)) return 'Online booking is not connected yet. Please call the hotel to reserve a room.';
  return msg || 'Something went wrong. Please try again.';
};
const digitsOnly = s => String(s || '').replace(/\D/g, '');

export function GuestWebsite({ onDemo, onStaff }) {
  const [settings, setSettings] = useState({});
  const [view, setView] = useState('home');
  const [form, setForm] = useState({ check_in: day(1), check_out: day(2), guests: 2 });
  const [results, setResults] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState(null);
  const [booking, setBooking] = useState({ name: '', phone: '', email: '', promo: '', requests: '' });
  const [confirmed, setConfirmed] = useState(null);
  const [lookup, setLookup] = useState({ reference: '', phone: '' });
  const [myBooking, setMyBooking] = useState(null);
  const [reqForm, setReqForm] = useState({ kind: 'cancellation', reason: '', amount: '' });
  const shellRef = useRef(null);

  useEffect(() => { let alive = true; supabase.rpc('arena_public_settings').then(({ data }) => { if (alive && data && typeof data === 'object') setSettings(data); }).catch(() => {}); return () => { alive = false; }; }, []);

  // Reveal-on-scroll (same as the reference app); falls back to visible everywhere.
  useEffect(() => {
    const root = shellRef.current;
    if (!root) return;
    const els = root.querySelectorAll('.g-reveal');
    if (!('IntersectionObserver' in window)) { els.forEach(el => el.classList.add('g-in')); return; }
    const io = new IntersectionObserver(entries => entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('g-in'); io.unobserve(e.target); } }), { threshold: 0.12 });
    els.forEach(el => io.observe(el));
    return () => io.disconnect();
  }, [view]);

  const hotelName = settings.hotel_name || 'Arena Hotel';
  const phone = digitsOnly(settings.phone);

  async function search(e) {
    e?.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const { data, error } = await supabase.rpc('arena_search_availability', { p_check_in: form.check_in, p_check_out: form.check_out, p_guests: Number(form.guests) });
      if (error) throw error;
      setResults(data || []); setView('results');
    } catch (err) { setError(friendlyError(err)); } finally { setBusy(false); }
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
      setConfirmed(data[0]); setSelected(null); setResults(null); setView('home');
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

  const goManage = () => { setConfirmed(null); setMyBooking(null); setView('manage'); };
  const goHome = () => { setView('home'); setConfirmed(null); };
  const scrollToSearch = () => document.getElementById('g-search')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const nights = nightsBetween(form.check_in, form.check_out);
  const estimated = selected && nights > 0 ? nights * Number(selected.from_rate) : 0;
  const cancelPolicy = settings.cancellation_policy || 'Free cancellation until 24 hours before check-in. Refunds are returned to the original payment method.';
  const refundPolicy = settings.refund_policy || 'Approved refunds are processed back to the original payment method by the hotel.';
  const marqueePills = [
    [Sparkles, 'Instant confirmation', 'no hidden fees'], [BedDouble, 'Live availability', 'real room list'],
    [Star, 'Best direct rate', 'book direct'], [Zap, 'Manage anytime', 'reference + phone'],
    [Clock, 'Flexible dates', '14-day calendar'], [Tag, 'Promo codes', 'applied at booking'],
  ];
  const tiles = [
    { cls: 't-search', Icon: Search, b: 'Find a room', s: 'Check live availability', go: scrollToSearch },
    { cls: 't-manage', Icon: KeyRound, b: 'My booking', s: 'Lookup, cancel, refunds', go: goManage },
    ...(phone ? [{ cls: 't-call', Icon: Phone, b: 'Call now', s: settings.phone, go: () => { window.location.href = `tel:${phone}`; } }] : []),
    ...(phone ? [{ cls: 't-wa', Icon: MessageCircle, b: 'WhatsApp', s: 'Chat with the front desk', go: () => window.open(`https://wa.me/${phone}?text=${encodeURIComponent(`Hello ${hotelName}, I found you through your website.`)}`, '_blank', 'noopener') }] : []),
    ...(settings.address ? [{ cls: 't-dir', Icon: MapPin, b: 'Directions', s: 'Open in Google Maps', go: () => window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(settings.address)}`, '_blank', 'noopener') }] : []),
    { cls: 't-staff', Icon: ShieldCheck, b: 'Staff sign-in', s: 'Connected workspace', go: onStaff },
    { cls: 't-demo', Icon: LayoutGrid, b: 'Demo workspace', s: 'Try it risk-free', go: onDemo },
  ];

  return (
    <div className="guest-shell" ref={shellRef}>
      <div className="guest-bg" aria-hidden="true"><i /><i /><i /></div>
      <div className="g-app">

        <header className="g-topbar g-enter">
          <button className="g-brand" onClick={goHome}>
            <span className="g-logo-mini"><img src="/hotel.jpg" alt="" /></span>
            <span className="g-brand-name">{hotelName}</span>
          </button>
          <span className="g-pill"><i className="g-dot" /><b>Open</b><span className="g-pill-long">· online booking</span></span>
          <div className="g-top-actions">
            <button className="g-icon-btn" aria-label="Demo workspace" title="Demo workspace" onClick={onDemo}><LayoutGrid size={18} /></button>
            <button className="g-icon-btn" aria-label="Staff sign-in" title="Staff sign-in" onClick={onStaff}><ShieldCheck size={18} /></button>
          </div>
        </header>

        {(error || notice) && <div className={error ? 'g-toast error' : 'g-toast'} role="status">{error || notice}</div>}

        {view === 'home' && !confirmed && (
          <>
            <section className="g-hero">
              <div className="g-avatar g-enter" style={{ ['--i']: 1 }}>
                <span className="wave" /><span className="wave" /><span className="wave" /><span className="ring" />
                <span className="logo"><img src="/hotel.jpg" alt={hotelName} /></span>
              </div>
              <span className="g-cat g-enter" style={{ ['--i']: 2 }}><Hotel size={15} /> Hotel · direct booking</span>
              <h1 className="g-grad-text g-enter" style={{ ['--i']: 3 }}>{hotelName}</h1>
              <p className="g-alt g-enter" style={{ ['--i']: 3 }}>{settings.tagline || 'Your hotel, in harmony.'}</p>
              <span className="g-typer g-enter" style={{ ['--i']: 4 }} aria-hidden="true">
                <b>Live availability, right now.</b><b>Book in under a minute.</b><b>Manage your stay, anytime.</b>
                <span className="caret" />
              </span>
              <div className="g-hero-meta g-enter" style={{ ['--i']: 5 }}>
                {settings.address && <span className="g-chip-static"><MapPin size={14} /> {settings.address}</span>}
                {settings.phone && <span className="g-chip-static"><Phone size={14} /> {settings.phone}</span>}
                <span className="g-chip-static"><Clock size={14} /> {settings.checkin_time ? `Check-in ${settings.checkin_time}` : 'Check-in from 12:00'}</span>
              </div>
              <div className="g-cta g-enter" style={{ ['--i']: 6 }}>
                <button className="btn btn-primary btn-shine g-full" disabled={busy} onClick={search}>{busy ? 'Searching…' : 'Search rooms'}</button>
                <button className="btn btn-secondary g-full" onClick={goManage}><KeyRound size={17} /> Manage booking</button>
              </div>
            </section>

            <div className="g-marquee" aria-hidden="true">
              <div className="g-marquee-track">
                {[...marqueePills, ...marqueePills].map(([Icon, t, s], i) => <span className="g-svc-pill" key={i}><Icon className="ic" size={16} /> {t} <em>{s}</em></span>)}
              </div>
            </div>

            <section className="g-section g-reveal">
              <div className="g-section-head"><h2>Quick actions</h2></div>
              <div className="g-tiles">
                {tiles.map(({ cls, Icon, b, s, go }) => (
                  <button className={'g-tile ' + cls} key={b} onClick={go}>
                    <span className="bubble"><Icon className="ic" /></span>
                    <b>{b}</b><small>{s}</small>
                    <span className="go"><ChevronRight className="ic" /></span>
                  </button>
                ))}
              </div>
            </section>

            <section className="g-section g-reveal" id="g-search">
              <div className="g-section-head"><h2>Check availability</h2></div>
              <form className="g-card g-search-grid" onSubmit={search}>
                <label className="g-field">Check-in
                  <input type="date" aria-label="Check-in date" min={day(0)} value={form.check_in} onChange={e => setForm({ ...form, check_in: e.target.value })} required />
                </label>
                <label className="g-field">Check-out
                  <input type="date" aria-label="Check-out date" min={form.check_in} value={form.check_out} onChange={e => setForm({ ...form, check_out: e.target.value })} required />
                </label>
                <label className="g-field">Guests
                  <select aria-label="Guests" value={form.guests} onChange={e => setForm({ ...form, guests: e.target.value })}>
                    {[1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n} {n === 1 ? 'guest' : 'guests'}</option>)}
                  </select>
                </label>
                <div className="g-field g-full" style={{ display: 'block' }}>
                  <button className="btn btn-primary btn-shine btn-block" disabled={busy} style={{ marginTop: 6 }}>{busy ? 'Searching…' : 'Search availability'}</button>
                </div>
                <p className="g-form-note g-full">{settings.checkin_time ? `Check-in from ${settings.checkin_time}` : 'Check-in from 12:00'}{settings.checkout_time ? ` · Check-out by ${settings.checkout_time}` : ' · Check-out by 11:00'} · No card charged online</p>
              </form>
            </section>

            <section className="g-section g-reveal">
              <div className="g-section-head"><h2>Stay policies</h2></div>
              <ul className="g-policy-list">
                <li className="g-today"><span><b>Check-in</b></span><span>{settings.checkin_time || '12:00 onwards'} <em>Daily</em></span></li>
                <li><span><b>Check-out</b></span><span>{settings.checkout_time || 'by 11:00'}</span></li>
              </ul>
              <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
                <div className="g-policy-text"><b>Cancellation</b>{cancelPolicy}</div>
                <div className="g-policy-text"><b>Refunds</b>{refundPolicy}</div>
              </div>
            </section>
          </>
        )}

        {view === 'home' && confirmed && (
          <section className="g-confirm g-enter">
            <svg className="g-check-anim" viewBox="0 0 76 76" aria-hidden="true"><circle cx="38" cy="38" r="35" /><path d="M23 39 l11 11 l19 -22" /></svg>
            <h1>Booking confirmed</h1>
            <p>Present this reference at the front desk. Your details are below.</p>
            <div className="g-ref-card"><span>Booking reference</span><strong>{confirmed.reference}</strong></div>
            <div className="g-detail-grid">
              <div><span>Stay</span><b>{form.check_in} → {form.check_out}</b></div>
              <div><span>Nights</span><b>{confirmed.nights}</b></div>
              <div><span>Rate per night</span><b>{money(confirmed.nightly_rate)}</b></div>
              {Number(confirmed.discount) > 0 && <div><span>Promo discount</span><b>−{money(confirmed.discount)}</b></div>}
              <div><span>Total to pay at hotel</span><b>{money(confirmed.total)}</b></div>
            </div>
            <div className="g-confirm-actions">
              <button className="btn btn-primary btn-shine" onClick={goManage}>Manage this booking</button>
              <button className="btn btn-secondary" onClick={() => { setConfirmed(null); setBooking({ name: '', phone: '', email: '', promo: '', requests: '' }); }}>Book another room</button>
            </div>
          </section>
        )}

        {view === 'results' && (
          <section className="g-section g-results">
            <button className="g-back" onClick={goHome}><ArrowLeft size={15} /> New search</button>
            <h1>Available rooms <span>{form.check_in} → {form.check_out} · {form.guests} guests</span></h1>
            {!results?.length ? (
              <div className="g-empty"><p>No rooms match these dates and guest count.</p><button className="btn btn-secondary" onClick={goHome}>Change dates</button></div>
            ) : (
              <div className="g-svc-list" style={{ marginTop: 16 }}>
                {results.map(r => (
                  <article className="g-svc" key={r.room_type}>
                    <div className={'g-svc-ic' + (r.photo_url ? ' has-photo' : '')} style={r.photo_url ? { backgroundImage: `url(${r.photo_url})` } : undefined}>
                      {!r.photo_url && <BedDouble className="ic" />}
                    </div>
                    <div>
                      <div className="g-svc-name">{r.room_type}</div>
                      <div className="g-svc-meta">Up to {r.capacity} guests{r.amenities ? ` · ${r.amenities}` : ''}</div>
                      <div className="g-svc-price"><b>{money(r.from_rate)}</b><small>/ night</small></div>
                    </div>
                    <div className="g-svc-side">
                      <span className="g-chip-ok">{r.available_count} left</span>
                      <button className="g-add" onClick={() => { setSelected(r); setError(''); }}>Book</button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {view === 'manage' && (
          <section className="g-section g-manage">
            <h1>Manage your booking</h1>
            <p>Enter the reference from your confirmation and the phone number used to book. No account needed.</p>
            <form className="g-card g-lookup" onSubmit={lookupBooking}>
              <label className="g-field">Booking reference<input aria-label="Booking reference" placeholder="AH-XXXXXXXX" value={lookup.reference} onChange={e => setLookup({ ...lookup, reference: e.target.value })} required /></label>
              <label className="g-field">Phone number<input aria-label="Booking phone number" placeholder="Phone number used to book" value={lookup.phone} onChange={e => setLookup({ ...lookup, phone: e.target.value })} required /></label>
              <button className="btn btn-primary btn-shine" disabled={busy}>{busy ? 'Checking…' : 'Find booking'}</button>
            </form>

            {myBooking && (
              <article className="g-card g-booking-card">
                <div className="g-booking-head">
                  <div><span>Reference</span><strong>{myBooking.reference}</strong></div>
                  <span className={'g-status-chip' + (myBooking.status === 'cancelled' ? ' warn' : '')}>{String(myBooking.status || '').replaceAll('_', ' ')}</span>
                </div>
                <div className="g-detail-grid">
                  <div><span>Guest</span><b>{myBooking.guest_name}</b></div>
                  <div><span>Room</span><b>{myBooking.room_number || '—'} · {myBooking.room_type}</b></div>
                  <div><span>Stay</span><b>{myBooking.check_in} → {myBooking.check_out}</b></div>
                  <div><span>Guests</span><b>{myBooking.guests}</b></div>
                  <div><span>Total</span><b>{money(myBooking.total)}</b></div>
                  <div><span>Paid</span><b>{money(myBooking.net_paid)}</b></div>
                  <div><span>Balance</span><b>{money(myBooking.balance)}</b></div>
                </div>
                {myBooking.requests && <p className="g-special"><b>Special requests:</b> {myBooking.requests}</p>}

                {Array.isArray(myBooking.guest_requests) && myBooking.guest_requests.length > 0 && (
                  <div className="g-req-list">
                    <h3>Your requests</h3>
                    {myBooking.guest_requests.map((r, i) => (
                      <div className="g-req-row" key={i}>
                        <span className={'g-req-status ' + r.status}>{r.status}</span>
                        <div><strong>{r.kind === 'cancellation' ? 'Cancellation' : 'Refund'} request</strong>
                          <small>{new Date(r.created_at).toLocaleDateString('en-IN')}{r.amount ? ` · ${money(r.amount)}` : ''}</small>
                          {r.staff_note && <em>Hotel: {r.staff_note}</em>}</div>
                      </div>
                    ))}
                  </div>
                )}

                {['confirmed', 'checked_in'].includes(myBooking.status) && (
                  <form className="g-req-form" onSubmit={submitRequest}>
                    <h3>Need to change plans?</h3>
                    <label className="g-field">Request
                      <select aria-label="Request type" value={reqForm.kind} onChange={e => setReqForm({ ...reqForm, kind: e.target.value })}>
                        <option value="cancellation">Cancel this booking</option>
                        <option value="refund">Refund request</option>
                      </select>
                    </label>
                    {reqForm.kind === 'refund' && <label className="g-field">Amount (₹)
                      <input aria-label="Refund amount" type="number" min="1" step="0.01" placeholder="Requested refund amount" value={reqForm.amount} onChange={e => setReqForm({ ...reqForm, amount: e.target.value })} />
                    </label>}
                    <label className="g-field">Reason
                      <textarea aria-label="Request reason" minLength={10} maxLength={500} placeholder="Tell the hotel why (at least 10 characters)" value={reqForm.reason} onChange={e => setReqForm({ ...reqForm, reason: e.target.value })} required />
                    </label>
                    <p className="g-policy-note"><b>Cancellation policy:</b> {cancelPolicy} <b>Refunds:</b> {refundPolicy}</p>
                    <div><button className="btn btn-secondary" disabled={busy}>{busy ? 'Sending…' : 'Send request to hotel'}</button></div>
                  </form>
                )}
              </article>
            )}
          </section>
        )}

        {selected && view === 'results' && (
          <div className="g-sheet-wrap">
            <div className="g-sheet-bg" onMouseDown={() => setSelected(null)} />
            <div className="g-sheet" role="dialog" aria-modal="true" aria-label="Confirm booking">
              <div className="g-sheet-grip" />
              <button className="g-sheet-x" aria-label="Close" onClick={() => setSelected(null)}>✕</button>
              <h2>Confirm your stay</h2>
              <form className="g-form" onSubmit={submitBooking}>
                <div className="g-summary">
                  <span>{selected.room_type} · {form.check_in} → {form.check_out} · {nights} nights</span>
                  <strong>{money(estimated)}{booking.promo ? ' (before promo)' : ''}</strong>
                </div>
                <label className="g-field">Your name<input aria-label="Guest name" value={booking.name} onChange={e => setBooking({ ...booking, name: e.target.value })} required minLength={2} /></label>
                <label className="g-field">Phone number<input aria-label="Phone number" inputMode="tel" value={booking.phone} onChange={e => setBooking({ ...booking, phone: e.target.value })} required /></label>
                <label className="g-field">Email (optional)<input aria-label="Email" type="email" value={booking.email} onChange={e => setBooking({ ...booking, email: e.target.value })} /></label>
                <label className="g-field"><Tag size={14} style={{ verticalAlign: -2, marginRight: 5 }} />Promo code (optional)<input aria-label="Promo code" placeholder="e.g. WELCOME10" value={booking.promo} onChange={e => setBooking({ ...booking, promo: e.target.value })} /></label>
                <label className="g-field">Special requests (optional)<textarea aria-label="Special requests" maxLength={500} placeholder="Early arrival, extra pillows…" value={booking.requests} onChange={e => setBooking({ ...booking, requests: e.target.value })} /></label>
                <p className="g-policy-note">Payment is collected at the hotel. {cancelPolicy}</p>
                <div className="g-sheet-actions">
                  <button type="button" className="btn btn-secondary" onClick={() => setSelected(null)}>Back</button>
                  <button className="btn btn-primary btn-shine" disabled={busy}>{busy ? 'Booking…' : 'Confirm booking'}</button>
                </div>
              </form>
            </div>
          </div>
        )}

        <footer className="g-footer">
          <b>{hotelName}</b>
          {settings.address && <span>{settings.address}</span>}
          {settings.phone && <span>{settings.phone}</span>}
          {settings.email && <span>{settings.email}</span>}
          <div className="g-footer-links">
            <button onClick={onDemo}>Demo workspace</button>
            <button onClick={onStaff}>Staff sign-in</button>
          </div>
          <small>Website bookings are confirmed instantly by the hotel's live room list. No card is charged online.</small>
        </footer>
      </div>
    </div>
  );
}
