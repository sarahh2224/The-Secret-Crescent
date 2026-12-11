# The Secret Crescent

A private Eid basket exchange built with Next.js, React, and Supabase.

## Stage 1 setup

1. Install dependencies with `npm install`.
2. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to your local environment (use the Supabase project URL and publishable/anon key only).
3. In Supabase SQL Editor, review and run `supabase/stage-1.sql` once. This adds two authenticated RPC functions for creating an exchange and joining by code. It does not require a service-role key.
4. Deploy the project through your connected GitHub/Vercel workflow.

The Stage 1 UI supports email magic-link sign-in, creating an exchange, joining an open exchange with a code, and viewing the participant roster. Wishlists, polls, and the secret draw are not implemented yet and must not be treated as ready.

## Security notes

- Never put a Supabase service-role/secret key in browser code or commit it to GitHub.
- The RPC functions run with a fixed `public` search path and derive the user identity from `auth.uid()`.
- The existing RLS read policies remain in place. The RPC functions perform the exchange/participant inserts without granting broad direct table insert access.
- Before inviting participants, test with separate organizer and participant accounts. Confirm non-members cannot read exchange data and that organizers can see rosters only for their own exchanges.
- The secret assignment table and wishlist visibility still require additional end-to-end security testing before the exchange is launch-ready.
