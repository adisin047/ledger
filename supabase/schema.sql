-- Expense Tracker: full schema + RLS + default categories trigger.
-- Paste this entire file into Supabase SQL Editor and click Run.
-- Safe to re-run: uses IF NOT EXISTS / drop-before-create where relevant.

-- =========================================================================
-- TABLES
-- =========================================================================

create table if not exists public.categories (
  id             bigint generated always as identity primary key,
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name           text not null,
  limit_amount   numeric null,
  limit_currency text null,
  color          text not null,
  position       int not null default 0,
  icon           text null,
  created_at     timestamptz not null default now(),
  unique (user_id, name)
);

alter table public.categories add column if not exists icon text null;

create index if not exists categories_user_id_idx on public.categories (user_id);

create table if not exists public.expenses (
  id               bigint generated always as identity primary key,
  user_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  category_id      bigint null references public.categories(id) on delete set null,
  description      text not null,
  amount           numeric not null,
  currency         text not null,
  expense_date     date not null,
  transaction_type text not null default 'debit',
  created_at       timestamptz not null default now()
);

alter table public.expenses add column if not exists transaction_type text not null default 'debit';

create index if not exists expenses_user_date_idx on public.expenses (user_id, expense_date desc);
create index if not exists expenses_user_category_idx on public.expenses (user_id, category_id);

create table if not exists public.budgets (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  month      text not null,
  amount     numeric not null,
  currency   text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, month)
);

-- =========================================================================
-- ROW LEVEL SECURITY
-- =========================================================================

alter table public.categories enable row level security;
alter table public.expenses   enable row level security;
alter table public.budgets    enable row level security;

drop policy if exists "categories_select_own" on public.categories;
drop policy if exists "categories_insert_own" on public.categories;
drop policy if exists "categories_update_own" on public.categories;
drop policy if exists "categories_delete_own" on public.categories;

create policy "categories_select_own" on public.categories
  for select using (auth.uid() = user_id);
create policy "categories_insert_own" on public.categories
  for insert with check (auth.uid() = user_id);
create policy "categories_update_own" on public.categories
  for update using (auth.uid() = user_id);
create policy "categories_delete_own" on public.categories
  for delete using (auth.uid() = user_id);

drop policy if exists "expenses_select_own" on public.expenses;
drop policy if exists "expenses_insert_own" on public.expenses;
drop policy if exists "expenses_update_own" on public.expenses;
drop policy if exists "expenses_delete_own" on public.expenses;

create policy "expenses_select_own" on public.expenses
  for select using (auth.uid() = user_id);
create policy "expenses_insert_own" on public.expenses
  for insert with check (auth.uid() = user_id);
create policy "expenses_update_own" on public.expenses
  for update using (auth.uid() = user_id);
create policy "expenses_delete_own" on public.expenses
  for delete using (auth.uid() = user_id);

drop policy if exists "budgets_select_own" on public.budgets;
drop policy if exists "budgets_insert_own" on public.budgets;
drop policy if exists "budgets_update_own" on public.budgets;
drop policy if exists "budgets_delete_own" on public.budgets;

create policy "budgets_select_own" on public.budgets
  for select using (auth.uid() = user_id);
create policy "budgets_insert_own" on public.budgets
  for insert with check (auth.uid() = user_id);
create policy "budgets_update_own" on public.budgets
  for update using (auth.uid() = user_id);
create policy "budgets_delete_own" on public.budgets
  for delete using (auth.uid() = user_id);

-- =========================================================================
-- SEED DEFAULT CATEGORIES FOR EACH NEW USER
-- =========================================================================

create or replace function public.seed_default_categories()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.categories (user_id, name, color, position) values
    (new.id, 'Food',          '#f97316', 0),
    (new.id, 'Transport',     '#06b6d4', 1),
    (new.id, 'Bills',         '#a855f7', 2),
    (new.id, 'Entertainment', '#ec4899', 3),
    (new.id, 'Shopping',      '#eab308', 4),
    (new.id, 'Other',         '#64748b', 5);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.seed_default_categories();

-- =========================================================================
-- SCAN USAGE  (rate-limits the receipt-scanning API per user per day)
-- =========================================================================

create table if not exists public.scan_usage (
  user_id   uuid not null references auth.users(id) on delete cascade,
  scan_date date not null default current_date,
  count     int  not null default 0,
  primary key (user_id, scan_date)
);

