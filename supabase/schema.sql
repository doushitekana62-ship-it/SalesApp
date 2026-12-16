-- KAIZEN SalesApp core schema
-- Apply this file once in Supabase SQL Editor after reviewing it.
create extension if not exists pgcrypto;
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text,
  role text not null default 'PENDING' check (role in ('PENDING','ADMIN','SALES','MAINTENANCE','ENGINEERING','PLANNER','MANAGEMENT','DIRECTOR')),
  division text not null default 'UNASSIGNED',
  employee_code text,
  assigned_pic_name text,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles add column if not exists employee_code text;
alter table public.profiles add column if not exists assigned_pic_name text;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles(id, full_name, email, employee_code)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)), new.email, nullif(trim(new.raw_user_meta_data->>'employee_code'),''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_salesapp on auth.users;
create trigger on_auth_user_created_salesapp after insert on auth.users
for each row execute function public.handle_new_user();

create table if not exists private.number_counters (
  year2 char(2) primary key,
  last_number integer not null default 0 check (last_number between 0 and 999)
);
alter table private.number_counters disable row level security;

create or replace function private.next_salesapp_number(p_code text)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_year text := to_char(now() at time zone 'Asia/Jakarta','YY'); v_next integer;
begin
  if auth.uid() is null then raise exception 'Autentikasi diperlukan.'; end if;
  if p_code not in ('P','N','R','L') then raise exception 'Kode nomor tidak valid'; end if;
  insert into private.number_counters(year2,last_number) values(v_year,1)
  on conflict (year2) do update set last_number = private.number_counters.last_number + 1
  returning last_number into v_next;
  if v_next > 999 then raise exception 'Nomor tahun ini sudah mencapai batas 999'; end if;
  return p_code || v_year || lpad(v_next::text,3,'0');
end;
$$;

create table if not exists public.inquiries (
  id uuid primary key default gen_random_uuid(),
  prospect_no text not null unique,
  project_no text unique,
  loss_no text unique,
  order_type text check (order_type in ('N','R')),
  inquiry_type text not null check (inquiry_type in ('SALES','MAINTENANCE')),
  received_date date not null default current_date,
  status text not null default 'PROSPECT' check (status in ('PROSPECT','IN_PROGRESS','QUOTATION_SENT','AWAITING_CUSTOMER','NEW_ORDER','REPEAT_ORDER','LOSS_ORDER')),
  customer text not null,
  project_name text not null,
  contact_person text,
  contact_email text,
  contact_phone text,
  inquiry_source text,
  description text not null,
  equipment text,
  technical_info jsonb not null default '{}'::jsonb,
  commercial_info jsonb not null default '{}'::jsonb,
  quotation_no text,
  po_number text,
  estimated_value numeric(18,2),
  sales_pic_id uuid references public.profiles(id),
  maintenance_pic_id uuid references public.profiles(id),
  engineering_pic_id uuid references public.profiles(id),
  planner_pic_id uuid references public.profiles(id),
  management_pic_id uuid references public.profiles(id),
  deadline date,
  progress integer not null default 0 check (progress between 0 and 100),
  planning_status text,
  estimated_delivery_date date,
  actual_delivery_date date,
  loss_reason text,
  loss_remarks text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  converted_at timestamptz,
  constraint loss_reason_required check (status <> 'LOSS_ORDER' or nullif(trim(loss_reason),'') is not null),
  constraint order_number_required check (status not in ('NEW_ORDER','REPEAT_ORDER') or (project_no is not null and po_number is not null))
);

create table if not exists public.inquiry_history (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null references public.inquiries(id) on delete cascade,
  actor_id uuid references public.profiles(id),
  event_type text not null,
  change_reason text,
  old_values jsonb,
  new_values jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.audit_inquiry_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_reason text;
begin
  v_reason := nullif(current_setting('app.change_reason', true),'');
  if tg_op = 'UPDATE' and v_reason is null then
    raise exception 'Alasan perubahan wajib diisi.';
  end if;
  insert into public.inquiry_history(inquiry_id,actor_id,event_type,change_reason,old_values,new_values)
  values (
    new.id, auth.uid(), case when tg_op='INSERT' then 'CREATED' else 'UPDATED' end,
    coalesce(v_reason, 'Inquiry dibuat'), case when tg_op='UPDATE' then to_jsonb(old) else null end, to_jsonb(new)
  );
  return new;
end;
$$;

create or replace function public.touch_inquiry_updated_at()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists inquiry_touch_updated_at on public.inquiries;
create trigger inquiry_touch_updated_at before update on public.inquiries
for each row execute function public.touch_inquiry_updated_at();

drop trigger if exists inquiry_audit_trigger on public.inquiries;
create trigger inquiry_audit_trigger after insert or update on public.inquiries
for each row execute function public.audit_inquiry_change();

create or replace function private.prepare_inquiry_insert()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_profile public.profiles;
begin
  if auth.uid() is null then raise exception 'Autentikasi diperlukan.'; end if;
  select id,full_name,role,division,is_active into v_profile from public.profiles where id=auth.uid() and is_active;
  if v_profile.id is null or v_profile.role not in ('ADMIN','SALES','MAINTENANCE') then raise exception 'Akun tidak memiliki izin membuat inquiry.'; end if;
  if v_profile.role='SALES' and new.inquiry_type<>'SALES' then raise exception 'Akun Sales hanya dapat membuat inquiry Sales.'; end if;
  if v_profile.role='MAINTENANCE' and new.inquiry_type<>'MAINTENANCE' then raise exception 'Akun Maintenance hanya dapat membuat inquiry Maintenance.'; end if;
  new.prospect_no := private.next_salesapp_number('P');
  new.created_by := auth.uid();
  if v_profile.role='SALES' and new.sales_pic_id is null then new.sales_pic_id := auth.uid(); end if;
  if v_profile.role='MAINTENANCE' and new.maintenance_pic_id is null then new.maintenance_pic_id := auth.uid(); end if;
  return new;
end;
$$;

drop trigger if exists inquiry_prepare_insert on public.inquiries;
create trigger inquiry_prepare_insert before insert on public.inquiries
for each row execute function private.prepare_inquiry_insert();

create or replace function public.create_inquiry(p_data jsonb)
returns public.inquiries language plpgsql security invoker set search_path = ''
as $$
declare v_profile public.profiles; v_row public.inquiries;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active;
  if auth.uid() is null or v_profile.id is null or v_profile.role not in ('ADMIN','SALES','MAINTENANCE') then raise exception 'Akun tidak memiliki izin membuat inquiry.'; end if;
  if v_profile.role='SALES' and coalesce(p_data->>'inquiry_type','SALES')<>'SALES' then raise exception 'Akun Sales hanya dapat membuat inquiry Sales.'; end if;
  if v_profile.role='MAINTENANCE' and coalesce(p_data->>'inquiry_type','MAINTENANCE')<>'MAINTENANCE' then raise exception 'Akun Maintenance hanya dapat membuat inquiry Maintenance.'; end if;
  if nullif(trim(p_data->>'customer'),'') is null or nullif(trim(p_data->>'project_name'),'') is null or nullif(trim(p_data->>'description'),'') is null then
    raise exception 'Customer, nama project, dan deskripsi wajib diisi.';
  end if;
  insert into public.inquiries(inquiry_type,received_date,customer,project_name,contact_person,contact_email,contact_phone,inquiry_source,description,equipment,created_by,sales_pic_id,maintenance_pic_id,estimated_value,technical_info,commercial_info)
  values (
    coalesce(nullif(p_data->>'inquiry_type',''),case when v_profile.role='MAINTENANCE' then 'MAINTENANCE' else 'SALES' end),
    coalesce(nullif(p_data->>'received_date','')::date,current_date),
    trim(p_data->>'customer'),trim(p_data->>'project_name'),nullif(trim(p_data->>'contact_person'),''),nullif(trim(p_data->>'contact_email'),''),nullif(trim(p_data->>'contact_phone'),''),nullif(trim(p_data->>'inquiry_source'),''),trim(p_data->>'description'),nullif(trim(p_data->>'equipment'),''),auth.uid(),
    case when v_profile.role in ('SALES','ADMIN') then coalesce(nullif(p_data->>'sales_pic_id','')::uuid,auth.uid()) end,
    case when v_profile.role='MAINTENANCE' then auth.uid() else nullif(p_data->>'maintenance_pic_id','')::uuid end,
    nullif(p_data->>'estimated_value','')::numeric,
    coalesce(p_data->'technical_info','{}'::jsonb),coalesce(p_data->'commercial_info','{}'::jsonb)
  ) returning * into v_row;
  return v_row;
end;
$$;

create or replace function public.update_inquiry(p_id uuid,p_changes jsonb,p_reason text)
returns public.inquiries language plpgsql security invoker set search_path = ''
as $$
declare v_role text; v_row public.inquiries; v_key text; v_allowed text[];
begin
  if nullif(trim(p_reason),'') is null then raise exception 'Alasan perubahan wajib diisi.'; end if;
  select role into v_role from public.profiles where id=auth.uid() and is_active;
  if v_role is null then raise exception 'Akun tidak aktif.'; end if;
  if v_role in ('ADMIN') then
    v_allowed := array['customer','project_name','contact_person','contact_email','contact_phone','inquiry_source','description','equipment','technical_info','commercial_info','quotation_no','estimated_value','sales_pic_id','maintenance_pic_id','engineering_pic_id','planner_pic_id','management_pic_id','deadline','progress','planning_status','estimated_delivery_date','actual_delivery_date'];
  elsif v_role in ('SALES','MAINTENANCE') then
    v_allowed := array['customer','project_name','contact_person','contact_email','contact_phone','inquiry_source','description','equipment','technical_info','commercial_info','quotation_no','estimated_value'];
  elsif v_role='ENGINEERING' then
    v_allowed := array['equipment','technical_info'];
  elsif v_role='PLANNER' then
    v_allowed := array['deadline','progress','planning_status','estimated_delivery_date','actual_delivery_date'];
  elsif v_role in ('MANAGEMENT','DIRECTOR') then
    v_allowed := array['sales_pic_id','maintenance_pic_id','engineering_pic_id','planner_pic_id','management_pic_id','deadline'];
  else raise exception 'Role tidak memiliki izin update.';
  end if;
  for v_key in select jsonb_object_keys(p_changes) loop
    if not (v_key = any(v_allowed)) then raise exception 'Field % tidak boleh diubah oleh role %.',v_key,v_role; end if;
  end loop;
  perform set_config('app.change_reason',trim(p_reason),true);
  update public.inquiries i set
    customer=coalesce(p_changes->>'customer',i.customer),
    project_name=coalesce(p_changes->>'project_name',i.project_name),
    contact_person=case when p_changes ? 'contact_person' then nullif(p_changes->>'contact_person','') else i.contact_person end,
    contact_email=case when p_changes ? 'contact_email' then nullif(p_changes->>'contact_email','') else i.contact_email end,
    contact_phone=case when p_changes ? 'contact_phone' then nullif(p_changes->>'contact_phone','') else i.contact_phone end,
    inquiry_source=case when p_changes ? 'inquiry_source' then nullif(p_changes->>'inquiry_source','') else i.inquiry_source end,
    description=coalesce(p_changes->>'description',i.description),
    equipment=case when p_changes ? 'equipment' then nullif(p_changes->>'equipment','') else i.equipment end,
    technical_info=coalesce(p_changes->'technical_info',i.technical_info),
    commercial_info=coalesce(p_changes->'commercial_info',i.commercial_info),
    quotation_no=case when p_changes ? 'quotation_no' then nullif(p_changes->>'quotation_no','') else i.quotation_no end,
    estimated_value=case when p_changes ? 'estimated_value' then nullif(p_changes->>'estimated_value','')::numeric else i.estimated_value end,
    sales_pic_id=case when p_changes ? 'sales_pic_id' then nullif(p_changes->>'sales_pic_id','')::uuid else i.sales_pic_id end,
    maintenance_pic_id=case when p_changes ? 'maintenance_pic_id' then nullif(p_changes->>'maintenance_pic_id','')::uuid else i.maintenance_pic_id end,
    engineering_pic_id=case when p_changes ? 'engineering_pic_id' then nullif(p_changes->>'engineering_pic_id','')::uuid else i.engineering_pic_id end,
    planner_pic_id=case when p_changes ? 'planner_pic_id' then nullif(p_changes->>'planner_pic_id','')::uuid else i.planner_pic_id end,
    management_pic_id=case when p_changes ? 'management_pic_id' then nullif(p_changes->>'management_pic_id','')::uuid else i.management_pic_id end,
    deadline=case when p_changes ? 'deadline' then nullif(p_changes->>'deadline','')::date else i.deadline end,
    progress=case when p_changes ? 'progress' then (p_changes->>'progress')::integer else i.progress end,
    planning_status=case when p_changes ? 'planning_status' then nullif(p_changes->>'planning_status','') else i.planning_status end,
    estimated_delivery_date=case when p_changes ? 'estimated_delivery_date' then nullif(p_changes->>'estimated_delivery_date','')::date else i.estimated_delivery_date end,
    actual_delivery_date=case when p_changes ? 'actual_delivery_date' then nullif(p_changes->>'actual_delivery_date','')::date else i.actual_delivery_date end
  where i.id=p_id and (
    v_role in ('ADMIN','MANAGEMENT','DIRECTOR') or
    ((v_role='SALES' and (i.created_by=auth.uid() or i.sales_pic_id=auth.uid())) or (v_role='MAINTENANCE' and (i.created_by=auth.uid() or i.maintenance_pic_id=auth.uid()))) or
    (v_role='ENGINEERING' and i.engineering_pic_id=auth.uid()) or
    (v_role='PLANNER' and i.planner_pic_id=auth.uid())
  ) returning * into v_row;
  if v_row.id is null then raise exception 'Inquiry tidak ditemukan atau akses ditolak.'; end if;
  return v_row;
end;
$$;

create or replace function public.convert_prospect(p_id uuid,p_order_type text,p_po_number text,p_reason text)
returns public.inquiries language plpgsql security invoker set search_path = ''
as $$
declare v_row public.inquiries; v_role text; v_code text;
begin
  if p_order_type not in ('N','R') then raise exception 'Tipe order harus N atau R.'; end if;
  if nullif(trim(p_po_number),'') is null or nullif(trim(p_reason),'') is null then raise exception 'Nomor PO dan alasan konversi wajib diisi.'; end if;
  select role into v_role from public.profiles where id=auth.uid() and is_active;
  if v_role not in ('ADMIN','MANAGEMENT','DIRECTOR','SALES') then raise exception 'Tidak memiliki izin konversi order.'; end if;
  v_code := private.next_salesapp_number(p_order_type);
  perform set_config('app.change_reason',trim(p_reason),true);
  update public.inquiries set project_no=v_code,order_type=p_order_type,po_number=trim(p_po_number),
    status=case when p_order_type='N' then 'NEW_ORDER' else 'REPEAT_ORDER' end,converted_at=now()
  where id=p_id and status in ('PROSPECT','IN_PROGRESS','QUOTATION_SENT','AWAITING_CUSTOMER')
  returning * into v_row;
  if v_row.id is null then raise exception 'Prospect tidak ditemukan atau sudah dikonversi.'; end if;
  return v_row;
end;
$$;

create or replace function public.mark_loss_order(p_id uuid,p_reason text,p_remarks text default null)
returns public.inquiries language plpgsql security invoker set search_path = ''
as $$
declare v_row public.inquiries; v_role text;
begin
  if nullif(trim(p_reason),'') is null then raise exception 'Alasan Loss Order wajib diisi.'; end if;
  select role into v_role from public.profiles where id=auth.uid() and is_active;
  if v_role not in ('ADMIN','MANAGEMENT','DIRECTOR','SALES','MAINTENANCE') then raise exception 'Tidak memiliki izin menutup prospect.'; end if;
  perform set_config('app.change_reason',trim(p_reason),true);
  update public.inquiries set loss_no=private.next_salesapp_number('L'),status='LOSS_ORDER',loss_reason=trim(p_reason),loss_remarks=nullif(trim(p_remarks),'')
  where id=p_id and project_no is null and status not in ('LOSS_ORDER')
  returning * into v_row;
  if v_row.id is null then raise exception 'Prospect tidak ditemukan atau sudah ditutup.'; end if;
  return v_row;
end;
$$;

create or replace function public.set_inquiry_status(p_id uuid,p_status text,p_reason text)
returns public.inquiries language plpgsql security invoker set search_path = ''
as $$
declare v_role text; v_row public.inquiries;
begin
  if p_status not in ('IN_PROGRESS','QUOTATION_SENT','AWAITING_CUSTOMER') then raise exception 'Status tidak valid untuk perubahan manual.'; end if;
  if nullif(trim(p_reason),'') is null then raise exception 'Alasan perubahan status wajib diisi.'; end if;
  select role into v_role from public.profiles where id=auth.uid() and is_active;
  if v_role not in ('ADMIN','SALES','MAINTENANCE','MANAGEMENT','DIRECTOR') then raise exception 'Role tidak boleh mengubah status komersial.'; end if;
  perform set_config('app.change_reason',trim(p_reason),true);
  update public.inquiries set status=p_status
  where id=p_id and (
    v_role in ('ADMIN','MANAGEMENT','DIRECTOR') or
    (v_role='SALES' and (created_by=auth.uid() or sales_pic_id=auth.uid())) or
    (v_role='MAINTENANCE' and (created_by=auth.uid() or maintenance_pic_id=auth.uid()))
  ) and project_no is null
  returning * into v_row;
  if v_row.id is null then raise exception 'Inquiry tidak ditemukan atau akses ditolak.'; end if;
  return v_row;
end;
$$;

create table if not exists public.inquiry_files (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null references public.inquiries(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null,
  file_size bigint not null check (file_size <= 10485760),
  uploaded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  document_type text not null default 'MOM' check (document_type in ('MOM','QUOTATION','OTHER'))
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  inquiry_id uuid references public.inquiries(id) on delete cascade,
  title text not null,
  message text not null,
  notification_type text not null default 'INFO',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.customer_visits (
  id uuid primary key default gen_random_uuid(),
  visit_date date not null default current_date,
  customer text not null,
  inquiry_id uuid references public.inquiries(id),
  purpose text not null,
  vehicle_plate text,
  departure_time time,
  return_time time,
  result text,
  notes text,
  employee_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.employee_daily_activities (
  id uuid primary key default gen_random_uuid(),
  activity_date date not null default current_date,
  presence_status text not null check (presence_status in ('OFFICE','EXTERNAL_VISIT','LEAVE','SICK','OFF')),
  activity_description text,
  employee_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique(employee_id,activity_date)
);

create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  plate_number text not null unique,
  vehicle_name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.vehicle_bookings (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles(id),
  borrower_id uuid not null references public.profiles(id),
  start_at timestamptz not null,
  end_at timestamptz not null,
  purpose text not null,
  status text not null default 'BOOKING' check (status in ('BOOKING','DIPAKAI','SELESAI')),
  start_odometer integer,
  end_odometer integer,
  start_photo_path text,
  end_photo_path text,
  notes text,
  created_at timestamptz not null default now(),
  check (end_at > start_at),
  check (end_odometer is null or start_odometer is null or end_odometer >= start_odometer)
);

create or replace function private.can_access_inquiry(p_inquiry_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists(
    select 1 from public.inquiries i
    join public.profiles p on p.id=auth.uid() and p.is_active
    where i.id=p_inquiry_id and (
      p.role in ('ADMIN','MANAGEMENT','DIRECTOR') or
      ((p.role='SALES' and (i.created_by=p.id or i.sales_pic_id=p.id)) or (p.role='MAINTENANCE' and (i.created_by=p.id or i.maintenance_pic_id=p.id))) or
      (p.role='ENGINEERING' and i.engineering_pic_id=p.id) or
      (p.role='PLANNER' and i.planner_pic_id=p.id)
    )
  );
$$;

alter table private.number_counters enable row level security;
revoke all on private.number_counters from anon, authenticated;
alter table public.profiles enable row level security;
alter table public.inquiries enable row level security;
alter table public.inquiry_history enable row level security;
alter table public.inquiry_files enable row level security;
alter table public.notifications enable row level security;
alter table public.customer_visits enable row level security;
alter table public.employee_daily_activities enable row level security;
alter table public.vehicles enable row level security;
alter table public.vehicle_bookings enable row level security;

drop policy if exists "active employee directory" on public.profiles;
create policy "active employee directory" on public.profiles for select to authenticated using (is_active or id=(select auth.uid()));
drop policy if exists "self profile update" on public.profiles;
create policy "self profile update" on public.profiles for update to authenticated using (id=(select auth.uid())) with check (id=(select auth.uid()));

create or replace function private.is_active_admin()
returns boolean language sql stable security definer set search_path = ''
as $
  select exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active=true and p.role='ADMIN');
$;
revoke all on function private.is_active_admin() from public, anon;
grant execute on function private.is_active_admin() to authenticated;

drop policy if exists "admin manage employee directory" on public.profiles;
create policy "admin manage employee directory" on public.profiles for all to authenticated
using (private.is_active_admin()) with check (private.is_active_admin());

drop policy if exists "inquiry read by assignment" on public.inquiries;
create policy "inquiry read by assignment" on public.inquiries for select to authenticated using (private.can_access_inquiry(id));
drop policy if exists "sales maintenance create" on public.inquiries;
create policy "sales maintenance create" on public.inquiries for insert to authenticated with check (
  created_by=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.role in ('ADMIN','SALES','MAINTENANCE'))
);
drop policy if exists "assigned inquiry update" on public.inquiries;
create policy "assigned inquiry update" on public.inquiries for update to authenticated using (private.can_access_inquiry(id)) with check (private.can_access_inquiry(id));

drop policy if exists "history read" on public.inquiry_history;
create policy "history read" on public.inquiry_history for select to authenticated using (private.can_access_inquiry(inquiry_id));
drop policy if exists "history insert via audit" on public.inquiry_history;
create policy "history insert via audit" on public.inquiry_history for insert to authenticated with check (false);

drop policy if exists "file metadata read" on public.inquiry_files;
create policy "file metadata read" on public.inquiry_files for select to authenticated using (private.can_access_inquiry(inquiry_id));
drop policy if exists "file metadata create" on public.inquiry_files;
create policy "file metadata create" on public.inquiry_files for insert to authenticated with check (uploaded_by=(select auth.uid()) and private.can_access_inquiry(inquiry_id));

drop policy if exists "notifications own read" on public.notifications;
create policy "notifications own read" on public.notifications for select to authenticated using (recipient_id=(select auth.uid()));
drop policy if exists "notifications own update" on public.notifications;
create policy "notifications own update" on public.notifications for update to authenticated using (recipient_id=(select auth.uid())) with check (recipient_id=(select auth.uid()));
drop policy if exists "management send notifications" on public.notifications;
create policy "management send notifications" on public.notifications for insert to authenticated with check (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.role in ('ADMIN','MANAGEMENT','DIRECTOR')));

drop policy if exists "visits read scope" on public.customer_visits;
create policy "visits read scope" on public.customer_visits for select to authenticated using (employee_id=(select auth.uid()) or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role in ('ADMIN','MANAGEMENT','DIRECTOR')));
drop policy if exists "visits create own" on public.customer_visits;
create policy "visits create own" on public.customer_visits for insert to authenticated with check (employee_id=(select auth.uid()));
drop policy if exists "visits update own" on public.customer_visits;
create policy "visits update own" on public.customer_visits for update to authenticated using (employee_id=(select auth.uid())) with check (employee_id=(select auth.uid()));

drop policy if exists "activities read scope" on public.employee_daily_activities;
create policy "activities read scope" on public.employee_daily_activities for select to authenticated using (true);
drop policy if exists "activities manage own" on public.employee_daily_activities;
create policy "activities manage own" on public.employee_daily_activities for insert to authenticated with check (employee_id=(select (select auth.uid())));
drop policy if exists "activities update own" on public.employee_daily_activities;
create policy "activities update own" on public.employee_daily_activities for update to authenticated using (employee_id=(select (select auth.uid()))) with check (employee_id=(select (select auth.uid())));

drop policy if exists "vehicles read active" on public.vehicles;
create policy "vehicles read active" on public.vehicles for select to authenticated using (is_active);
drop policy if exists "vehicle admin manage" on public.vehicles;
drop policy if exists "vehicle admin insert" on public.vehicles;
create policy "vehicle admin insert" on public.vehicles for insert to authenticated with check (exists(select 1 from public.profiles p where p.id=(select (select auth.uid())) and p.role='ADMIN'));
drop policy if exists "vehicle admin update" on public.vehicles;
create policy "vehicle admin update" on public.vehicles for update to authenticated using (exists(select 1 from public.profiles p where p.id=(select (select auth.uid())) and p.role='ADMIN')) with check (exists(select 1 from public.profiles p where p.id=(select (select auth.uid())) and p.role='ADMIN'));
drop policy if exists "vehicle admin delete" on public.vehicles;
create policy "vehicle admin delete" on public.vehicles for delete to authenticated using (exists(select 1 from public.profiles p where p.id=(select (select auth.uid())) and p.role='ADMIN'));

drop policy if exists "bookings read all active users" on public.vehicle_bookings;
create policy "bookings read all active users" on public.vehicle_bookings for select to authenticated using (true);
drop policy if exists "booking create own" on public.vehicle_bookings;
create policy "booking create own" on public.vehicle_bookings for insert to authenticated with check (borrower_id=(select auth.uid()));
drop policy if exists "booking update own or admin" on public.vehicle_bookings;
create policy "booking update own or admin" on public.vehicle_bookings for update to authenticated using (borrower_id=(select auth.uid()) or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='ADMIN')) with check (borrower_id=(select auth.uid()) or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='ADMIN'));

