# Arena Hotel

A hotel-management **prototype** with a public guest website (search, online booking, manage booking), a browser-only demo, and a separately authenticated, limited Supabase-backed staff workspace. The intended feature scope is in [`docs/HOTEL_MVP_FEATURES.md`](docs/HOTEL_MVP_FEATURES.md) and the feature-by-feature verification of the full request list is in [`docs/FEATURE_AUDIT.md`](docs/FEATURE_AUDIT.md). This is **not yet production-ready**; do not enter real guest or payment data.

## Run and test

```sh
npm install
npm run dev
npm test
npm run build
```

Open the preview. The default view is the **public guest website** (availability search, instant booking with a reference, manage-booking lookup, cancellation/refund requests). The browser-only demo lives at **`/demo`** and the connected staff workspace at **`/staff`** (real URLs — refresh and the browser back button work; both have a *View website* / *Back to website* button). The demo and the connected workspace do not share data.

> **Supabase (applied 2026-12-23):** all 12 migrations in `supabase/migrations/` — including the guest portal — are applied to project `ypqzwkbiwnhefqqtqgog` ("Arena hotel"). The frontend uses `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` when set, otherwise the project URL and publishable key are built in as fallbacks. One-time setup completed 2026-12-24: five rooms seeded (101–102 Standard, 201–202 Deluxe, 301 Suite) and the first manager account provisioned with a manager grant (credentials handed to the operator privately); the website search returns live availability. The steps below apply when creating *additional* staff accounts.

## Connected staff workspace: implemented subset

The project has an `arena_*` core schema, with RLS and role-checked database functions. Staff can sign in with a pre-provisioned Supabase Auth account. Active manager/reception users can create single-room bookings, check in, record manual payments and check out; manager can add rooms and update room type or future rates with an audited reason; manager/housekeeping can update cleaning status; manager can view a basic audit list. Check-in requires a staff attestation that the lead guest’s original ID was checked in person; only the document type and staff/time are stored, not a document number or copy. This is not a complete guest registration or proof of legal compliance. Confirmed reservations can be edited, including room or dates, and in-house stays can be extended in the same room; changes require a reason and are checked against existing bookings and payments. Checkout creates a cleaning task; managers can assign tasks to existing staff. Staff can report maintenance issues and track their status; resolved issues do not automatically unblock a room. A manager can grant, change or disable roles for existing Supabase Auth accounts from Team. Manager and reception can create room-service orders for checked-in stays from a manager-maintained menu. Kitchen or manager can mark orders preparing and delivered; delivery adds one charge to the room statement atomically. New orders can be cancelled by reception or manager; a manager can cancel an order in preparation with an audited reason and without creating a charge. Checkout is blocked while orders remain open. Prices do not include calculated GST. Reports show date-filtered gross payments, refunds and net recorded movements by method (India time); they are not reconciled cash closes or tax reports. Accountants have read-only room/booking/payment views. Reservations are protected by a PostgreSQL exclusion constraint against overlapping active bookings. Check-out requires the recorded balance (room charges plus adjustments minus net payments) to be settled and marks the room dirty. Managers can record extra charges, discounts and refunds with reasons; discounts that would create an overpayment require a refund first. Refunds only record money returned outside the app and are tied to the original payment. Paid confirmed bookings can be cancelled only after payments are fully refunded. Data refreshes after an action, when the page regains focus, and approximately every 30 seconds while visible; this is polling, not real-time push. Payment and refund records do **not** process or transfer money. Managers can close the current-day cash drawer with an opening amount and counted amount; after close, cash payments and refunds are blocked until the next day. Managers can add an audited correction to a closed day without reopening the drawer or altering the original close. A printable room statement is explicitly labelled **not a tax invoice**. Managers can export operational records as JSON; this sensitive, unencrypted export excludes Auth accounts, secrets and storage and is **not a complete backup or restore system**. Date checks currently use `Asia/Kolkata`.

RLS denies anonymous access and direct client writes. Manager, reception, housekeeping, accountant and kitchen roles are defined; kitchen can view room service orders and update kitchen progress without access to guest booking details. The browser uses a publishable key only; never use a service-role/secret key in the frontend. Migrations applied to the connected project are in `supabase/migrations/`.

### First staff account setup (manual; no open admin signup)

The first manager account already exists (provisioned 2026-12-24). Additional staff accounts must be provisioned manually: an administrator creates an email/password user through **Supabase Dashboard → Authentication → Users**. Do not send passwords in chat. In the Supabase SQL Editor, grant that *existing* Auth user a role using its actual email, for example:

```sql
insert into public.arena_staff (user_id, role)
select id, 'manager' from auth.users where email = 'YOUR_EXISTING_USER_EMAIL';
```

Replace the example with the exact account email in the SQL editor; verify that one row was inserted. No manager is automatically assigned on signup. After the first manager signs in, Team can grant roles or disable access for existing Auth accounts. Creating or inviting an Auth account from the app is not implemented. Possible roles are `manager`, `reception`, `housekeeping`, `kitchen`, `accountant`. The kitchen role has access to the connected room-service order list, but not the guest booking list.

By default the app is configured for the connected project's URL and **publishable** key. For a different project, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` at build time. The Supabase project's authentication redirect/mail configuration must be set correctly before using email-based account flows.

## Demo-only features

The separate demo stores fictional data in localStorage: guest directory, service orders, dashboard and reports, room photos, panel-view switcher, a booking/payment simulation, autofill and supported-browser speech input. The panel switcher is not authorization. Changes are per browser and not backed up; demo data is not automatically imported into Supabase. Speech recognition may send audio to a browser provider; microphone permission is required and outputs need review. Optional demo browser notifications require permission and an open page. **Closed-app/server push is not implemented.**

## Important outstanding work

The complete requested software is **not finished**. In particular: tax/GST invoices and tax calculations, payment gateway and actual refund transfer, complete guest registration/ID compliance for every guest, in-house room moves, multiple-room bookings, full rates/property configuration, staff account invitations, full cash-close reconciliation and correction/reopening, full room-service workflows (multi-item orders and tax), direct guest booking, report export, real-time updates, notification delivery when closed, automated backups/restore, legal/privacy review, complete audit coverage and full production/security/concurrency testing remain. Housekeeping and maintenance are basic workflows and need further production testing. Checkout presently charges the entire booked stay even when checking out early. Live balances include recorded extras, discounts, payments and refunds, but exclude GST and other unrecorded taxes. Refunds after checkout are not supported. List data is loaded in pages, but multiple requests do not form a transactionally consistent snapshot during concurrent changes; database functions remain the authority for writes. A full reconciliation, load/concurrency test and tax professional review are required. The connected workspace intentionally does not pretend these features are complete. Validate with test data and professional tax/security review before launch.

See [`docs/LAUNCH_CHECKLIST.md`](docs/LAUNCH_CHECKLIST.md) for remaining production gates.

The panel-by-panel review and remaining operational gaps are in [`docs/PANEL_REVIEW.md`](docs/PANEL_REVIEW.md).
