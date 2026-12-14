-- Permit authenticated users to read only the fields required to display Lead PIC names.
-- Existing profiles RLS policies continue to restrict which rows are visible.
grant select (id, full_name) on table public.profiles to authenticated;