grant select (id,full_name,email,role,division,is_active,employee_code,assigned_pic_name,created_at,updated_at) on public.profiles to authenticated;
grant update (full_name,employee_code,assigned_pic_name,role,division,is_active) on public.profiles to authenticated;
create unique index if not exists profiles_employee_code_unique on public.profiles(employee_code) where employee_code is not null and employee_code <> '';
create index if not exists profiles_active_directory_idx on public.profiles(is_active,full_name);
grant select,insert,update on public.inquiries to authenticated;
grant select on public.inquiry_history to authenticated;
grant select,insert on public.inquiry_files to authenticated;
grant select,insert,update on public.notifications to authenticated;
grant select,insert,update on public.customer_visits to authenticated;
grant select,insert,update on public.employee_daily_activities to authenticated;
grant select,insert,update,delete on public.vehicles to authenticated;
grant select,insert,update on public.vehicle_bookings to authenticated;
grant execute on function public.create_inquiry(jsonb) to authenticated;
grant execute on function public.update_inquiry(uuid,jsonb,text) to authenticated;
grant execute on function public.convert_prospect(uuid,text,text,text) to authenticated;
grant execute on function public.mark_loss_order(uuid,text,text) to authenticated;
grant execute on function public.set_inquiry_status(uuid,text,text) to authenticated;
grant execute on function private.can_access_inquiry(uuid) to authenticated;
grant execute on function private.next_salesapp_number(text) to authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.audit_inquiry_change() from public, anon, authenticated;
revoke all on function public.touch_inquiry_updated_at() from public, anon, authenticated;
revoke all on function private.next_salesapp_number(text) from public, anon, authenticated;
revoke all on function private.prepare_inquiry_insert() from public, anon, authenticated;
revoke all on function public.create_inquiry(jsonb) from public, anon;
grant execute on function public.create_inquiry(jsonb) to authenticated;
revoke all on function public.update_inquiry(uuid,jsonb,text) from public, anon;
revoke all on function public.convert_prospect(uuid,text,text,text) from public, anon;
revoke all on function public.mark_loss_order(uuid,text,text) from public, anon;
revoke all on function public.set_inquiry_status(uuid,text,text) from public, anon;

