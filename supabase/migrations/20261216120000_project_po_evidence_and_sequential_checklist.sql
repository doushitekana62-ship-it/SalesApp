-- KAIZEN: official project conversion and sequential evidence checklist.
alter table public.inquiries
  add column if not exists po_evidence_file_name text,
  add column if not exists po_evidence_mime_type text;

-- A prospect can only become an official project after its PO evidence exists in private storage.
drop function if exists public.convert_prospect(uuid,text,text,text);
drop function if exists public.convert_prospect(uuid,text,text,text,text,text,text);
drop function if exists public.convert_prospect(uuid,text,text,numeric,text,text,text,text);
create or replace function public.convert_prospect(
  p_id uuid,
  p_order_type text,
  p_po_number text,
  p_po_value numeric,
  p_reason text,
  p_po_evidence_path text,
  p_po_evidence_file_name text,
  p_po_evidence_mime_type text
) returns public.inquiries
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.inquiries;
  v_role text;
  v_code text;
begin
  if auth.uid() is null then raise exception 'Authentication required.'; end if;
  if p_order_type not in ('N','R') then raise exception 'Tipe order harus N atau R.'; end if;
  if nullif(trim(p_po_number),'') is null or p_po_value is null or p_po_value<=0 or nullif(trim(p_reason),'') is null then
    raise exception 'Nomor PO dan alasan konversi wajib diisi.';
  end if;
  if p_po_evidence_mime_type not in ('image/png','application/pdf') then
    raise exception 'Bukti PO harus berupa PNG atau PDF.';
  end if;
  if nullif(trim(p_po_evidence_path),'') is null
     or split_part(p_po_evidence_path,'/',1) <> p_id::text then
    raise exception 'Path bukti PO tidak valid.';
  end if;
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id='salesapp-inquiry-files'
      and o.name=p_po_evidence_path
      and o.metadata->>'mimetype'=p_po_evidence_mime_type
  ) then raise exception 'File bukti PO belum ditemukan atau tipe file tidak cocok di storage.'; end if;

  select role into v_role from public.profiles
  where id=auth.uid() and is_active=true;
  if v_role not in ('ADMIN','MANAGEMENT','DIRECTOR','SALES') then
    raise exception 'Tidak memiliki izin konversi order.';
  end if;
  if not private.can_access_inquiry(p_id) then
    raise exception 'Tidak memiliki akses ke inquiry ini.';
  end if;

  v_code := private.next_salesapp_number(p_order_type);
  perform set_config('app.change_reason',trim(p_reason),true);
  update public.inquiries
  set project_no=v_code,
      order_type=p_order_type,
      po_number=trim(p_po_number),
      po_value=p_po_value,
      po_evidence_path=p_po_evidence_path,
      po_evidence_file_name=p_po_evidence_file_name,
      po_evidence_mime_type=p_po_evidence_mime_type,
      po_evidence_uploaded_at=now(),
      status=case when p_order_type='N' then 'NEW_ORDER' else 'REPEAT_ORDER' end,
      project_status='GET_ORDER',
      progress=0,
      converted_at=now(),
      updated_at=now()
  where id=p_id
    and project_no is null
    and status in ('PROSPECT','IN_PROGRESS','QUOTATION_SENT','AWAITING_CUSTOMER')
  returning * into v_row;
  if v_row.id is null then raise exception 'Inquiry tidak ditemukan, sudah menjadi project, atau tidak dapat dikonversi.'; end if;
  return v_row;
end;
$$;
revoke all on function public.convert_prospect(uuid,text,text,numeric,text,text,text,text) from public, anon;
grant execute on function public.convert_prospect(uuid,text,text,numeric,text,text,text,text) to authenticated;

-- Only the next project step may be completed; every step requires a real stored photo.
create or replace function public.complete_project_step(
  p_inquiry_id uuid,
  p_step_key text,
  p_step_order smallint,
  p_evidence_path text
) returns public.inquiry_project_steps
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_next smallint;
  v_step public.inquiry_project_steps;
