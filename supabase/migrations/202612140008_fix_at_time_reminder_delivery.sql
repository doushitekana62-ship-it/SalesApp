create or replace function private.process_team_reminders()
returns void language plpgsql security definer set search_path=''
as $$
declare r record; v_notify_at timestamptz; v_due boolean;
begin
 for r in select tr.id,tr.title,tr.memo,tr.event_at,tr.notify_rule,rp.participant_id
 from public.team_reminders tr join public.team_reminder_participants rp on rp.reminder_id=tr.id
 where tr.status='SCHEDULED' and (tr.event_at>now() or (tr.notify_rule='AT_TIME' and tr.event_at>=now()-interval '2 minutes'))
 loop
  v_notify_at:=case r.notify_rule when 'AT_TIME' then r.event_at when '15_MIN' then r.event_at-interval '15 minutes'
   when '30_MIN' then r.event_at-interval '30 minutes' when '1_HOUR' then r.event_at-interval '1 hour'
   when '1_DAY' then r.event_at-interval '1 day'
   when 'MORNING' then ((timezone('Asia/Jakarta',r.event_at)::date + time '08:00') at time zone 'Asia/Jakarta')
   else r.event_at end;
  v_due:=v_notify_at<=now() and (r.event_at>now() or (r.notify_rule='AT_TIME' and r.event_at>=now()-interval '2 minutes'));
  if v_due then
   with claimed as (insert into public.team_reminder_deliveries(reminder_id,participant_id) values(r.id,r.participant_id) on conflict do nothing returning reminder_id,participant_id)
   insert into public.notifications(recipient_id,title,message,notification_type,team_reminder_id)
   select claimed.participant_id,'Reminder: '||r.title,coalesce(nullif(r.memo,''),'Pengingat tim dijadwalkan.')||' · '||to_char(r.event_at at time zone 'Asia/Jakarta','DD Mon YYYY HH24:MI')||' WIB','REMINDER',claimed.reminder_id from claimed;
  end if;
 end loop;
 update public.team_reminders set status='COMPLETED',updated_at=now() where status='SCHEDULED' and event_at<=now();
end;
$$;