-- Supporting indexes for assignment lookups, histories, and activity screens.
create index if not exists idx_inquiries_created_by on public.inquiries(created_by);
create index if not exists idx_inquiries_sales_pic on public.inquiries(sales_pic_id);
create index if not exists idx_inquiries_maintenance_pic on public.inquiries(maintenance_pic_id);
create index if not exists idx_inquiries_engineering_pic on public.inquiries(engineering_pic_id);
create index if not exists idx_inquiries_planner_pic on public.inquiries(planner_pic_id);
create index if not exists idx_inquiries_management_pic on public.inquiries(management_pic_id);
create index if not exists idx_inquiry_history_inquiry on public.inquiry_history(inquiry_id,created_at desc);
create index if not exists idx_inquiry_history_actor on public.inquiry_history(actor_id);
create index if not exists idx_inquiry_files_inquiry on public.inquiry_files(inquiry_id);
create index if not exists idx_inquiry_files_uploaded_by on public.inquiry_files(uploaded_by);
create index if not exists idx_notifications_recipient on public.notifications(recipient_id,created_at desc);
create index if not exists idx_notifications_inquiry on public.notifications(inquiry_id);
create index if not exists idx_customer_visits_employee on public.customer_visits(employee_id,visit_date desc);
create index if not exists idx_customer_visits_inquiry on public.customer_visits(inquiry_id);
create index if not exists idx_vehicle_bookings_borrower on public.vehicle_bookings(borrower_id);
create index if not exists idx_vehicle_bookings_vehicle on public.vehicle_bookings(vehicle_id,start_at,end_at);

