-- Run once in Supabase > SQL Editor for a NEW project.
-- Enables ownership with RLS: signed-in users only access their own records.
create extension if not exists pgcrypto;

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('income', 'expense')),
  amount numeric(12, 2) not null check (amount > 0),
  category text not null check (length(category) between 1 and 50),
  note text not null default '',
  occurred_on date not null default current_date,
  created_at timestamptz not null default now()
);
create index if not exists idx_transactions_user_date on public.transactions(user_id, occurred_on desc);

create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  destination text not null check (length(destination) between 1 and 100),
  currency char(3) not null,
  budget_php numeric(12,2) not null check (budget_php > 0),
  start_date date,
  created_at timestamptz not null default now()
);
create index if not exists idx_trips_user on public.trips(user_id, created_at desc);

create table if not exists public.budgets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  monthly_limit numeric(12,2) not null check (monthly_limit > 0)
);

alter table public.transactions enable row level security;
alter table public.trips enable row level security;
alter table public.budgets enable row level security;

drop policy if exists "Users manage own transactions" on public.transactions;
create policy "Users manage own transactions" on public.transactions
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "Users manage own trips" on public.trips;
create policy "Users manage own trips" on public.trips
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "Users manage own budget" on public.budgets;
create policy "Users manage own budget" on public.budgets
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.transactions, public.trips, public.budgets to authenticated;
