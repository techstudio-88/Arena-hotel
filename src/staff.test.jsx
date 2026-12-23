// @vitest-environment jsdom
import React from 'react';
import { beforeEach, afterEach, it, expect, vi } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const state=vi.hoisted(()=>({role:'manager',rpc:vi.fn(),session:{user:{id:'user-1',email:'staff@example.test'}},rows:null,failTable:null}));
vi.mock('@supabase/supabase-js',()=>({createClient:()=>({
 auth:{getSession:()=>Promise.resolve({data:{session:state.session}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:()=>Promise.resolve(),signInWithPassword:()=>Promise.resolve({error:null})},
 from:(table)=>({select:()=>{const rows=state.rows?.[table]??(table==='arena_rooms'?[{id:1,number:'101',room_type:'Deluxe',nightly_rate:100,housekeeping:'clean'}]:[]);const builder={order:()=>builder,range:(start,end)=>Promise.resolve(state.failTable===table?{error:{message:'Network error'}}:{data:rows.slice(start,end+1),error:null}),limit:()=>Promise.resolve({data:[],error:null})};return {eq:()=>({maybeSingle:()=>Promise.resolve({data:state.role?{role:state.role}:null,error:null})}),order:()=>builder}}}),
 rpc:(...args)=>state.rpc(...args)
})}));
import { StaffApp, readAll } from './StaffApp.jsx';
beforeEach(()=>{state.role='manager';state.rows=null;state.failTable=null;state.rpc.mockReset();state.rpc.mockResolvedValue({error:null});});
afterEach(cleanup);
it('shows the connected manager workspace and sends room changes through the RPC',async()=>{
 const user=userEvent.setup();render(<StaffApp onBack={()=>{}}/>);
 await screen.findByText(/connected core/i);
 await user.click(screen.getByRole('button',{name:'Rooms'}));
 expect(screen.getByText('Room 101')).toBeTruthy();
 await user.click(screen.getByRole('button',{name:/Add room/i}));
 await user.type(screen.getByLabelText('Room number'),'102');
 await user.click(screen.getByRole('button',{name:'Save room'}));
 await waitFor(()=>expect(state.rpc).toHaveBeenCalledWith('arena_add_room',{p_number:'102',p_type:'Deluxe Room',p_rate:3200,p_capacity:2,p_amenities:''}));
});
it('does not present booking or payments navigation to housekeeping',async()=>{
 state.role='housekeeping';render(<StaffApp onBack={()=>{}}/>);
 await screen.findByText(/connected core/i);
 expect(screen.getByRole('button',{name:'Housekeeping'})).toBeTruthy();
 expect(screen.queryByRole('button',{name:'Reservations'})).toBeNull();
 expect(screen.queryByRole('button',{name:'Payments'})).toBeNull();
});
it('shows server errors inside the open form',async()=>{
 state.rpc.mockImplementation(name=>Promise.resolve(name==='arena_list_staff'?{data:[],error:null}:{error:{message:'Duplicate room'}}));const user=userEvent.setup();render(<StaffApp onBack={()=>{}}/>);
 await screen.findByText(/connected core/i);await user.click(screen.getByRole('button',{name:'Rooms'}));await user.click(screen.getByRole('button',{name:/Add room/i}));
 await user.type(screen.getByLabelText('Room number'),'101');await user.click(screen.getByRole('button',{name:'Save room'}));
 const dialog=screen.getByRole('dialog');await waitFor(()=>expect(dialog.textContent).toContain('Duplicate room'));
});

it('loads every page rather than silently truncating financial data',async()=>{
 state.rows={arena_payments:Array.from({length:1001},(_,i)=>({id:i}))};
 const result=await readAll('arena_payments','created_at',true);
 expect(result.data).toHaveLength(1001);
});
it('hides operational screens if a required page fails to load',async()=>{
 state.failTable='arena_payments';render(<StaffApp onBack={()=>{}}/>);
 expect(await screen.findByText(/Unable to load complete data/i)).toBeTruthy();
 expect(screen.getByText('Workspace unavailable')).toBeTruthy();
 expect(screen.queryByText(/connected core/i)).toBeNull();
});
it('keeps the refresh failure visible after a successful write',async()=>{
 state.rpc.mockImplementation(name=>{if(name==='arena_add_room')state.failTable='arena_payments';return Promise.resolve({data:[],error:null})});
 const user=userEvent.setup();render(<StaffApp onBack={()=>{}}/>);
 await screen.findByText(/connected core/i);await user.click(screen.getByRole('button',{name:'Rooms'}));await user.click(screen.getByRole('button',{name:/Add room/i}));
 await user.type(screen.getByLabelText('Room number'),'102');await user.click(screen.getByRole('button',{name:'Save room'}));
 expect(await screen.findByText(/Unable to load complete data/i)).toBeTruthy();
 expect(screen.getByText('Workspace unavailable')).toBeTruthy();
 expect(screen.queryByText('Saved successfully.')).toBeNull();
});
it('lets managers update a room rate with a reason',async()=>{
 const user=userEvent.setup();render(<StaffApp onBack={()=>{}}/>);await screen.findByText(/connected core/i);await user.click(screen.getByRole('button',{name:'Rooms'}));await user.click(screen.getByRole('button',{name:'Edit details'}));
 await user.clear(screen.getByLabelText('Rate per night (₹)'));await user.type(screen.getByLabelText('Rate per night (₹)'),'125.50');await user.type(screen.getByLabelText('Reason for change'),'Annual update');await user.click(screen.getByRole('button',{name:'Save room details'}));
 expect(state.rpc).toHaveBeenCalledWith('arena_update_room_details',{p_room:1,p_type:'Deluxe',p_rate:125.5,p_reason:'Annual update',p_capacity:2,p_amenities:''});
});
it('does not offer room rate editing to housekeeping',async()=>{
 state.role='housekeeping';const user=userEvent.setup();render(<StaffApp onBack={()=>{}}/>);await screen.findByText(/connected core/i);await user.click(screen.getByRole('button',{name:'Rooms'}));expect(screen.queryByRole('button',{name:'Edit details'})).toBeNull();
});
it('warns before blocking a room with an active reservation',async()=>{
 state.rows={arena_bookings:[{id:'b1',room_id:1,check_in:'2026-01-01',check_out:'2026-01-02',nightly_rate:100,status:'confirmed'}]};const confirm=vi.spyOn(window,'confirm').mockReturnValue(false);const user=userEvent.setup();render(<StaffApp onBack={()=>{}}/>);await screen.findByText(/connected core/i);await user.click(screen.getByRole('button',{name:'Housekeeping'}));await user.selectOptions(screen.getByLabelText('Housekeeping status for room 101'),'out_of_order');
 expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/will not move guests/));expect(state.rpc).not.toHaveBeenCalledWith('arena_set_housekeeping',expect.anything());confirm.mockRestore();
});

