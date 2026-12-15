-- Shared annual sales targets: readable by active members, writable only by active ADMIN.
create table if not exists public.sales_targets (
  target_year integer primary key check (target_year between 2000 and 2100),
  target_value numeric(18,2) not null default 0 check (target_value >= 0),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.sales_targets enable row level security;

grant select, insert, update on public.sales_targets to authenticated;

drop policy if exists "active members read sales targets" on public.sales_targets;
create policy "active members read sales targets"
on public.sales_targets
for select
to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
  )
);

drop policy if exists "admin insert sales targets" on public.sales_targets;
create policy "admin insert sales targets"
on public.sales_targets
for insert
to authenticated
with check (private.is_active_admin());

drop policy if exists "admin update sales targets" on public.sales_targets;
create policy "admin update sales targets"
on public.sales_targets
for update
to authenticated
using (private.is_active_admin())
with check (private.is_active_admin());
