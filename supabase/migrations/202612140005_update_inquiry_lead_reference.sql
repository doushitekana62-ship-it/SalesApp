create or replace function public.update_inquiry(p_id uuid,p_changes jsonb,p_reason text)
returns public.inquiries language plpgsql set search_path=''
as $function$
declare v_role text; v_row public.inquiries; v_key text; v_allowed text[];
begin
 if nullif(trim(p_reason),'') is null then raise exception 'Alasan perubahan wajib diisi.'; end if;
 select role into v_role from public.profiles where id=auth.uid() and is_active;
 if v_role is null then raise exception 'Akun tidak aktif.'; end if;
 if v_role='ADMIN' then
  v_allowed:=array['customer','project_name','lead_reference_id','contact_person','contact_email','contact_phone','inquiry_source','description','equipment','technical_info','commercial_info','quotation_no','estimated_value','sales_pic_id','maintenance_pic_id','engineering_pic_id','planner_pic_id','management_pic_id','deadline','progress','planning_status','estimated_delivery_date','actual_delivery_date','requester_department','work_type','inquiry_rank','project_rank','quotation_status','project_status','engineering_cost_estimate','quotation_release_value','po_value'];
 elsif v_role in ('SALES','MAINTENANCE') then
  v_allowed:=array['customer','project_name','lead_reference_id','contact_person','contact_email','contact_phone','inquiry_source','description','equipment','technical_info','commercial_info','quotation_no','estimated_value','work_type','inquiry_rank','project_rank','quotation_status','project_status','quotation_release_value','po_value'];
 elsif v_role='ENGINEERING' then v_allowed:=array['equipment','technical_info','engineering_cost_estimate'];
 elsif v_role='PLANNER' then v_allowed:=array['deadline','progress','planning_status','estimated_delivery_date','actual_delivery_date'];
 elsif v_role in ('MANAGEMENT','DIRECTOR') then v_allowed:=array['sales_pic_id','maintenance_pic_id','engineering_pic_id','planner_pic_id','management_pic_id','deadline','project_status','project_rank'];
 else raise exception 'Role tidak memiliki izin update.'; end if;
 for v_key in select jsonb_object_keys(p_changes) loop
  if not(v_key=any(v_allowed)) then raise exception 'Field % tidak boleh diubah oleh role %.',v_key,v_role; end if;
 end loop;
 perform set_config('app.change_reason',trim(p_reason),true);
 update public.inquiries i set customer=coalesce(p_changes->>'customer',i.customer),project_name=coalesce(p_changes->>'project_name',i.project_name),
 lead_reference_id=case when p_changes ? 'lead_reference_id' then nullif(trim(p_changes->>'lead_reference_id'),'') else i.lead_reference_id end,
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
 if v_row.id is null then raise exception 'Inquiry tidak ditemukan atau akses ditolak.'; end if;
 return v_row;
end;
$function$;