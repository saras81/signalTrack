# SignalTrack

Track portfolio positions and compute **buy signal strength** using live market data.

## What it does

- **Auth + sessions** via Supabase (email/password).
- **Portfolio dashboard** to add positions (ticker, shares, unit cost, horizon).
- **Signals** powered by Financial Modeling Prep (FMP):
  - Pulls quote, DCF fair value, RSI, and insider trading activity.
  - Produces a simple signal: **Strong Buy / Medium Buy / Weak Buy**.

## Tech stack

- Next.js (App Router) + TypeScript
- Tailwind CSS
- Supabase (`@supabase/ssr`, `@supabase/supabase-js`)

## Getting started

### 1) Install

```bash
npm install
```

### 2) Configure environment variables

Create `.env.local` in the project root:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-supabase-anon-key>
FMP_API_KEY=<your-financialmodelingprep-api-key>
```

Notes:
- `NEXT_PUBLIC_*` values are exposed to the browser (this is expected for Supabase public config).
- Never commit real keys to git.

### 3) Set up Supabase

In your Supabase project:

- **Enable email/password auth** in Authentication settings.
- Create a `portfolios` table with row-level security (RLS) enabled.

Suggested schema:

```sql
create table if not exists public.portfolios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  ticker text not null,
  unit_cost numeric not null,
  shares numeric not null,
  hold_horizon text not null,
  created_at timestamptz not null default now()
);

alter table public.portfolios enable row level security;

create policy "Users can read their own portfolios"
on public.portfolios for select
using (auth.uid() = user_id);

create policy "Users can insert their own portfolios"
on public.portfolios for insert
with check (auth.uid() = user_id);
```

If you want users to update/delete positions, add `update`/`delete` policies as well.

## Development

```bash
npm run dev
```

Then open `http://localhost:3000`. The app redirects to `/dashboard` and will send you to `/login` if you’re not signed in.

## Scripts

```bash
npm run dev    # start dev server
npm run build  # production build
npm run start  # run production server
npm run lint   # lint
```

## Project structure (high level)

- `app/`: Next.js routes (login/register/dashboard)
- `components/`: UI components (including the add-stock form)
- `lib/`: Supabase clients + signal calculation logic
- `types/`: shared TypeScript types

