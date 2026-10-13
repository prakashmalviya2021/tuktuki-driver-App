# Tuktuki — Rider + Driver + Admin (phased rebuild)

The spec is too large to ship safely in one pass. It is split into phases; each phase writes only to your connected Supabase project (no mock data, no demo storage). Phase 1 is backend first, as requested.

## Phase 1 — Database, auth, storage (backend first)
- Sign-in with **mobile number + any simple password** (e.g. 123456). Behind the scenes each phone maps to a hidden internal login address, so nobody types a real email password.
- Profiles for riders and drivers (name, mobile, emergency mobile, DOB, gender), linked to sign-in accounts.
- Roles kept in a separate table (rider, driver, admin) — never on the profile.
- `driver_documents` table exactly as specified (document type list, number, file, status, rejection reason, expiry date), linked to the driver account.
- `form_field_config` table: the 22 onboarding fields + admin custom fields (text / dropdown / file), each with Active (Play) / Inactive (Pause) and Required flags.
- Vehicle catalogue table seeded with the full make/model sheet (bike, 3W cargo/passenger, 4W cargo/passenger) — no omissions.
- Wallets for riders and drivers, bank settlement details, and an append-only ledger (trip id + timestamp, cannot be edited or deleted).
- Rides: fare, payment mode, OTP, SOS flag, drop-change history, cancel penalty, dispatch-ignore counter + freeze-until time.
- Fare/commission settings per vehicle category (admin-editable).
- Storage: make `driver-documents` **private** (signed, time-limited links only); new public `profile-photos` bucket.
- Access rules switched on for every table, including the existing ones that currently have none (drivers, users, rides, wallets, advertisements).

## Phase 2 — Home + rider/driver signup
- Home: 5-second looping road animation with realistic generated images (black/red Bullet, green/yellow auto, e-rickshaw, red/white taxi, white/black Tata Ace), English/हिंदी toggle, Malvi slogan, Rider/Driver entry buttons, fixed ad banner.
- Driver wizard rendered from the live field config (paused fields hidden and not validated), cascading make/model, 10-year vehicle age block, document uploads.

## Phase 3 — Admin panel
- Field Configurator / फॉर्म नियम कंट्रोलर: searchable list, Play/Pause switches, add/delete custom fields.
- 50/50 split review: document viewer with zoom +/-, entry form (number, expiry, yellow-plate check), Approve / Reject with reason dropdown; auto-verify when all required docs approved.
- SOS alerts with siren sound, live location and WhatsApp share link; ledger view; ads; commission settings.

## Phase 4 — Booking, trips, wallet
- Photo vehicle cards, Leaflet + OpenStreetMap map, upfront fare, cash/online choice.
- Driver trip view: OTP, Call Rider / Call Driver (phone dialer), change drop location with re-priced fare, "Add Change to Rider Wallet / छुट्टे पैसे वॉलेट में डालें".
- Cash trips add commission as dues; online trips split commission to admin; ledgers on all three views.
- ₹15 rider penalty for cancelling after driver travelled 1 km; 30-minute freeze after 3 ignored dispatches.

## Phase 5 — Daily expiry checker
- Scheduled daily job: if any active-field document (DL, Insurance, Fitness, Permit) is expired → driver unverified, offline, lockout screen. Banner 7 days before expiry.

## Limitations to know
- Online payment: real money collection needs a payment provider (e.g. Razorpay/Stripe); until connected, "Online" is recorded in the ledger only.
- Phone calls open the device dialer; there is no in-app voice calling.
- Vehicle images are AI-generated realistic illustrations, not brand photos.

## Technical details
- Phone-auth via Supabase email/password using synthetic `<phone>@tuktuki.local` addresses; email confirmation must be disabled in Supabase Auth settings.
- `app_role` enum + `user_roles` + `has_role()` security-definer function for RLS.
- Money moves (change adjuster, commission, penalty) run in Postgres security-definer functions so balances and ledger stay atomic; ledger has no UPDATE/DELETE grants.
- Server logic via TanStack `createServerFn`; cron via `/api/public/cron/expiry` protected by `LOVABLE_CRON_SECRET`.
- Existing tables (`drivers`, `users`, `rides`, `wallets`, `advertisements`) are migrated/extended rather than dropped where possible.
