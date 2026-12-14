create extension if not exists pg_cron;
create table if not exists public.team_reminder_deliveries (
 reminder_id uuid not null references public.team_reminders(id) on delete cascade,
 participant_id uuid not null references public.profiles(id) on delete cascade,
 sent_at timestamptz not null default now(),
 primary key(reminder_id,participant_id)
);
alter table public.team_reminder_deliveries enable row level security;
drop policy if exists team_reminder_deliveries_read_own on public.team_reminder_deliveries;
create policy team_reminder_deliveries_read_own on public.team_reminder_deliveries
for select to authenticated using(participant_id=(select auth.uid()));
grant select on public.team_reminder_deliveries to authenticated;
create or replace function private.expire_past_team_reminder()
returns trigger language plpgsql set search_path=''
as $$ begin if new.event_at<=now() and new.status='SCHEDULED' then new.status:='EXPIRED'; end if; return new; end; $$;
drop trigger if exists team_reminders_expire_past on public.team_reminders;
create trigger team_reminders_expire_past before insert on public.team_reminders for each row execute function private.expire_past_team_reminder();
create or replace function private.process_team_reminders()
returns void language plpgsql security definer set search_path=''
as $$
declare r record; v_notify_at timestamptz;
begin
 for r in select tr.id,tr.title,tr.memo,tr.event_at,tr.notify_rule,rp.participant_id
 from public.team_reminders tr join public.team_reminder_participants rp on rp.reminder_id=tr.id
 where tr.status='SCHEDULED' and tr.event_at>now()
 loop
  v_notify_at:=case r.notify_rule
   when 'AT_TIME' then r.event_at when '15_MIN' then r.event_at-interval '15 minutes'
   when '30_MIN' then r.event_at-interval '30 minutes' when '1_HOUR' then r.event_at-interval '1 hour'
   when '1_DAY' then r.event_at-interval '1 day'
   when 'MORNING' then ((timezone('Asia/Jakarta',r.event_at)::date + time '08:00') at time zone 'Asia/Jakarta')
   else r.event_at end;
  if v_notify_at<=now() then
   with claimed as (insert into public.team_reminder_deliveries(reminder_id,participant_id)
    values(r.id,r.participant_id) on conflict do nothing returning reminder_id,participant_id)
   insert into public.notifications(recipient_id,title,message,notification_type,team_reminder_id)
   select claimed.participant_id,'Reminder: '||r.title,
    coalesce(nullif(r.memo,''),'Pengingat tim dijadwalkan.')||' · '||
    to_char(r.event_at at time zone 'Asia/Jakarta','DD Mon YYYY HH24:MI')||' WIB',
    'REMINDER',claimed.reminder_id from claimed;
  end if;
 end loop;
 update public.team_reminders set status='COMPLETED',updated_at=now()
 where status='SCHEDULED' and event_at<=now();
end;
$$;
revoke all on function private.process_team_reminders() from public,anon,authenticated;
select cron.unschedule(jobid) from cron.job where jobname='process-team-reminders';
select cron.schedule('process-team-reminders','* * * * *','select private.process_team_reminders();');