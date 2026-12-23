# Arena Hotel — Simple, Complete & Non-Complex MVP Scope

> **Purpose:** Ek aisa hotel management app define karna jo roz ka hotel chalane ke liye kaafi ho, lekin unnecessary modules se bhara na ho. Ye document **feature specification / scope lock** hai; implementation status ke liye README dekhein.

**Status:** Is specification ke kuch features prototype me bane hain aur kai abhi baaki hain. README implementation aur limitations ka current source hai.

---

## 1. Scope assumptions

| Item | Decision |
|---|---|
| Property | **Single hotel**, approx. 10–100 rooms |
| Primary meaning of “room ordering” | **Room booking / reservation** |
| “Room-service order” | Alag chhota module; **sirf tabhi ON** jab hotel food/amenities deliver karta ho |
| Booking sources | Walk-in, phone, direct website, OTA manual entry |
| Users | Manager, Reception, Housekeeping, Kitchen/Room Service, read-only Accountant |
| Device | Reception/Manager desktop/tablet; Housekeeping/Kitchen mobile browser |
| Market | India-ready: GST invoice, UPI/card/cash, guest ID details |
| Design target | Maximum 7 visible nav items per role; common kaam 2–3 clicks me |

**Rule:** Jo feature roz ke operation, paise, room availability, guest record ya compliance me madad na kare, wo v1 me nahi aayega.

---

## 2. Panels at a glance

| # | Panel | Priority | Real user |
|---|---|---|---|
| 1 | Guest / Direct Booking | **Conditional P0** | Guest |
| 2 | Reception / Front Desk | **P0 — core** | Receptionist, Manager |
| 3 | Housekeeping + Maintenance | **P0 — core** | Housekeeping, Manager |
| 4 | Room Service / Kitchen | **Conditional P0** | Kitchen, Reception |
| 5 | Billing / Folio / Payments | **P0 — core** | Reception, Manager |
| 6 | Owner / Manager Admin | **P0 — core** | Owner/Manager |
| 7 | Reports / Daily Close | **P0 — core** | Owner/Manager, Accountant read-only |

> **Conditional ka matlab:** module code/UI ho sakta hai, par default **OFF**. Sirf usi hotel me on karein jisme wo service sach me hoti ho. Isse app “featured” rahega par heavy nahi hoga.

Billing aur Reports ko alag sections me describe kiya gaya hai, par UI me inhe Reception aur Manager ke andar rakhein — alag department/panel banane ki zarurat nahi.

---

## 3. Panel 1 — Guest / Direct Booking

**Include only if direct online booking chahiye.** Agar booking sirf reception/phone/OTA se aati hai, to receptionist yahi flow internally use karega aur public page v1 me nahi banega.

### Essential features

- Check-in date, check-out date, adults/children aur room type ke hisaab se availability search.
- Room type, capacity, included amenities, base price aur total stay cost — taxes/fees ke saath transparent breakup.
- Real availability **room inventory se**; room number guest ko allot reception karegi.
- Guest name, mobile, email, ID-proof information aur optional special request.
- Booking confirm number aur printable/shareable confirmation.
- Status: `Confirmed`, `Checked-in`, `Checked-out`, `Cancelled`, `No-show`.
- Simple cancellation rule display: free cancellation deadline / fee / non-refundable.
- Payment choice: **Pay now** ya **Pay at hotel**; online UPI/card + hotel me cash/UPI/card.
- Guest apni booking dekh sake aur policy ke mutabik cancel kar sake.
- Ek booking me 1 se zyada rooms add karne ki support, taaki family/group ke liye guest detail baar-baar na bharna pade.

### Keep out

Wishlist, reviews/ratings, loyalty points, social login, guest chat, AI recommendations, coupons engine, multi-currency, “similar hotels”, self check-in kiosk.

---

## 4. Panel 2 — Reception / Front Desk

Ye app ka **main working screen** hai. Isko ek hi jagah se chalana chahiye.

### 4.1 Room board / availability

- Date-wise grid ya timeline: room number, room type, floor, occupancy, cleaning status.
- Availability search by dates, room type, guests, floor.
- **Double-booking prevention:** overlapping dates par same room allot na ho; booking create/change transaction me ho.
- Room ki do alag states rakhein, ek mixed status nahi:
  - `occupancy_state`: `Available` / `Reserved` / `Occupied`
  - `housekeeping_state`: `Clean` / `Dirty` / `Cleaning` / `Out of Order`
