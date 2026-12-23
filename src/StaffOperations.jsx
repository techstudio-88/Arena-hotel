import React, {useState} from 'react';
import VoiceField from './VoiceField';
import {indiaDate,paise,rupees,formatMoney} from './finance';

const money = n => '₹'+Number(n||0).toLocaleString('en-IN',{maximumFractionDigits:2});
const statusLabel = s => String(s||'').replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());

export function VerifyForm({booking,busy,run}) {
 const [type,setType]=useState('passport'),[confirmed,setConfirmed]=useState(false);
 return <form onSubmit={e=>{e.preventDefault();if(confirmed)run('arena_verify_guest',{p_booking:booking.id,p_document_type:type})}}>
  <p className="hint">Verify the lead guest's original ID in person. This records an attestation, not the details of accompanying guests. Only the document type and verification record are saved—do not enter ID numbers or upload copies here.</p>
  <VoiceField label="Document type"><select value={type} onChange={e=>setType(e.target.value)}><option value="passport">Passport</option><option value="driving_licence">Driving licence</option><option value="voter_id">Voter ID</option><option value="other">Other permitted ID</option></select></VoiceField>
  <label className="staff-checkbox"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I have checked the guest’s ID in person.</label>
  <div className="modal-actions"><button className="btn" disabled={busy||!confirmed}>Save verification</button></div>
 </form>
}

export function EditBookingForm({booking,rooms,busy,run}) {
 const [f,set]=useState({room:String(booking.room_id),checkin:booking.check_in,checkout:booking.check_out,guests:String(booking.guests),reason:''});
 const occupied=booking.status==='checked_in', selected=rooms.find(r=>String(r.id)===f.room);
 return <form onSubmit={e=>{e.preventDefault();run('arena_edit_booking',{p_booking:booking.id,p_room:Number(f.room),p_check_in:f.checkin,p_check_out:f.checkout,p_guests:Number(f.guests),p_reason:f.reason})}}>
  <p className="hint">{occupied?'An in-house stay can only be extended in the same room.':'Change room or dates. Changing room uses its current nightly rate. Availability and existing payments are checked before saving.'}</p>
  <div className="form-grid"><VoiceField label="Room"><select value={f.room} disabled={occupied} onChange={e=>set({...f,room:e.target.value})}>{rooms.map(r=><option key={r.id} value={r.id}>Room {r.number} · {r.room_type} · {money(r.nightly_rate)}/night</option>)}</select></VoiceField>
  <VoiceField label="Guests"><input type="number" required min="1" max="10" value={f.guests} onChange={e=>set({...f,guests:e.target.value})}/></VoiceField>
  <VoiceField label="Check-in"><input type="date" required disabled={occupied} value={f.checkin} onChange={e=>set({...f,checkin:e.target.value})}/></VoiceField>
  <VoiceField label="Check-out"><input type="date" required min={occupied?booking.check_out:undefined} value={f.checkout} onChange={e=>set({...f,checkout:e.target.value})}/></VoiceField>
  <VoiceField label="Reason for change"><input required minLength="5" value={f.reason} onChange={e=>set({...f,reason:e.target.value})} placeholder="e.g. Guest extended stay"/></VoiceField></div>
  <div className="total-line"><span>Nightly room rate · excludes tax</span><strong>{money(Number(f.room)===booking.room_id?booking.nightly_rate:selected?.nightly_rate)}</strong></div>
  <div className="modal-actions"><button className="btn" disabled={busy}>Save changes</button></div>
 </form>
}

