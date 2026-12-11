-- Leads Management, shared company master, and inquiry linkage.
-- Additive migration: preserves legacy inquiries.customer and all existing rows.
create schema if not exists private;

create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  company_name text not null,
  normalized_name text generated always as (lower(regexp_replace(btrim(company_name), '\s+', ' ', 'g'))) stored,
  country_region text,
  company_business text,
  company_category text check (company_category is null or company_category in ('EXISTING_CUSTOMER','POTENTIAL_CUSTOMER','SUPPLIER_VENDOR','NOT_RELEVANT')),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint companies_normalized_name_key unique (normalized_name)
);
alter table public.companies enable row level security;
create index if not exists companies_name_search_idx on public.companies using gin (to_tsvector('simple', company_name));

create table if not exists private.inquiry_company_migration_backup (
  inquiry_id uuid primary key,
  original_customer text not null,
  captured_at timestamptz not null default now()
);
insert into private.inquiry_company_migration_backup(inquiry_id,original_customer)
select id,customer from public.inquiries
on conflict(inquiry_id) do nothing;

insert into public.companies(company_name)
select min(btrim(customer))
from public.inquiries
where nullif(btrim(customer),'') is not null
group by lower(regexp_replace(btrim(customer), '\s+', ' ', 'g'))
on conflict (normalized_name) do nothing;

alter table public.inquiries add column if not exists company_id uuid references public.companies(id);
select set_config('app.change_reason','System migration: link existing Inquiry records to shared company master',true);
update public.inquiries i
set company_id=c.id
from public.companies c
where i.company_id is null
  and lower(regexp_replace(btrim(i.customer), '\s+', ' ', 'g'))=c.normalized_name;

create or replace function private.sync_inquiry_company()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_company public.companies;
begin
  if tg_op='UPDATE' and new.customer is distinct from old.customer
     and new.company_id is not distinct from old.company_id then
    new.company_id:=null;
  end if;
  if new.company_id is not null and (tg_op='INSERT' or new.company_id is distinct from old.company_id) then
    select * into v_company from public.companies where id=new.company_id;
    if v_company.id is null then raise exception 'Perusahaan tidak ditemukan.'; end if;
    new.customer:=v_company.company_name;
  elsif nullif(btrim(new.customer),'') is not null then
    insert into public.companies(company_name,created_by)
    values(btrim(new.customer),coalesce(auth.uid(),new.created_by))
    on conflict(normalized_name) do update set company_name=public.companies.company_name
    returning * into v_company;
    new.company_id:=v_company.id;
  end if;
  return new;
end;
$$;
drop trigger if exists inquiries_sync_company on public.inquiries;
create trigger inquiries_sync_company before insert or update of customer,company_id on public.inquiries
for each row execute function private.sync_inquiry_company();

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id),
  lead_source text not null check (lead_source in ('EXHIBITION','FIELD_VISIT','REFERRAL','WEBSITE','LINKEDIN','SEMINAR','OTHER')),
  source_name text,
  lead_date date not null default current_date,
  event_date date,
  lead_status text not null default 'NEW' check (lead_status in ('NEW','CONTACTED','FOLLOW_UP','QUALIFIED','CONVERTED','DISQUALIFIED')),
  lead_temperature text not null default 'WARM' check (lead_temperature in ('HOT','WARM','COLD','NOT_RELEVANT')),
  lead_category text check (lead_category is null or lead_category in ('EXISTING_CUSTOMER','POTENTIAL_CUSTOMER','SUPPLIER_VENDOR','NOT_RELEVANT')),
  potential_offering text,
  pic_id uuid not null references public.profiles(id),
  created_by uuid not null references public.profiles(id),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists leads_pic_date_idx on public.leads(pic_id,lead_date desc);
create index if not exists leads_company_idx on public.leads(company_id);
create index if not exists leads_date_idx on public.leads(lead_date desc);

