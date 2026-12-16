-- KAIZEN inventory and quotation modules. Additive only; no existing records are deleted.
create table if not exists public.inventory_items (
 id uuid primary key default gen_random_uuid(),
 item_name text not null check (char_length(btrim(item_name)) between 1 and 180),
 item_type text not null check (item_type in ('LOANABLE','MERCHANDISE')),
 opening_qty integer not null default 0 check (opening_qty >= 0),
 current_qty integer not null default 0 check (current_qty >= 0),
 input_date date not null default current_date,
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.inventory_transactions (
 id uuid primary key default gen_random_uuid(),
 item_id uuid not null references public.inventory_items(id),
 transaction_type text not null check (transaction_type in ('IN','LOAN_OUT','LOAN_RETURN','MERCHANDISE_OUT','ADJUSTMENT')),
 quantity integer not null check (quantity > 0),
 transaction_date date not null default current_date,
 recipient text,
 customer_name text,
 notes text,
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now()
);
create table if not exists public.quotations (
 id uuid primary key default gen_random_uuid(),
 quotation_no text not null unique,
 inquiry_id uuid references public.inquiries(id),
 customer_name text not null,
 attention_to text,
 quotation_date date not null default current_date,
 project_title text not null,
 currency text not null default 'IDR',
 items jsonb not null default '[]'::jsonb,
 scopes text,
 out_of_scope text,
 quotation_notes text,
 validity text,
 delivery text,
 installation text,
 payment_terms text,
 total numeric not null default 0 check (total >= 0),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now()
);
alter table public.inventory_items enable row level security;
alter table public.inventory_transactions enable row level security;
alter table public.quotations enable row level security;
drop policy if exists inventory_items_read_authenticated on public.inventory_items;
create policy inventory_items_read_authenticated on public.inventory_items for select to authenticated using (true);
drop policy if exists inventory_items_admin_write on public.inventory_items;
create policy inventory_items_admin_write on public.inventory_items for all to authenticated
using (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role in ('ADMIN','MANAGEMENT')))
with check (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role in ('ADMIN','MANAGEMENT')));
drop policy if exists inventory_transactions_read_authenticated on public.inventory_transactions;
create policy inventory_transactions_read_authenticated on public.inventory_transactions for select to authenticated using (true);
drop policy if exists inventory_transactions_write_authenticated on public.inventory_transactions;
create policy inventory_transactions_write_authenticated on public.inventory_transactions for insert to authenticated
with check (created_by=auth.uid() and exists(select 1 from public.profiles p where p.id=auth.uid() and p.is_active));
drop policy if exists quotations_read_authenticated on public.quotations;
create policy quotations_read_authenticated on public.quotations for select to authenticated using (true);
drop policy if exists quotations_insert_sales_roles on public.quotations;
create policy quotations_insert_sales_roles on public.quotations for insert to authenticated
with check (created_by=auth.uid() and exists(select 1 from public.profiles p where p.id=auth.uid() and p.role in ('ADMIN','SALES','MANAGEMENT','DIRECTOR')));
grant select, insert, update, delete on public.inventory_items to authenticated;
grant select, insert on public.inventory_transactions to authenticated;
grant select, insert on public.quotations to authenticated;