export function IssueForm({rooms,busy,run}) {
 const [room,setRoom]=useState(String(rooms[0]?.id||'')),[description,setDescription]=useState('');
 return <form onSubmit={e=>{e.preventDefault();run('arena_report_issue',{p_room:Number(room),p_description:description})}}>
  <div className="form-grid"><VoiceField label="Room"><select required value={room} onChange={e=>setRoom(e.target.value)}><option value="">Select room</option>{rooms.map(r=><option key={r.id} value={r.id}>Room {r.number}</option>)}</select></VoiceField>
  <VoiceField label="Issue description"><input required minLength="3" maxLength="500" value={description} onChange={e=>setDescription(e.target.value)} placeholder="e.g. Air conditioner not working"/></VoiceField></div>
  <p className="hint">Reporting does not automatically block a room. A manager can mark it out of order in Housekeeping.</p><div className="modal-actions"><button className="btn" disabled={busy||!room}>Report issue</button></div>
 </form>
}

export function TeamPanel({members,busy,run,currentUser}) {
 const [email,setEmail]=useState(''),[role,setRole]=useState('reception');
 return <div className="staff-card"><h2>Team access</h2><p>Grant access to an existing Supabase Auth account. An administrator must create the login first; no passwords are entered here.</p>
  <form className="team-form" onSubmit={e=>{e.preventDefault();run('arena_manage_staff',{p_email:email,p_role:role,p_active:true}).then(ok=>{if(ok)setEmail('')})}}><VoiceField label="Existing staff email"><input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="staff@example.com"/></VoiceField><VoiceField label="Role"><select value={role} onChange={e=>setRole(e.target.value)}>{['manager','reception','housekeeping','kitchen','accountant'].map(r=><option key={r} value={r}>{statusLabel(r)}</option>)}</select></VoiceField><button className="btn" disabled={busy}>Grant access</button></form>
  {!members.length?<p>No staff members to show.</p>:<div className="table-wrap"><table><thead><tr><th>ACCOUNT</th><th>ROLE</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>{members.map(m=><tr key={m.user_id}><td>{m.email}</td><td>{statusLabel(m.role)}</td><td>{m.active?'Active':'Disabled'}</td><td><div className="staff-actions">{m.user_id!==currentUser&&<><select aria-label={'Role for '+m.email} value={m.role} disabled={busy} onChange={e=>run('arena_manage_staff',{p_email:m.email,p_role:e.target.value,p_active:m.active})}>{['manager','reception','housekeeping','kitchen','accountant'].map(r=><option key={r} value={r}>{statusLabel(r)}</option>)}</select><button disabled={busy} onClick={()=>{if(window.confirm(`${m.active?'Disable':'Enable'} access for ${m.email}?`))run('arena_manage_staff',{p_email:m.email,p_role:m.role,p_active:!m.active})}}>{m.active?'Disable':'Enable'}</button></>}</div></td></tr>)}</tbody></table></div>}
 </div>
}

export function OperationsPanel({rooms,tasks,issues,members,role,busy,run,onReport}) {
 const byRoom=id=>rooms.find(r=>r.id===id)?.number||'—';
 const active=tasks.filter(t=>t.status!=='done');
 return <><div className="staff-card"><h2>Cleaning tasks <span className="count-bubble">{active.length} open</span></h2><p>Checkout creates a task. Update the room status in Housekeeping when work starts or finishes.</p>{!active.length?<p>No cleaning tasks pending.</p>:<div className="task-list">{active.map(t=><div className="task-row" key={t.id}><div className="task-name"><strong>Room {byRoom(t.room_id)}</strong><span>{statusLabel(t.status)}</span></div>{role==='manager'?<select aria-label={'Assign cleaning task for room '+byRoom(t.room_id)} value={t.assigned_to||''} disabled={busy} onChange={e=>run('arena_assign_task',{p_task:t.id,p_user:e.target.value||null})}><option value="">Unassigned</option>{members.filter(m=>m.active&&['manager','housekeeping'].includes(m.role)).map(m=><option key={m.user_id} value={m.user_id}>{m.email}</option>)}</select>:<span className="badge gray">{t.assigned_to?'Assigned':'Unassigned'}</span>}</div>)}</div>}</div>
  <div className="staff-card"><div className="panel-head"><div><h2>Maintenance issues</h2><p>Resolving an issue does not automatically reopen a blocked room. A manager must review it.</p></div><button className="btn" onClick={onReport}>Report issue</button></div>{!issues.length?<p>No issues reported.</p>:<div className="table-wrap"><table><thead><tr><th>ROOM</th><th>ISSUE</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>{issues.map(i=><tr key={i.id}><td>{byRoom(i.room_id)}</td><td>{i.description}</td><td>{statusLabel(i.status)}</td><td>{i.status!=='resolved'&&<div className="staff-actions">{i.status==='open'&&<button disabled={busy} onClick={()=>run('arena_update_issue',{p_issue:i.id,p_status:'in_progress'})}>Start</button>}<button disabled={busy} onClick={()=>run('arena_update_issue',{p_issue:i.id,p_status:'resolved'})}>Resolve</button></div>}</td></tr>)}</tbody></table></div>}</div></>
}

