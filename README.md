# Daywell

Daywell is a community journal with a calendar, gratitude / feeling / intention prompts, personal stories, media attachments, feedback, and a color theme picker. It is an independent web app; the StrataDesk desktop app in the parent folder is unchanged.

## Run locally

1. Install Node.js 20.19+ or 22.12+.
2. From this folder, run `npm install`, then `npm run dev`.
3. Supabase must be configured for access. If it is not configured, Daywell stays on an account setup screen and does not open journal or community content.

## Connect Supabase

1. Create a Supabase project on its free plan.
2. In the Supabase SQL Editor, run the latest `supabase/schema.sql`. It creates the tables, row-level security policies, display-name profiles, and a private media bucket with a 25 MB per-file cap. Re-run it when updating an existing project.
3. Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the Supabase project API settings. The browser anon/publishable key is expected here; never put a `service_role` key in this app.
4. Restart the dev server. New members must create an account with their email address and password, then sign in. The app keeps them signed in on that device until they choose **Sign out**.
5. Members can choose **Forgot password?** on the sign-in screen or **Change password by email** in account settings. Supabase emails a recovery link to the account email; opening it lets them set a new password.
6. In Supabase Authentication URL Configuration, set the production site URL and allow it as a redirect URL. Email confirmation and password recovery links must return to the live Daywell site.

All signed-in members can read one another's daily entries, moods, stories, display names, and attached media in the Community feed. Users can edit only their own journal content; email addresses are never shown. The bucket remains private and media is served using signed URLs. Feedback and account settings remain private to the submitting user. The Supabase free tier has usage limits; review its current quotas and terms before relying on it for long-term backups.

## Deploy with GitHub and Vercel

1. Push the repository to GitHub.
2. Import `ahmednirjhor29-stack/Daywell` in Vercel. The app is at the repository root, so leave **Root Directory** as `.` (the default).
3. Use `npm run build` as the build command and `dist` as the output directory.
4. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel project environment variables, then deploy.
5. Add the deployed site URL to Supabase **Authentication → URL Configuration** as the Site URL and an allowed redirect URL.

The app and schema are ready to connect, but creating GitHub, Vercel, or Supabase accounts and deploying requires the owner's account access and project keys.
