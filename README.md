# The Secret Crescent — website starter

Included: responsive pink/lavender/cream/gold landing page and Supabase email magic-link sign-in.

Not yet implemented: creating/joining exchanges, join codes, participant list, wishlist editing, date/budget voting, secure assignment draw, and private recipient pages. This is not ready to invite friends to use as a completed exchange.

## Run
1. Install Node.js LTS.
2. Extract this folder and run `npm install`.
3. Copy `.env.example` to `.env.local`.
4. Add your Supabase Project URL and publishable key (or legacy anon key).
5. In Supabase Auth URL Configuration, allow `http://localhost:3000`.
6. Run `npm run dev` and visit `http://localhost:3000`.

To publish later, deploy through Vercel and add the same public environment variables. Never expose a service-role/secret key in browser code.

The initial database schema exists in your Supabase project, but its full exchange workflows and privacy rules still need to be completed and tested before real use.
