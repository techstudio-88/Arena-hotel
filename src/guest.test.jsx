// @vitest-environment jsdom
import React from 'react';
import { beforeEach, afterEach, it, expect, vi } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const state = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ rpc: (...args) => state.rpc(...args) }) }));
import { GuestWebsite } from './GuestWebsite.jsx';

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  state.rpc.mockReset();
  state.rpc.mockImplementation(name => {
    if (name === 'arena_public_settings') return Promise.resolve({ data: { hotel_name: 'Test Hotel', tagline: 'Stay easy.', phone: '9876543210' }, error: null });
    return Promise.resolve({ data: null, error: null });
  });
});
afterEach(cleanup);

it('searches availability and creates a website booking with a reference', async () => {
  state.rpc.mockImplementation(name => {
    if (name === 'arena_public_settings') return Promise.resolve({ data: { hotel_name: 'Test Hotel' }, error: null });
    if (name === 'arena_search_availability') return Promise.resolve({ data: [{ room_type: 'Deluxe Room', capacity: 2, amenities: 'AC, TV', photo_url: null, from_rate: 3200, available_count: 2 }], error: null });
    if (name === 'arena_create_website_booking') return Promise.resolve({ data: [{ reference: 'AH-DEMO123', booking_id: 'b1', nightly_rate: 3200, nights: 1, discount: 0, total: 3200 }], error: null });
    return Promise.resolve({ data: null, error: null });
  });
  const user = userEvent.setup();
  render(<GuestWebsite onDemo={() => {}} onStaff={() => {}} />);
  await user.click(screen.getByRole('button', { name: /search rooms/i }));
  expect(await screen.findByText('Deluxe Room')).toBeTruthy();
  expect(screen.getByText('₹3,200')).toBeTruthy();
  expect(screen.getByText('2 left')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Book' }));
  const dialog = screen.getByRole('dialog');
  await user.type(within(dialog).getByLabelText('Guest name'), 'Website Guest');
  await user.type(within(dialog).getByLabelText('Phone number'), '9876543210');
  await user.click(within(dialog).getByRole('button', { name: /confirm booking/i }));
  expect(await screen.findByText('Booking confirmed')).toBeTruthy();
  expect(screen.getByText('AH-DEMO123')).toBeTruthy();
  const createCall = state.rpc.mock.calls.find(c => c[0] === 'arena_create_website_booking');
  expect(createCall[1]).toMatchObject({ p_room_type: 'Deluxe Room', p_name: 'Website Guest', p_phone: '9876543210' });
});

it('looks up a booking and sends a cancellation request to the hotel', async () => {
  const booking = {
    reference: 'AH-LOOKUP1', guest_name: 'Lookup Guest', status: 'confirmed', check_in: '2027-01-10', check_out: '2027-01-12',
    guests: 2, requests: '', room_type: 'Deluxe Room', room_number: '101', nightly_rate: 3200, nights: 2, total: 6400, net_paid: 0, balance: 6400,
    guest_requests: [],
  };
  let lookups = 0;
  state.rpc.mockImplementation((name, args) => {
    if (name === 'arena_lookup_booking') { lookups++; return Promise.resolve({ data: lookups === 1 ? booking : { ...booking, guest_requests: [{ kind: 'cancellation', status: 'pending', created_at: '2027-01-01T10:00:00Z', amount: null, reason: 'Plans changed suddenly', staff_note: '' }] }, error: null }); }
    if (name === 'arena_submit_guest_request') { expect(args).toMatchObject({ p_reference: 'AH-LOOKUP1', p_kind: 'cancellation' }); return Promise.resolve({ data: 'req-1', error: null }); }
    return Promise.resolve({ data: null, error: null });
  });
  const user = userEvent.setup();
  render(<GuestWebsite onDemo={() => {}} onStaff={() => {}} />);
  await user.click(screen.getByRole('button', { name: /manage booking/i }));
  await user.type(screen.getByLabelText('Booking reference'), 'AH-LOOKUP1');
  await user.type(screen.getByLabelText('Booking phone number'), '9876543210');
  await user.click(screen.getByRole('button', { name: /find booking/i }));
  expect(await screen.findByText('Lookup Guest')).toBeTruthy();
  expect(screen.getByText(/AH-LOOKUP1/)).toBeTruthy();
  await user.type(screen.getByLabelText('Request reason'), 'Plans changed suddenly');
  await user.click(screen.getByRole('button', { name: /send request to hotel/i }));
  expect(await screen.findByText(/Cancellation request sent to the hotel/i)).toBeTruthy();
  expect(await screen.findByText('Your requests')).toBeTruthy();
});

it('shows a friendly message when the booking RPCs are not deployed yet', async () => {
  state.rpc.mockImplementation(name => {
    if (name === 'arena_public_settings') return Promise.resolve({ data: {}, error: null });
    if (name === 'arena_search_availability') return Promise.resolve({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.arena_search_availability' } });
    return Promise.resolve({ data: null, error: null });
  });
  const user = userEvent.setup();
  render(<GuestWebsite onDemo={() => {}} onStaff={() => {}} />);
  await user.click(screen.getByRole('button', { name: /search rooms/i }));
  expect(await screen.findByText(/Online booking is not connected yet\. Please call the hotel/i)).toBeTruthy();
});

it('offers staff and demo entry links in the footer', () => {
  render(<GuestWebsite onDemo={() => {}} onStaff={() => {}} />);
  const staff = screen.getByRole('link', { name: /staff login/i });
  expect(staff.getAttribute('href')).toBe('/staff');
  const demo = screen.getByRole('link', { name: /demo workspace/i });
  expect(demo.getAttribute('href')).toBe('/demo');
});
