import React, {useState} from 'react';
import VoiceField from './VoiceField';

const money=n=>'₹'+Number(n||0).toLocaleString('en-IN',{maximumFractionDigits:2});
const label=s=>String(s).replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());

function MenuForm({item,busy,run,onCancel}) {
 const [name,setName]=useState(item?.name||''), [price,setPrice]=useState(item?String(item.price):''), [available,setAvailable]=useState(item?.available??true);
 return <form onSubmit={e=>{e.preventDefault();run('arena_save_menu',{p_id:item?.id||null,p_name:name,p_price:Number(price),p_available:available}).then(ok=>{if(ok)onCancel()})}}>
  <div className="form-grid"><VoiceField label="Item name"><input required minLength="2" maxLength="100" value={name} onChange={e=>setName(e.target.value)}/></VoiceField><VoiceField label="Price per item (₹)"><input required type="number" min="0.01" max="10000000" step="0.01" value={price} onChange={e=>setPrice(e.target.value)}/></VoiceField></div>
  <label className="staff-checkbox"><input type="checkbox" checked={available} onChange={e=>setAvailable(e.target.checked)}/> Available for new orders</label>
  <div className="staff-actions"><button className="btn" disabled={busy}>Save menu item</button><button type="button" disabled={busy} onClick={onCancel}>Cancel</button></div>
 </form>
}
function NewOrder({bookings,rooms,menu,busy,run}) {
 const active=bookings.filter(b=>b.status==='checked_in'), available=menu.filter(m=>m.available);
 const [booking,setBooking]=useState(''),[item,setItem]=useState(''),[quantity,setQuantity]=useState('1'),[note,setNote]=useState('');
 const chosen=available.find(m=>m.id===item);
 return <form onSubmit={e=>{e.preventDefault();run('arena_create_service_order',{p_booking:booking,p_item:item,p_quantity:Number(quantity),p_note:note}).then(ok=>{if(ok){setItem('');setNote('');setQuantity('1')}})}}>
  <p>Orders can be placed only for checked-in rooms. One menu item per order; add another order for a different item.</p><div className="form-grid">
  <VoiceField label="Checked-in room"><select required value={booking} onChange={e=>setBooking(e.target.value)}><option value="">Select room</option>{active.map(b=><option key={b.id} value={b.id}>Room {rooms.find(r=>r.id===b.room_id)?.number||'—'} · {b.guest_name}</option>)}</select></VoiceField>
  <VoiceField label="Menu item"><select required value={item} onChange={e=>setItem(e.target.value)}><option value="">Select item</option>{available.map(m=><option key={m.id} value={m.id}>{m.name} · {money(m.price)}</option>)}</select></VoiceField>
  <VoiceField label="Quantity"><input required type="number" min="1" max="20" step="1" value={quantity} onChange={e=>setQuantity(e.target.value)}/></VoiceField>
  <VoiceField label="Kitchen note"><input maxLength="200" value={note} onChange={e=>setNote(e.target.value)} placeholder="Optional"/></VoiceField></div>
  <p className="hint">{chosen?`Total ${money(Number(chosen.price)*Number(quantity))}. `:''}Tax is not calculated. Delivered orders are added to the room statement.</p>
  <button className="btn" disabled={busy||!booking||!chosen}>Place order</button>
 </form>
}
export function ServicePanel({role,bookings,rooms,menu,orders,busy,run}) {
 const [editing,setEditing]=useState(null),[cancelling,setCancelling]=useState(null),[cancelReason,setCancelReason]=useState(''); const isFront=['manager','reception'].includes(role), isKitchen=['manager','kitchen'].includes(role);
 const ordered=[...orders].sort((a,b)=>Number(['delivered','cancelled'].includes(a.status))-Number(['delivered','cancelled'].includes(b.status)) || String(b.created_at).localeCompare(String(a.created_at)));
 return <>
  {isFront&&<div className="staff-card"><h2>New room service order</h2>{!menu.some(m=>m.available)?<p>There are no available menu items. Ask a manager to add one.</p>:!bookings.some(b=>b.status==='checked_in')?<p>No checked-in rooms are available for orders.</p>:<NewOrder bookings={bookings} rooms={rooms} menu={menu} busy={busy} run={run}/>}</div>}
  <div className="staff-card"><h2>Room service orders <span className="count-bubble">{orders.filter(o=>['new','preparing'].includes(o.status)).length} open</span></h2><p>New → preparing → delivered. Complete or cancel open orders before checkout. Only a manager can cancel after preparation starts, with a reason. Delivered charges are recorded automatically.</p>{!ordered.length?<p>No orders yet.</p>:<div className="table-wrap"><table><thead><tr><th>ROOM</th><th>ITEM</th><th>NOTE</th><th>AMOUNT</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>{ordered.map(o=><tr key={o.id}><td>{o.room_number}</td><td>{o.item_name} × {o.quantity}</td><td>{o.note||'—'}</td><td>{money(Number(o.unit_price)*o.quantity)}</td><td>{label(o.status)}</td><td><div className="staff-actions">{isKitchen&&o.status==='new'&&<button disabled={busy} onClick={()=>run('arena_update_service_order',{p_order:o.id,p_status:'preparing'})}>Prepare</button>}{isKitchen&&o.status==='preparing'&&<button disabled={busy} onClick={()=>{if(window.confirm('Mark delivered and add this charge to the room?'))run('arena_update_service_order',{p_order:o.id,p_status:'delivered'})}}>Mark delivered</button>}{role==='manager'&&o.status==='preparing'&&<button disabled={busy} onClick={()=>{setCancelling(o);setCancelReason('')}}>Cancel preparing order</button>}{isFront&&o.status==='new'&&<button disabled={busy} onClick={()=>{if(window.confirm('Cancel this order?'))run('arena_update_service_order',{p_order:o.id,p_status:'cancelled'})}}>Cancel</button>}</div></td></tr>)}</tbody></table></div>}{cancelling&&role==='manager'&&<form onSubmit={e=>{e.preventDefault();run('arena_cancel_preparing_order',{p_order:cancelling.id,p_reason:cancelReason}).then(ok=>{if(ok)setCancelling(null)})}}><p>Cancel {cancelling.item_name} for room {cancelling.room_number}. This will not add a charge.</p><VoiceField label="Reason for cancelling order"><input required minLength="5" maxLength="200" value={cancelReason} onChange={e=>setCancelReason(e.target.value)}/></VoiceField><div className="staff-actions"><button className="btn" disabled={busy}>Confirm cancellation</button><button type="button" disabled={busy} onClick={()=>setCancelling(null)}>Keep order</button></div></form>}</div>
  {role==='manager'&&<div className="staff-card"><div className="panel-head"><div><h2>Menu</h2><p>Prices are captured when an order is placed. Changes do not affect existing orders.</p></div>{!editing&&<button className="btn" onClick={()=>setEditing({})}>Add item</button>}</div>{editing&&<MenuForm key={editing.id||'new'} item={editing.id?editing:null} busy={busy} run={run} onCancel={()=>setEditing(null)}/>}<div className="task-list">{menu.map(m=><div className="task-row" key={m.id}><div className="task-name"><strong>{m.name}</strong><span>{money(m.price)} · {m.available?'Available':'Unavailable'}</span></div><button disabled={busy} onClick={()=>setEditing(m)}>Edit</button></div>)}</div>{!menu.length&&<p>No menu items yet.</p>}</div>}
 </>;
}
