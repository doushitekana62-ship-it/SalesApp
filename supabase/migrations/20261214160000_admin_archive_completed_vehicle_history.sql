-- Soft-archive completed vehicle booking history for ADMIN only.
-- Original customer_visits, vehicle_bookings and odometer evidence remain intact.
alter table public.customer_visits
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.profiles(id);

create or replace function public.archive_sales_activity(p_visit_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_booking_status text;
begin
  if auth.uid() is null then
    raise exception 'Silakan login terlebih dahulu.';
  end if;
  select role into v_role from public.profiles
   where id = auth.uid() and is_active = true;
  if v_role is distinct from 'ADMIN' then
    raise exception 'Hanya ADMIN yang dapat mengarsipkan riwayat kendaraan.';
  end if;
  select b.status into v_booking_status
    from public.customer_visits cv
    join public.vehicle_bookings b on b.customer_visit_id = cv.id
   where cv.id = p_visit_id
   order by b.created_at desc limit 1;
  if v_booking_status is distinct from 'SELESAI' then
    raise exception 'Hanya riwayat booking berstatus SELESAI yang dapat diarsipkan.';
  end if;
  update public.customer_visits
     set archived_at = now(), archived_by = auth.uid()
   where id = p_visit_id and archived_at is null;
  if not found then
    raise exception 'Riwayat tidak ditemukan atau sudah diarsipkan.';
  end if;
  return jsonb_build_object('visit_id', p_visit_id, 'archived', true);
end;
$$;
revoke all on function public.archive_sales_activity(uuid) from public, anon;
grant execute on function public.archive_sales_activity(uuid) to authenticated;
