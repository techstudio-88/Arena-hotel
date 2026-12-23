-- Arena guest website portal, hotel settings, promo codes, guest profiles and guest requests.
-- Adds: public availability search + website booking + booking lookup, settings, promos,
-- guest profiles (VIP/notes), cancellation/refund request workflow, room capacity/amenities/photo.

-- ========== 1. Schema additions ==========
alter table public.arena_bookings add column if not exists reference text;
alter table public.arena_bookings add column if not exists guest_email text;
alter table public.arena_bookings add column if not exists requests text not null default '';
alter table public.arena_bookings alter column created_by drop not null; -- website bookings have no staff creator
create unique index if not exists arena_bookings_reference_idx on public.arena_bookings(reference);
update public.arena_bookings set reference='AH-'||upper(substr(replace(id::text,'-',''),1,8)) where reference is null;

alter table public.arena_audit alter column actor drop not null; -- public RPCs audit without a staff user
alter table public.arena_adjustments alter column created_by drop not null; -- promo discounts from public booking

alter table public.arena_rooms add column if not exists capacity integer not null default 2;
alter table public.arena_rooms add column if not exists amenities text not null default '';
alter table public.arena_rooms add column if not exists photo_url text;

create or replace function public.arena_booking_reference() returns trigger language plpgsql as $$
begin
 if new.reference is null or length(trim(new.reference))=0 then
  new.reference:='AH-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
 end if;
 return new;
end $$;
drop trigger if exists arena_booking_reference_trigger on public.arena_bookings;
create trigger arena_booking_reference_trigger before insert on public.arena_bookings for each row execute function public.arena_booking_reference();

-- ========== 2. Hotel settings ==========
create table if not exists public.arena_settings (
 key text primary key,
 value text not null default '',
 updated_at timestamptz not null default now(),
 updated_by uuid references auth.users(id)
);
alter table public.arena_settings enable row level security;
revoke all on public.arena_settings from public,anon,authenticated;
grant select on public.arena_settings to authenticated;
drop policy if exists settings_staff on public.arena_settings;
create policy settings_staff on public.arena_settings for select to authenticated using (public.arena_role() is not null);

create or replace function public.arena_save_setting(p_key text,p_value text) returns void language plpgsql security definer set search_path='' as $$
begin
 if public.arena_role() is distinct from 'manager' then raise exception 'Manager access required'; end if;
 if p_key not in ('hotel_name','tagline','address','phone','email','checkin_time','checkout_time','cancellation_policy','refund_policy','currency','tax_note','photo_url') then raise exception 'Unknown setting'; end if;
 if p_value is null or length(p_value)>1000 then raise exception 'Setting value is too long'; end if;
 insert into public.arena_settings(key,value,updated_by) values(p_key,p_value,auth.uid())
 on conflict(key) do update set value=excluded.value,updated_at=now(),updated_by=excluded.updated_by;
 insert into public.arena_audit(action,entity_id,detail) values('setting_saved',p_key,jsonb_build_object('value',p_value));
end $$;
revoke all on function public.arena_save_setting(text,text) from public,anon,authenticated;
grant execute on function public.arena_save_setting(text,text) to authenticated;

create or replace function public.arena_public_settings() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 select coalesce(jsonb_object_agg(key,value),'{}'::jsonb) into result from public.arena_settings
 where key in ('hotel_name','tagline','address','phone','email','checkin_time','checkout_time','cancellation_policy','refund_policy','currency','tax_note','photo_url');
 return result;
end $$;
revoke all on function public.arena_public_settings() from public,anon,authenticated;
grant execute on function public.arena_public_settings() to anon,authenticated;

-- ========== 3. Promo codes ==========
create table if not exists public.arena_promo_codes (
 code text primary key,
 kind text not null check (kind in ('percent','flat')),
 value numeric(12,2) not null check (value>0),
 valid_from date not null default current_date,
 valid_to date,
 max_uses integer check (max_uses is null or max_uses>0),
 used_count integer not null default 0,
 active boolean not null default true,
 created_at timestamptz not null default now(),
 created_by uuid references auth.users(id),
 constraint arena_promo_percent_max check (kind='flat' or value<=100)
);
alter table public.arena_promo_codes enable row level security;
revoke all on public.arena_promo_codes from public,anon,authenticated;
grant select on public.arena_promo_codes to authenticated;
drop policy if exists promos_staff on public.arena_promo_codes;
create policy promos_staff on public.arena_promo_codes for select to authenticated using (public.arena_role() is not null);

