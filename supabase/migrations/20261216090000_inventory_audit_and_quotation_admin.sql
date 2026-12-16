-- Inventory audit attribution and quotation administration.
alter table public.inventory_items
  add column if not exists updated_by uuid references public.profiles(id);

update public.inventory_items
set updated_by = coalesce(updated_by, created_by)
where updated_by is null;

alter table public.quotations enable row level security;
drop policy if exists quotations_delete_admin on public.quotations;
create policy quotations_delete_admin on public.quotations
for delete to authenticated
using (exists (
  select 1 from public.profiles p
  where p.id = auth.uid() and p.is_active = true and p.role = 'ADMIN'
));

grant delete on public.quotations to authenticated;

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
 if p_transaction_type='MERCHANDISE_OUT' and v_item.item_type<>'MERCHANDISE' then raise exception 'Only merchandise can be given to customers'; end if;
 if p_transaction_type='LOAN_OUT' and v_item.item_type<>'LOANABLE' then raise exception 'Only loanable items can be borrowed'; end if;
 if p_transaction_type in ('LOAN_OUT','MERCHANDISE_OUT') then v_next:=v_item.current_qty-p_quantity; else v_next:=v_item.current_qty+p_quantity; end if;
 if v_next<0 then raise exception 'Insufficient stock'; end if;
 update public.inventory_items set current_qty=v_next,updated_at=now(),updated_by=auth.uid() where id=p_item_id;
 insert into public.inventory_transactions(item_id,transaction_type,quantity,transaction_date,recipient,notes,created_by)
 values(p_item_id,p_transaction_type,p_quantity,coalesce(p_transaction_date,current_date),p_recipient,p_notes,auth.uid());
end; $$;
revoke all on function public.record_inventory_transaction(uuid,text,integer,date,text,text) from public, anon;
grant execute on function public.record_inventory_transaction(uuid,text,integer,date,text,text) to authenticated;
