import React, { useState } from 'react';
import { Plus, Ticket, Star } from 'lucide-react';
import VoiceField from './VoiceField';

const money = n => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const label = s => String(s || '').replaceAll('_', ' ').replace(/\b\w/g, c => c.toUpperCase());

// Guest directory: one row per phone number, aggregated from bookings + payments.
export function GuestDirectory({ bookings, payments, refunds, profiles, busy, run }) {
  const [editing, setEditing] = useState(null); // {phone, vip, notes}
  const guests = new Map();
  bookings.forEach(b => {
    const key = b.guest_phone || b.guest_name;
    if (!guests.has(key)) guests.set(key, { phone: b.guest_phone || '—', name: b.guest_name, stays: 0, completed: 0, paid: 0, last: '' });
    const g = guests.get(key);
    g.stays++;
    if (b.status === 'checked_out') g.completed++;
    if (b.check_out > g.last) { g.last = b.check_out; g.name = b.guest_name; }
    g.paid += payments.filter(p => p.booking_id === b.id).reduce((a, p) => a + Number(p.amount), 0)
      - refunds.filter(r => r.booking_id === b.id).reduce((a, r) => a + Number(r.amount), 0);
  });
  const rows = [...guests.values()].sort((a, b) => b.last.localeCompare(a.last));
  if (!rows.length) return <div className="staff-card"><h2>Guest directory</h2><p>No guests yet. Guests appear here after their first reservation.</p></div>;
  return <div className="staff-card"><h2>Guest directory <span className="count-bubble">{rows.length} guests</span></h2>
    <p>Stay history and recorded spending, grouped by phone number.</p>
    {editing && <form className="guest-profile-form" onSubmit={async e => { e.preventDefault(); const ok = await run('arena_save_guest_profile', { p_phone: editing.phone, p_vip: editing.vip, p_notes: editing.notes }); if (ok) setEditing(null); }}>
      <strong>Notes for {editing.phone}</strong>
      <label className="guest-vip-check"><input type="checkbox" checked={editing.vip} onChange={e => setEditing({ ...editing, vip: e.target.checked })} /> VIP guest</label>
      <textarea aria-label="Guest notes" maxLength={500} value={editing.notes} onChange={e => setEditing({ ...editing, notes: e.target.value })} placeholder="Preferences, past issues, loyalty…" />
      <div className="guest-profile-actions"><button type="button" className="btn secondary" onClick={() => setEditing(null)}>Cancel</button><button className="btn" disabled={busy}>Save profile</button></div>
    </form>}
    <div className="table-wrap"><table><thead><tr><th>GUEST</th><th>STAYS</th><th>COMPLETED</th><th>RECORDED SPEND</th><th>LAST STAY</th><th></th></tr></thead>
    <tbody>{rows.map(g => { const p = profiles.find(x => x.phone === g.phone); return <tr key={g.phone}>
      <td><strong>{g.name}</strong><small>{g.phone}</small></td>
      <td>{g.stays}{p?.vip && <span className="badge purple" style={{ marginLeft: 6 }}><Star size={9} /> VIP</span>}</td>
      <td>{g.completed}</td>
      <td>{money(g.paid)}</td>
      <td>{g.last || '—'}</td>
      <td><button className="row-action" onClick={() => setEditing({ phone: g.phone, vip: !!p?.vip, notes: p?.notes || '' })}>Edit notes</button></td>
    </tr>; })}</tbody></table></div>
  </div>;
}