-- Private file bucket: 10 MB per object, limited to common office and image formats.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('salesapp-inquiry-files','salesapp-inquiry-files',false,10485760,
  array['image/jpeg','image/png','image/webp','application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.ms-excel.sheet.macroEnabled.12','application/acad','application/dwg'])
on conflict (id) do update set public=false,file_size_limit=10485760,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "inquiry files read" on storage.objects;
create policy "inquiry files read" on storage.objects for select to authenticated using (
  bucket_id='salesapp-inquiry-files' and private.can_access_inquiry((storage.foldername(name))[1]::uuid)
);
drop policy if exists "inquiry files upload" on storage.objects;
create policy "inquiry files upload" on storage.objects for insert to authenticated with check (
  bucket_id='salesapp-inquiry-files' and private.can_access_inquiry((storage.foldername(name))[1]::uuid)
);

-- Remove legacy helpers and sequence table after all policies have been moved to the private schema.
drop function if exists public.next_salesapp_number(text);
drop function if exists public.can_access_inquiry(uuid);
drop table if exists public.number_counters;



-- Sales overview and unified activity extension (2026-12-09)
alter table public.inquiries
  add column if not exists requester_department text not null default 'OTHERS',
  add column if not exists work_type text,
  add column if not exists inquiry_rank text,
  add column if not exists project_rank text,
  add column if not exists quotation_status text not null default 'NOT_YET_RELEASED',
  add column if not exists project_status text not null default 'UNKNOWN_RESPONSE',
  add column if not exists engineering_cost_estimate numeric(18,2),
  add column if not exists quotation_release_value numeric(18,2),
  add column if not exists po_value numeric(18,2);
alter table public.inquiries alter column description set default '';
alter table public.inquiries alter column description drop not null;
alter table public.inquiries drop constraint if exists inquiries_requester_department_check;
alter table public.inquiries add constraint inquiries_requester_department_check check (requester_department in ('SALES','MAINTENANCE','ENGINEERING','OTHERS'));
alter table public.inquiries drop constraint if exists inquiries_work_type_check;
alter table public.inquiries add constraint inquiries_work_type_check check (work_type is null or work_type in ('Melting Furnace','Holding Furnace','HT Furnace','Other Furnace','Dust Collector','Repair Works','Modification/Upgrade','Fuel Efficiency','Others'));
alter table public.inquiries drop constraint if exists inquiries_inquiry_rank_check;
alter table public.inquiries add constraint inquiries_inquiry_rank_check check (inquiry_rank is null or inquiry_rank in ('AA','AB','BA','BB'));
alter table public.inquiries drop constraint if exists inquiries_project_rank_check;
alter table public.inquiries add constraint inquiries_project_rank_check check (project_rank is null or project_rank in ('AA','AB','BA','BB'));
alter table public.inquiries drop constraint if exists inquiries_quotation_status_check;
alter table public.inquiries add constraint inquiries_quotation_status_check check (quotation_status in ('RELEASED','NOT_YET_RELEASED'));
alter table public.inquiries drop constraint if exists inquiries_project_status_check;
alter table public.inquiries add constraint inquiries_project_status_check check (project_status in ('UNDER_CUSTOMER_REVIEW','GET_ORDER','LOST','PROJECT_CANCELLED','UNKNOWN_RESPONSE'));
alter table public.inquiry_files add column if not exists meeting_no integer;
alter table public.inquiry_files add column if not exists caption text;
alter table public.inquiry_files drop constraint if exists inquiry_files_meeting_no_check;
alter table public.inquiry_files add constraint inquiry_files_meeting_no_check check (meeting_no is null or meeting_no between 1 and 5);
alter table public.customer_visits alter column customer drop not null;
alter table public.customer_visits add column if not exists vehicle_type text not null default 'COMPANY';
alter table public.customer_visits add column if not exists vehicle_id uuid references public.vehicles(id);
alter table public.customer_visits drop constraint if exists customer_visits_vehicle_type_check;
alter table public.customer_visits add constraint customer_visits_vehicle_type_check check (vehicle_type in ('COMPANY','PRIVATE'));
alter table public.customer_visits drop constraint if exists customer_visits_vehicle_consistency_check;
alter table public.customer_visits add constraint customer_visits_vehicle_consistency_check check ((vehicle_type='COMPANY' and vehicle_id is not null) or (vehicle_type='PRIVATE' and vehicle_id is null));
alter table public.vehicle_bookings add column if not exists customer_visit_id uuid references public.customer_visits(id) on delete set null;
create unique index if not exists vehicle_bookings_customer_visit_unique on public.vehicle_bookings(customer_visit_id) where customer_visit_id is not null;
create index if not exists inquiries_work_type_idx on public.inquiries(work_type);
create index if not exists inquiries_rank_idx on public.inquiries(inquiry_rank,project_rank);
create index if not exists inquiries_requester_department_idx on public.inquiries(requester_department);
create index if not exists inquiries_project_status_idx on public.inquiries(project_status);

