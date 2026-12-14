create or replace function private.notify_new_team_reminder_participant()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_title text; v_event timestamptz;
begin
 select title,event_at into v_title,v_event from public.team_reminders where id=new.reminder_id;
 insert into public.notifications(recipient_id,title,message,notification_type,team_reminder_id)
 values(new.participant_id,'New team reminder: '||coalesce(v_title,'Reminder'),
  'Kamu ditambahkan sebagai peserta pengingat tim. Jadwal: '||to_char(v_event at time zone 'Asia/Jakarta','DD Mon YYYY HH24:MI')||' WIB.',
  'REMINDER',new.reminder_id);
 return new;
end;
$$;
drop trigger if exists team_reminder_participants_notify_insert on public.team_reminder_participants;
create trigger team_reminder_participants_notify_insert after insert on public.team_reminder_participants for each row execute function private.notify_new_team_reminder_participant();