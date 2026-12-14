-- Inquiry & Project Monitor: employee plans and shared reminder foundation
-- Additive only. Existing Inquiry, Vehicle, profile, notification and Leads data are preserved.

create table if not exists public.employee_daily_plans (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles(id) on delete cascade,
  plan_date date not null,
  plan_text text not null check (char_length(btrim(plan_text)) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint employee_daily_plans_employee_date_key unique(employee_id, plan_date),
  constraint employee_daily_plans_weekday_check check (extract(isodow from plan_date) between 1 and 5)
);
create index if not exists employee_daily_plans_date_idx on public.employee_daily_plans(plan_date);
alter table public.employee_daily_plans enable row level security;

drop policy if exists employee_daily_plans_read_active on public.employee_daily_plans;
create policy employee_daily_plans_read_active on public.employee_daily_plans
for select to authenticated using (
  exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active)
);
drop policy if exists employee_daily_plans_insert_self on public.employee_daily_plans;
create policy employee_daily_plans_insert_self on public.employee_daily_plans
for insert to authenticated with check (
  employee_id=(select auth.uid())
  and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active
    and p.role in ('SALES','MAINTENANCE','ENGINEERING','PLANNER','ADMIN'))
);
drop policy if exists employee_daily_plans_update_self on public.employee_daily_plans;
create policy employee_daily_plans_update_self on public.employee_daily_plans
for update to authenticated using (employee_id=(select auth.uid()))
with check (
  employee_id=(select auth.uid())
  and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active
    and p.role in ('SALES','MAINTENANCE','ENGINEERING','PLANNER','ADMIN'))
);
grant select,insert,update on public.employee_daily_plans to authenticated;

create table if not exists public.team_reminders (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles(id),
  title text not null check (char_length(btrim(title)) between 1 and 180),
  memo text,
  reminder_type text not null default 'OTHER'
    check (reminder_type in ('MEETING','SURVEY','QUOTATION','FOLLOW_UP','OTHER')),
  event_at timestamptz not null,
  notify_rule text not null default 'MORNING'
    check (notify_rule in ('AT_TIME','15_MIN','30_MIN','1_HOUR','1_DAY','MORNING')),
  status text not null default 'SCHEDULED'
    check (status in ('SCHEDULED','COMPLETED','CANCELLED','EXPIRED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists team_reminders_event_status_idx on public.team_reminders(status,event_at);

create table if not exists public.team_reminder_participants (
  reminder_id uuid not null references public.team_reminders(id) on delete cascade,
  participant_id uuid not null references public.profiles(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key(reminder_id, participant_id)
);
create index if not exists team_reminder_participants_user_idx
  on public.team_reminder_participants(participant_id, reminder_id);

alter table public.team_reminders enable row level security;
alter table public.team_reminder_participants enable row level security;

create or replace function private.can_access_team_reminder(p_reminder_id uuid)
returns boolean language sql stable security definer set search_path=''
as $$
  select exists(
    select 1 from public.team_reminders r
    join public.profiles me on me.id=(select auth.uid()) and me.is_active
    where r.id=p_reminder_id
      and (r.created_by=me.id or exists(
        select 1 from public.team_reminder_participants rp
        where rp.reminder_id=r.id and rp.participant_id=me.id
      ) or me.role in ('ADMIN','MANAGEMENT','DIRECTOR'))
  );
$$;
grant execute on function private.can_access_team_reminder(uuid) to authenticated;

drop policy if exists team_reminders_read_participants on public.team_reminders;
create policy team_reminders_read_participants on public.team_reminders
for select to authenticated using (private.can_access_team_reminder(id));
drop policy if exists team_reminders_create_active on public.team_reminders;
create policy team_reminders_create_active on public.team_reminders
for insert to authenticated with check (
  created_by=(select auth.uid())
  and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active)
);
drop policy if exists team_reminders_update_creator_or_admin on public.team_reminders;
create policy team_reminders_update_creator_or_admin on public.team_reminders
for update to authenticated using (
  created_by=(select auth.uid()) or exists(
    select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active
      and p.role in ('ADMIN','MANAGEMENT','DIRECTOR')
  )
) with check (
  created_by=(select auth.uid()) or exists(
    select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active
      and p.role in ('ADMIN','MANAGEMENT','DIRECTOR')
  )
);

drop policy if exists team_reminder_participants_read_scope on public.team_reminder_participants;
create policy team_reminder_participants_read_scope on public.team_reminder_participants
for select to authenticated using (private.can_access_team_reminder(reminder_id));
drop policy if exists team_reminder_participants_manage_creator on public.team_reminder_participants;
create policy team_reminder_participants_insert_creator on public.team_reminder_participants
for insert to authenticated with check (
  exists(select 1 from public.team_reminders r where r.id=reminder_id
    and (r.created_by=(select auth.uid()) or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.role in ('ADMIN','MANAGEMENT','DIRECTOR'))))
  and exists(select 1 from public.profiles p where p.id=participant_id and p.is_active)
);
create policy team_reminder_participants_update_creator on public.team_reminder_participants
for update to authenticated using (
  exists(select 1 from public.team_reminders r where r.id=reminder_id
    and (r.created_by=(select auth.uid()) or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.role in ('ADMIN','MANAGEMENT','DIRECTOR'))))
) with check (
  exists(select 1 from public.team_reminders r where r.id=reminder_id
    and (r.created_by=(select auth.uid()) or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.role in ('ADMIN','MANAGEMENT','DIRECTOR'))))
  and exists(select 1 from public.profiles p where p.id=participant_id and p.is_active)
);
create policy team_reminder_participants_delete_creator on public.team_reminder_participants
for delete to authenticated using (
  exists(select 1 from public.team_reminders r where r.id=reminder_id
    and (r.created_by=(select auth.uid()) or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.role in ('ADMIN','MANAGEMENT','DIRECTOR'))))
);
grant select,insert,update on public.team_reminders to authenticated;
grant select,insert,update,delete on public.team_reminder_participants to authenticated;

alter table public.notifications add column if not exists team_reminder_id uuid
  references public.team_reminders(id) on delete cascade;
create index if not exists notifications_team_reminder_idx
  on public.notifications(team_reminder_id,recipient_id);

-- Personal reminders intentionally remain browser-local and are not stored here.
-- Automatic delivery and status transitions require a scheduled worker/cron job;
-- this migration does not claim to send notifications or auto-complete reminders.
