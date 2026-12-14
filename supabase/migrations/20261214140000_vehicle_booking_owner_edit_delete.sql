-- Allow booking owners to edit or remove an unused booking.
-- A booking becomes immutable once it has been started, completed, or has odometer evidence.
-- All functions run as SECURITY INVOKER so the existing RLS policies remain in force.

grant select, update, delete on public.customer_visits to authenticated;
grant select, update, delete on public.vehicle_bookings to authenticated;

drop policy if exists "visits delete own" on public.customer_visits;
create policy "visits delete own" on public.customer_visits
for delete to authenticated using (employee_id = (select auth.uid()));

drop policy if exists "booking delete own unused" on public.vehicle_bookings;
create policy "booking delete own unused" on public.vehicle_bookings
for delete to authenticated using (
  borrower_id = (select auth.uid())
  and status = 'BOOKING'
  and start_odometer is null
  and end_odometer is null
  and start_photo_path is null
  and end_photo_path is null
);

create or replace function public.update_sales_activity(p_visit_id uuid, p_data jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_visit record;
  v_booking record;
  v_date date;
  v_type text;
  v_vehicle uuid;
  v_start timestamptz;
  v_end timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Silakan login terlebih dahulu.';
  end if;

  select cv.id, cv.employee_id, cv.visit_date, cv.vehicle_type, cv.vehicle_id,
         vb.id as booking_id, vb.borrower_id, vb.status as booking_status,
         vb.start_odometer, vb.end_odometer, vb.start_photo_path, vb.end_photo_path
    into v_visit
    from public.customer_visits cv
    left join lateral (
      select b.* from public.vehicle_bookings b
      where b.customer_visit_id = cv.id
      order by b.created_at desc limit 1
    ) vb on true
   where cv.id = p_visit_id
     and cv.employee_id = auth.uid()
   for update of cv;

  if not found then
    raise exception 'Jadwal tidak ditemukan atau bukan milik akun Anda.';
  end if;

  if v_visit.booking_id is not null then
    if v_visit.borrower_id <> auth.uid() then
      raise exception 'Hanya peminjam yang dapat mengubah booking ini.';
    end if;
    if v_visit.booking_status <> 'BOOKING'
       or v_visit.start_odometer is not null
       or v_visit.end_odometer is not null
       or v_visit.start_photo_path is not null
       or v_visit.end_photo_path is not null then
      raise exception 'Booking terkunci karena kendaraan sudah mulai digunakan atau selesai.';
    end if;
  elsif v_visit.vehicle_type = 'COMPANY' then
    raise exception 'Data booking kendaraan tidak ditemukan. Hubungi Admin.';
  end if;

  v_type := coalesce(nullif(p_data->>'vehicle_type',''), v_visit.vehicle_type);
  if v_type <> v_visit.vehicle_type then
    raise exception 'Jenis kendaraan tidak dapat diubah saat mengedit booking.';
  end if;

  v_date := coalesce(nullif(p_data->>'visit_date','')::date, v_visit.visit_date);
  if nullif(btrim(p_data->>'purpose'),'') is null then
    raise exception 'Rencana kegiatan wajib diisi.';
  end if;

  if v_type = 'COMPANY' then
    v_vehicle := nullif(p_data->>'vehicle_id','')::uuid;
    if v_vehicle is null then
      raise exception 'Pilih kendaraan perusahaan.';
    end if;
    if not exists(select 1 from public.vehicles v where v.id=v_vehicle and v.is_active) then
      raise exception 'Kendaraan tidak aktif atau tidak ditemukan.';
    end if;

    v_start := v_date::timestamp at time zone 'Asia/Jakarta';
    v_end := (v_date + 1)::timestamp at time zone 'Asia/Jakarta';

    if exists(
      select 1 from public.vehicle_bookings b
       where b.vehicle_id=v_vehicle
         and b.id<>v_visit.booking_id
         and b.status in ('BOOKING','DIPAKAI')
         and b.start_at<v_end
         and b.end_at>v_start
    ) then
      raise exception 'Kendaraan sudah dipesan pada tanggal tersebut.';
    end if;

    update public.vehicle_bookings
       set vehicle_id=v_vehicle,
           start_at=v_start,
           end_at=v_end,
           purpose=btrim(p_data->>'purpose'),
           notes=nullif(btrim(p_data->>'notes'),'')
     where id=v_visit.booking_id
       and borrower_id=auth.uid();
    if not found then
      raise exception 'Booking tidak dapat diperbarui oleh akun ini.';
    end if;
  else
    v_vehicle := null;
  end if;

  update public.customer_visits
     set visit_date=v_date,
         customer=nullif(btrim(p_data->>'customer'),''),
         purpose=btrim(p_data->>'purpose'),
         notes=nullif(btrim(p_data->>'notes'),''),
         vehicle_id=v_vehicle,
         vehicle_plate=case when v_vehicle is null then null else
           (select v.plate_number from public.vehicles v where v.id=v_vehicle) end
   where id=p_visit_id and employee_id=auth.uid();

  if not found then
    raise exception 'Jadwal tidak dapat diperbarui oleh akun ini.';
  end if;

  return jsonb_build_object('visit_id',p_visit_id,'updated',true);
end;
$$;

create or replace function public.delete_sales_activity(p_visit_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_visit record;
begin
  if auth.uid() is null then
    raise exception 'Silakan login terlebih dahulu.';
  end if;

  select cv.id, cv.employee_id, cv.vehicle_type,
         vb.id as booking_id, vb.borrower_id, vb.status as booking_status,
         vb.start_odometer, vb.end_odometer, vb.start_photo_path, vb.end_photo_path
    into v_visit
    from public.customer_visits cv
    left join lateral (
      select b.* from public.vehicle_bookings b
      where b.customer_visit_id = cv.id
      order by b.created_at desc limit 1
    ) vb on true
   where cv.id=p_visit_id
     and cv.employee_id=auth.uid()
   for update of cv;

  if not found then
    raise exception 'Jadwal tidak ditemukan atau bukan milik akun Anda.';
  end if;

  if v_visit.booking_id is not null then
    if v_visit.borrower_id<>auth.uid() then
      raise exception 'Hanya peminjam yang dapat menghapus booking ini.';
    end if;
    if v_visit.booking_status<>'BOOKING'
       or v_visit.start_odometer is not null
       or v_visit.end_odometer is not null
       or v_visit.start_photo_path is not null
       or v_visit.end_photo_path is not null then
      raise exception 'Booking tidak dapat dihapus setelah kendaraan mulai digunakan atau selesai.';
    end if;

    delete from public.vehicle_bookings
     where id=v_visit.booking_id
       and borrower_id=auth.uid()
       and status='BOOKING'
       and start_odometer is null and end_odometer is null
       and start_photo_path is null and end_photo_path is null;
    if not found then
      raise exception 'Booking sudah berubah status dan tidak dapat dihapus.';
    end if;
  elsif v_visit.vehicle_type='COMPANY' then
    raise exception 'Data booking kendaraan tidak ditemukan. Hubungi Admin.';
  end if;

  delete from public.customer_visits
   where id=p_visit_id and employee_id=auth.uid();
  if not found then
    raise exception 'Jadwal tidak dapat dihapus oleh akun ini.';
  end if;

  return jsonb_build_object('visit_id',p_visit_id,'deleted',true);
end;
$$;

revoke all on function public.update_sales_activity(uuid,jsonb) from public, anon;
revoke all on function public.delete_sales_activity(uuid) from public, anon;
grant execute on function public.update_sales_activity(uuid,jsonb) to authenticated;
grant execute on function public.delete_sales_activity(uuid) to authenticated;

-- Prevent direct table updates from bypassing the booking lifecycle.
-- BOOKING rows may only change scheduling fields. Odometer RPCs may advance
-- BOOKING -> DIPAKAI -> SELESAI by adding the corresponding photo evidence.
create or replace function private.guard_vehicle_booking_lifecycle()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status = 'BOOKING' and new.status = 'BOOKING' then
    if (to_jsonb(new) - array['vehicle_id','start_at','end_at','purpose','notes'])
       is distinct from
       (to_jsonb(old) - array['vehicle_id','start_at','end_at','purpose','notes']) then
      raise exception 'Saat booking masih menunggu, hanya jadwal, kendaraan, dan catatan yang dapat diubah.';
    end if;
    return new;
  end if;

  if old.status = 'BOOKING' and new.status = 'DIPAKAI' then
    if old.start_photo_path is not null
       or new.start_photo_path is null
       or new.end_photo_path is distinct from old.end_photo_path
       or (to_jsonb(new) - array['status','start_photo_path'])
          is distinct from
          (to_jsonb(old) - array['status','start_photo_path']) then
      raise exception 'Status Dipakai hanya dapat diaktifkan melalui unggahan foto KM awal.';
    end if;
    return new;
  end if;

  if old.status = 'DIPAKAI' and new.status = 'SELESAI' then
    if old.end_photo_path is not null
       or new.end_photo_path is null
       or new.start_photo_path is distinct from old.start_photo_path
       or (to_jsonb(new) - array['status','end_photo_path'])
          is distinct from
          (to_jsonb(old) - array['status','end_photo_path']) then
      raise exception 'Status Selesai hanya dapat diaktifkan melalui unggahan foto KM akhir.';
    end if;
    return new;
  end if;

  raise exception 'Perubahan status booking tidak valid. Urutan status: Booking → Dipakai → Selesai.';
end;
$$;

drop trigger if exists vehicle_booking_lifecycle_guard on public.vehicle_bookings;
create trigger vehicle_booking_lifecycle_guard
before update on public.vehicle_bookings
for each row execute function private.guard_vehicle_booking_lifecycle();
