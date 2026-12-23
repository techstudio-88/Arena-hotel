// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { VerifyForm, EditBookingForm, IssueForm, DailyReport, dailyMovements } from './StaffOperations';

afterEach(cleanup);
const booking={id:'booking-1',room_id:1,check_in:'2026-12-15',check_out:'2026-12-17',guests:2,status:'confirmed',nightly_rate:3200};
const rooms=[{id:1,number:'101',room_type:'Deluxe',nightly_rate:3200},{id:2,number:'102',room_type:'Suite',nightly_rate:6000}];
describe('connected operations',()=>{
 it('requires an explicit in-person verification before recording document type',async()=>{
  const user=userEvent.setup(),run=vi.fn();render(<VerifyForm booking={booking} busy={false} run={run}/>);
  const save=screen.getByRole('button',{name:'Save verification'});expect(save.disabled).toBe(true);
  await user.selectOptions(screen.getByLabelText('Document type'),'voter_id');
  await user.click(screen.getByRole('checkbox'));await user.click(save);
  expect(run).toHaveBeenCalledWith('arena_verify_guest',{p_booking:'booking-1',p_document_type:'voter_id'});
 });
 it('submits reservation edits with a reason to the server',async()=>{
  const user=userEvent.setup(),run=vi.fn();render(<EditBookingForm booking={booking} rooms={rooms} busy={false} run={run}/>);
  await user.selectOptions(screen.getByLabelText('Room'),'2');
  await user.type(screen.getByLabelText('Reason for change'),'Guest requested suite');
  await user.click(screen.getByRole('button',{name:'Save changes'}));
  expect(run).toHaveBeenCalledWith('arena_edit_booking',expect.objectContaining({p_room:2,p_reason:'Guest requested suite'}));
 });
 it('prevents UI changes to room and check-in for an in-house stay',()=>{
  render(<EditBookingForm booking={{...booking,status:'checked_in'}} rooms={rooms} busy={false} run={()=>{}}/>);
  expect(screen.getByLabelText('Room').disabled).toBe(true);expect(screen.getByLabelText('Check-in').disabled).toBe(true);
  expect(screen.getByRole('button',{name:'Voice input for Room'}).disabled).toBe(true);
 });
 it('reports a maintenance issue to the selected room',async()=>{
  const user=userEvent.setup(),run=vi.fn();render(<IssueForm rooms={rooms} busy={false} run={run}/>);
  await user.selectOptions(screen.getByLabelText('Room'),'2');await user.type(screen.getByLabelText('Issue description'),'Leaking tap');await user.click(screen.getByRole('button',{name:'Report issue'}));
  expect(run).toHaveBeenCalledWith('arena_report_issue',{p_room:2,p_description:'Leaking tap'});
 });
 it('labels the daily report as a limited snapshot rather than a reconciled cash close',()=>{
  render(<DailyReport bookings={[]} payments={[]}/>);expect(screen.getByText(/not a reconciled cash close/i)).toBeTruthy();
 });
});

it('assigns refunds to the original method and their own India-local date in paise',()=>{
 const payments=[{id:'p',amount:'100.10',method:'upi',created_at:'2026-01-01T17:00:00Z'},{id:'p2',amount:'12.05',method:'cash',created_at:'2026-01-01T20:00:00Z'}];
 const refunds=[{payment_id:'p',amount:'20.01',created_at:'2026-01-01T20:00:00Z'},{payment_id:'missing',amount:'1.05',created_at:'2026-01-01T20:00:00Z'}];
 const result=dailyMovements('2026-01-02',payments,refunds);
 expect(result.upi).toEqual({received:0,refunded:2001});expect(result.cash).toEqual({received:1205,refunded:0});expect(result.unknown.refunded).toBe(105);
});
