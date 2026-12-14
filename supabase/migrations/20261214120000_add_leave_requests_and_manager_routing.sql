alter table public.profiles
  add column if not exists manager_id uuid null references public.profiles(id) on delete set null;

create table if not exists public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles(id) on delete restrict,
  manager_id uuid null references public.profiles(id) on delete set null,
  division text not null,
  leave_type text not null check (leave_type in ('ANNUAL','SICK','PERSONAL','OTHER')),
  start_date date not null,
  end_date date not null,
  reason text not null,
  status text not null default 'PENDING' check (status in ('PENDING','APPROVED','REJECTED','CANCELLED')),
  manager_note text null,
  decided_by uuid null references public.profiles(id) on delete set null,
  decided_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint leave_dates_valid check (end_date >= start_date)
);
create index if not exists leave_requests_employee_dates_idx on public.leave_requests(employee_id,start_date,end_date);
create index if not exists leave_requests_manager_status_idx on public.leave_requests(manager_id,status,start_date);
alter table public.leave_requests enable row level security;
revoke all on public.leave_requests from anon;
grant select,insert,update on public.leave_requests to authenticated;

drop policy if exists leave_requests_read_participant on public.leave_requests;
create policy leave_requests_read_participant on public.leave_requests
for select to authenticated
using (
  employee_id = (select auth.uid())
  or manager_id = (select auth.uid())
  or exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='ADMIN' and p.is_active=true)
);
drop policy if exists leave_requests_submit_self on public.leave_requests;
create policy leave_requests_submit_self on public.leave_requests
for insert to authenticated
with check (
 employee_id=(select auth.uid())
 and manager_id=(select p.manager_id from public.profiles p where p.id=(select auth.uid()))
 and division=(select p.division from public.profiles p where p.id=(select auth.uid()))
 and status='PENDING' and decided_by is null and decided_at is null
);
drop policy if exists leave_requests_update_manager on public.leave_requests;
create policy leave_requests_update_manager on public.leave_requests
for update to authenticated
using (
 (manager_id=(select auth.uid()) and status='PENDING'
  and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='MANAGEMENT' and p.is_active=true))
 or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='ADMIN' and p.is_active=true)
)
with check (
 (manager_id=(select auth.uid()) and status in ('APPROVED','REJECTED','PENDING')
  and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='MANAGEMENT' and p.is_active=true))
 or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='ADMIN' and p.is_active=true)
);
