create or replace function public.create_sales_activity(p_data jsonb)
returns jsonb language plpgsql security invoker set search_path = ''
as $$
declare
  v_profile_id uuid;
  v_date date;
  v_type text;
  v_vehicle uuid;
  v_visit public.customer_visits;
  v_booking public.vehicle_bookings;
  v_start timestamptz;
  v_end timestamptz;
begin
  -- Read only columns granted to authenticated users; avoid SELECT * on profiles.
  select id into v_profile_id
  from public.profiles
  where id = auth.uid() and is_active;

  if v_profile_id is null then
    raise exception 'Akun tidak aktif.';
  end if;

  v_date := coalesce(nullif(p_data->>'visit_date','')::date,current_date);
  v_type := coalesce(nullif(p_data->>'vehicle_type',''),'COMPANY');
  v_vehicle := nullif(p_data->>'vehicle_id','')::uuid;

  if v_type not in ('COMPANY','PRIVATE') then
    raise exception 'Jenis kendaraan tidak valid.';
  end if;
  if v_type='COMPANY' and v_vehicle is null then
    raise exception 'Pilih kendaraan perusahaan.';
  end if;
  if v_type='PRIVATE' then
    v_vehicle := null;
  end if;
  if nullif(trim(p_data->>'purpose'),'') is null then
    raise exception 'Rencana kegiatan wajib diisi.';
  end if;
  if v_type='COMPANY' and not exists(
    select 1 from public.vehicles where id=v_vehicle and is_active
  ) then
    raise exception 'Kendaraan tidak tersedia.';
  end if;

  insert into public.customer_visits(
    visit_date,customer,purpose,vehicle_plate,notes,employee_id,vehicle_type,vehicle_id
  )
  values(
    v_date,
    nullif(trim(p_data->>'customer'),''),
    trim(p_data->>'purpose'),
    case when v_vehicle is not null then
      (select plate_number from public.vehicles where id=v_vehicle and is_active)
    else null end,
    nullif(trim(p_data->>'notes'),''),
    auth.uid(),
    v_type,
    v_vehicle
  ) returning * into v_visit;

  if v_type='COMPANY' then
    v_start := v_date::timestamp at time zone 'Asia/Jakarta';
    v_end := (v_date+1)::timestamp at time zone 'Asia/Jakarta';

    if exists(
      select 1 from public.vehicle_bookings b
      where b.vehicle_id=v_vehicle
        and b.status in ('BOOKING','DIPAKAI')
        and b.start_at<v_end
        and b.end_at>v_start
    ) then
      raise exception 'Kendaraan sudah dipesan pada tanggal tersebut.';
    end if;

    insert into public.vehicle_bookings(
      vehicle_id,borrower_id,start_at,end_at,purpose,status,customer_visit_id
    )
    values(
      v_vehicle,auth.uid(),v_start,v_end,trim(p_data->>'purpose'),'BOOKING',v_visit.id
    ) returning * into v_booking;
  end if;

  return jsonb_build_object(
    'visit_id',v_visit.id,
    'booking_id',v_booking.id,
    'vehicle_type',v_type
  );
end;
$$;