begin
  if auth.uid() is null then raise exception 'Authentication required.'; end if;
  select role into v_role from public.profiles
  where id=auth.uid() and is_active=true;
  if v_role is null then raise exception 'Akun tidak aktif.'; end if;
  if not private.can_access_inquiry(p_inquiry_id) then
    raise exception 'Tidak memiliki akses ke inquiry/project ini.';
  end if;
  if not exists(select 1 from public.inquiries where id=p_inquiry_id and project_no is not null) then
    raise exception 'Checklist hanya tersedia untuk project resmi yang sudah memiliki bukti PO.';
  end if;
  if p_step_order not between 1 and 7 then raise exception 'Urutan tahapan tidak valid.'; end if;
  if p_evidence_path is null or split_part(p_evidence_path,'/',1)<>p_inquiry_id::text then
    raise exception 'Path bukti foto tidak valid.';
  end if;
  if not exists(select 1 from storage.objects where bucket_id='salesapp-inquiry-files' and name=p_evidence_path and metadata->>'mimetype' in ('image/jpeg','image/png','image/webp')) then
    raise exception 'Foto bukti belum ditemukan atau bukan file gambar.';
  end if;
  if not exists(select 1 from (values
    (1,'ENGINEERING_MEETING'),(2,'MATERIAL_PURCHASING'),
    (3,'WORKSHOP_MECHANICAL'),(4,'WORKSHOP_ELECTRICAL'),
    (5,'WORKSHOP_REFRACTORY'),(6,'QC'),(7,'COMMISSIONING')
  ) s(step_order,step_key) where s.step_order=p_step_order and s.step_key=p_step_key) then
    raise exception 'Nama atau urutan tahapan tidak sesuai.';
  end if;
  select coalesce(max(step_order),0)+1 into v_next
  from public.inquiry_project_steps where inquiry_id=p_inquiry_id;
  if p_step_order<>v_next then
    raise exception 'Tahapan harus diselesaikan berurutan. Tahapan berikutnya: %.',v_next;
  end if;
  insert into public.inquiry_project_steps(inquiry_id,step_key,step_order,evidence_path,completed_by)
  values(p_inquiry_id,p_step_key,p_step_order,p_evidence_path,auth.uid())
  returning * into v_step;
  update public.inquiries
  set progress=round((p_step_order::numeric/7)*100)::integer,updated_at=now()
  where id=p_inquiry_id;
  return v_step;
end;
$$;
revoke all on function public.complete_project_step(uuid,text,smallint,text) from public, anon;
grant execute on function public.complete_project_step(uuid,text,smallint,text) to authenticated;

-- Prevent direct writes that could bypass sequential evidence validation.
drop policy if exists inquiry_project_steps_insert on public.inquiry_project_steps;
revoke insert, update, delete on public.inquiry_project_steps from authenticated;
grant select on public.inquiry_project_steps to authenticated;

-- Retire legacy fields from the edit RPC while keeping their old database columns
-- intact so existing records remain preserved.
create or replace function public.update_inquiry(p_id uuid,p_changes jsonb,p_reason text)
returns public.inquiries
language plpgsql
set search_path=''
as $$
declare
  v_role text;
  v_row public.inquiries;
  v_key text;
  v_allowed text[];
  v_previous_reason text;