it('polls role-scoped alerts, allows sound setup, and marks an alert read',async()=>{
 state.rpc.mockImplementation((name)=>name==='arena_list_alerts'?Promise.resolve({data:[{id:12,title:'Cleaning needed',message:'A room needs cleaning.',target_page:'Housekeeping',created_at:'2026-12-15T12:00:00Z',is_read:false}],error:null}):Promise.resolve({data:null,error:null}));
 const user=userEvent.setup();render(<StaffApp onBack={()=>{}}/>);await screen.findByText(/connected core/i);
 await user.click(screen.getByRole('button',{name:/Staff alerts, 1 unread/i}));expect(screen.getByText('Cleaning needed · New')).toBeTruthy();
 await user.click(screen.getByRole('button',{name:'Enable sound & test'}));expect(screen.getByRole('status').textContent).toMatch(/Sound enabled|Sound blocked|Sound is blocked|not supported/i);
 await user.click(screen.getByText('Cleaning needed · New'));await waitFor(()=>expect(state.rpc).toHaveBeenCalledWith('arena_read_alert',{p_id:12}));await waitFor(()=>expect(screen.getByRole('button',{name:/Staff alerts, 0 unread/i})).toBeTruthy());
});
it('shows the 14-day calendar with active bookings',async()=>{
 state.rows={arena_bookings:[{id:'b1',guest_name:'Chart Guest',room_id:1,check_in:new Date().toISOString().slice(0,10),check_out:new Date(Date.now()+3*86400000).toISOString().slice(0,10),status:'confirmed',guest_phone:'9000000001'}]};
 const user=userEvent.setup();render(<StaffApp onBack={()=>{}}/>);await screen.findByText(/connected core/i);
 await user.click(screen.getByRole('button',{name:'Reservations'}));
 await user.click(screen.getByRole('button',{name:'14-day calendar'}));
 expect(await screen.findByText('Chart Guest')).toBeTruthy();
 expect(screen.getByText(/14-day calendar/)).toBeTruthy();
});
it('lists pending guest requests and sends an approval decision',async()=>{
 state.rows={arena_guest_requests:[{id:'req-1',booking_id:'b1',kind:'cancellation',reason:'Family emergency, cannot travel',amount:null,status:'pending',created_at:'2027-01-01T10:00:00Z'}],
  arena_bookings:[{id:'b1',guest_name:'Requesting Guest',reference:'AH-REQ1',check_in:'2027-02-01',check_out:'2027-02-03'}]};
 vi.spyOn(window,'confirm').mockReturnValue(true);
 const user=userEvent.setup();render(<StaffApp onBack={()=>{}}/>);await screen.findByText(/connected core/i);
 await user.click(screen.getByRole('button',{name:'Requests'}));
 expect(await screen.findByText(/Family emergency, cannot travel/)).toBeTruthy();
 expect(screen.getByText(/Requesting Guest/)).toBeTruthy();
 await user.click(screen.getByRole('button',{name:'Approve'}));
 await waitFor(()=>expect(state.rpc).toHaveBeenCalledWith('arena_decide_guest_request',{p_id:'req-1',p_decision:'approved',p_note:''}));
 window.confirm.mockRestore();
});
it('shows the guest directory grouped by phone number',async()=>{
 state.rows={arena_bookings:[
  {id:'b1',guest_name:'Repeat Guest',guest_phone:'9111111111',status:'checked_out',check_in:'2027-01-01',check_out:'2027-01-03',room_id:1},
  {id:'b2',guest_name:'Repeat Guest',guest_phone:'9111111111',status:'confirmed',check_in:'2027-03-01',check_out:'2027-03-04',room_id:1}],
  arena_payments:[{id:'p1',booking_id:'b1',amount:5000,created_at:'2027-01-02T10:00:00Z'}],arena_refunds:[]};
 const user=userEvent.setup();render(<StaffApp onBack={()=>{}}/>);await screen.findByText(/connected core/i);
 await user.click(screen.getByRole('button',{name:'Guests'}));
 expect(await screen.findByText('Repeat Guest')).toBeTruthy();
 expect(screen.getByText('9111111111')).toBeTruthy();
 expect(screen.getByText('2')).toBeTruthy();
});
it('opens hotel settings and promo codes for the manager',async()=>{
 state.rows={arena_settings:[{key:'hotel_name',value:'Arena Hotel'}],arena_promo_codes:[{code:'WELCOME10',kind:'percent',value:10,valid_from:'2027-01-01',valid_to:null,max_uses:null,used_count:0,active:true}]};
 const user=userEvent.setup();render(<StaffApp onBack={()=>{}}/>);await screen.findByText(/connected core/i);
 await user.click(screen.getByRole('button',{name:'Settings'}));
 expect(await screen.findByText('Hotel settings')).toBeTruthy();
 expect(screen.getByLabelText('Hotel name').value).toBe('Arena Hotel');
 expect(screen.getByText('Promo codes')).toBeTruthy();
 expect(screen.getByText('WELCOME10')).toBeTruthy();
});
