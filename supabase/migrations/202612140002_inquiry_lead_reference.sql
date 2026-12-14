alter table public.inquiries add column if not exists lead_reference_id text;
create index if not exists inquiries_lead_reference_id_idx on public.inquiries(lead_reference_id) where lead_reference_id is not null;

create or replace function public.create_inquiry(p_data jsonb)
returns public.inquiries
language plpgsql
set search_path=''
as $function$
declare
  v_profile public.profiles;
  v_row public.inquiries;
  v_department text;
  v_work_type text;
begin
  select * into v_profile from public.profiles where id=auth.uid() and is_active;
  if auth.uid() is null or v_profile.id is null or v_profile.role not in ('ADMIN','SALES','MAINTENANCE') then
    raise exception 'Akun tidak memiliki izin membuat inquiry.';
  end if;
  v_department := case
    when v_profile.role='SALES' then 'SALES'
    when v_profile.role='MAINTENANCE' then 'MAINTENANCE'
    else coalesce(nullif(p_data->>'requester_department',''),
      case when p_data->>'inquiry_type'='MAINTENANCE' then 'MAINTENANCE'
           when p_data->>'inquiry_type'='SALES' then 'SALES' else 'OTHERS' end)
  end;
  if v_profile.role='SALES' and v_department<>'SALES' then raise exception 'Requester department akun Sales harus SALES.'; end if;
  if v_profile.role='MAINTENANCE' and v_department<>'MAINTENANCE' then raise exception 'Requester department akun Maintenance harus MAINTENANCE.'; end if;
  v_work_type:=coalesce(nullif(trim(p_data->>'work_type'),''),'Others');
  if nullif(trim(p_data->>'customer'),'') is null or nullif(trim(p_data->>'project_name'),'') is null then
    raise exception 'Customer dan nama product/project wajib diisi.';
  end if;
  insert into public.inquiries(
    inquiry_type,requester_department,work_type,inquiry_rank,received_date,
    lead_reference_id,customer,project_name,contact_person,contact_email,contact_phone,inquiry_source,
    description,equipment,created_by,sales_pic_id,maintenance_pic_id,estimated_value,
    technical_info,commercial_info,quotation_status,project_status
  )
  values (
    case when v_department='MAINTENANCE' then 'MAINTENANCE' else 'SALES' end,
    v_department,v_work_type,nullif(p_data->>'inquiry_rank',''),
    coalesce(nullif(p_data->>'received_date','')::date,current_date),
    nullif(trim(p_data->>'lead_reference_id'),''),
    trim(p_data->>'customer'),trim(p_data->>'project_name'),
    nullif(trim(p_data->>'contact_person'),''),nullif(trim(p_data->>'contact_email'),''),
    nullif(trim(p_data->>'contact_phone'),''),nullif(trim(p_data->>'inquiry_source'),''),
    coalesce(nullif(trim(p_data->>'description'),''),''),nullif(trim(p_data->>'equipment'),''),
    auth.uid(),
    case when v_profile.role in ('SALES','ADMIN') then coalesce(nullif(p_data->>'sales_pic_id','')::uuid,auth.uid()) end,
    case when v_profile.role='MAINTENANCE' then coalesce(nullif(p_data->>'maintenance_pic_id','')::uuid,auth.uid()) else nullif(p_data->>'maintenance_pic_id','')::uuid end,
    nullif(p_data->>'estimated_value','')::numeric,
    coalesce(p_data->'technical_info','{}'::jsonb),
    coalesce(p_data->'commercial_info','{}'::jsonb),
    'NOT_YET_RELEASED','UNKNOWN_RESPONSE'
  ) returning * into v_row;
  return v_row;
end;
$function$;