- Ek click me aaj ka view: arrivals, departures, in-house, available, dirty, out-of-order, pending payment.

### 4.2 Reservation management

- New reservation, walk-in booking, phone booking, manually entered OTA booking.
- Booking me: guest, dates, room type(s), room assignment, rate, adults/children, source, special request, cancellation policy.
- Edit, cancel, no-show, extend stay, early checkout, room change — har critical change reason ke saath audit log me.
- Rate recalculation on date/room change, manual overwrite sirf manager permission se.
- Reservation list with filters: today, date range, status, source, guest name/phone.
- Booking source sirf simple dropdown: `Direct`, `Walk-in`, `Phone`, `OTA`, `Other`. **OTA API sync nahi.**

### 4.3 Guest record

- Name, phone, email, address, ID type/number, stay history, total visits, pending dues.
- Duplicate mobile/ID par warning, par hard block nahi.
- Optional note for preferences/allergy/accessibility — free text, no CRM scoring.
- ID document ki jagah minimum required metadata store karein; agar scan legally zaruri ho to encrypted/access-controlled storage me rakhein.

### 4.4 Check-in / check-out

- Check-in: ID verify, room assign, advance collect, arrival time, number of guests, key handover note.
- Physical key management hi kaafi hai; smart lock/IoT integration v1 me nahi.
- Check-out: folio review, pending charges, final payment, refund/adjustment, invoice, room ko `Dirty` mark karna.
- Late checkout / extra night charge ko simple manual charge ki tarah add karein.
- Shift handover: ek simple note box with pending tasks — alag shift-management system nahi.

### 4.5 Alerts / tasks

- Aaj arrivals, departures, rooms ready for check-in, pending advances, unpaid folios.
- Housekeeping ko checkout par auto “clean” task; reception ko room `Clean` hone par notification.
- In-app notifications kaafi hain. Email/SMS/WhatsApp sirf tab add karein jab ek reliable provider pehle se available ho.

---

## 5. Panel 3 — Housekeeping + Maintenance

Mobile-friendly, kam buttons, bade status controls. Is panel ka target sirf **room ready karna aur blockage report karna** hai.

### 5.1 Cleaning

- Floor/room-wise task list: `Dirty` → `Cleaning` → `Clean`.
- Checkout, stayover cleaning aur guest-request cleaning — teen simple task types.
- Priority: early check-in / VIP request / normal; queue usi order me.
- Per-room basic checklist: bed linen, bathroom, towels, amenities, minibar, trash. Checklist items Admin se configurable.
- Room clean mark karte hi reception board auto-update.
- Supervisor inspection alag role nahi; Manager zarurat ho to clean room ko verify kar sake.

### 5.2 Maintenance

- Issue report: room, category, severity, short note, optional photo.
- Status: `Open` → `In Progress` → `Resolved`.
- Serious issue par room ko `Out of Order` / sale-block mark karein; reason aur start/end time.
- Front desk ko blocked room turant dikhe; resolved hone par cleaning task create ho.
- Simple issue history per room.

### Keep out

Staff attendance, shift roaster, payroll, chat, performance scoring, laundry vendor workflow, lost-and-found marketplace, IoT sensors.

---

## 6. Panel 4 — Room Service / Kitchen

**Default OFF.** Sirf tab on karein jab hotel room me food/amenities order deliver karta ho. Agar nahi, to reception folio me “Other approved charge” add karke kaam chalaya jayega.

### Essential features

- Menu: category, item name, price, tax, `Available / Unavailable`, short description.
- Menu edit sirf Manager; item unavailable turant guest order me disable ho jaye.
- Order sirf **checked-in / occupied room** se create ho; guest name aur room auto-fill.
- Items, quantity, kitchen note, delivery note.
- Order status: `New` → `Preparing` → `Delivered`; cancel sirf preparation se pehle.
- Har delivered order automatically us room ke folio me charge ban jaye — duplicate billing entry nahi.
- Kitchen ko simple live list, reception ko active/completed orders aur total charge.
- Basic service-wise daily total report.

### Keep out

Restaurant/table POS, recipe costing, modifiers builder, inventory auto-deduction, KOT printer integration, split billing, tips, delivery tracking, QR/tablet ordering, third-party food aggregator sync.

---

## 7. Panel 5 — Billing / Folio / Payments