// Inbox for guest-submitted cancellation / refund requests.
export function RequestsInbox({ requests, bookings, busy, run }) {
  const pending = requests.filter(r => r.status === 'pending');
  const decided = requests.filter(r => r.status !== 'pending').slice(0, 10);
  const decide = async (r, decision) => {
    let note = '';
    if (decision === 'rejected') { note = window.prompt('Note for the guest (required, at least 3 characters):') || ''; if (note.trim().length < 3) { window.alert('A note of at least 3 characters is required when rejecting.'); return; } }
    else if (!window.confirm(`${decision === 'approved' ? 'Approve' : 'Process'} this ${r.kind} request?`)) return;
    await run('arena_decide_guest_request', { p_id: r.id, p_decision: decision, p_note: note.trim() });
  };
  return <div className="staff-card"><h2>Guest requests <span className="count-bubble">{pending.length} pending</span></h2>
    <p>Cancellation and refund requests sent by guests from the website. Approving a cancellation with recorded payments is blocked until refunds are recorded.</p>
    {!pending.length ? <p>No pending requests.</p> : <div className="task-list">{pending.map(r => { const b = bookings.find(x => x.id === r.booking_id); return <div className="task-row request-row" key={r.id}>
      <div className="task-icon"><Ticket size={17} /></div>
      <div className="task-name"><strong>{label(r.kind)} · {b?.guest_name || 'Unknown guest'}{b?.reference ? ` (${b.reference})` : ''}</strong>
        <span>{r.reason}</span>
        <small>{new Date(r.created_at).toLocaleString('en-IN')}{r.amount ? ` · ${money(r.amount)}` : ''}{b ? ` · ${b.check_in} → ${b.check_out}` : ''}</small></div>
      <div className="staff-actions"><button className="btn" disabled={busy} onClick={() => decide(r, 'approved')}>Approve</button>
        <button className="btn secondary" disabled={busy} onClick={() => decide(r, 'rejected')}>Reject</button></div>
    </div>; })}</div>}
    {decided.length > 0 && <details className="guest-decided"><summary>Recently decided</summary>{decided.map(r => { const b = bookings.find(x => x.id === r.booking_id); return <div className="audit-entry" key={r.id}><div className="audit-row"><strong>{label(r.kind)} · {b?.guest_name || ''} · {r.status}</strong><span>{r.decided_at ? new Date(r.decided_at).toLocaleString('en-IN') : ''}</span></div>{r.staff_note && <p>{r.staff_note}</p>}</div>; })}</details>}
  </div>;
}

// Manager hotel settings shown on the public website and statement.
const SETTING_FIELDS = [
  ['hotel_name', 'Hotel name'], ['tagline', 'Website tagline'], ['address', 'Address'], ['phone', 'Phone'], ['email', 'Email'],
  ['checkin_time', 'Check-in time'], ['checkout_time', 'Check-out time'],
  ['cancellation_policy', 'Cancellation policy'], ['refund_policy', 'Refund policy'],
];
export function HotelSettings({ settings, busy, run }) {
  const [form, setForm] = useState(() => Object.fromEntries(SETTING_FIELDS.map(([k]) => [k, settings?.[k] || ''])));
  const [saved, setSaved] = useState(false);
  const submit = async e => {
    e.preventDefault(); setSaved(false);
    let changed = 0, failed = false;
    for (const [k] of SETTING_FIELDS) {
      const value = (form[k] ?? '').trim();
      if (value !== String(settings?.[k] ?? '')) { changed++; const ok = await run('arena_save_setting', { p_key: k, p_value: value }); if (!ok) { failed = true; break; } }
    }
    if (!failed && changed) setSaved(true);
    if (!failed && !changed) setSaved(true);
  };
  return <div className="staff-card settings-card"><h2>Hotel settings</h2>
    <p>Shown to guests on the public website. Saved field by field by the server with manager-only access.</p>
    <form onSubmit={submit} className="settings-form">
      <div className="form-grid">{SETTING_FIELDS.map(([k, lbl]) => <VoiceField key={k} label={lbl}>
        {(k === 'cancellation_policy' || k === 'refund_policy' || k === 'tagline')
          ? <textarea aria-label={lbl} maxLength={500} value={form[k]} onChange={e => setForm({ ...form, [k]: e.target.value })} />
          : <input maxLength={200} value={form[k]} onChange={e => setForm({ ...form, [k]: e.target.value })} />}
      </VoiceField>)}</div>
      <div className="modal-actions"><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button>{saved && <span className="hint">Saved.</span>}</div>
    </form>
  </div>;
}

