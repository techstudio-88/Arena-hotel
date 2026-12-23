-- Website booking hardening (applied to ypqzwkbiwnhefqqtqgog via the Supabase connector):
-- 1) create_website_booking picks the CHEAPEST available room of the type, so the
--    advertised from_rate (min rate) matches the room actually sold.
-- 2) A checked-in guest past their checkout date keeps the room off the website
--    until staff checks them out (stale occupancy guard) — search and booking both.
-- 3) Light anti-spam guard: at most 3 website bookings per phone number per day.

create or replace function public.arena_search_availability(p_check_in date,p_check_out date,p_guests integer)
returns table(room_type text,capacity integer,amenities text,photo_url text,from_rate numeric,available_count integer)
language plpgsql stable security definer set search_path='' as $$
declare v_today date:=(now() at time zone 'Asia/Kolkata')::date;
begin
 if p_check_in is null or p_check_out is null or p_check_out<=p_check_in or p_check_in<v_today or p_guests is null or p_guests not between 1 and 10 then
  raise exception 'Choose future dates with check-out after check-in and 1 to 10 guests';
 end if;
 return query
 select r.room_type,min(r.capacity),min(r.amenities),min(r.photo_url),min(r.nightly_rate)::numeric,count(*)::integer
 from public.arena_rooms r
 where r.housekeeping<>'out_of_order' and r.capacity>=p_guests
   and not exists (
    select 1 from public.arena_bookings b
    where b.room_id=r.id and b.status in ('confirmed','checked_in')
      and daterange(b.check_in,b.check_out,'[)') && daterange(p_check_in,p_check_out,'[)')
   )
   and not exists (
    select 1 from public.arena_bookings s
    where s.room_id=r.id and s.status='checked_in' and s.check_out<=v_today
   )
 group by r.room_type order by min(r.nightly_rate);
end $$;
revoke all on function public.arena_search_availability(date,date,integer) from public,anon,authenticated;
grant execute on function public.arena_search_availability(date,date,integer) to anon,authenticated;

create or replace function public.arena_create_website_booking(p_room_type text,p_check_in date,p_check_out date,p_guests integer,p_name text,p_phone text,p_email text,p_promo text,p_requests text)
returns table(reference text,booking_id uuid,nightly_rate numeric,nights integer,discount numeric,total numeric)
language plpgsql security definer set search_path='' as $$
declare v_today date:=(now() at time zone 'Asia/Kolkata')::date;
 r public.arena_rooms%rowtype; v_id uuid; v_rate numeric; v_nights integer; v_base numeric; v_disc numeric:=0;
 v_code text; p public.arena_promo_codes%rowtype; v_name text; v_phone text; v_email text; v_req text; v_ref text;
begin
 v_name:=trim(coalesce(p_name,'')); v_phone:=trim(coalesce(p_phone,'')); v_email:=trim(coalesce(p_email,'')); v_req:=trim(coalesce(p_requests,''));
 if length(v_name) not between 2 and 100 then raise exception 'Enter the guest name'; end if;
 if length(v_phone) not between 6 and 20 then raise exception 'Enter a valid phone number'; end if;
 if v_email<>'' and (position('@' in v_email)=0 or length(v_email)>200) then raise exception 'Enter a valid email address'; end if;
 if length(v_req)>500 then raise exception 'Special requests are too long'; end if;
 if p_check_in is null or p_check_out is null or p_check_out<=p_check_in or p_check_in<v_today or p_guests is null or p_guests not between 1 and 10 then
  raise exception 'Choose future dates with check-out after check-in and 1 to 10 guests';
 end if;
 if (select count(*) from public.arena_bookings where guest_phone=v_phone and source='Website' and created_at>=now()-interval '1 day')>=3 then
  raise exception 'Daily online booking limit reached for this phone number. Please call the hotel to book.';
 end if;
 select * into r from public.arena_rooms r2
 where r2.room_type=trim(coalesce(p_room_type,'')) and r2.housekeeping<>'out_of_order' and r2.capacity>=p_guests
   and not exists (select 1 from public.arena_bookings b where b.room_id=r2.id and b.status in ('confirmed','checked_in')
     and daterange(b.check_in,b.check_out,'[)') && daterange(p_check_in,p_check_out,'[)'))
   and not exists (select 1 from public.arena_bookings s where s.room_id=r2.id and s.status='checked_in' and s.check_out<=v_today)
 order by r2.nightly_rate, r2.id limit 1 for update;
 if not found then raise exception 'No rooms of that type are available for these dates'; end if;
 v_rate:=r.nightly_rate; v_nights:=p_check_out-p_check_in; v_base:=v_nights*v_rate;
 v_code:=upper(trim(coalesce(p_promo,'')));
 if v_code<>'' then
  select * into p from public.arena_promo_codes where code=v_code for update;
  if not found or not p.active or p.valid_from>v_today or (p.valid_to is not null and p.valid_to<v_today) or (p.max_uses is not null and p.used_count>=p.max_uses) then
   raise exception 'This promo code is not valid for your stay';
  end if;
  v_disc:=case when p.kind='percent' then round(v_base*p.value/100,2) else least(p.value,v_base) end;
  update public.arena_promo_codes set used_count=used_count+1 where code=v_code;
 end if;
 insert into public.arena_bookings(guest_name,guest_phone,guest_email,room_id,check_in,check_out,guests,source,nightly_rate,requests,created_by)
 values(v_name,v_phone,nullif(v_email,''),r.id,p_check_in,p_check_out,p_guests,'Website',v_rate,v_req,null) returning id into v_id;
 if v_disc>0 then
  insert into public.arena_adjustments(booking_id,kind,description,amount,created_by) values(v_id,'discount','Promo '||v_code,v_disc,null);
 end if;
 insert into public.arena_audit(action,entity_id,detail,actor) values('website_booking_created',v_id::text,jsonb_build_object('room_type',r.room_type,'promo',nullif(v_code,'')),null);
 select b.reference into v_ref from public.arena_bookings b where b.id=v_id;
 return query select v_ref,v_id,v_rate,v_nights,v_disc,v_base-v_disc;
end $$;
revoke all on function public.arena_create_website_booking(text,date,date,integer,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.arena_create_website_booking(text,date,date,integer,text,text,text,text,text) to anon,authenticated;