// Payments and refunds are reported on their own transaction dates; a refund
// is assigned to the method of the original payment, not the booking date.
export function dailyMovements(date,payments,refunds) {
 const methods=['cash','upi','card','bank'];
 const result=Object.fromEntries([...methods,'unknown'].map(method=>[method,{received:0,refunded:0}]));
 const byId=new Map(payments.map(payment=>[payment.id,payment]));
 for(const p of payments) if(indiaDate(p.created_at)===date) result[methods.includes(p.method)?p.method:'unknown'].received+=paise(p.amount);
 for(const r of refunds) if(indiaDate(r.created_at)===date) {const method=byId.get(r.payment_id)?.method;result[methods.includes(method)?method:'unknown'].refunded+=paise(r.amount)}
 return result;
}
export function DailyReport({bookings,payments,refunds=[]}) {
 const [date,setDate]=useState(indiaDate(new Date()));
 const rows=dailyMovements(date,payments,refunds), methods=['cash','upi','card','bank',...(rows.unknown.received||rows.unknown.refunded?['unknown']:[])];
 const total=Object.values(rows).reduce((a,r)=>({received:a.received+r.received,refunded:a.refunded+r.refunded}),{received:0,refunded:0});
 const counts={arrivals:bookings.filter(b=>b.check_in===date&&b.status!=='cancelled').length,departures:bookings.filter(b=>b.check_out===date&&b.status!=='cancelled').length};
 return <div className="staff-card"><div className="panel-head"><div><h2>Daily snapshot</h2><p>Manual payment and refund records by transaction date (India time). This is not a reconciled cash close or tax report.</p></div><input type="date" aria-label="Report date" value={date} onChange={e=>setDate(e.target.value)} style={{maxWidth:170}}/></div><div className="staff-stats report-inline">{[{label:'Scheduled arrivals',value:counts.arrivals},{label:'Scheduled departures',value:counts.departures},{label:'Payments recorded',value:formatMoney(rupees(total.received))},{label:'Refunds recorded',value:formatMoney(rupees(total.refunded))},{label:'Net recorded',value:formatMoney(rupees(total.received-total.refunded))}].map(x=><div className="stat-card" key={x.label}><div className="stat-top">{x.label}</div><strong>{x.value}</strong></div>)}</div><p className="hint">Arrival and departure counts use current booking status, not a historical snapshot. Payments and refunds are recorded outside the app.</p><h2>Movements by method</h2><div className="table-wrap"><table><thead><tr><th>METHOD</th><th>RECEIVED</th><th>REFUNDED</th><th>NET</th></tr></thead><tbody>{methods.map(m=><tr key={m}><td>{statusLabel(m)}</td><td>{formatMoney(rupees(rows[m].received))}</td><td>{formatMoney(rupees(rows[m].refunded))}</td><td>{formatMoney(rupees(rows[m].received-rows[m].refunded))}</td></tr>)}</tbody></table></div>{(rows.unknown.received||rows.unknown.refunded)?<p className="hint">Some records could not be matched to a payment method. Refresh and investigate before using these totals.</p>:null}</div>
}