create index if not exists scan_usage_user_date_idx on public.scan_usage (user_id, scan_date);

alter table public.scan_usage enable row level security;

drop policy if exists "scan_usage_own" on public.scan_usage;
create policy "scan_usage_own" on public.scan_usage
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- =========================================================================
-- PDF PARSE USAGE  (rate-limits bank statement PDF parsing: 5/user/day)
-- =========================================================================

create table if not exists public.pdf_parse_usage (
  user_id    uuid not null references auth.users(id) on delete cascade,
  parse_date date not null default current_date,
  count      int  not null default 0,
  primary key (user_id, parse_date)
);

create index if not exists pdf_parse_usage_user_date_idx on public.pdf_parse_usage (user_id, parse_date);

alter table public.pdf_parse_usage enable row level security;

drop policy if exists "pdf_parse_usage_own" on public.pdf_parse_usage;
create policy "pdf_parse_usage_own" on public.pdf_parse_usage
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- =========================================================================
-- MIGRATION: Add position column to existing installs
-- Run this block once if your categories table was created before position
-- was added. Safe to run again (add column is idempotent).
-- =========================================================================
alter table public.categories add column if not exists position int not null default 0;

with ranked as (
  select id,
    (row_number() over (partition by user_id order by name) - 1)::int as pos
  from public.categories
  where position = 0
)
update public.categories c
set position = ranked.pos
from ranked
where c.id = ranked.id;

-- =========================================================================
-- SPLIT FEATURE: People, Groups, Expenses, Payers, Shares
-- =========================================================================

