create table public.arena_alerts (
 id bigint generated always as identity primary key,
 title text not null, message text not null, target_page text not null,
 audiences text[] not null, actor uuid, created_at timestamptz not null default now()
);
create table public.arena_alert_reads (
 alert_id bigint not null references public.arena_alerts(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 read_at timestamptz not null default now(), primary key(alert_id,user_id)
);
alter table public.arena_alerts enable row level security;
alter table public.arena_alert_reads enable row level security;
revoke all on public.arena_alerts,public.arena_alert_reads from public,anon,authenticated;

create function public.arena_list_alerts() returns table(id bigint,title text,message text,target_page text,created_at timestamptz,is_read boolean) language plpgsql stable security definer set search_path='' as $$
declare r text:=public.arena_role(); begin
 if r is null then raise exception 'Active staff access required'; end if;
 return query select a.id,a.title,a.message,a.target_page,a.created_at,(ar.alert_id is not null) from public.arena_alerts a left join public.arena_alert_reads ar on ar.alert_id=a.id and ar.user_id=auth.uid() where r=any(a.audiences) and a.actor is distinct from auth.uid() order by a.id desc limit 50;
end $$;
create function public.arena_read_alert(p_id bigint) returns void language plpgsql security definer set search_path='' as $$
declare r text:=public.arena_role(); begin
 if r is null then raise exception 'Active staff access required'; end if;
 if not exists(select 1 from public.arena_alerts a where a.id=p_id and r=any(a.audiences) and a.actor is distinct from auth.uid()) then raise exception 'Alert unavailable'; end if;
 insert into public.arena_alert_reads(alert_id,user_id) values(p_id,auth.uid()) on conflict do nothing;
end $$;
revoke all on function public.arena_list_alerts(),public.arena_read_alert(bigint) from public,anon,authenticated;
grant execute on function public.arena_list_alerts(),public.arena_read_alert(bigint) to authenticated;

create function public.arena_alert_booking() returns trigger language plpgsql security definer set search_path='' as $$
begin insert into public.arena_alerts(title,message,target_page,audiences,actor) values('New reservation','A reservation was added. Open reservations for details.','Reservations',array['manager','reception'],auth.uid()); return new; end $$;
create trigger arena_alert_booking_trigger after insert on public.arena_bookings for each row execute function public.arena_alert_booking();

create function public.arena_alert_room() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.housekeeping is not distinct from new.housekeeping then return new; end if;
 if new.housekeeping='dirty' then insert into public.arena_alerts(title,message,target_page,audiences,actor) values('Cleaning needed','A room needs cleaning. Open housekeeping for details.','Housekeeping',array['manager','housekeeping'],auth.uid());
 elsif new.housekeeping='clean' then insert into public.arena_alerts(title,message,target_page,audiences,actor) values('Room marked clean','A room was marked clean. Open rooms for details.','Rooms',array['manager','reception'],auth.uid());
 elsif new.housekeeping='out_of_order' then insert into public.arena_alerts(title,message,target_page,audiences,actor) values('Room out of order','A room was marked out of order. Check reservations and room status.','Rooms',array['manager','reception'],auth.uid()); end if;
 return new;
end $$;
create trigger arena_alert_room_trigger after update of housekeeping on public.arena_rooms for each row execute function public.arena_alert_room();

create function public.arena_alert_issue() returns trigger language plpgsql security definer set search_path='' as $$
begin insert into public.arena_alerts(title,message,target_page,audiences,actor) values('Maintenance reported','A maintenance issue was reported. Open operations for details.','Operations',array['manager','reception'],auth.uid()); return new; end $$;
create trigger arena_alert_issue_trigger after insert on public.arena_maintenance for each row execute function public.arena_alert_issue();

create function public.arena_alert_service() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then insert into public.arena_alerts(title,message,target_page,audiences,actor) values('New room service order','An order needs attention. Open room service for details.','Room service',array['manager','kitchen'],auth.uid());
 elsif new.status is distinct from old.status and new.status in ('delivered','cancelled') then insert into public.arena_alerts(title,message,target_page,audiences,actor) values('Room service updated','An order was delivered or cancelled. Open room service for details.','Room service',array['manager','reception','kitchen'],auth.uid()); end if;
 return new;
end $$;
create trigger arena_alert_service_trigger after insert or update of status on public.arena_service_orders for each row execute function public.arena_alert_service();
revoke all on function public.arena_alert_booking(),public.arena_alert_room(),public.arena_alert_issue(),public.arena_alert_service() from public,anon,authenticated;

create or replace function public.arena_export_operational_data() returns jsonb language plpgsql security definer set search_path='' as $$ declare result jsonb; begin if public.arena_role() is distinct from 'manager' then raise exception 'Manager access required'; end if; select jsonb_build_object('format','arena-operational-export-v1','exported_at',now(),'note','Contains sensitive hotel data. Not a full database backup; Auth accounts, secrets and storage are excluded.','tables',jsonb_build_object('staff_roles',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_staff x),'[]'::jsonb),'rooms',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_rooms x),'[]'::jsonb),'bookings',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_bookings x),'[]'::jsonb),'guest_checks',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_guest_checks x),'[]'::jsonb),'payments',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_payments x),'[]'::jsonb),'adjustments',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_adjustments x),'[]'::jsonb),'refunds',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_refunds x),'[]'::jsonb),'cash_closes',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_cash_closes x),'[]'::jsonb),'cash_close_amendments',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_cash_close_amendments x),'[]'::jsonb),'tasks',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_tasks x),'[]'::jsonb),'maintenance',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_maintenance x),'[]'::jsonb),'service_menu',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_service_menu x),'[]'::jsonb),'service_orders',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_service_orders x),'[]'::jsonb),'alerts',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_alerts x),'[]'::jsonb),'alert_reads',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_alert_reads x),'[]'::jsonb),'audit',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_audit x),'[]'::jsonb))) into result; insert into public.arena_audit(action,entity_id) values('operational_export_created','workspace'); return result; end $$;
