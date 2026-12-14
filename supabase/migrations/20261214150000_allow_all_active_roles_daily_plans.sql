-- Daily work plans are available to every active employee account.
drop policy if exists employee_daily_plans_insert_self on public.employee_daily_plans;
create policy employee_daily_plans_insert_self on public.employee_daily_plans
for insert to authenticated with check (
  employee_id=(select auth.uid())
  and exists(
    select 1 from public.profiles p
    where p.id=(select auth.uid()) and p.is_active and p.role<>'PENDING'
  )
);

drop policy if exists employee_daily_plans_update_self on public.employee_daily_plans;
create policy employee_daily_plans_update_self on public.employee_daily_plans
for update to authenticated using (employee_id=(select auth.uid()))
with check (
  employee_id=(select auth.uid())
  and exists(
    select 1 from public.profiles p
    where p.id=(select auth.uid()) and p.is_active and p.role<>'PENDING'
  )
);
