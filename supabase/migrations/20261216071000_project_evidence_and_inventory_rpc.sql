-- Inventory stock movement must be atomic and validated server-side.
create or replace function public.record_inventory_transaction(
 p_item_id uuid,
 p_transaction_type text,
 p_quantity integer,
 p_transaction_date date,
 p_recipient text default null,
 p_notes text default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_item public.inventory_items%rowtype; v_next integer;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if not exists(select 1 from public.profiles where id=auth.uid() and is_active=true) then raise exception 'Active employee required'; end if;
 if p_quantity is null or p_quantity<=0 then raise exception 'Quantity must be greater than zero'; end if;
 if p_transaction_type not in ('IN','LOAN_OUT','LOAN_RETURN','MERCHANDISE_OUT') then raise exception 'Invalid transaction type'; end if;
 select * into v_item from public.inventory_items where id=p_item_id for update;
 if not found then raise exception 'Inventory item not found'; end if;
 if p_transaction_type='LOAN_RETURN' and v_item.item_type<>'LOANABLE' then raise exception 'Only loanable items can be returned'; end if;
 if p_transaction_type in ('LOAN_OUT','MERCHANDISE_OUT') then v_next:=v_item.current_qty-p_quantity; else v_next:=v_item.current_qty+p_quantity; end if;
 if v_next<0 then raise exception 'Insufficient stock'; end if;
 update public.inventory_items set current_qty=v_next,updated_at=now() where id=p_item_id;
 insert into public.inventory_transactions(item_id,transaction_type,quantity,transaction_date,recipient,notes,created_by)
 values(p_item_id,p_transaction_type,p_quantity,coalesce(p_transaction_date,current_date),p_recipient,p_notes,auth.uid());
end; $$;
revoke all on function public.record_inventory_transaction(uuid,text,integer,date,text,text) from public, anon;
grant execute on function public.record_inventory_transaction(uuid,text,integer,date,text,text) to authenticated;

-- Project execution checklist. Each step requires a supporting photo/PDF path.
alter table public.inquiries add column if not exists po_evidence_path text;
alter table public.inquiries add column if not exists po_evidence_uploaded_at timestamptz;
create table if not exists public.inquiry_project_steps (
 id uuid primary key default gen_random_uuid(),
 inquiry_id uuid not null references public.inquiries(id) on delete cascade,
 step_key text not null check(step_key in ('ENGINEERING_MEETING','MATERIAL_PURCHASING','WORKSHOP_MECHANICAL','WORKSHOP_ELECTRICAL','WORKSHOP_REFRACTORY','QC','COMMISSIONING')),
 step_order smallint not null check(step_order between 1 and 7),
 evidence_path text not null,
 completed_by uuid not null references public.profiles(id),
 completed_at timestamptz not null default now(),
 unique(inquiry_id,step_key),
 unique(inquiry_id,step_order)
);
alter table public.inquiry_project_steps enable row level security;
drop policy if exists inquiry_project_steps_read on public.inquiry_project_steps;
create policy inquiry_project_steps_read on public.inquiry_project_steps for select to authenticated using (true);
drop policy if exists inquiry_project_steps_insert on public.inquiry_project_steps;
create policy inquiry_project_steps_insert on public.inquiry_project_steps for insert to authenticated
with check (completed_by=auth.uid() and exists(select 1 from public.profiles where id=auth.uid() and is_active=true));
grant select,insert on public.inquiry_project_steps to authenticated;
