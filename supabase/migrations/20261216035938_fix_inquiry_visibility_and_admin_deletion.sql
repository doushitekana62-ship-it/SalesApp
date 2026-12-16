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