create or replace function public.arena_save_promo(p_code text,p_kind text,p_value numeric,p_valid_from date,p_valid_to date,p_max_uses integer) returns void language plpgsql security definer set search_path='' as $$
declare v_code text;
begin
 if public.arena_role() is distinct from 'manager' then raise exception 'Manager access required'; end if;
 v_code:=upper(trim(coalesce(p_code,'')));
 if length(v_code) not between 3 and 20 or p_kind not in ('percent','flat') or p_value is null or p_value<=0 or p_value<>round(p_value,2) then raise exception 'Valid code, type and value required'; end if;
 if p_kind='percent' and p_value>100 then raise exception 'Percent discount cannot exceed 100'; end if;
 if (p_valid_from is not null and p_valid_to is not null and p_valid_to<p_valid_from) or (p_max_uses is not null and p_max_uses<1) then raise exception 'Invalid validity or usage limit'; end if;
 insert into public.arena_promo_codes(code,kind,value,valid_from,valid_to,max_uses,created_by)
 values(v_code,p_kind,p_value,coalesce(p_valid_from,current_date),p_valid_to,p_max_uses,auth.uid())
 on conflict(code) do update set kind=excluded.kind,value=excluded.value,valid_from=excluded.valid_from,valid_to=excluded.valid_to,max_uses=excluded.max_uses,active=true;
 insert into public.arena_audit(action,entity_id,detail) values('promo_saved',v_code,jsonb_build_object('kind',p_kind,'value',p_value));
end $$;
create or replace function public.arena_delete_promo(p_code text) returns void language plpgsql security definer set search_path='' as $$
begin
 if public.arena_role() is distinct from 'manager' then raise exception 'Manager access required'; end if;
 delete from public.arena_promo_codes where code=upper(trim(p_code)) and used_count=0;
 if not found then
  update public.arena_promo_codes set active=false where code=upper(trim(p_code));
  if not found then raise exception 'Promo code not found'; end if;
 end if;
 insert into public.arena_audit(action,entity_id) values('promo_removed',upper(trim(p_code)));
end $$;
revoke all on function public.arena_save_promo(text,text,numeric,date,date,integer),public.arena_delete_promo(text) from public,anon,authenticated;
grant execute on function public.arena_save_promo(text,text,numeric,date,date,integer),public.arena_delete_promo(text) to authenticated;

-- ========== 4. Guest profiles (VIP + notes) ==========
create table if not exists public.arena_guest_profiles (
 phone text primary key,
 vip boolean not null default false,
 notes text not null default '',
 updated_at timestamptz not null default now(),
 updated_by uuid references auth.users(id)
);
alter table public.arena_guest_profiles enable row level security;
revoke all on public.arena_guest_profiles from public,anon,authenticated;
grant select on public.arena_guest_profiles to authenticated;
drop policy if exists guest_profiles_staff on public.arena_guest_profiles;
create policy guest_profiles_staff on public.arena_guest_profiles for select to authenticated using (public.arena_role() in ('manager','reception','accountant'));

create or replace function public.arena_save_guest_profile(p_phone text,p_vip boolean,p_notes text) returns void language plpgsql security definer set search_path='' as $$
declare v_phone text;
begin
 if coalesce(public.arena_role(),'') not in ('manager','reception') then raise exception 'Reception access required'; end if;
 v_phone:=trim(coalesce(p_phone,''));
 if length(v_phone) not between 6 and 20 then raise exception 'Valid phone number required'; end if;
 if coalesce(p_notes,'') is null or length(p_notes)>500 then raise exception 'Notes are too long'; end if;
 insert into public.arena_guest_profiles(phone,vip,notes,updated_by) values(v_phone,coalesce(p_vip,false),trim(coalesce(p_notes,'')),auth.uid())
 on conflict(phone) do update set vip=excluded.vip,notes=excluded.notes,updated_at=now(),updated_by=excluded.updated_by;
 insert into public.arena_audit(action,entity_id,detail) values('guest_profile_saved',v_phone,jsonb_build_object('vip',coalesce(p_vip,false)));
end $$;
revoke all on function public.arena_save_guest_profile(text,boolean,text) from public,anon,authenticated;
grant execute on function public.arena_save_guest_profile(text,boolean,text) to authenticated;

