# Tuktuki roadmap
- [x] Profile editing — name, mobile and emergency number; duplicate mobile error and phone sign-in consistency; 20 automated checks pass
- [ ] Profile editing signed-in end-to-end check — blocked: external Supabase session unavailable to the test browser
- [x] Phase 1 — database, roles, storage (private buckets), security rules
- [x] Phase 2 — home page, moving vehicles, English/Hindi, exact slogan, rider/driver signup forms and secure submission
- [x] Phase 2 activation — email sign-in enabled, admin account seeded
- [x] Phase 3 admin: ad manager, fares/commission, form rules controller, 50/50 document review
- [ ] Admin: broadcast notifications, complaints log, SOS alerts — next
- [x] Ads: city + 50 km radius filter, ads inside vehicle animation, footer admin link + admin sign-in
- [x] Admin account created with admin role
- [ ] Phase 4 — booking, map (hides ads), trips, DOB code start, SOS siren, wallet, dues, ledger, penalties
- [ ] Phase 5 — daily document expiry checker
- [x] Rider/driver dashboard: bottom tabs Book Ride (map, photo cards, upfront fare), Wallet (ledger, dues, change adjuster), Profile
- [ ] Driver accepting rides, OTP/DOB trip start, SOS, drop change, penalties — next (needs trip-update rules)

## Nov 2 plan (10 items)
- [x] Image auto-compress (profile photo + signup documents)
- [x] Round profile photo with camera button
- [x] Profile save fix (direct save)
- [x] Change password in profile
- [x] Forgot password via mobile + DOB
- [x] Driver ride alert: 30s beep + vibration, 2-minute countdown
- [x] Commission auto-deduct from driver wallet on completion + admin wallet recharge page + live wallet
- [ ] Nearest-driver-first dispatch with 2-minute hand-over loop — next
- [ ] Cancel reason popup (rider + driver) — next
- [ ] Driver UPI ID + free QR code — next
- [ ] Driver document / vehicle re-upload from profile (admin approval) — next
- [ ] Promo banner text + target + live sync; compress ad banner uploads — next
- [ ] Admin email reset to prakashmalviya2021@gmail.com — needs admin account email set to it
- [ ] Driver photo shown to rider during ride — next
