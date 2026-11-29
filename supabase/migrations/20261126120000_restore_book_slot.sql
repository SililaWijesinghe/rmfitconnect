-- Restore the atomic slot-booking function.
--
-- The app books through a SECURITY DEFINER function so the capacity count can
-- see every client's bookings and the insert is not blocked by row level
-- security, without needing the service-role key at runtime. The earlier
-- hardening migration dropped public.book_slot when the server function took
-- over the work; this brings it back with the same rules.

create or replace function public.book_slot(_date date, _start time)
returns public.bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  _uid uuid := auth.uid();
  _status public.account_status;
  _period public.slot_period;
  _cap int;
  _count int;
  _row public.bookings;
begin
  if _uid is null then raise exception 'Not authenticated'; end if;

  select status into _status from public.profiles where id = _uid;
  if _status is distinct from 'active' then raise exception 'Account not active'; end if;

  if _start >= time '06:30' and _start <= time '09:30' then
    _period := 'morning'; _cap := 2;
  elsif _start >= time '15:30' and _start <= time '21:30' then
    _period := 'evening'; _cap := 4;
  else
    raise exception 'Invalid time slot';
  end if;

  if extract(minute from _start) <> 30 then raise exception 'Slots must start at :30'; end if;

  select count(*) into _count
  from public.bookings
  where slot_date = _date and slot_start = _start;
  if _count >= _cap then raise exception 'Slot full'; end if;

  insert into public.bookings(user_id, slot_date, slot_start, period)
  values (_uid, _date, _start, _period)
  returning * into _row;

  return _row;
end;
$$;

revoke all on function public.book_slot(date, time) from public;
grant execute on function public.book_slot(date, time) to authenticated;
