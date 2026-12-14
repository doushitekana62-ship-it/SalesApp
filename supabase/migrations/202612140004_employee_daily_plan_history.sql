create table if not exists public.employee_daily_plan_history (
 id uuid primary key default gen_random_uuid(),
 plan_id uuid not null references public.employee_daily_plans(id) on delete cascade,
 employee_id uuid not null references public.profiles(id),
 plan_date date not null,
 previous_text text,
 new_text text not null,
 change_type text not null check(change_type in ('CREATED','UPDATED')),
 changed_by uuid references public.profiles(id),
 changed_at timestamptz not null default now()
);
create index if not exists employee_daily_plan_history_employee_date_idx on public.employee_daily_plan_history(employee_id,plan_date,changed_at desc);
alter table public.employee_daily_plan_history enable row level security;
drop policy if exists employee_daily_plan_history_read_active on public.employee_daily_plan_history;
create policy employee_daily_plan_history_read_active on public.employee_daily_plan_history for select to authenticated
using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active));
grant select on public.employee_daily_plan_history to authenticated;
create or replace function private.audit_employee_daily_plan()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 insert into public.employee_daily_plan_history(plan_id,employee_id,plan_date,previous_text,new_text,change_type,changed_by)
 values(new.id,new.employee_id,new.plan_date,case when tg_op='UPDATE' then old.plan_text else null end,new.plan_text,case when tg_op='INSERT' then 'CREATED' else 'UPDATED' end,auth.uid());
 return new;
end;
$$;
drop trigger if exists employee_daily_plans_audit on public.employee_daily_plans;
create trigger employee_daily_plans_audit after insert or update on public.employee_daily_plans for each row execute function private.audit_employee_daily_plan();