-- The active profile determines who created the inquiry; Sales/Maintenance requester departments are enforced server-side.
create or replace function public.create_inquiry(p_data jsonb)
returns public.inquiries language plpgsql security invoker set search_path = ''
as $$
declare v_profile public.profiles; v_row public.inquiries; v_department text;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active;
  if auth.uid() is null or v_profile.id is null or v_profile.role not in ('ADMIN','SALES','MAINTENANCE') then raise exception 'Akun tidak memiliki izin membuat inquiry.'; end if;
  if v_profile.role='SALES' and coalesce(p_data->>'requester_department','SALES')<>'SALES' then raise exception 'Requester department akun Sales harus SALES.'; end if;
  if v_profile.role='MAINTENANCE' and coalesce(p_data->>'requester_department','MAINTENANCE')<>'MAINTENANCE' then raise exception 'Requester department akun Maintenance harus MAINTENANCE.'; end if;
  v_department := case when v_profile.role='ADMIN' then coalesce(nullif(p_data->>'requester_department',''),'OTHERS') when v_profile.role='MAINTENANCE' then 'MAINTENANCE' else 'SALES' end;
  if nullif(trim(p_data->>'customer'),'') is null or nullif(trim(p_data->>'project_name'),'') is null or nullif(trim(p_data->>'work_type'),'') is null then raise exception 'Customer, nama product/project, dan kind of works wajib diisi.'; end if;
  insert into public.inquiries(inquiry_type,requester_department,work_type,inquiry_rank,received_date,customer,project_name,contact_person,description,equipment,created_by,sales_pic_id,maintenance_pic_id,estimated_value,technical_info,commercial_info,quotation_status,project_status)
  values(case when v_department='MAINTENANCE' then 'MAINTENANCE' else 'SALES' end,v_department,nullif(trim(p_data->>'work_type'),''),nullif(p_data->>'inquiry_rank',''),coalesce(nullif(p_data->>'received_date','')::date,current_date),trim(p_data->>'customer'),trim(p_data->>'project_name'),nullif(trim(p_data->>'contact_person'),''),'',null,auth.uid(),case when v_profile.role in ('SALES','ADMIN') then auth.uid() end,nullif(p_data->>'maintenance_pic_id','')::uuid,nullif(p_data->>'estimated_value','')::numeric,'{}'::jsonb,'{}'::jsonb,'NOT_YET_RELEASED','UNKNOWN_RESPONSE')
  returning * into v_row;
  return v_row;
end;
$$;

create or replace function public.update_inquiry(p_id uuid,p_changes jsonb,p_reason text)
returns public.inquiries language plpgsql security invoker set search_path = ''
as $$
declare v_role text; v_row public.inquiries; v_key text; v_allowed text[];
begin
  if nullif(trim(p_reason),'') is null then raise exception 'Alasan perubahan wajib diisi.'; end if;
  select role into v_role from public.profiles where id=auth.uid() and is_active;
  if v_role is null then raise exception 'Akun tidak aktif.'; end if;
  if v_role='ADMIN' then v_allowed:=array['customer','project_name','contact_person','description','equipment','technical_info','commercial_info','quotation_no','estimated_value','sales_pic_id','maintenance_pic_id','engineering_pic_id','planner_pic_id','management_pic_id','deadline','progress','planning_status','estimated_delivery_date','actual_delivery_date','requester_department','work_type','inquiry_rank','project_rank','quotation_status','project_status','engineering_cost_estimate','quotation_release_value','po_value'];
  elsif v_role in ('SALES','MAINTENANCE') then v_allowed:=array['customer','project_name','contact_person','description','equipment','technical_info','commercial_info','quotation_no','estimated_value','work_type','inquiry_rank','project_rank','quotation_status','project_status','quotation_release_value','po_value'];
  elsif v_role='ENGINEERING' then v_allowed:=array['equipment','technical_info','engineering_cost_estimate'];
  elsif v_role='PLANNER' then v_allowed:=array['deadline','progress','planning_status','estimated_delivery_date','actual_delivery_date'];
  elsif v_role in ('MANAGEMENT','DIRECTOR') then v_allowed:=array['sales_pic_id','maintenance_pic_id','engineering_pic_id','planner_pic_id','management_pic_id','deadline','project_status','project_rank'];
  else raise exception 'Role tidak memiliki izin update.'; end if;
  for v_key in select jsonb_object_keys(p_changes) loop if not (v_key=any(v_allowed)) then raise exception 'Field % tidak boleh diubah oleh role %.',v_key,v_role; end if; end loop;
  perform set_config('app.change_reason',trim(p_reason),true);
  update public.inquiries i set
    customer=coalesce(p_changes->>'customer',i.customer),project_name=coalesce(p_changes->>'project_name',i.project_name),
    contact_person=case when p_changes ? 'contact_person' then nullif(p_changes->>'contact_person','') else i.contact_person end,
    description=coalesce(p_changes->>'description',i.description),equipment=case when p_changes ? 'equipment' then nullif(p_changes->>'equipment','') else i.equipment end,
    technical_info=coalesce(p_changes->'technical_info',i.technical_info),commercial_info=coalesce(p_changes->'commercial_info',i.commercial_info),
    quotation_no=case when p_changes ? 'quotation_no' then nullif(p_changes->>'quotation_no','') else i.quotation_no end,
    estimated_value=case when p_changes ? 'estimated_value' then nullif(p_changes->>'estimated_value','')::numeric else i.estimated_value end,
    sales_pic_id=case when p_changes ? 'sales_pic_id' then nullif(p_changes->>'sales_pic_id','')::uuid else i.sales_pic_id end,
    maintenance_pic_id=case when p_changes ? 'maintenance_pic_id' then nullif(p_changes->>'maintenance_pic_id','')::uuid else i.maintenance_pic_id end,
    engineering_pic_id=case when p_changes ? 'engineering_pic_id' then nullif(p_changes->>'engineering_pic_id','')::uuid else i.engineering_pic_id end,
    planner_pic_id=case when p_changes ? 'planner_pic_id' then nullif(p_changes->>'planner_pic_id','')::uuid else i.planner_pic_id end,
    management_pic_id=case when p_changes ? 'management_pic_id' then nullif(p_changes->>'management_pic_id','')::uuid else i.management_pic_id end,
    deadline=case when p_changes ? 'deadline' then nullif(p_changes->>'deadline','')::date else i.deadline end,
    progress=case when p_changes ? 'progress' then (p_changes->>'progress')::integer else i.progress end,
    planning_status=case when p_changes ? 'planning_status' then nullif(p_changes->>'planning_status','') else i.planning_status end,
    estimated_delivery_date=case when p_changes ? 'estimated_delivery_date' then nullif(p_changes->>'estimated_delivery_date','')::date else i.estimated_delivery_date end,
    actual_delivery_date=case when p_changes ? 'actual_delivery_date' then nullif(p_changes->>'actual_delivery_date','')::date else i.actual_delivery_date end,
    requester_department=case when p_changes ? 'requester_department' then p_changes->>'requester_department' else i.requester_department end,
    work_type=case when p_changes ? 'work_type' then nullif(p_changes->>'work_type','') else i.work_type end,
    inquiry_rank=case when p_changes ? 'inquiry_rank' then nullif(p_changes->>'inquiry_rank','') else i.inquiry_rank end,
    project_rank=case when p_changes ? 'project_rank' then nullif(p_changes->>'project_rank','') else i.project_rank end,
    quotation_status=case when p_changes ? 'quotation_status' then p_changes->>'quotation_status' else i.quotation_status end,
    project_status=case when p_changes ? 'project_status' then p_changes->>'project_status' else i.project_status end,
    engineering_cost_estimate=case when p_changes ? 'engineering_cost_estimate' then nullif(p_changes->>'engineering_cost_estimate','')::numeric else i.engineering_cost_estimate end,
    quotation_release_value=case when p_changes ? 'quotation_release_value' then nullif(p_changes->>'quotation_release_value','')::numeric else i.quotation_release_value end,
    po_value=case when p_changes ? 'po_value' then nullif(p_changes->>'po_value','')::numeric else i.po_value end
  where i.id=p_id and (v_role in ('ADMIN','MANAGEMENT','DIRECTOR') or (v_role='SALES' and (i.created_by=auth.uid() or i.sales_pic_id=auth.uid())) or (v_role='MAINTENANCE' and (i.created_by=auth.uid() or i.maintenance_pic_id=auth.uid())) or (v_role='ENGINEERING' and i.engineering_pic_id=auth.uid()) or (v_role='PLANNER' and i.planner_pic_id=auth.uid()))
  returning * into v_row;
  if v_row.id is null then raise exception 'Inquiry tidak ditemukan atau akses ditolak.'; end if;
  return v_row;
