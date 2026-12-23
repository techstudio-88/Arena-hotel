create table public.arena_cash_close_amendments (
 id bigint generated always as identity primary key,
 day date not null references public.arena_cash_closes(day),
 opening_cash numeric(12,2) not null check(opening_cash>=0),
 counted_cash numeric(12,2) not null check(counted_cash>=0),
 reason text not null check(length(trim(reason)) between 5 and 300),
 created_at timestamptz not null default now(),
 created_by uuid not null default auth.uid() references auth.users(id)
);
alter table public.arena_cash_close_amendments enable row level security;
revoke all on public.arena_cash_close_amendments from anon,authenticated;
grant select on public.arena_cash_close_amendments to authenticated;
create policy cash_amendments_staff on public.arena_cash_close_amendments for select to authenticated using (public.arena_role() in ('manager','reception','accountant'));
create function public.arena_amend_cash_close(p_day date,p_opening numeric,p_counted numeric,p_reason text) returns void language plpgsql security definer set search_path='' as $$
begin
 if public.arena_role() is distinct from 'manager' then raise exception 'Manager access required'; end if;
 if p_day is null or p_day>(now() at time zone 'Asia/Kolkata')::date or p_opening is null or p_counted is null or p_opening<0 or p_counted<0 or p_opening>9999999999 or p_counted>9999999999 or p_opening<>round(p_opening,2) or p_counted<>round(p_counted,2) or length(trim(coalesce(p_reason,''))) not between 5 and 300 then raise exception 'Valid amounts, date and reason are required'; end if;
 perform pg_advisory_xact_lock(772022);
 perform 1 from public.arena_cash_closes where day=p_day for update;
 if not found then raise exception 'Cash close not found'; end if;
 insert into public.arena_cash_close_amendments(day,opening_cash,counted_cash,reason) values(p_day,p_opening,p_counted,trim(p_reason));
 insert into public.arena_audit(action,entity_id,detail) values('cash_close_amended',p_day::text,jsonb_build_object('opening',p_opening,'counted',p_counted,'reason',trim(p_reason)));
end $$;
revoke all on function public.arena_amend_cash_close(date,numeric,numeric,text) from public,anon,authenticated;
grant execute on function public.arena_amend_cash_close(date,numeric,numeric,text) to authenticated;
