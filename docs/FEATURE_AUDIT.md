# Feature audit — requested feature list vs. what exists

Every item from the requested feature list, checked against the codebase. ✅ = implemented and covered by tests, ⏳ = code complete but waiting on the pending database migration (see bottom), ❌ = deliberately not built (with reason).

## 1. Guest website & booking ✅ (⏳ migration)

- Public website is now the **default entry** of the app (`src/GuestWebsite.jsx`), with mode switches to the demo workspace and staff sign-in.
- **Live availability search**: check-in / check-out / guests → server-checked room types with capacity, amenities, photo and "N left" counts (`arena_search_availability`).
- **Online booking**: name, phone, optional email, promo code, special requests → confirmed instantly with a booking reference (`AH-…`) (`arena_create_website_booking`). No card is charged online; payment happens at the hotel.
- **Manage booking** (no account needed): lookup by reference + phone (`arena_lookup_booking`) shows status, room, totals, paid and balance.
- **Guest cancellation / refund requests** from the manage page (`arena_submit_guest_request`), with status shown after staff decide them.
- Hotel contact details, check-in/out times and policies are rendered from saved settings; a friendly "call the hotel" message appears if the portal RPCs are not deployed yet.

## 2. Admin dashboard ✅

- Overview keeps its existing cards (rooms, in-house, confirmed, pending balance) and adds: **occupancy %**, **arrivals today**, **departures today**, **pending guest requests**, and a **7-day recorded-revenue bar chart** (payments − refunds, India time).
- Role-scoped: kitchen/accountant views unchanged; money figures stay behind `canRead`.

## 3. Reservations ✅ (⏳ migration for reference column)

- Existing flows preserved: create with server-side overlap prevention, edit with reason, verify-ID gate for check-in, check-in / check-out, cancel-with-refunds-first, statement, payments.
- New: **booking reference column** in the list (set by trigger for every booking, including website bookings).
- New: **14-day tape calendar** (List ⇄ 14-day calendar toggle) — rows are rooms, bars are active bookings, click → statement. Website bookings appear here automatically.
- Booking source now includes `Website`.

## 4. Room management ✅ (⏳ migration for new fields/RPCs)

- Existing preserved: directory, manager-only add/edit with audited reason, housekeeping statuses, out-of-order warning with active reservations.
- New: **capacity (1–10 guests)**, **amenities text**, **photo link** on room add/edit; shown on cards and used by availability search.
- New: **bulk room creation** (prefix + start + count, one server call, duplicates skipped) — Rooms → Bulk add.

## 5. Guest management ✅ (⏳ migration)

- Existing preserved: guest details on every booking, ID-verification attestation (type + staff/time only).
- New: **Guests page — guest directory** grouped by phone: total stays, completed stays, recorded spend (payments − refunds), last stay.
- New: **VIP flag + notes** per guest (`arena_guest_profiles`), editable by manager/reception, with audit.

## 6. Payments & refunds ✅

- Existing preserved and unchanged: manual payment records (cash/UPI/card/bank), refunds tied to the original payment with remaining-amount limits, payment history on the statement, daily report by method, cash drawer close + corrections.
- ❌ Real payment processing / gateway — external account + professional review required; nothing is simulated.

## 7. Pricing & offers ✅ (⏳ migration for promo codes)

- Existing preserved: per-room nightly rates, manager-only rate edits with reason, extra charges and discounts (charge/discount adjustments) with overpayment guards.
- New: **promo codes** (percent or flat ₹, validity dates, usage limits) managed on the Settings page and applied automatically to website bookings (discount recorded as an audited adjustment).
- ❌ GST/tax calculation — stays user-handled; the statement remains **NOT A TAX INVOICE**.

## 8. Invoice ✅ (with limits)

- Printable room **account statement** now headed with the hotel's own **name, address and phone** from settings, plus special requests line.
- Still explicitly **NOT A TAX INVOICE**; taxes excluded; legal/tax invoicing remains user-handled externally.

## 9. Settings ✅ (⏳ migration)

- Demo keeps its own property name/photo settings (unchanged).
- New staff **Settings page** (manager): hotel name, tagline, address, phone, email, check-in/out times, cancellation policy, refund policy — saved field-by-field through manager-only RPCs and shown on the public website and statement.

## 10. Database & infrastructure ✅ (⏳ one migration pending)

- Existing preserved: Supabase Postgres, RLS + security-definer RPCs with role checks, audit log, exclusion-constraint overlap protection, India-day cash close + audited corrections, staff alerts, JSON export (not a backup), paginated loading with fail-closed UI, polling refresh.
- New schema (in the pending migration): settings, promo codes, guest profiles, guest requests, booking reference/email/requests columns, room capacity/amenities/photo, public portal RPCs.
- ❌ Still not built (documented gates): automatic backup/restore, closed-app push notifications, payment gateway, legal/compliance review — all require external accounts or professional review.

## Existing features kept

Demo workspace (localStorage panels, photos, voice, panel switcher, autofill, notifications), staff workspace (auth, roles, housekeeping, maintenance, room service/kitchen, operations, team, reports, activity, alerts, cash close), and all six test suites remain in place — `npm test` passes **44/44** and `npm run build` succeeds.

---

## ⏳ Pending: guest-portal migration must be applied

`supabase/migrations/20261217150000_arena_guest_portal.sql` is written but **not yet applied**: the connected Supabase account no longer has access to project `kmstqmuhphtxiguinywh` (list/get return 403/absent — the user must restore project/organization access, then reconnect).

Until it is applied:

- The staff app still works: the new pages load as empty (only "not found" errors are tolerated, any other load error still fails closed).
- The guest website shows the friendly "Online booking is not connected yet. Please call the hotel." message on search.

After access is restored the migration should be applied first; everything else is already deployed in code.
