drop policy if exists lead_contacts_write_scope on public.lead_contacts;
create policy lead_contacts_insert_scope on public.lead_contacts for insert to authenticated
with check (private.can_access_lead(lead_id) and exists(select 1 from public.leads l where l.id=lead_id and l.lead_status<>'CONVERTED'));
create policy lead_contacts_update_scope on public.lead_contacts for update to authenticated
using (private.can_access_lead(lead_id) and exists(select 1 from public.leads l where l.id=lead_id and l.lead_status<>'CONVERTED'))
with check (private.can_access_lead(lead_id) and exists(select 1 from public.leads l where l.id=lead_id and l.lead_status<>'CONVERTED'));
create policy lead_contacts_delete_scope on public.lead_contacts for delete to authenticated
using (private.can_access_lead(lead_id) and exists(select 1 from public.leads l where l.id=lead_id and l.lead_status<>'CONVERTED'));
