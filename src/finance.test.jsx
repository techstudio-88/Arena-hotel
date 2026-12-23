// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {bookingTotals} from './finance';
import {AdjustmentForm,RefundForm,FinanceStatement,CashCloseForm,CashAmendForm,CashSummary} from './StaffFinance';
const booking={id:'b1',room_id:1,guest_name:'Demo Guest',check_in:'2026-12-15',check_out:'2026-12-17',nightly_rate:100,status:'checked_in'};
const payments=[{id:'p1',booking_id:'b1',amount:150,method:'cash',created_at:new Date().toISOString()}];
const adjustments=[{id:'a1',booking_id:'b1',kind:'charge',amount:10.05,description:'Extra bed'},{id:'a2',booking_id:'b1',kind:'discount',amount:5.01,description:'Courtesy'}];
const refunds=[{id:'r1',booking_id:'b1',payment_id:'p1',amount:20.02,created_at:new Date().toISOString()}];
afterEach(cleanup);
describe('connected billing prototype',()=>{
 it('calculates totals and refunds in paise',()=>{
  expect(bookingTotals(booking,adjustments,payments,refunds)).toEqual({room:200,extra:10.05,discounts:5.01,total:205.04,received:150,refunded:20.02,netPaid:129.98,balance:75.06});
 });
 it('shows a transparent statement rather than claiming a GST invoice',()=>{
  render(<FinanceStatement booking={booking} rooms={[{id:1,number:'101'}]} adjustments={adjustments} payments={payments} refunds={refunds} isManager={false}/>);
  expect(screen.getByText('NOT A TAX INVOICE')).toBeTruthy();expect(screen.getByText('₹205.04')).toBeTruthy();expect(screen.getByText('₹75.06')).toBeTruthy();expect(screen.queryByRole('button',{name:'Record refund'})).toBeNull();
 });
 it('sends a manager adjustment with its reason',async()=>{
  const user=userEvent.setup(),run=vi.fn();render(<AdjustmentForm booking={booking} busy={false} run={run}/>);
  await user.selectOptions(screen.getByLabelText('Adjustment type'),'discount');await user.type(screen.getByLabelText('Amount (₹)'),'10.25');await user.type(screen.getByLabelText('Description or reason'),'Courtesy');await user.click(screen.getByRole('button',{name:'Save adjustment'}));
  expect(run).toHaveBeenCalledWith('arena_add_adjustment',{p_booking:'b1',p_kind:'discount',p_description:'Courtesy',p_amount:10.25});
 });
 it('records a refund against its original payment',async()=>{
  const user=userEvent.setup(),run=vi.fn();render(<RefundForm payment={payments[0]} remaining={129.98} busy={false} run={run}/>);
  await user.type(screen.getByLabelText('Reason'),'Guest courtesy');await user.click(screen.getByRole('button',{name:'Record refund'}));expect(run).toHaveBeenCalledWith('arena_record_refund',{p_payment:'p1',p_amount:129.98,p_reason:'Guest courtesy'});
 });
 it('shows expected versus counted cash after closing',()=>{
  const d=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  render(<CashSummary payments={payments} refunds={refunds} closes={[{day:d,opening_cash:100,cash_received:150,cash_refunded:20.02,counted_cash:230}]} isManager={true}/>);
  expect(screen.getByText('₹229.98')).toBeTruthy();expect(screen.getByText('₹0.02')).toBeTruthy();expect(screen.queryByRole('button',{name:'Close drawer'})).toBeNull();
 });
 it('asks for confirmation before an irreversible daily cash close',async()=>{
  const user=userEvent.setup(),run=vi.fn(),confirm=vi.spyOn(window,'confirm').mockReturnValue(true);render(<CashCloseForm busy={false} run={run}/>);
  await user.click(screen.getByRole('button',{name:'Close cash drawer'}));expect(confirm).toHaveBeenCalled();expect(run).toHaveBeenCalledWith('arena_close_cash',{p_opening:0,p_counted:0,p_note:''});confirm.mockRestore();
 });
 it('records a reasoned correction while preserving the original cash close',async()=>{
  const user=userEvent.setup(),run=vi.fn(),confirm=vi.spyOn(window,'confirm').mockReturnValue(true),d=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  render(<CashAmendForm close={{day:d,opening_cash:100,counted_cash:230}} busy={false} run={run}/>);
  await user.clear(screen.getByLabelText('Opening cash (₹)'));await user.type(screen.getByLabelText('Opening cash (₹)'),'120');await user.type(screen.getByLabelText('Reason'),'Count corrected');
  await user.click(screen.getByRole('button',{name:'Save correction'}));expect(confirm).toHaveBeenCalled();expect(run).toHaveBeenCalledWith('arena_amend_cash_close',{p_day:d,p_opening:120,p_counted:230,p_reason:'Count corrected'});confirm.mockRestore();
 });
});
