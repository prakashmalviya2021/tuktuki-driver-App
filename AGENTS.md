<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Auth uses phone + password via synthetic `<phone>@tuktuki.local` emails; profile/role/wallet rows are created by the `handle_new_user` trigger — why: users must not need a real email.
- Profile edits use a shared allowlisted schema and an authenticated self-only Auth update with a profile-sync trigger; direct mobile changes must match the Auth login — why: duplicate failures cannot partially save or disconnect phone sign-in.
- Roles live only in `user_roles` checked via `has_role()`; signup can only grant rider/driver — why: prevents privilege escalation.
- All storage buckets are private, files stored under `<user_id>/...`, shown via signed URLs — why: workspace blocks public buckets and documents are sensitive.
- Wallet balances and `ledger` are never written from the client; only security-definer SQL functions move money — why: keeps ledger append-only and balances atomic.
- Public home and signup use loader-backed public configuration; signup fields are driven by active form rules — why: paused fields must be hidden and excluded from validation.
- Driver onboarding is saved atomically through an authenticated server function calling a service-role-only SQL operation after verifying the driver role — why: drivers must never gain general write access to verification or duty status.
- Use one root auth subscriber and shared language provider — why: session changes and language selection must stay consistent across pages.
- Money moves (e.g. change adjuster) are service-role-only SQL functions called from authenticated server functions after verifying the caller — why: signed-in users must not call security-definer money functions directly.
- Maps use Google Maps JS API loaded via src/lib/google-maps.ts with VITE_GOOGLE_MAPS_API_KEY (never hardcoded); search/geocode/routes live in src/lib/geo.ts; rider/driver mode is a local screen preference only, driver actions are still role-checked in SQL — why: accurate small-town data and one swap point.
- Public ad banner images are signed server-side with the admin client inside the handler — why: anon cannot sign private-bucket objects.
