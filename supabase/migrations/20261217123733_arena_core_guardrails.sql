-- Apply the same guardrails to the core functions: India local date, manager-only
-- out-of-order changes, and no implicit rounding of payment values.
do $$ declare definition text; begin
 select pg_get_functiondef('public.arena_create_booking(text,text,bigint,date,date,integer,text)'::regprocedure) into definition;
 definition := replace(definition,'current_date', '(now() at time zone ''Asia/Kolkata'')::date'); execute definition;
 select pg_get_functiondef('public.arena_booking_action(uuid,text)'::regprocedure) into definition;
 definition := replace(definition,'current_date', '(now() at time zone ''Asia/Kolkata'')::date'); execute definition;
 select pg_get_functiondef('public.arena_set_housekeeping(bigint,text)'::regprocedure) into definition;
 definition := replace(definition, 'if p_status=''out_of_order'' and public.arena_role()<>''manager'' then', 'if public.arena_role()<>''manager'' and (p_status=''out_of_order'' or exists(select 1 from public.arena_rooms where id=p_room and housekeeping=''out_of_order'')) then'); execute definition;
 select pg_get_functiondef('public.arena_record_payment(uuid,numeric,text)'::regprocedure) into definition;
 definition := replace(definition, 'if p_amount is null or p_amount<=0 or', 'if p_amount is null or p_amount<>round(p_amount,2) or p_amount<=0 or'); execute definition;
end $$;