-- ========== 5. Guest cancellation / refund requests ==========
create table if not exists public.arena_guest_requests (
 id uuid primary key default gen_random_uuid(),
 booking_id uuid not null references public.arena_bookings(id),
 kind text not null check (kind in ('cancellation','refund')),
 amount numeric(12,2) check (amount is null or amount>0),
 reason text not null check (length(trim(reason)) between 10 and 500),
 status text not null default 'pending' check (status in ('pending','approved','rejected')),
 staff_note text not null default '',
 created_at timestamptz not null default now(),
 decided_at timestamptz,
 decided_by uuid references auth.users(id)
);
create unique index if not exists arena_guest_requests_pending_idx on public.arena_guest_requests(booking_id,kind) where status='pending';
alter table public.arena_guest_requests enable row level security;
revoke all on public.arena_guest_requests from public,anon,authenticated;
grant select on public.arena_guest_requests to authenticated;
drop policy if exists guest_requests_staff on public.arena_guest_requests;
create policy guest_requests_staff on public.arena_guest_requests for select to authenticated using (public.arena_role() in ('manager','reception'));

create or replace function public.arena_submit_guest_request(p_reference text,p_phone text,p_kind text,p_reason text,p_amount numeric) returns uuid language plpgsql security definer set search_path='' as $$
declare b public.arena_bookings%rowtype; v_id uuid; v_reason text;
begin
 v_reason:=trim(coalesce(p_reason,''));
 select * into b from public.arena_bookings where reference=upper(trim(coalesce(p_reference,''))) and guest_phone=trim(coalesce(p_phone,''));
 if not found then raise exception 'Booking not found for that reference and phone number'; end if;
 if p_kind not in ('cancellation','refund') then raise exception 'Invalid request type'; end if;
 if length(v_reason) not between 10 and 500 then raise exception 'Please give a reason of at least 10 characters'; end if;
 if p_amount is not null and (p_amount<=0 or p_amount<>round(p_amount,2)) then raise exception 'Invalid refund amount'; end if;
 if p_kind='cancellation' and b.status not in ('confirmed','checked_in') then raise exception 'This booking can no longer be cancelled'; end if;
 if p_kind='refund' and b.status in ('checked_out','cancelled') then raise exception 'Refund requests are unavailable for this booking'; end if;
 insert into public.arena_guest_requests(booking_id,kind,amount,reason) values(b.id,p_kind,p_amount,v_reason) returning id into v_id;
 insert into public.arena_audit(action,entity_id,detail) values('guest_request_submitted',b.id::text,jsonb_build_object('kind',p_kind,'reference',b.reference));
 return v_id;
end $$;

create or replace function public.arena_decide_guest_request(p_id uuid,p_decision text,p_note text) returns void language plpgsql security definer set search_path='' as $$
declare r public.arena_guest_requests%rowtype; b public.arena_bookings%rowtype; t record; v_note text;
begin
 if coalesce(public.arena_role(),'') not in ('manager','reception') then raise exception 'Reception access required'; end if;
 if p_decision not in ('approved','rejected') then raise exception 'Invalid decision'; end if;
 v_note:=trim(coalesce(p_note,''));
 if p_decision='rejected' and length(v_note) not between 3 and 300 then raise exception 'A note of at least 3 characters is required when rejecting'; end if;
 select * into r from public.arena_guest_requests where id=p_id for update;
 if not found or r.status<>'pending' then raise exception 'Request not found or already decided'; end if;
 select * into b from public.arena_bookings where id=r.booking_id for update;
 if p_decision='approved' and r.kind='cancellation' then
  select * into t from public.arena_finance_totals(b.id);
  if t.net_paid<>0 then raise exception 'Refund all recorded payments before approving cancellation'; end if;
  if b.status='checked_in' then raise exception 'Check the guest out before approving cancellation'; end if;
  update public.arena_bookings set status='cancelled' where id=b.id;
 end if;
 update public.arena_guest_requests set status=p_decision,staff_note=v_note,decided_at=now(),decided_by=auth.uid() where id=p_id;
 insert into public.arena_audit(action,entity_id,detail) values('guest_request_'||p_decision,b.id::text,jsonb_build_object('kind',r.kind,'note',v_note));
end $$;
revoke all on function public.arena_submit_guest_request(text,text,text,text,numeric),public.arena_decide_guest_request(uuid,text,text) from public,anon,authenticated;
grant execute on function public.arena_submit_guest_request(text,text,text,text,numeric) to anon,authenticated;
grant execute on function public.arena_decide_guest_request(uuid,text,text) to authenticated;

-- ========== 6. Public availability search + website booking + lookup ==========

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
 select * into r from public.arena_rooms r2
 where r2.room_type=trim(coalesce(p_room_type,'')) and r2.housekeeping<>'out_of_order' and r2.capacity>=p_guests
   and not exists (select 1 from public.arena_bookings b where b.room_id=r2.id and b.status in ('confirmed','checked_in')
     and daterange(b.check_in,b.check_out,'[)') && daterange(p_check_in,p_check_out,'[)'))
 order by r2.id limit 1 for update;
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

