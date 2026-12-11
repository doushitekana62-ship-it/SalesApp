drop policy if exists leads_update_scope on public.leads;
create policy leads_update_scope on public.leads for update to authenticated
using (private.can_access_lead(id))
with check (
  exists(select 1 from public.profiles me
    where me.id=(select auth.uid()) and me.is_active
      and me.role in ('ADMIN','MANAGEMENT','DIRECTOR','SALES'))
  and exists(select 1 from public.profiles p
    where p.id=pic_id and p.is_active and p.role='SALES')
);
