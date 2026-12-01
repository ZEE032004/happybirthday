# Birthday surprise web app

A static HTML/CSS/JavaScript site with email magic-link sign-in and shared state in Supabase. It has no build step.

## Customize

Edit `config.js`:

- Set `herName`, `hisName`, and `candles`.
- Edit `wishes` and the timed song lyrics for cake slice 3 under `poetry.song`.
- Add photos under `images/` and list them under `photos`.
- Set `supabase.url` and `supabase.anonKey` from your Supabase project's API settings. These are public client settings; database access is protected by RLS.
- Keep `supabase.allowedUsers` in sync with the approved email addresses in `supabase/schema.sql`.

## Set up Supabase

1. Create a Supabase project.
2. In **Authentication → Providers**, keep the Email provider enabled. The app uses email magic links; no Google OAuth client is needed.
3. In **Authentication → URL Configuration**, set the Site URL to your Vercel deployment URL and add that URL, plus `http://localhost:8000`, to the redirect URL allowlist. Add your final custom domain here too if you use one.
4. Open the Supabase SQL Editor and run [`supabase/schema.sql`](supabase/schema.sql). It creates the shared-state table and RLS policy, restricting all reads and writes to the approved accounts.
5. Copy the project's URL and anon/publishable key into `config.js`. If you change the approved accounts, update the SQL policy as well.
6. Configure custom SMTP in Supabase for reliable email delivery. The built-in email service may be rate-limited.

Do not disable RLS or add public read/write policies. The client-side email list only assigns app roles; multiple emails can share a role. The SQL policy is the data-access boundary.
Existing Firebase data is not copied automatically; this setup starts with an empty Supabase table.

## Run locally

From the project directory:

```powershell
python -m http.server 8000
```

Open `http://localhost:8000`. Email sign-in requires the redirect URL to be allowlisted in Supabase.

## Deploy to Vercel

1. Push this project to a Git provider, then import that repository in Vercel (or run `npx vercel` in the project directory).
2. Use the project directory as the root. This is a static site: choose **Other** if asked for a framework, with no build command and no install command.
3. Deploy, then add the resulting `https://…vercel.app` URL to Supabase **Authentication → URL Configuration** as the Site URL and an allowed redirect URL.
4. Redeploy if you changed `config.js` after the first deployment. Configure any custom domain in both Vercel and the Supabase redirect allowlist.

## Notes

- The site and bundled photos are public. Do not put private photos in `images/`.
- Voice notes are stored as data in Supabase and are limited to 90 seconds.
- The museum's Three.js engine loads from jsDelivr and needs an internet connection.
- If Supabase is not configured, shared state falls back to local browser storage; sign-in and cross-device sharing require Supabase setup.
