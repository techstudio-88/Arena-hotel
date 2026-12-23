// @vitest-environment jsdom
import React from 'react';
import { afterEach, it, expect, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ServicePanel } from './StaffService';
afterEach(cleanup);
const menu=[{id:'tea',name:'Tea',price:25,available:true},{id:'off',name:'Unavailable dish',price:100,available:false}];
const bookings=[{id:'stay',status:'checked_in',room_id:1,guest_name:'Test Guest'},{id:'future',status:'confirmed',room_id:2,guest_name:'Future Guest'}];
const rooms=[{id:1,number:'101'},{id:2,number:'102'}];
const order={id:'order',room_number:'101',item_name:'Tea',unit_price:25,quantity:2,status:'new',note:'No sugar',created_at:'2026-01-01T00:00:00Z'};
it('creates an order only from available menu and checked-in bookings',async()=>{
 const run=vi.fn().mockResolvedValue(true),user=userEvent.setup();render(<ServicePanel role="reception" bookings={bookings} rooms={rooms} menu={menu} orders={[]} run={run}/>);
 expect(screen.queryByRole('option',{name:/Future Guest/})).toBeNull();expect(screen.queryByRole('option',{name:/Unavailable dish/})).toBeNull();
 await user.selectOptions(screen.getByLabelText('Checked-in room'),'stay');await user.selectOptions(screen.getByLabelText('Menu item'),'tea');await user.clear(screen.getByLabelText('Quantity'));await user.type(screen.getByLabelText('Quantity'),'2');await user.type(screen.getByLabelText('Kitchen note'),'No sugar');await user.click(screen.getByRole('button',{name:'Place order'}));
 await waitFor(()=>expect(run).toHaveBeenCalledWith('arena_create_service_order',{p_booking:'stay',p_item:'tea',p_quantity:2,p_note:'No sugar'}));
});
it('limits kitchen actions and never displays guest information',async()=>{
 const run=vi.fn(),user=userEvent.setup();render(<ServicePanel role="kitchen" bookings={[]} rooms={[]} menu={menu} orders={[order]} run={run}/>);
 expect(screen.queryByText('Test Guest')).toBeNull();expect(screen.queryByRole('button',{name:'Cancel'})).toBeNull();expect(screen.queryByRole('button',{name:'Add item'})).toBeNull();
 await user.click(screen.getByRole('button',{name:'Prepare'}));expect(run).toHaveBeenCalledWith('arena_update_service_order',{p_order:'order',p_status:'preparing'});
});
it('allows only the manager to create menu items',async()=>{
 const run=vi.fn().mockResolvedValue(true),user=userEvent.setup();render(<ServicePanel role="manager" bookings={[]} rooms={[]} menu={[]} orders={[]} run={run}/>);
 await user.click(screen.getByRole('button',{name:'Add item'}));await user.type(screen.getByLabelText('Item name'),'Tea');await user.type(screen.getByLabelText('Price per item (₹)'),'25');await user.click(screen.getByRole('button',{name:'Save menu item'}));
 await waitFor(()=>expect(run).toHaveBeenCalledWith('arena_save_menu',{p_id:null,p_name:'Tea',p_price:25,p_available:true}));
});
it('requires a reason when a manager cancels a preparing order',async()=>{
 const run=vi.fn().mockResolvedValue(true),user=userEvent.setup();render(<ServicePanel role="manager" bookings={bookings} rooms={rooms} menu={menu} orders={[{...order,status:'preparing'}]} run={run}/>);
 await user.click(screen.getByRole('button',{name:'Cancel preparing order'}));await user.type(screen.getByLabelText('Reason for cancelling order'),'Made by mistake');await user.click(screen.getByRole('button',{name:'Confirm cancellation'}));
 expect(run).toHaveBeenCalledWith('arena_cancel_preparing_order',{p_order:'order',p_reason:'Made by mistake'});
});