end;
$$;

create or replace function public.create_sales_activity(p_data jsonb)
returns jsonb language plpgsql security invoker set search_path = ''
as $$
declare v_profile public.profiles; v_date date; v_type text; v_vehicle uuid; v_visit public.customer_visits; v_booking public.vehicle_bookings; v_start timestamptz; v_end timestamptz;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active;
  if v_profile.id is null then raise exception 'Akun tidak aktif.'; end if;
  v_date:=coalesce(nullif(p_data->>'visit_date','')::date,current_date);v_type:=coalesce(nullif(p_data->>'vehicle_type',''),'COMPANY');v_vehicle:=nullif(p_data->>'vehicle_id','')::uuid;
  if v_type not in ('COMPANY','PRIVATE') then raise exception 'Jenis kendaraan tidak valid.'; end if;
  if v_type='COMPANY' and v_vehicle is null then raise exception 'Pilih kendaraan perusahaan.'; end if;
  if v_type='PRIVATE' then v_vehicle:=null; end if;
  if nullif(trim(p_data->>'purpose'),'') is null then raise exception 'Rencana kegiatan wajib diisi.'; end if;
  if v_type='COMPANY' and not exists(select 1 from public.vehicles where id=v_vehicle and is_active) then raise exception 'Kendaraan tidak tersedia.'; end if;
  insert into public.customer_visits(visit_date,customer,purpose,vehicle_plate,notes,employee_id,vehicle_type,vehicle_id)
  values(v_date,nullif(trim(p_data->>'customer'),''),trim(p_data->>'purpose'),case when v_vehicle is not null then (select plate_number from public.vehicles where id=v_vehicle and is_active) else null end,nullif(trim(p_data->>'notes'),''),auth.uid(),v_type,v_vehicle) returning * into v_visit;
  if v_type='COMPANY' then
    v_start:=v_date::timestamp at time zone 'Asia/Jakarta';v_end:=(v_date+1)::timestamp at time zone 'Asia/Jakarta';
    if exists(select 1 from public.vehicle_bookings b where b.vehicle_id=v_vehicle and b.status in ('BOOKING','DIPAKAI') and b.start_at<v_end and b.end_at>v_start) then raise exception 'Kendaraan sudah dipesan pada tanggal tersebut.'; end if;
    insert into public.vehicle_bookings(vehicle_id,borrower_id,start_at,end_at,purpose,status,customer_visit_id) values(v_vehicle,auth.uid(),v_start,v_end,trim(p_data->>'purpose'),'BOOKING',v_visit.id) returning * into v_booking;
  end if;
  return jsonb_build_object('visit_id',v_visit.id,'booking_id',v_booking.id,'vehicle_type',v_type);
end;
$$;

create or replace function public.update_sales_activity_odometer(p_booking_id uuid,p_start_path text,p_end_path text)
returns void language plpgsql security invoker set search_path = ''
as $$
declare v_start_path text;
begin
  select start_photo_path into v_start_path from public.vehicle_bookings where id=p_booking_id and (borrower_id=auth.uid() or exists(select 1 from public.profiles p where p.id=auth.uid() and p.is_active and p.role in ('ADMIN','MANAGEMENT','DIRECTOR')));
  if not found then raise exception 'Booking tidak ditemukan atau akses ditolak.'; end if;
  if nullif(p_end_path,'') is not null and nullif(p_start_path,'') is null and v_start_path is null then raise exception 'Foto KM awal harus diunggah sebelum foto KM akhir.'; end if;
  update public.vehicle_bookings b set start_photo_path=coalesce(nullif(p_start_path,''),b.start_photo_path),end_photo_path=coalesce(nullif(p_end_path,''),b.end_photo_path),status=case when nullif(p_end_path,'') is not null then 'SELESAI' when nullif(p_start_path,'') is not null then 'DIPAKAI' else b.status end where b.id=p_booking_id;
end;
$$;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('salesapp-vehicle-files','salesapp-vehicle-files',false,10485760,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=10485760,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "vehicle photos read" on storage.objects;
create policy "vehicle photos read" on storage.objects for select to authenticated using (bucket_id='salesapp-vehicle-files' and exists(select 1 from public.vehicle_bookings b where b.id=(storage.foldername(name))[1]::uuid and (b.borrower_id=auth.uid() or exists(select 1 from public.profiles p where p.id=auth.uid() and p.is_active and p.role in ('ADMIN','MANAGEMENT','DIRECTOR')))));
drop policy if exists "vehicle photos upload" on storage.objects;
create policy "vehicle photos upload" on storage.objects for insert to authenticated with check (bucket_id='salesapp-vehicle-files' and exists(select 1 from public.vehicle_bookings b where b.id=(storage.foldername(name))[1]::uuid and b.borrower_id=auth.uid()));
drop policy if exists "visits read scope" on public.customer_visits;
create policy "visits read scope" on public.customer_visits for select to authenticated using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active));
grant execute on function public.create_sales_activity(jsonb) to authenticated;
grant execute on function public.update_sales_activity_odometer(uuid,text,text) to authenticated;


-- Keep commercial pipeline status and project outcome status synchronized.
create or replace function public.convert_prospect(p_id uuid,p_order_type text,p_po_number text,p_reason text)
returns public.inquiries language plpgsql set search_path = ''
as $$
declare v_row public.inquiries; v_role text; v_code text;
begin
  if p_order_type not in ('N','R') then raise exception 'Tipe order harus N atau R.'; end if;
  if nullif(trim(p_po_number),'') is null or nullif(trim(p_reason),'') is null then raise exception 'Nomor PO dan alasan konversi wajib diisi.'; end if;
  select role into v_role from public.profiles where id=auth.uid() and is_active;
  if v_role not in ('ADMIN','MANAGEMENT','DIRECTOR','SALES') then raise exception 'Tidak memiliki izin konversi order.'; end if;
  v_code:=private.next_salesapp_number(p_order_type);
  perform set_config('app.change_reason',trim(p_reason),true);
  update public.inquiries set project_no=v_code,order_type=p_order_type,po_number=trim(p_po_number),status=case when p_order_type='N' then 'NEW_ORDER' else 'REPEAT_ORDER' end,project_status='GET_ORDER',converted_at=now()
  where id=p_id and status in ('PROSPECT','IN_PROGRESS','QUOTATION_SENT','AWAITING_CUSTOMER') returning * into v_row;
  if v_row.id is null then raise exception 'Prospect tidak ditemukan atau sudah dikonversi.'; end if;
  return v_row;
end;
$$;
create or replace function public.mark_loss_order(p_id uuid,p_reason text,p_remarks text default null)
returns public.inquiries language plpgsql set search_path = ''
as $$
declare v_row public.inquiries; v_role text;
begin
  if nullif(trim(p_reason),'') is null then raise exception 'Alasan Loss Order wajib diisi.'; end if;
  select role into v_role from public.profiles where id=auth.uid() and is_active;
  if v_role not in ('ADMIN','MANAGEMENT','DIRECTOR','SALES','MAINTENANCE') then raise exception 'Tidak memiliki izin menutup prospect.'; end if;
  perform set_config('app.change_reason',trim(p_reason),true);
  update public.inquiries set loss_no=private.next_salesapp_number('L'),status='LOSS_ORDER',project_status='LOST',loss_reason=trim(p_reason),loss_remarks=nullif(trim(p_remarks),'')
  where id=p_id and project_no is null and status not in ('LOSS_ORDER') returning * into v_row;
  if v_row.id is null then raise exception 'Prospect tidak ditemukan atau sudah ditutup.'; end if;
  return v_row;