-- Reusable contacts / people per user (is_self marks the user themselves)
create table if not exists public.split_people (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null,
  is_self    boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists split_people_user_id_idx on public.split_people (user_id);

-- Named groups of people
create table if not exists public.split_groups (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null,
  created_at timestamptz not null default now()
);

create index if not exists split_groups_user_id_idx on public.split_groups (user_id);

-- Which people belong to each group
create table if not exists public.split_group_members (
  group_id  bigint not null references public.split_groups(id) on delete cascade,
  person_id bigint not null references public.split_people(id) on delete cascade,
  primary key (group_id, person_id)
);

-- Split expense records (the "bill" for a group)
create table if not exists public.split_expenses (
  id           bigint generated always as identity primary key,
  group_id     bigint not null references public.split_groups(id) on delete cascade,
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  description  text not null,
  total_amount numeric not null,
  currency     text not null,
  expense_date date not null,
  category_id  bigint null references public.categories(id) on delete set null,
  created_at   timestamptz not null default now()
);

create index if not exists split_expenses_group_idx  on public.split_expenses (group_id);
create index if not exists split_expenses_user_idx   on public.split_expenses (user_id);

-- Who fronted money for a split expense (can be multiple payers)
create table if not exists public.split_payers (
  id               bigint generated always as identity primary key,
  split_expense_id bigint not null references public.split_expenses(id) on delete cascade,
  person_id        bigint not null references public.split_people(id) on delete cascade,
  amount_paid      numeric not null,
  settled          boolean not null default false,
  unique (split_expense_id, person_id)
);

-- Add settled column to existing split_payers tables
alter table public.split_payers add column if not exists settled boolean not null default false;

-- Each participant's share of the expense
create table if not exists public.split_shares (
  id               bigint generated always as identity primary key,
  split_expense_id bigint not null references public.split_expenses(id) on delete cascade,
  person_id        bigint not null references public.split_people(id) on delete cascade,
  share_amount     numeric not null,
  settled          boolean not null default false,
  unique (split_expense_id, person_id)
);

-- Link expenses table back to split_expenses (for auto-created user-share expense rows)
alter table public.expenses add column if not exists split_expense_id bigint null references public.split_expenses(id) on delete set null;

-- =========================================================================
-- SPLIT RLS
-- =========================================================================

alter table public.split_people         enable row level security;
alter table public.split_groups         enable row level security;
alter table public.split_group_members  enable row level security;
alter table public.split_expenses       enable row level security;
alter table public.split_payers         enable row level security;
alter table public.split_shares         enable row level security;

drop policy if exists "split_people_select" on public.split_people;
drop policy if exists "split_people_insert" on public.split_people;
drop policy if exists "split_people_update" on public.split_people;
drop policy if exists "split_people_delete" on public.split_people;
create policy "split_people_select" on public.split_people for select using (auth.uid() = user_id);
create policy "split_people_insert" on public.split_people for insert with check (auth.uid() = user_id);
create policy "split_people_update" on public.split_people for update using (auth.uid() = user_id);
create policy "split_people_delete" on public.split_people for delete using (auth.uid() = user_id);

drop policy if exists "split_groups_select" on public.split_groups;
drop policy if exists "split_groups_insert" on public.split_groups;
drop policy if exists "split_groups_update" on public.split_groups;
drop policy if exists "split_groups_delete" on public.split_groups;
create policy "split_groups_select" on public.split_groups for select using (auth.uid() = user_id);
create policy "split_groups_insert" on public.split_groups for insert with check (auth.uid() = user_id);
create policy "split_groups_update" on public.split_groups for update using (auth.uid() = user_id);
create policy "split_groups_delete" on public.split_groups for delete using (auth.uid() = user_id);

drop policy if exists "split_group_members_select" on public.split_group_members;
drop policy if exists "split_group_members_insert" on public.split_group_members;
drop policy if exists "split_group_members_delete" on public.split_group_members;
create policy "split_group_members_select" on public.split_group_members
  for select using (exists (select 1 from public.split_groups g where g.id = group_id and g.user_id = auth.uid()));
create policy "split_group_members_insert" on public.split_group_members
  for insert with check (exists (select 1 from public.split_groups g where g.id = group_id and g.user_id = auth.uid()));
create policy "split_group_members_delete" on public.split_group_members
  for delete using (exists (select 1 from public.split_groups g where g.id = group_id and g.user_id = auth.uid()));

drop policy if exists "split_expenses_select" on public.split_expenses;
drop policy if exists "split_expenses_insert" on public.split_expenses;
drop policy if exists "split_expenses_update" on public.split_expenses;
drop policy if exists "split_expenses_delete" on public.split_expenses;
create policy "split_expenses_select" on public.split_expenses for select using (auth.uid() = user_id);
create policy "split_expenses_insert" on public.split_expenses for insert with check (auth.uid() = user_id);
create policy "split_expenses_update" on public.split_expenses for update using (auth.uid() = user_id);
create policy "split_expenses_delete" on public.split_expenses for delete using (auth.uid() = user_id);

drop policy if exists "split_payers_select" on public.split_payers;
drop policy if exists "split_payers_insert" on public.split_payers;
drop policy if exists "split_payers_update" on public.split_payers;
drop policy if exists "split_payers_delete" on public.split_payers;
create policy "split_payers_select" on public.split_payers
  for select using (exists (select 1 from public.split_expenses se where se.id = split_expense_id and se.user_id = auth.uid()));
create policy "split_payers_insert" on public.split_payers
  for insert with check (exists (select 1 from public.split_expenses se where se.id = split_expense_id and se.user_id = auth.uid()));
create policy "split_payers_update" on public.split_payers
  for update using (exists (select 1 from public.split_expenses se where se.id = split_expense_id and se.user_id = auth.uid()));
create policy "split_payers_delete" on public.split_payers
  for delete using (exists (select 1 from public.split_expenses se where se.id = split_expense_id and se.user_id = auth.uid()));

drop policy if exists "split_shares_select" on public.split_shares;
drop policy if exists "split_shares_insert" on public.split_shares;
drop policy if exists "split_shares_update" on public.split_shares;
drop policy if exists "split_shares_delete" on public.split_shares;
create policy "split_shares_select" on public.split_shares
  for select using (exists (select 1 from public.split_expenses se where se.id = split_expense_id and se.user_id = auth.uid()));
create policy "split_shares_insert" on public.split_shares
  for insert with check (exists (select 1 from public.split_expenses se where se.id = split_expense_id and se.user_id = auth.uid()));
create policy "split_shares_update" on public.split_shares
  for update using (exists (select 1 from public.split_expenses se where se.id = split_expense_id and se.user_id = auth.uid()));
create policy "split_shares_delete" on public.split_shares
  for delete using (exists (select 1 from public.split_expenses se where se.id = split_expense_id and se.user_id = auth.uid()));
