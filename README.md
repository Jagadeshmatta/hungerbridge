# HungerBridge
Hyperlocal food surplus sharing. Accounts, map view, nearby (15 km) alerts while the app is open, claims with automatic waitlist, pickup codes, donation and received history, impact counter.
Exact address and phone are shown only to confirmed receivers.

Stack: React 19, Vite, Leaflet, Supabase (Postgres, auth, row level security), GitHub Pages.

## Run
1. Supabase: run `supabase/schema.sql` in SQL Editor (erases old listings). Turn off "Confirm email" while testing.
2. Copy `.env.example` to `.env` and fill the Project URL and publishable key.
3. `npm install` then `npm run dev`

## Deploy
1. Create an empty public repo `hungerbridge`. Settings > Pages > Source: GitHub Actions.
2. Settings > Secrets and variables > Actions > Variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_KEY`.
3. `git init && git add . && git commit -m "HungerBridge" && git branch -M main`
4. `git remote add origin https://github.com/Jagadeshmatta/hungerbridge.git && git push -u origin main`