Reception ke andar ek clean ledger view; alag accounting software banane ki koshish nahi.

### Essential features

- Har stay ke liye **ek folio**: room charges, tax, extra bed, room service, late checkout, damages, other approved charges.
- Charge me date, description, amount, tax, created-by aur linked booking/order.
- Payments: cash, UPI, card, net banking; partial payment, advance, adjustment, refund.
- Har payment folio se linked; due amount real-time.
- Discount/refund sirf Manager approval + reason ke saath; audit log me entry.
- GST-ready invoice: hotel name/address/GSTIN, invoice number/date, guest details, stay dates, line items, taxable amount, tax, total, payments, balance.
- Print/download invoice aur booking confirmation.
- Cancellation charge/refund booking policy ke mutabik; manual amount override reason ke saath.
- Daily cash close: opening/closing cash, cash/UPI/card totals, refunds, pending dues.

### Keep out

Full double-entry accounting, corporate credit ledger, recurring billing, multi-currency, TDS/TCS automation, bank reconciliation API, EMI, complex tax engine, financial forecasting.

---

## 8. Panel 6 — Owner / Manager Admin

Sirf setup aur control; roz ka operation yahan se nahi chalana.

### 8.1 Property setup

- Hotel name, address, phone, email, GSTIN, logo, invoice prefix/numbering.
- Check-in/check-out time, currency, tax rates, cancellation policy, terms on invoice.
- Floors, room numbers, room types, capacity, base rate, amenities, one photo per room type.
- Room active / temporarily inactive / out-of-order.
- Simple date-range rate override by room type. Dynamic pricing engine nahi.

### 8.2 Staff & permissions

- Users create/disable; secure login aur role assign.
- 5 fixed roles: `Manager`, `Reception`, `Housekeeping`, `Kitchen`, `Accountant (read-only)`.
- Permission matrix fixed rahe; custom role/workflow builder nahi.

| Action | Manager | Reception | Housekeeping | Kitchen | Accountant |
|---|:---:|:---:|:---:|:---:|:---:|
| Property/rate/user settings | ✅ | — | — | — | — |
| Booking create/edit/cancel | ✅ | ✅ | — | — | — |
| Check-in / check-out | ✅ | ✅ | — | — | — |
| Payment / invoice | ✅ | ✅ | — | — | View |
| Discount / refund approve | ✅ | Request | — | — | — |
| Cleaning status | ✅ | View | ✅ | — | — |
| Maintenance issue | ✅ | ✅ | ✅ | — | — |
| Mark room out of order | ✅ | Request | — | — | — |
| Menu / service orders | ✅ | Create | — | Update | — |
| Reports / exports | ✅ | Operational only | — | — | ✅ |
| Audit log | ✅ | — | — | — | View |

### 8.3 Controls & safety

- Audit log: booking edit/cancel, rate change, room change, check-in/out, discount, refund, out-of-order, user changes.
- Automated daily backup + one-click CSV export of rooms, bookings, guests, payments, invoices, charges.
- Restore test at least once before launch.
- Guest PII access control, retention/archive rule, deleted staff ka access turant band.
- Optional tiny stock register **sirf agar consumables app me track karne hi hon**: item, unit, quantity, reorder level, manual in/out, low-stock list. Vendor, PO, GRN, valuation nahi.

---

## 9. Panel 7 — Reports / Daily Close

Sirf wahi reports jo owner/reception roz ya accountant mahine me use kare.

1. **Today dashboard:** arrivals, departures, in-house guests, occupancy %, available/clean/dirty/out-of-order rooms, pending payments.
2. **Arrival / departure / in-house list** by date, with printable view.
3. **Occupancy report** by date range and room type.
4. **Revenue & tax report** by date, payment method and charge category.
5. **Cancellations, no-shows, refunds, discounts** with reason and approver.
6. **Pending dues / unsettled folios** and daily cash-close summary.
7. **Audit log viewer** for critical actions.

Har report me date filter, CSV export aur invoice/report PDF/print ho. Charts 2–3 se zyada nahi. ADR/RevPAR, forecasts, BI builder, custom dashboards v1 me nahi.

---

## 10. Four core end-to-end flows

1. **Booking → arrival:** availability check → reservation → confirmation/advance → room board update.
2. **Arrival → in-house:** ID verify → check-in → room assign → folio open → key handover.
3. **Stay → services:** optional room-service order → kitchen status → delivered → auto folio charge.
4. **Departure → next guest:** folio review → payment/refund → invoice → checkout → dirty → cleaning → clean/available.