begin
  if nullif(trim(p_reason),'') is null or length(trim(p_reason))<10 then
    raise exception 'Alasan perubahan wajib diisi dengan jelas (minimal 10 karakter).';
  end if;
  select role into v_role from public.profiles where id=auth.uid() and is_active=true;
  if v_role is null then raise exception 'Akun tidak aktif.'; end if;
  select change_reason into v_previous_reason
  from public.inquiry_history where inquiry_id=p_id
  order by created_at desc limit 1;
  if v_previous_reason is not null and lower(trim(v_previous_reason))=lower(trim(p_reason)) then
    raise exception 'Alasan perubahan harus menjelaskan perubahan terbaru, tidak boleh mengulang alasan sebelumnya.';
  end if;

  if v_role='ADMIN' then
    v_allowed:=array['customer','project_name','lead_reference_id','contact_person','contact_email','contact_phone','inquiry_source','description','equipment','quotation_no','estimated_value','sales_pic_id','maintenance_pic_id','engineering_pic_id','planner_pic_id','management_pic_id','deadline','estimated_delivery_date','actual_delivery_date','requester_department','work_type','inquiry_rank','project_rank','quotation_status','project_status','engineering_cost_estimate','quotation_release_value'];
  elsif v_role in ('SALES','MAINTENANCE') then
    v_allowed:=array['customer','project_name','lead_reference_id','contact_person','contact_email','contact_phone','inquiry_source','description','equipment','quotation_no','estimated_value','work_type','inquiry_rank','project_rank','quotation_status','project_status','quotation_release_value'];
  elsif v_role='ENGINEERING' then
    v_allowed:=array['equipment','engineering_cost_estimate'];
  elsif v_role='PLANNER' then
    v_allowed:=array['deadline','estimated_delivery_date','actual_delivery_date'];
  elsif v_role in ('MANAGEMENT','DIRECTOR') then
    v_allowed:=array['sales_pic_id','maintenance_pic_id','engineering_pic_id','planner_pic_id','management_pic_id','deadline','project_status','project_rank'];
  else
    raise exception 'Role tidak memiliki izin update.';
  end if;
  for v_key in select jsonb_object_keys(p_changes) loop
    if not (v_key=any(v_allowed)) then
      raise exception 'Field % tidak boleh diubah oleh role %.',v_key,v_role;
    end if;
  end loop;
  perform set_config('app.change_reason',trim(p_reason),true);
  update public.inquiries i set
    customer=coalesce(p_changes->>'customer',i.customer),
    project_name=coalesce(p_changes->>'project_name',i.project_name),
    lead_reference_id=case when p_changes?'lead_reference_id' then nullif(trim(p_changes->>'lead_reference_id'),'') else i.lead_reference_id end,
    contact_person=case when p_changes?'contact_person' then nullif(p_changes->>'contact_person','') else i.contact_person end,
    contact_email=case when p_changes?'contact_email' then nullif(p_changes->>'contact_email','') else i.contact_email end,
    contact_phone=case when p_changes?'contact_phone' then nullif(p_changes->>'contact_phone','') else i.contact_phone end,
    inquiry_source=case when p_changes?'inquiry_source' then nullif(p_changes->>'inquiry_source','') else i.inquiry_source end,
    description=coalesce(p_changes->>'description',i.description),
    equipment=case when p_changes?'equipment' then nullif(p_changes->>'equipment','') else i.equipment end,
    quotation_no=case when p_changes?'quotation_no' then nullif(p_changes->>'quotation_no','') else i.quotation_no end,
    estimated_value=case when p_changes?'estimated_value' then nullif(p_changes->>'estimated_value','')::numeric else i.estimated_value end,
    sales_pic_id=case when p_changes?'sales_pic_id' then nullif(p_changes->>'sales_pic_id','')::uuid else i.sales_pic_id end,
    maintenance_pic_id=case when p_changes?'maintenance_pic_id' then nullif(p_changes->>'maintenance_pic_id','')::uuid else i.maintenance_pic_id end,
    engineering_pic_id=case when p_changes?'engineering_pic_id' then nullif(p_changes->>'engineering_pic_id','')::uuid else i.engineering_pic_id end,
    planner_pic_id=case when p_changes?'planner_pic_id' then nullif(p_changes->>'planner_pic_id','')::uuid else i.planner_pic_id end,
    management_pic_id=case when p_changes?'management_pic_id' then nullif(p_changes->>'management_pic_id','')::uuid else i.management_pic_id end,
    deadline=case when p_changes?'deadline' then nullif(p_changes->>'deadline','')::date else i.deadline end,
    estimated_delivery_date=case when p_changes?'estimated_delivery_date' then nullif(p_changes->>'estimated_delivery_date','')::date else i.estimated_delivery_date end,
    actual_delivery_date=case when p_changes?'actual_delivery_date' then nullif(p_changes->>'actual_delivery_date','')::date else i.actual_delivery_date end,
    requester_department=case when p_changes?'requester_department' then p_changes->>'requester_department' else i.requester_department end,
    work_type=case when p_changes?'work_type' then nullif(p_changes->>'work_type','') else i.work_type end,
    inquiry_rank=case when p_changes?'inquiry_rank' then nullif(p_changes->>'inquiry_rank','') else i.inquiry_rank end,
    project_rank=case when p_changes?'project_rank' then nullif(p_changes->>'project_rank','') else i.project_rank end,
    quotation_status=case when p_changes?'quotation_status' then p_changes->>'quotation_status' else i.quotation_status end,
    project_status=case when p_changes?'project_status' then p_changes->>'project_status' else i.project_status end,
    engineering_cost_estimate=case when p_changes?'engineering_cost_estimate' then nullif(p_changes->>'engineering_cost_estimate','')::numeric else i.engineering_cost_estimate end,
    quotation_release_value=case when p_changes?'quotation_release_value' then nullif(p_changes->>'quotation_release_value','')::numeric else i.quotation_release_value end,
    updated_at=now()
  where i.id=p_id and (
    v_role in ('ADMIN','MANAGEMENT','DIRECTOR') or
    (v_role='SALES' and (i.created_by=auth.uid() or i.sales_pic_id=auth.uid())) or
    (v_role='MAINTENANCE' and (i.created_by=auth.uid() or i.maintenance_pic_id=auth.uid())) or
    (v_role='ENGINEERING' and i.engineering_pic_id=auth.uid()) or
    (v_role='PLANNER' and i.planner_pic_id=auth.uid())
  ) returning * into v_row;
  if v_row.id is null then raise exception 'Inquiry tidak ditemukan atau akses ditolak.'; end if;
  return v_row;
end;
$$;
