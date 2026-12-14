create or replace function private.notify_team_reminder_changes()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_title text; v_message text;
begin
 if new.status is distinct from old.status then
  v_title:=case new.status when 'CANCELLED' then 'Reminder cancelled: '||new.title when 'COMPLETED' then 'Reminder completed: '||new.title else 'Reminder status updated: '||new.title end;
  v_message:='Status pengingat berubah menjadi '||new.status||'.';
 elsif new.title is distinct from old.title or new.memo is distinct from old.memo or new.event_at is distinct from old.event_at or new.notify_rule is distinct from old.notify_rule then
  v_title:='Reminder updated: '||new.title;
  v_message:='Jadwal atau detail pengingat tim telah diperbarui.';
 else return new;
 end if;
 insert into public.notifications(recipient_id,title,message,notification_type,team_reminder_id)
 select rp.participant_id,v_title,v_message,'REMINDER_UPDATE',new.id from public.team_reminder_participants rp where rp.reminder_id=new.id;
 return new;
end;
$$;
drop trigger if exists team_reminders_notify_changes on public.team_reminders;
create trigger team_reminders_notify_changes after update on public.team_reminders for each row execute function private.notify_team_reminder_changes();