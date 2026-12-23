create function public.arena_update_room_details(p_room bigint,p_type text,p_rate numeric,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare r public.arena_rooms%rowtype; begin
 if public.arena_role() is distinct from 'manager' then raise exception 'Manager access required'; end if;
 if length(trim(coalesce(p_type,''))) not between 1 and 100 or p_rate is null or p_rate<0 or p_rate>9999999999 or p_rate<>round(p_rate,2) or length(trim(coalesce(p_reason,''))) not between 5 and 200 then raise exception 'Valid room type, rate and reason required'; end if;
 select * into r from public.arena_rooms where id=p_room for update; if not found then raise exception 'Room not found'; end if;
 update public.arena_rooms set room_type=trim(p_type),nightly_rate=p_rate where id=r.id;
 insert into public.arena_audit(action,entity_id,detail) values('room_details_updated',r.id::text,jsonb_build_object('reason',trim(p_reason),'old_type',r.room_type,'new_type',trim(p_type),'old_rate',r.nightly_rate,'new_rate',p_rate));
end $$;
revoke all on function public.arena_update_room_details(bigint,text,numeric,text) from public,anon,authenticated;
grant execute on function public.arena_update_room_details(bigint,text,numeric,text) to authenticated;

create function public.arena_cancel_preparing_order(p_order uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare bid uuid; b public.arena_bookings%rowtype; o public.arena_service_orders%rowtype; begin
 if public.arena_role() is distinct from 'manager' then raise exception 'Manager access required'; end if;
 if length(trim(coalesce(p_reason,''))) not between 5 and 200 then raise exception 'Reason must be 5 to 200 characters'; end if;
 select booking_id into bid from public.arena_service_orders where id=p_order; if not found then raise exception 'Order not found'; end if;
 select * into b from public.arena_bookings where id=bid for update;
 select * into o from public.arena_service_orders where id=p_order for update;
 if b.status<>'checked_in' or o.status<>'preparing' then raise exception 'Only preparing orders for checked-in stays can be cancelled'; end if;
 update public.arena_service_orders set status='cancelled',updated_at=now() where id=o.id;
 insert into public.arena_audit(action,entity_id,detail) values('service_order_cancelled_by_manager',o.id::text,jsonb_build_object('booking_id',b.id,'reason',trim(p_reason)));
end $$;
revoke all on function public.arena_cancel_preparing_order(uuid,text) from public,anon,authenticated;
grant execute on function public.arena_cancel_preparing_order(uuid,text) to authenticated;

create or replace function public.arena_set_housekeeping(p_room bigint,p_status text) returns void language plpgsql security definer set search_path='' as $$
declare r public.arena_rooms%rowtype; role_name text:=public.arena_role(); begin
 if coalesce(role_name,'') not in ('manager','housekeeping') then raise exception 'Housekeeping access required'; end if;
 if p_status is null or p_status not in ('clean','dirty','cleaning','out_of_order') then raise exception 'Invalid status'; end if;
 select * into r from public.arena_rooms where id=p_room for update; if not found then raise exception 'Room not found'; end if;
 if role_name<>'manager' and (p_status='out_of_order' or r.housekeeping='out_of_order') then raise exception 'Manager access required'; end if;
 update public.arena_rooms set housekeeping=p_status where id=r.id;
 insert into public.arena_audit(action,entity_id,detail) values('housekeeping_'||p_status,p_room::text,jsonb_build_object('old_status',r.housekeeping,'new_status',p_status));
end $$;
