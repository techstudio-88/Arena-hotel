# Production launch gates

This is an implementation checklist, not a certification. The application is a prototype and is not ready for real hotel or guest records until the following are completed and independently verified.

- [ ] Provision the first manager securely in Supabase; invite staff through an appropriate process, enforce strong authentication/MFA, review access, and test revocation on every role. **Done 2026-12-24:** first manager account created with an active manager grant (credentials handed to the operator privately); password hash verified against GoTrue. Still open: staff invite process, MFA, per-role access review and revocation tests.
- [ ] Supply actual property details, room inventory, rate and tax rules. Implement compliant GST calculation, numbering, immutable invoices, credit notes and review them with an Indian tax professional. The current statement is **not** a tax invoice.
- [ ] Implement and test real guest booking, multi-room inventory and provider-backed payments/refunds with verified server-side callbacks, idempotency and reconciliation. Current payment entries transfer no money.
- [ ] Complete guest registration and legal ID/privacy requirements for the hotel's jurisdiction; establish retention, deletion, access-control and incident-response policies. Avoid collecting unnecessary identity data.
- [ ] Implement encrypted, automated backups including Auth and storage, test restores to an isolated environment, and document recovery objectives. The manager JSON export is not a full or restorable backup.
- [ ] Arrange independently reviewed security testing, dependency review, audit review, monitoring, rate limits, availability checks and documented incident response. Test real authenticated sessions across roles and devices.
- [ ] Exercise booking conflicts, financial writes, kitchen delivery/checkout and cash close under concurrent multi-user load. List pages use paginated reads rather than a single consistent snapshot.
- [ ] Finish operational recovery paths including cash-close corrections where appropriate, refunds after checkout, correction of delivered orders, and verified handling of partial failures.
- [ ] Configure a production domain and hosting, HTTPS, authentication redirect URLs, email delivery, error monitoring and an operational support process. A local preview is not a deployment.
- [ ] Implement and test closed-app push notifications with explicit consent, a service worker, subscription management, a secure delivery service and end-to-end delivery tests. Open-tab staff alerts and optional browser notifications require the app to remain open; sound is opt-in and browser/device controlled.
- [ ] Perform a full end-to-end acceptance test with fictional data, then verify deployment configuration and obtain property owner approval before onboarding guests.

## Guest website portal (added)

- [x] Apply all 12 migrations in `supabase/migrations/` (incl. `20261217150000_arena_guest_portal.sql`) to project `ypqzwkbiwnhefqqtqgog` — done 2026-12-23 via the Supabase connector; verified 20 tables / 44 functions.
- [x] Seed initial room inventory and a test promo code — done 2026-12-24 (five rooms: 101–102 Standard ₹1,800, 201–202 Deluxe ₹2,800/₹3,000, 301 Suite ₹4,500; promo `WELCOME10` = 10% off, valid one year). `arena_search_availability` verified returning all three types.
- [ ] Verify on the live site: availability search → website booking → reference → manage-booking lookup → cancellation request appears in staff **Requests**.
- [ ] Fill **Settings** (hotel name, contact, policies) so the website and statement show real details; add at least one promo code to test.
- [ ] All earlier gates above still apply (accounts, notifications, backup, legal review, payment gateway).
