# HungerBridge

A food surplus sharing web app that connects donors with nearby people who can use the food.

**Live demo:** https://jagadeshmatta.github.io/hungerbridge/

## Features
- Email and password login
- Post surplus food with packet count, Veg/Non-veg, pickup address, location and expiry time
- List and map views with search, filter and nearest-first sorting
- Alerts for new donations within 15 km (while the app is open)
- Claim a packet, or join a waitlist that promotes automatically
- 4-digit pickup code to confirm the handover
- Directions and call button for confirmed receivers
- Donation and received history, with impact counters

## Tech stack
React 19, Vite, Leaflet with OpenStreetMap, Supabase (PostgreSQL, Auth, Row Level Security), GitHub Actions, GitHub Pages

## How it works
1. A donor posts food with a pickup location.
2. A receiver claims a packet and gets the address and a pickup code.
3. The donor enters the code to confirm collection.

The exact address and phone number are shown only to the donor and confirmed receivers. Claims lock the listing row in the database, so the last packet cannot be given twice.

## Run locally
Requires Node.js 22 and a Supabase project.

```bash
git clone https://github.com/Jagadeshmatta/hungerbridge.git
cd hungerbridge
npm install
```

1. Run `supabase/schema.sql` in the Supabase SQL Editor. It erases existing listings and claims.
2. Copy `.env.example` to `.env` and add your Project URL and publishable key.
3. Start the app with `npm run dev`.

## Deployment
Every push to `main` deploys to GitHub Pages. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` as Actions variables in the repository.

## Future work
Push notifications, password reset, food photos and reporting of bad posts.

## Author
[Jagadesh Matta](https://github.com/Jagadeshmatta)