create or replace function public.arena_lookup_booking(p_reference text,p_phone text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare b public.arena_bookings%rowtype; v_nights integer; v_base numeric; v_adj numeric; v_paid numeric; v_ref numeric;
begin
 select * into b from public.arena_bookings where reference=upper(trim(coalesce(p_reference,''))) and guest_phone=trim(coalesce(p_phone,''));
 if not found then return null; end if;
 v_nights:=(b.check_out-b.check_in)::integer;
 select coalesce(sum(case when kind='charge' then amount else -amount end),0) into v_adj from public.arena_adjustments where booking_id=b.id;
 select coalesce(sum(amount),0) into v_paid from public.arena_payments where booking_id=b.id;
 select coalesce(sum(amount),0) into v_ref from public.arena_refunds where booking_id=b.id;
 v_base:=v_nights*b.nightly_rate+v_adj;
 return jsonb_build_object(
  'reference',b.reference,'guest_name',b.guest_name,'status',b.status,
  'check_in',b.check_in,'check_out',b.check_out,'guests',b.guests,'requests',b.requests,
  'room_type',(select room_type from public.arena_rooms where id=b.room_id),
  'room_number',(select number from public.arena_rooms where id=b.room_id),
  'nightly_rate',b.nightly_rate,'nights',v_nights,'total',v_base,
  'net_paid',v_paid-v_ref,'balance',greatest(0,v_base-(v_paid-v_ref)),
  'guest_requests',(select coalesce(jsonb_agg(jsonb_build_object('kind',q.kind,'status',q.status,'amount',q.amount,'reason',q.reason,'staff_note',q.staff_note,'created_at',q.created_at,'decided_at',q.decided_at) order by q.created_at desc),'[]'::jsonb) from public.arena_guest_requests q where q.booking_id=b.id)
 );
end $$;
revoke all on function public.arena_lookup_booking(text,text) from public,anon,authenticated;
grant execute on function public.arena_lookup_booking(text,text) to anon,authenticated;

-- Bulk room creation for managers (simple, one transaction)
create or replace function public.arena_add_rooms_bulk(p_prefix text,p_start integer,p_count integer,p_type text,p_rate numeric,p_capacity integer,p_amenities text) returns integer
language plpgsql security definer set search_path='' as $$
declare i integer; v_n text; v_created integer:=0;
begin
 if public.arena_role() is distinct from 'manager' then raise exception 'Manager access required'; end if;
 if length(trim(coalesce(p_prefix,''))) not between 1 and 10 or p_start is null or p_start<1 or p_count is null or p_count not between 1 and 50
   or length(trim(coalesce(p_type,'')))=0 or p_rate is null or p_rate<0 or p_capacity is null or p_capacity not between 1 and 10 then
  raise exception 'Valid prefix, range, type, rate and capacity required';
 end if;
 for i in 0..p_count-1 loop
  v_n:=trim(p_prefix)||lpad((p_start+i)::text,3,'0');
  begin
   insert into public.arena_rooms(number,room_type,nightly_rate,capacity,amenities) values(v_n,trim(p_type),p_rate,p_capacity,trim(coalesce(p_amenities,'')));
   v_created:=v_created+1;
  exception when unique_violation then -- skip numbers that already exist
  end;
 end loop;
 insert into public.arena_audit(action,entity_id,detail) values('rooms_bulk_created',v_n,jsonb_build_object('prefix',trim(p_prefix),'start',p_start,'requested',p_count,'created',v_created,'type',trim(p_type)));
 return v_created;
end $$;
revoke all on function public.arena_add_rooms_bulk(text,integer,integer,text,numeric,integer,text) from public,anon,authenticated;
grant execute on function public.arena_add_rooms_bulk(text,integer,integer,text,numeric,integer,text) to authenticated;

-- Single-room create/update now accept capacity, amenities and photo (same names, extra defaulted params)
drop function if exists public.arena_add_room(text,text,numeric);
create or replace function public.arena_add_room(p_number text,p_type text,p_rate numeric,p_capacity integer default 2,p_amenities text default '',p_photo text default null)
returns bigint language plpgsql security definer set search_path='' as $$
declare v_id bigint;
begin
 if public.arena_role() is distinct from 'manager' then raise exception 'Manager access required'; end if;
 if length(trim(coalesce(p_number,'')))=0 or length(trim(coalesce(p_type,'')))=0 or p_rate is null or p_rate<0
   or coalesce(p_capacity,0) not between 1 and 10 or coalesce(p_amenities,'') is null or length(p_amenities)>500 or coalesce(p_photo,'') is null or length(p_photo)>500 then
  raise exception 'Invalid room details';
 end if;
 insert into public.arena_rooms(number,room_type,nightly_rate,capacity,amenities,photo_url) values(trim(p_number),trim(p_type),p_rate,p_capacity,trim(p_amenities),nullif(trim(p_photo),'')) returning id into v_id;
 insert into public.arena_audit(action,entity_id) values('room_created',v_id::text);
 return v_id;
end $$;
revoke all on function public.arena_add_room(text,text,numeric,integer,text,text) from public,anon,authenticated;
grant execute on function public.arena_add_room(text,text,numeric,integer,text,text) to authenticated;

drop function if exists public.arena_update_room_details(bigint,text,numeric,text);
create or replace function public.arena_update_room_details(p_room bigint,p_type text,p_rate numeric,p_reason text,p_capacity integer default null,p_amenities text default null,p_photo text default null)
returns void language plpgsql security definer set search_path='' as $$
declare v_cap integer;
begin
 if public.arena_role() is distinct from 'manager' then raise exception 'Manager access required'; end if;
 if p_room is null or length(trim(coalesce(p_type,'')))=0 or p_rate is null or p_rate<0 or length(trim(coalesce(p_reason,''))) not between 5 and 200 then
  raise exception 'Valid details and a reason of at least five characters are required';
 end if;
 if p_capacity is not null and p_capacity not between 1 and 10 then raise exception 'Capacity must be 1 to 10'; end if;
 if coalesce(p_amenities,'') is not null and length(p_amenities)>500 then raise exception 'Amenities are too long'; end if;
 if coalesce(p_photo,'') is not null and length(p_photo)>500 then raise exception 'Photo link is too long'; end if;
 update public.arena_rooms set room_type=trim(p_type),nightly_rate=p_rate,
  capacity=coalesce(p_capacity,capacity),
  amenities=case when p_amenities is null then amenities else trim(p_amenities) end,
  photo_url=case when p_photo is null then photo_url else nullif(trim(p_photo),'') end
  where id=p_room;
 if not found then raise exception 'Room not found'; end if;
 select capacity into v_cap from public.arena_rooms where id=p_room;
 insert into public.arena_audit(action,entity_id,detail) values('room_details_updated',p_room::text,jsonb_build_object('reason',trim(p_reason),'type',trim(p_type),'rate',p_rate,'capacity',v_cap));
end $$;
revoke all on function public.arena_update_room_details(bigint,text,numeric,text,integer,text,text) from public,anon,authenticated;
grant execute on function public.arena_update_room_details(bigint,text,numeric,text,integer,text,text) to authenticated;

-- ========== 7. Export includes the new tables ==========
create or replace function public.arena_export_operational_data() returns jsonb language plpgsql security definer set search_path='' as $$ declare result jsonb; begin if public.arena_role() is distinct from 'manager' then raise exception 'Manager access required'; end if; select jsonb_build_object('format','arena-operational-export-v1','exported_at',now(),'note','Contains sensitive hotel data. Not a full database backup; Auth accounts, secrets and storage are excluded.','tables',jsonb_build_object('staff_roles',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_staff x),'[]'::jsonb),'rooms',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_rooms x),'[]'::jsonb),'bookings',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_bookings x),'[]'::jsonb),'guest_checks',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_guest_checks x),'[]'::jsonb),'guest_profiles',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_guest_profiles x),'[]'::jsonb),'guest_requests',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_guest_requests x),'[]'::jsonb),'payments',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_payments x),'[]'::jsonb),'adjustments',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_adjustments x),'[]'::jsonb),'refunds',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_refunds x),'[]'::jsonb),'cash_closes',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_cash_closes x),'[]'::jsonb),'cash_close_amendments',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_cash_close_amendments x),'[]'::jsonb),'settings',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_settings x),'[]'::jsonb),'promo_codes',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_promo_codes x),'[]'::jsonb),'tasks',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_tasks x),'[]'::jsonb),'maintenance',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_maintenance x),'[]'::jsonb),'service_menu',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_service_menu x),'[]'::jsonb),'service_orders',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_service_orders x),'[]'::jsonb),'alerts',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_alerts x),'[]'::jsonb),'alert_reads',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_alert_reads x),'[]'::jsonb),'audit',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_audit x),'[]'::jsonb))) into result; insert into public.arena_audit(action,entity_id) values('operational_export_created','workspace'); return result; end $$;