end;
$$;


-- Compatibility with the previously deployed browser client during staged rollout.
alter table public.customer_visits drop constraint if exists customer_visits_vehicle_consistency_check;
alter table public.customer_visits add constraint customer_visits_vehicle_consistency_check
  check ((vehicle_type='COMPANY') or (vehicle_type='PRIVATE' and vehicle_id is null));

create or replace function public.create_inquiry(p_data jsonb)
returns public.inquiries language plpgsql security invoker set search_path = ''
as $$
declare v_profile public.profiles; v_row public.inquiries; v_department text; v_work_type text;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active;
  if auth.uid() is null or v_profile.id is null or v_profile.role not in ('ADMIN','SALES','MAINTENANCE') then raise exception 'Akun tidak memiliki izin membuat inquiry.'; end if;
  v_department:=case when v_profile.role='SALES' then 'SALES' when v_profile.role='MAINTENANCE' then 'MAINTENANCE' else coalesce(nullif(p_data->>'requester_department',''),case when p_data->>'inquiry_type'='MAINTENANCE' then 'MAINTENANCE' when p_data->>'inquiry_type'='SALES' then 'SALES' else 'OTHERS' end) end;
  if v_profile.role='SALES' and v_department<>'SALES' then raise exception 'Requester department akun Sales harus SALES.'; end if;
  if v_profile.role='MAINTENANCE' and v_department<>'MAINTENANCE' then raise exception 'Requester department akun Maintenance harus MAINTENANCE.'; end if;
  v_work_type:=coalesce(nullif(trim(p_data->>'work_type'),''),'Others');
  if nullif(trim(p_data->>'customer'),'') is null or nullif(trim(p_data->>'project_name'),'') is null then raise exception 'Customer dan nama product/project wajib diisi.'; end if;
  insert into public.inquiries(inquiry_type,requester_department,work_type,inquiry_rank,received_date,customer,project_name,contact_person,contact_email,contact_phone,inquiry_source,description,equipment,created_by,sales_pic_id,maintenance_pic_id,estimated_value,technical_info,commercial_info,quotation_status,project_status)
  values(case when v_department='MAINTENANCE' then 'MAINTENANCE' else 'SALES' end,v_department,v_work_type,nullif(p_data->>'inquiry_rank',''),coalesce(nullif(p_data->>'received_date','')::date,current_date),trim(p_data->>'customer'),trim(p_data->>'project_name'),nullif(trim(p_data->>'contact_person'),''),nullif(trim(p_data->>'contact_email'),''),nullif(trim(p_data->>'contact_phone'),''),nullif(trim(p_data->>'inquiry_source'),''),coalesce(nullif(trim(p_data->>'description'),''),''),nullif(trim(p_data->>'equipment'),''),auth.uid(),case when v_profile.role in ('SALES','ADMIN') then coalesce(nullif(p_data->>'sales_pic_id','')::uuid,auth.uid()) end,case when v_profile.role='MAINTENANCE' then coalesce(nullif(p_data->>'maintenance_pic_id','')::uuid,auth.uid()) else nullif(p_data->>'maintenance_pic_id','')::uuid end,nullif(p_data->>'estimated_value','')::numeric,coalesce(p_data->'technical_info','{}'::jsonb),coalesce(p_data->'commercial_info','{}'::jsonb),'NOT_YET_RELEASED','UNKNOWN_RESPONSE')
  returning * into v_row;return v_row;
end;
$$;

create or replace function public.update_inquiry(p_id uuid,p_changes jsonb,p_reason text)
returns public.inquiries language plpgsql security invoker set search_path = ''
as $$
declare v_role text;v_row public.inquiries;v_key text;v_allowed text[];
begin
  if nullif(trim(p_reason),'') is null then raise exception 'Alasan perubahan wajib diisi.';end if;
  select role into v_role from public.profiles where id=auth.uid() and is_active;
  if v_role is null then raise exception 'Akun tidak aktif.';end if;
  if v_role='ADMIN' then v_allowed:=array['customer','project_name','contact_person','contact_email','contact_phone','inquiry_source','description','equipment','technical_info','commercial_info','quotation_no','estimated_value','sales_pic_id','maintenance_pic_id','engineering_pic_id','planner_pic_id','management_pic_id','deadline','progress','planning_status','estimated_delivery_date','actual_delivery_date','requester_department','work_type','inquiry_rank','project_rank','quotation_status','project_status','engineering_cost_estimate','quotation_release_value','po_value'];
  elsif v_role in ('SALES','MAINTENANCE') then v_allowed:=array['customer','project_name','contact_person','contact_email','contact_phone','inquiry_source','description','equipment','technical_info','commercial_info','quotation_no','estimated_value','work_type','inquiry_rank','project_rank','quotation_status','project_status','quotation_release_value','po_value'];
  elsif v_role='ENGINEERING' then v_allowed:=array['equipment','technical_info','engineering_cost_estimate'];
  elsif v_role='PLANNER' then v_allowed:=array['deadline','progress','planning_status','estimated_delivery_date','actual_delivery_date'];
  elsif v_role in ('MANAGEMENT','DIRECTOR') then v_allowed:=array['sales_pic_id','maintenance_pic_id','engineering_pic_id','planner_pic_id','management_pic_id','deadline','project_status','project_rank'];
  else raise exception 'Role tidak memiliki izin update.';end if;
  for v_key in select jsonb_object_keys(p_changes) loop if not (v_key=any(v_allowed)) then raise exception 'Field % tidak boleh diubah oleh role %.',v_key,v_role;end if;end loop;
  perform set_config('app.change_reason',trim(p_reason),true);
  update public.inquiries i set customer=coalesce(p_changes->>'customer',i.customer),project_name=coalesce(p_changes->>'project_name',i.project_name),
    contact_person=case when p_changes ? 'contact_person' then nullif(p_changes->>'contact_person','') else i.contact_person end,
    contact_email=case when p_changes ? 'contact_email' then nullif(p_changes->>'contact_email','') else i.contact_email end,
    contact_phone=case when p_changes ? 'contact_phone' then nullif(p_changes->>'contact_phone','') else i.contact_phone end,
    inquiry_source=case when p_changes ? 'inquiry_source' then nullif(p_changes->>'inquiry_source','') else i.inquiry_source end,
    description=coalesce(p_changes->>'description',i.description),equipment=case when p_changes ? 'equipment' then nullif(p_changes->>'equipment','') else i.equipment end,
    technical_info=coalesce(p_changes->'technical_info',i.technical_info),commercial_info=coalesce(p_changes->'commercial_info',i.commercial_info),
    quotation_no=case when p_changes ? 'quotation_no' then nullif(p_changes->>'quotation_no','') else i.quotation_no end,
    estimated_value=case when p_changes ? 'estimated_value' then nullif(p_changes->>'estimated_value','')::numeric else i.estimated_value end,
    sales_pic_id=case when p_changes ? 'sales_pic_id' then nullif(p_changes->>'sales_pic_id','')::uuid else i.sales_pic_id end,
    maintenance_pic_id=case when p_changes ? 'maintenance_pic_id' then nullif(p_changes->>'maintenance_pic_id','')::uuid else i.maintenance_pic_id end,
    engineering_pic_id=case when p_changes ? 'engineering_pic_id' then nullif(p_changes->>'engineering_pic_id','')::uuid else i.engineering_pic_id end,
    planner_pic_id=case when p_changes ? 'planner_pic_id' then nullif(p_changes->>'planner_pic_id','')::uuid else i.planner_pic_id end,
    management_pic_id=case when p_changes ? 'management_pic_id' then nullif(p_changes->>'management_pic_id','')::uuid else i.management_pic_id end,
    deadline=case when p_changes ? 'deadline' then nullif(p_changes->>'deadline','')::date else i.deadline end,
    progress=case when p_changes ? 'progress' then (p_changes->>'progress')::integer else i.progress end,
    planning_status=case when p_changes ? 'planning_status' then nullif(p_changes->>'planning_status','') else i.planning_status end,
    estimated_delivery_date=case when p_changes ? 'estimated_delivery_date' then nullif(p_changes->>'estimated_delivery_date','')::date else i.estimated_delivery_date end,
    actual_delivery_date=case when p_changes ? 'actual_delivery_date' then nullif(p_changes->>'actual_delivery_date','')::date else i.actual_delivery_date end,
    requester_department=case when p_changes ? 'requester_department' then p_changes->>'requester_department' else i.requester_department end,
    work_type=case when p_changes ? 'work_type' then nullif(p_changes->>'work_type','') else i.work_type end,
    inquiry_rank=case when p_changes ? 'inquiry_rank' then nullif(p_changes->>'inquiry_rank','') else i.inquiry_rank end,
    project_rank=case when p_changes ? 'project_rank' then nullif(p_changes->>'project_rank','') else i.project_rank end,
    quotation_status=case when p_changes ? 'quotation_status' then p_changes->>'quotation_status' else i.quotation_status end,
    project_status=case when p_changes ? 'project_status' then p_changes->>'project_status' else i.project_status end,
    engineering_cost_estimate=case when p_changes ? 'engineering_cost_estimate' then nullif(p_changes->>'engineering_cost_estimate','')::numeric else i.engineering_cost_estimate end,
    quotation_release_value=case when p_changes ? 'quotation_release_value' then nullif(p_changes->>'quotation_release_value','')::numeric else i.quotation_release_value end,
    po_value=case when p_changes ? 'po_value' then nullif(p_changes->>'po_value','')::numeric else i.po_value end
  where i.id=p_id and (v_role in ('ADMIN','MANAGEMENT','DIRECTOR') or (v_role='SALES' and (i.created_by=auth.uid() or i.sales_pic_id=auth.uid())) or (v_role='MAINTENANCE' and (i.created_by=auth.uid() or i.maintenance_pic_id=auth.uid())) or (v_role='ENGINEERING' and i.engineering_pic_id=auth.uid()) or (v_role='PLANNER' and i.planner_pic_id=auth.uid()))
  returning * into v_row;
  if v_row.id is null then raise exception 'Inquiry tidak ditemukan atau akses ditolak.';end if;return v_row;