create table if not exists public.lead_contacts (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  salutation text,
  contact_name text not null,
  job_title text,
  email text,
  phone_number text,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists lead_contacts_lead_idx on public.lead_contacts(lead_id);

create table if not exists public.lead_history (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  actor_id uuid references public.profiles(id),
  event_type text not null,
  old_values jsonb,
  new_values jsonb,
  created_at timestamptz not null default now()
);
alter table public.lead_history enable row level security;
drop policy if exists lead_history_read_scope on public.lead_history;
create policy lead_history_read_scope on public.lead_history for select to authenticated
using (private.can_access_lead(lead_id));

create or replace function private.audit_lead_change()
returns trigger language plpgsql security definer set search_path=''
as $audit$
begin
  insert into public.lead_history(lead_id,actor_id,event_type,old_values,new_values)
  values(new.id,auth.uid(),case when tg_op='INSERT' then 'CREATED' else 'UPDATED' end,
    case when tg_op='UPDATE' then to_jsonb(old) else null end,to_jsonb(new));
  return new;
end;
$audit$;
drop trigger if exists leads_audit_trigger on public.leads;
create trigger leads_audit_trigger after insert or update on public.leads
for each row execute function private.audit_lead_change();

create table if not exists public.lead_activities (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  activity_type text not null check (activity_type in ('CALL','EMAIL','MEETING','VISIT','OTHER')),
  activity_date timestamptz not null default now(),
  next_follow_up_date date,
  notes text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
create index if not exists lead_activities_lead_date_idx on public.lead_activities(lead_id,activity_date desc);

create table if not exists public.lead_inquiries (
  lead_id uuid not null references public.leads(id) on delete cascade,
  inquiry_id uuid not null references public.inquiries(id) on delete cascade,
  linked_by uuid not null references public.profiles(id),
  linked_at timestamptz not null default now(),
  primary key(lead_id,inquiry_id)
);
create index if not exists lead_inquiries_inquiry_idx on public.lead_inquiries(inquiry_id);

create or replace function private.can_access_lead(p_lead_id uuid)
returns boolean language sql stable security definer set search_path=''
as $$
  select exists (
    select 1 from public.leads l
    join public.profiles me on me.id=(select auth.uid()) and me.is_active
    where l.id=p_lead_id
      and (me.role in ('ADMIN','MANAGEMENT','DIRECTOR') or l.pic_id=me.id)
  );
$$;
grant execute on function private.can_access_lead(uuid) to authenticated;

create or replace function private.guard_converted_lead()
returns trigger language plpgsql set search_path=''
as $$
begin
  if old.lead_status='CONVERTED' then
    raise exception 'Lead Converted tidak dapat diubah.';
  end if;
  if new.lead_status='CONVERTED' and old.lead_status<>'CONVERTED' then
    if not exists(select 1 from public.lead_inquiries li where li.lead_id=old.id) then
      raise exception 'Lead harus terhubung ke Inquiry sebelum Converted.';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists leads_guard_converted on public.leads;
create trigger leads_guard_converted before update on public.leads
for each row execute function private.guard_converted_lead();

create or replace function private.touch_lead_updated_at()
returns trigger language plpgsql set search_path=''
as $$ begin new.updated_at=now(); return new; end; $$;
drop trigger if exists leads_touch_updated_at on public.leads;
create trigger leads_touch_updated_at before update on public.leads
for each row execute function private.touch_lead_updated_at();

-- Company directory: all active users can read/create; only management/admin can edit.
drop policy if exists companies_read_active on public.companies;
create policy companies_read_active on public.companies for select to authenticated
using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active));
drop policy if exists companies_create_active on public.companies;
create policy companies_create_active on public.companies for insert to authenticated
with check (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active));
drop policy if exists companies_update_management on public.companies;
create policy companies_update_management on public.companies for update to authenticated
using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.role in ('ADMIN','MANAGEMENT','DIRECTOR')))
with check (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.role in ('ADMIN','MANAGEMENT','DIRECTOR')));

alter table public.leads enable row level security;
drop policy if exists leads_read_scope on public.leads;
create policy leads_read_scope on public.leads for select to authenticated using (private.can_access_lead(id));
drop policy if exists leads_create_scope on public.leads;
create policy leads_create_scope on public.leads for insert to authenticated with check (
  created_by=(select auth.uid()) and
  (pic_id=(select auth.uid()) or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.role in ('ADMIN','MANAGEMENT','DIRECTOR')))
  and exists(select 1 from public.profiles p where p.id=pic_id and p.is_active and p.role='SALES')
);
drop policy if exists leads_update_scope on public.leads;
create policy leads_update_scope on public.leads for update to authenticated
using (private.can_access_lead(id))
with check (
  exists(select 1 from public.profiles me where me.id=(select auth.uid()) and me.is_active and
    (me.role in ('ADMIN','MANAGEMENT','DIRECTOR') or (me.role='SALES' and exists(select 1 from public.leads old where old.id=id and old.pic_id=me.id))))
  and exists(select 1 from public.profiles p where p.id=pic_id and p.is_active and p.role='SALES')
);

alter table public.lead_contacts enable row level security;
drop policy if exists lead_contacts_read_scope on public.lead_contacts;
create policy lead_contacts_read_scope on public.lead_contacts for select to authenticated using (private.can_access_lead(lead_id));
drop policy if exists lead_contacts_write_scope on public.lead_contacts;
create policy lead_contacts_write_scope on public.lead_contacts for all to authenticated
using (private.can_access_lead(lead_id) and exists(select 1 from public.leads l where l.id=lead_id and l.lead_status<>'CONVERTED'))
with check (private.can_access_lead(lead_id) and exists(select 1 from public.leads l where l.id=lead_id and l.lead_status<>'CONVERTED'));

alter table public.lead_activities enable row level security;
drop policy if exists lead_activities_read_scope on public.lead_activities;
create policy lead_activities_read_scope on public.lead_activities for select to authenticated using (private.can_access_lead(lead_id));
drop policy if exists lead_activities_write_scope on public.lead_activities;
create policy lead_activities_write_scope on public.lead_activities for insert to authenticated
with check (created_by=(select auth.uid()) and private.can_access_lead(lead_id) and exists(select 1 from public.leads l where l.id=lead_id and l.lead_status<>'CONVERTED'));

alter table public.lead_inquiries enable row level security;
drop policy if exists lead_inquiries_read_scope on public.lead_inquiries;
create policy lead_inquiries_read_scope on public.lead_inquiries for select to authenticated
using (private.can_access_lead(lead_id) and private.can_access_inquiry(inquiry_id));
drop policy if exists lead_inquiries_create_scope on public.lead_inquiries;
create policy lead_inquiries_create_scope on public.lead_inquiries for insert to authenticated
with check (
  private.can_access_lead(lead_id) and private.can_access_inquiry(inquiry_id)
  and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active)
);
grant select,insert,update on public.companies to authenticated;
grant select,insert,update on public.leads to authenticated;
grant select,insert,update,delete on public.lead_contacts to authenticated;
grant select on public.lead_history to authenticated;
grant select,insert on public.lead_activities to authenticated;
grant select,insert on public.lead_inquiries to authenticated;

-- Add document classification required by the already-merged quotation upload UI.
alter table public.inquiry_files add column if not exists document_type text not null default 'MOM';
alter table public.inquiry_files drop constraint if exists inquiry_files_document_type_check;
alter table public.inquiry_files add constraint inquiry_files_document_type_check
check (document_type in ('MOM','QUOTATION','OTHER'));
