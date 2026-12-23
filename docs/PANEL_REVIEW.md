# Panel-by-panel review

Status reflects a code and automated-test review, not a real multi-user hotel trial. The guest website and the Guests / Requests / Settings / tape-calendar panels need migration `20261217150000_arena_guest_portal.sql` applied first (see `FEATURE_AUDIT.md`). The default demo is fictional, browser-local data; it is not the connected staff system and does not enforce staff permissions. The connected workspace remains a prototype; do not enter real guest or payment information yet.

| Panel | Available in connected prototype | Important remaining work |
| --- | --- | --- |
| Overview | Room and booking totals and quick actions for permitted roles. | Real-time delivery, reliable notification channels and property-specific setup. Snapshot totals are not a reconciliation. |
| Rooms | Manager adds rooms and edits type/rate with an audited reason. Existing bookings in that room keep their recorded rate; new bookings and bookings moved into it use the current rate. | Correcting a room number, full room and rate configuration, inventory history and property configuration. |
| Reservations / front desk | Single-room reservation, ID attestation, editing, in-house extension, check-in/out, manual payment records, booking reference column and a 14-day tape calendar; website bookings arrive here with source `Website`. | Still need group/multi-room, in-house moves, complete guest registration/privacy compliance, reconciliation and testing of real authenticated workflows. |
| Housekeeping | Status changes, automatically created cleaning tasks and manager assignment. Out-of-order changes require a manager; a manager sees a warning before blocking a room with active reservations. | Blocking a room does not reassign bookings or notify guests. Inspection, checklist, recovery and concurrent operation need additional work and testing. |
| Operations / maintenance | Staff can report and resolve issues; a manager reviews room readiness separately. | Issue prioritisation and role-scoped in-app alerts; no automatic block or reopening. Real-device testing required. |
| Room service / kitchen | Manager menu, checked-in room orders, kitchen preparation/delivery, automatic charge, manager cancellation of preparing orders with reason, checkout guard. | One item per order; delivered orders cannot be corrected here. No inventory, taxes, kitchen printer or closed-app notifications. |
| Payments / statement | Manual recorded payments, charges, discounts and refunds with role checks; printable non-tax account statement. | Transactions do not transfer money, refunds after checkout are unsupported, GST/tax invoices are not implemented, reconciliation and security review required. |
| Reports / cash | Recorded payments, refunds and net by method and India date; basic daily cash close, manager JSON export. | The report is not a historical snapshot, reconciliation or tax report. Closed cash cannot be reopened, but managers can add a reasoned correction record; JSON is sensitive and is not a full backup. |
| Team | Manager grants/revokes roles to pre-existing Auth users. | Secure first manager provisioning, invitation/account lifecycle, MFA, account recovery and operational testing. No Auth user was created. |
| Guest website | Public availability search, instant booking with reference, manage-booking lookup, guest cancellation/refund requests, settings-driven contact and policies. | Migration pending; no online payments, rate-limiting/abuse protection, email confirmations or i18n. Manual test required after the migration is applied. |
| Guests | Directory grouped by phone with stay counts, recorded spend, last stay; manager/reception VIP flag and notes. | Migration pending. No deduplication across name changes, export or retention rules. |
| Requests | Inbox for guest cancellation/refund requests with approve/reject and notes; approving a cancellation with payments is blocked server-side. | Migration pending. Refund approval still requires staff to record the actual refund separately; no partial-decision workflow. |
| Settings / promos | Manager edits hotel name, contact, policies shown on the website and statement; promo codes (percent/flat, validity, usage limits) applied to website bookings. | Migration pending. No per-season pricing, tax rates or channel-manager integration. |
| Activity | Manager can see the latest 50 recorded actions, their actor IDs and stored details. | Not all application events are covered; retention, searchable history, monitoring and independent audit review are needed. |

## Cross-panel essentials before real use

- Isolated multi-user, concurrency, permissions, financial and security testing; independent privacy/legal and operational review.
- Automated encrypted backups, recovery and restore tests; monitoring, error reporting, deployment/domain and support processes.
- Configured authentication, real staff onboarding, notifications if required, and complete guest/ID and retention requirements.
- User-provided integration and compliance work for booking and GST, as well as real payment setup where needed.

See `LAUNCH_CHECKLIST.md` for the wider launch gates. Adding features or passing unit tests is not proof of production readiness.
