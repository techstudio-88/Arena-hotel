// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from './main.jsx';

beforeEach(() => localStorage.clear());
afterEach(() => cleanup());

describe('hotel demo flows', () => {
  it('prevents overlapping reservations and saves a valid one', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /new reservation/i }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Guest name'), 'Test Guest');
    await user.type(within(dialog).getByLabelText('Phone number'), '9876543000');
    expect(within(dialog).getByLabelText('Room').value).toBe('106');
    await user.selectOptions(within(dialog).getByLabelText('Room'), '101');
    await user.click(within(dialog).getByRole('button', { name: /create reservation/i }));
    expect(within(dialog).getByText(/already booked/i)).toBeTruthy();
    await user.selectOptions(within(dialog).getByLabelText('Room'), '104');
    await user.click(within(dialog).getByRole('button', { name: /create reservation/i }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Reservations' }));
    expect(screen.getByText('Test Guest')).toBeTruthy();
    expect(JSON.parse(localStorage.getItem('arena-hotel-demo-v1')).bookings.some(b => b.name === 'Test Guest')).toBe(true);
  });

  it('checks in an arrival and updates room status', async () => {
    const user = userEvent.setup();
    render(<App />);
    const row = screen.getByText('Neha Verma').closest('tr');
    await user.click(within(row).getByRole('button', { name: /check in/i }));
    expect(JSON.parse(localStorage.getItem('arena-hotel-demo-v1')).bookings.find(b => b.name === 'Neha Verma').status).toBe('Checked in');
    await user.click(screen.getByRole('button', { name: 'Room board' }));
    expect(screen.getByRole('button', { name: /room 103/i }).textContent).toContain('Occupied');
  });

  it('records a payment and marks a checked-out room dirty', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Reservations' }));
    await user.click(screen.getByText('Rohan Mehta'));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /check out guest/i }));
    expect(screen.getByRole('dialog').textContent).toContain('Balance due');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /save payment/i }));
    await user.click(screen.getByText('Rohan Mehta'));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /check out guest/i }));
    const state = JSON.parse(localStorage.getItem('arena-hotel-demo-v1'));
    expect(state.bookings.find(b => b.name === 'Rohan Mehta').status).toBe('Checked out');
    expect(state.rooms.find(r => r.id === '102').clean).toBe('Dirty');
  });

  it('adds a delivered service order to the linked guest balance', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Room service' }));
    await user.click(screen.getByRole('button', { name: /mark delivered/i }));
    const state = JSON.parse(localStorage.getItem('arena-hotel-demo-v1'));
    expect(state.orders[0].status).toBe('Delivered');
    await user.click(screen.getByRole('button', { name: 'Billing' }));
    const row = screen.getByText('Ananya Sharma').closest('tr');
    expect(row.textContent).toContain('₹7,050');
  });

  it('switches visible demo panels without presenting it as security', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.selectOptions(screen.getByLabelText('SWITCH PANEL DEMO'), 'Kitchen');
    expect(screen.getByRole('heading', { name: 'Room service' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reservations' })).toBeNull();
    expect(screen.getByText(/not access control/i)).toBeTruthy();
  });

  it('offers a known guest phone only after an explicit choice', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /new reservation/i }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Guest name'), 'Neha Verma');
    expect(within(dialog).getByLabelText('Phone number').value).toBe('');
    await user.click(within(dialog).getByRole('button', {name: /use saved phone/i}));
    expect(within(dialog).getByLabelText('Phone number').value).toBe('9876543214');
  });

  it('does not check out a guest while an order is unfinished', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', {name:'Reservations'}));
    await user.click(screen.getByText('Ananya Sharma'));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /check out guest/i }));
    expect(screen.getByText(/finish the room service order/i)).toBeTruthy();
    expect(JSON.parse(localStorage.getItem('arena-hotel-demo-v1')).bookings.find(b=>b.name==='Ananya Sharma').status).toBe('Checked in');
  });

  it('updates housekeeping and persists it', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Housekeeping/ }));
    await user.selectOptions(screen.getByLabelText('Update room 104'), 'Clean');
    expect(JSON.parse(localStorage.getItem('arena-hotel-demo-v1')).rooms.find(r => r.id === '104').clean).toBe('Clean');
  });
});
