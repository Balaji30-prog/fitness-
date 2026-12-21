-- FITZONE Gym & Fitness Club
-- Optional future Supabase PostgreSQL schema with Row Level Security (RLS)
-- Apply this script in the Supabase SQL Editor when migrating off the built-in Node SQLite backend.

create extension if not exists "pgcrypto";

-- 1. Membership Enquiries
create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  reference_code text not null unique,
  full_name text not null,
  phone text not null,
  email text not null,
  membership_plan text not null,
  fitness_goal text not null default 'General Fitness',
  message text not null default '',
  source_context text not null default 'contact-form',
  consent boolean not null default true,
  status text not null default 'new' check (status in ('new', 'contacted', 'converted', 'closed')),
  admin_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Online Membership Registrations
create table if not exists public.registrations (
  id uuid primary key default gen_random_uuid(),
  registration_code text not null unique,
  full_name text not null,
  phone text not null,
  email text not null,
  membership_plan text not null,
  duration_months integer not null default 3,
  fitness_goal text not null default 'General Fitness',
  preferred_start_date date,
  emergency_contact text not null default '',
  medical_note text not null default '',
  status text not null default 'pending' check (status in ('pending', 'contacted', 'active', 'cancelled')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'verified', 'waived')),
  admin_notes text not null default '',
  consent boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Enable Row Level Security
alter table public.enquiries enable row level security;
alter table public.registrations enable row level security;

-- Public visitors can INSERT only (cannot read other visitors' records)
create policy "Public can submit enquiries"
  on public.enquiries for insert
  to anon, authenticated
  with check (consent = true);

create policy "Public can submit registrations"
  on public.registrations for insert
  to anon, authenticated
  with check (consent = true);

-- Authenticated admin role only for SELECT / UPDATE / DELETE
-- Configure app_metadata.role = 'admin' on admin users in Supabase Auth
create policy "Admins manage enquiries"
  on public.enquiries for all
  to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create policy "Admins manage registrations"
  on public.registrations for all
  to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