end;
$$;
\n\n-- Leads and shared company master migration (kept in sync with migrations folder).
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
alter table public.lead_history enable row level security;
drop policy if exists lead_history_read_scope on public.lead_history;
create policy lead_history_read_scope on public.lead_history for select to authenticated using (private.can_access_lead(lead_id));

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


-- RLS correction migration.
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


-- Lead RLS follow-up migrations.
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

drop policy if exists lead_contacts_write_scope on public.lead_contacts;
create policy lead_contacts_insert_scope on public.lead_contacts for insert to authenticated
with check (private.can_access_lead(lead_id) and exists(select 1 from public.leads l where l.id=lead_id and l.lead_status<>'CONVERTED'));
create policy lead_contacts_update_scope on public.lead_contacts for update to authenticated
using (private.can_access_lead(lead_id) and exists(select 1 from public.leads l where l.id=lead_id and l.lead_status<>'CONVERTED'))
with check (private.can_access_lead(lead_id) and exists(select 1 from public.leads l where l.id=lead_id and l.lead_status<>'CONVERTED'));
create policy lead_contacts_delete_scope on public.lead_contacts for delete to authenticated
using (private.can_access_lead(lead_id) and exists(select 1 from public.leads l where l.id=lead_id and l.lead_status<>'CONVERTED'));


-- Allow authenticated users to resolve Lead PIC display names only.
-- Row visibility remains restricted by the existing profiles RLS policies.
grant select (id, full_name) on table public.profiles to authenticated;


-- Final access model alignment (kept in sync with the 2026-12-16 migration).
-- Shared inquiry visibility, uploader/Admin MOM deletion, and Admin vehicle removal.
-- Keep inquiry update policies and update_inquiry field allow-lists unchanged.

-- All active members can read the inquiry register. UPDATE remains assignment/role scoped.
drop policy if exists "inquiry read by assignment" on public.inquiries;
drop policy if exists "inquiry read all active employees" on public.inquiries;
create policy "inquiry read all active employees"
on public.inquiries for select to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_active = true
  )
);

-- History and file metadata follow the same shared read visibility.
drop policy if exists "history read" on public.inquiry_history;
create policy "history read"
on public.inquiry_history for select to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_active = true
  )
);

drop policy if exists "file metadata read" on public.inquiry_files;
create policy "file metadata read"
on public.inquiry_files for select to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_active = true
  )
);

-- Only the original uploader or Admin may delete an uploaded MOM.
grant delete on public.inquiry_files to authenticated;
drop policy if exists "file metadata delete uploader or admin" on public.inquiry_files;
create policy "file metadata delete uploader or admin"
on public.inquiry_files for delete to authenticated
using (uploaded_by = (select auth.uid()) or private.is_active_admin());

-- Any active member can view files attached to an inquiry they can now read.
drop policy if exists "inquiry files read" on storage.objects;
create policy "inquiry files read"
on storage.objects for select to authenticated
using (
  bucket_id = 'salesapp-inquiry-files'
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_active = true
  )
  and exists (
    select 1 from public.inquiries i
    where i.id = (storage.foldername(name))[1]::uuid
  )
);

-- Storage deletion is limited to the uploader whose metadata row matches the object, or Admin.
drop policy if exists "inquiry files delete uploader or admin" on storage.objects;
create policy "inquiry files delete uploader or admin"
on storage.objects for delete to authenticated
using (
  bucket_id = 'salesapp-inquiry-files'
  and exists (
    select 1 from public.inquiry_files f
    where f.storage_path = storage.objects.name
      and (f.uploaded_by = (select auth.uid()) or private.is_active_admin())
  )
);

-- Admin may permanently delete a schedule/booking record, including completed history.
-- Ordinary members retain the existing own-unused-booking deletion rule.
grant delete on public.customer_visits, public.vehicle_bookings to authenticated;

drop policy if exists "visits delete own" on public.customer_visits;
drop policy if exists "visits delete own or admin" on public.customer_visits;
create policy "visits delete own or admin"
on public.customer_visits for delete to authenticated
using (employee_id = (select auth.uid()) or private.is_active_admin());

drop policy if exists "booking delete own unused" on public.vehicle_bookings;
drop policy if exists "booking delete own unused or admin" on public.vehicle_bookings;
create policy "booking delete own unused or admin"
on public.vehicle_bookings for delete to authenticated
using (
  (
    borrower_id = (select auth.uid())
    and status = 'BOOKING'
    and start_odometer is null
    and end_odometer is null
    and start_photo_path is null
    and end_photo_path is null
  )
  or private.is_active_admin()
);

-- Vehicle odometer evidence is removable from Storage only by Admin.
drop policy if exists "vehicle photos delete admin" on storage.objects;
create policy "vehicle photos delete admin"
on storage.objects for delete to authenticated
using (bucket_id = 'salesapp-vehicle-files' and private.is_active_admin());

create or replace function public.admin_delete_sales_activity(p_visit_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_role text;
  v_visit_id uuid;
  v_photos record;
  v_paths text[] := array[]::text[];
begin
  if auth.uid() is null then
    raise exception 'Silakan login terlebih dahulu.';
  end if;

  select role into v_role
  from public.profiles
  where id = (select auth.uid()) and is_active = true;

  if v_role is distinct from 'ADMIN' then
    raise exception 'Hanya ADMIN yang dapat menghapus jadwal atau booking.';
  end if;

  select id into v_visit_id
  from public.customer_visits
  where id = p_visit_id
  for update;

  if v_visit_id is null then
    raise exception 'Jadwal atau booking tidak ditemukan.';
  end if;

  select b.start_photo_path, b.end_photo_path
  into v_photos
  from public.vehicle_bookings b
  where b.customer_visit_id = p_visit_id
  order by b.created_at desc
  limit 1
  for update;

  if found then
    v_paths := array_remove(array[v_photos.start_photo_path, v_photos.end_photo_path], null);
  end if;

  delete from public.vehicle_bookings
  where customer_visit_id = p_visit_id;

  delete from public.customer_visits
  where id = p_visit_id;

  return jsonb_build_object(
    'visit_id', p_visit_id,
    'deleted', true,
    'photo_paths', to_jsonb(v_paths)
  );
end;
$$;

revoke all on function public.admin_delete_sales_activity(uuid) from public, anon;
grant execute on function public.admin_delete_sales_activity(uuid) to authenticated;