In char flows ke bahar koi bhi feature add karne se pehle poochein: *“Kya isse double-booking, payment mismatch, room readiness ya compliance ka real problem solve hota hai?”* Agar nahi, to v1 me nahi.

---

## 11. Minimum data model

Essential entities only:

- `Property`, `RoomType`, `Room`, `RateOverride`
- `Guest`, `Booking`, `BookingRoom`
- `Folio`, `Charge`, `Payment`, `Invoice`, `Refund`
- `MenuItem`, `ServiceOrder`, `ServiceOrderItem` *(conditional)*
- `HousekeepingTask`, `MaintenanceIssue`
- `AppUser`, `AuditLog`
- `StockItem`, `StockMovement` *(conditional)*

**Important rule:** `BookingRoom` isliye rakha gaya hai taaki ek booking me multiple rooms ho sakein aur har room ki date overlap alag se validate ho. Room occupancy aur housekeeping state alag fields me rakhein; ek hi “status” field me sab mix karne se galat availability/dirty-room bugs aate hain.

---

## 12. Explicitly NOT in v1

| Category | Excluded |
|---|---|
| Distribution | OTA/channel-manager sync, meta-search, API marketplace |
| Pricing | AI/dynamic pricing, competitor rates, coupon engine |
| Guest extras | Loyalty, referrals, reviews, campaigns, chatbot, guest mobile app |
| Operations | Banquet/events, spa, travel desk, conference billing, multi-property |
| Commerce | Full POS, procurement, warehouse, recipe costing, vendor management |
| Finance | Full accounting, payroll/HR, multi-currency, corporate credit, bank API |
| Hardware | Smart locks, kiosks, IoT sensors, biometric devices, KOT printers |
| Platform | Custom workflow builder, custom role builder, white-label themes, microservices |

Ye features tabhi add karein jab koi repeated manual kaam measurable time/paisa bachata ho — “scope badhane” ke liye nahi.

---

## 13. Technical guardrails for a simple build

- One codebase, one relational database, one auth layer. Microservices nahi.
- Role-based access server/database level par enforce karein — sirf UI hide karna kaafi nahi.
- Booking overlap check, folio charge, payment aur checkout database transaction me ho.
- Room board common operation ke liye fast ho; heavy reporting alag query/view se chalayein.
- Responsive UI, readable typography, clear empty/error states, printable A4 invoice.
- Daily backup, audit trail aur tested restore launch ke pehle ready ho.
- Connected Supabase jaisi managed backend ho to Auth + Postgres + Row Level Security + Storage ka use kiya ja sakta hai; par product scope upar wala hi rahega.

---

## 14. Suggested build order

1. **Core setup:** auth/roles, property/rooms/rates, room board, reservation, overlap protection.
2. **Money & stay:** guest profile, check-in/out, folio, payments, invoice, daily close.
3. **Operations:** housekeeping tasks, maintenance/out-of-order, operational reports, audit log, backup/export.
4. **Conditional modules:** direct guest booking page aur room-service/kitchen — sirf agar business me zaruri hon.

Agar direct online booking launch ke liye zaruri hai, to usse step 1 me shift karein; baaki scope same rahega.

---

## 15. Definition of Done for v1

- Koi bhi date range me same room double-book nahi ho sakti.
- Har occupied room ka checked-in booking aur open folio hota hai.
- Checkout ke baad dues settle, invoice ban jati hai aur room `Dirty` ho jata hai.
- Housekeeping ka `Clean` status turant reception board par dikhta hai.
- Room-service delivered charge bina duplicate entry ke folio me pahunchta hai.
- Daily cash/UPI/card totals aur refunds reconcile hote hain.
- Discount/refund/rate/room change har action audit log me hai.
- Har role sirf apne kaam ke screens dekhta hai.
- Manager CSV export aur backup restore test kar sake.
- Reception check-in aur checkout 2–3 clicks me complete kar sake.

---

## Final recommendation

**7 logical areas, 5 fixed roles, 4 core flows, 7 reports** — yahi simple par complete v1 hai. Guest booking aur room-service ko toggle-able rakhein. Isse app me wahi “features” rahenge jo hotel ko sach me chalati hain, aur unnecessary dashboards ya complexity ka bhaar nahi badhega.