// Promo codes usable on the public website booking form.
export function PromoPanel({ promos, busy, run }) {
  const [f, setF] = useState({ code: '', kind: 'percent', value: '', valid_from: '', valid_to: '', max_uses: '' });
  const submit = async e => {
    e.preventDefault();
    const ok = await run('arena_save_promo', {
      p_code: f.code, p_kind: f.kind, p_value: Number(f.value),
      p_valid_from: f.valid_from || null, p_valid_to: f.valid_to || null, p_max_uses: f.max_uses ? Number(f.max_uses) : null,
    });
    if (ok) setF({ code: '', kind: 'percent', value: '', valid_from: '', valid_to: '', max_uses: '' });
  };
  return <div className="staff-card"><h2>Promo codes <span className="count-bubble">{promos.length}</span></h2>
    <p>Guests enter a code on the website booking form. Percent or flat-rupee discounts, with optional validity dates and usage limits.</p>
    <form onSubmit={submit} className="promo-form">
      <div className="form-grid">
        <VoiceField label="Code"><input required minLength={3} maxLength={20} value={f.code} onChange={e => setF({ ...f, code: e.target.value.toUpperCase() })} placeholder="WELCOME10" /></VoiceField>
        <VoiceField label="Type"><select value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}><option value="percent">% off</option><option value="flat">₹ off</option></select></VoiceField>
        <VoiceField label="Value"><input required type="number" min="0.01" max={f.kind === 'percent' ? 100 : undefined} step="0.01" value={f.value} onChange={e => setF({ ...f, value: e.target.value })} /></VoiceField>
        <VoiceField label="Valid from"><input type="date" value={f.valid_from} onChange={e => setF({ ...f, valid_from: e.target.value })} /></VoiceField>
        <VoiceField label="Valid to"><input type="date" value={f.valid_to} onChange={e => setF({ ...f, valid_to: e.target.value })} /></VoiceField>
        <VoiceField label="Max uses (optional)"><input type="number" min="1" value={f.max_uses} onChange={e => setF({ ...f, max_uses: e.target.value })} /></VoiceField>
      </div>
      <div className="modal-actions"><button className="btn" disabled={busy}><Plus size={14} /> Save promo code</button></div>
    </form>
    {promos.length > 0 && <div className="table-wrap"><table><thead><tr><th>CODE</th><th>DISCOUNT</th><th>VALIDITY</th><th>USES</th><th>STATUS</th><th></th></tr></thead>
      <tbody>{promos.map(p => <tr key={p.code}>
        <td><strong>{p.code}</strong></td>
        <td>{p.kind === 'percent' ? `${p.value}% off` : `${money(p.value)} off`}</td>
        <td>{p.valid_from}{p.valid_to ? ` → ${p.valid_to}` : ' → open'}</td>
        <td>{p.used_count}{p.max_uses ? ` / ${p.max_uses}` : ''}</td>
        <td><span className={'badge ' + (p.active ? 'green' : 'gray')}>{p.active ? 'Active' : 'Off'}</span></td>
        <td><button className="row-action" disabled={busy} onClick={() => { if (window.confirm(`Remove ${p.code}?${p.used_count ? ' It has been used, so it will be switched off instead.' : ''}`)) run('arena_delete_promo', { p_code: p.code }); }}>Remove</button></td>
      </tr>)}</tbody></table></div>}
  </div>;
}

// Bulk room creation: one server call creates a numbered range.
export function BulkRoomForm({ busy, run, onDone }) {
  const [f, setF] = useState({ prefix: '1', start: '10', count: '5', type: 'Deluxe Room', rate: '3200', capacity: '2', amenities: '' });
  const submit = async e => {
    e.preventDefault();
    const ok = await run('arena_add_rooms_bulk', {
      p_prefix: f.prefix, p_start: Number(f.start), p_count: Number(f.count), p_type: f.type,
      p_rate: Number(f.rate), p_capacity: Number(f.capacity), p_amenities: f.amenities,
    });
    if (ok && onDone) onDone();
  };
  return <form className="staff-card bulk-room-form" onSubmit={submit}>
    <h2>Bulk add rooms</h2>
    <p>Creates a range of room numbers in one step, e.g. prefix “1”, start 10, count 5 → 1010, 1011, 1012, 1013, 1014 (prefix + zero-padded number). Existing numbers are skipped.</p>
    <div className="form-grid">
      <VoiceField label="Number prefix"><input maxLength={10} value={f.prefix} onChange={e => setF({ ...f, prefix: e.target.value })} /></VoiceField>
      <VoiceField label="Start number"><input required type="number" min="1" value={f.start} onChange={e => setF({ ...f, start: e.target.value })} /></VoiceField>
      <VoiceField label="How many rooms (1–50)"><input required type="number" min="1" max="50" value={f.count} onChange={e => setF({ ...f, count: e.target.value })} /></VoiceField>
      <VoiceField label="Room type"><input required value={f.type} onChange={e => setF({ ...f, type: e.target.value })} /></VoiceField>
      <VoiceField label="Rate per night (₹)"><input required type="number" min="0" step="0.01" value={f.rate} onChange={e => setF({ ...f, rate: e.target.value })} /></VoiceField>
      <VoiceField label="Capacity (guests)"><input required type="number" min="1" max="10" value={f.capacity} onChange={e => setF({ ...f, capacity: e.target.value })} /></VoiceField>
      <VoiceField label="Amenities (optional)"><input maxLength={500} value={f.amenities} onChange={e => setF({ ...f, amenities: e.target.value })} placeholder="AC, TV, Wi-Fi" /></VoiceField>
    </div>
    <div className="modal-actions"><button type="button" className="btn secondary" onClick={onDone}>Cancel</button><button className="btn" disabled={busy}><Plus size={14} /> Create rooms</button></div>
  </form>;
}
