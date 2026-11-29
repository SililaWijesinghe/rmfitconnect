-- Seat counts for the booking screen, and booking rules that protect the
-- calendar.
--
-- 1. `bookings_select` row level security only exposes a client's own rows, so
--    the client could never see another client's booking and every slot looked
--    empty. `slot_availability` is SECURITY DEFINER and returns counts only —
--    no names, no ids — plus a `mine` flag for the caller.
-- 2. `book_slot` accepted any date, including dates in the past. Guard it, and
--    return a readable error when the same slot is booked twice.

create or replace function public.slot_availability(_from date, _to date)
returns table (
  slot_date date,
  slot_start time,
  taken integer,
  cap integer,
  mine boolean
)
language sql
stable
security definer
set search_path = public
as $$
  with days as (
    select generate_series(_from, _to, interval '1 day')::date as day
  ),
  times as (
    select unnest(array[
      time '06:30', time '07:30', time '08:30', time '09:30',
      time '15:30', time '16:30', time '17:30', time '18:30',
      time '19:30', time '20:30', time '21:30'
    ]) as starts_at
  )
  select
    d.day,
    t.starts_at,
    (select count(*)::int from public.bookings b
      where b.slot_date = d.day and b.slot_start = t.starts_at) as taken,
    (case when t.starts_at < time '12:00' then 2 else 4 end) as cap,
    (select exists(select 1 from public.bookings b
      where b.slot_date = d.day and b.slot_start = t.starts_at
        and b.user_id = auth.uid())) as mine
  from days d
  cross join times t
  order by d.day, t.starts_at;
$$;

revoke all on function public.slot_availability(date, date) from public, anon;
grant execute on function public.slot_availability(date, date) to authenticated;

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

  if _date < current_date then
    raise exception 'That date has already passed';
  end if;
  if _date > current_date + 60 then
    raise exception 'Bookings open 60 days ahead';
  end if;

  if _start >= time '06:30' and _start <= time '09:30' then
    _period := 'morning'; _cap := 2;
  elsif _start >= time '15:30' and _start <= time '21:30' then
    _period := 'evening'; _cap := 4;
  else
    raise exception 'Invalid time slot';
  end if;

  if extract(minute from _start) <> 30 then raise exception 'Slots must start at :30'; end if;

  if exists (
    select 1 from public.bookings
    where user_id = _uid and slot_date = _date and slot_start = _start
  ) then
    raise exception 'You already have that slot';
  end if;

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

revoke all on function public.book_slot(date, time) from public, anon;
grant execute on function public.book_slot(date, time) to authenticated;
