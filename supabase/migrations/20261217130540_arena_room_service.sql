create table public.arena_service_menu (
 id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name)) between 2 and 100), price numeric(12,2) not null check(price>0), available boolean not null default true, created_at timestamptz not null default now()
);
create table public.arena_service_orders (
 id uuid primary key default gen_random_uuid(), booking_id uuid not null references public.arena_bookings(id), room_number text not null, item_name text not null, unit_price numeric(12,2) not null, quantity integer not null check(quantity between 1 and 20), note text not null default '', status text not null default 'new' check(status in ('new','preparing','delivered','cancelled')), adjustment_id uuid unique references public.arena_adjustments(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), created_by uuid not null default auth.uid() references auth.users(id), check((status='delivered')=(adjustment_id is not null))
);
alter table public.arena_service_menu enable row level security;
alter table public.arena_service_orders enable row level security;
revoke all on public.arena_service_menu,public.arena_service_orders from anon,authenticated;
grant select on public.arena_service_menu,public.arena_service_orders to authenticated;
create policy service_menu_staff on public.arena_service_menu for select to authenticated using(public.arena_role() in ('manager','reception','kitchen'));
create policy service_orders_staff on public.arena_service_orders for select to authenticated using(public.arena_role() in ('manager','reception','kitchen'));

create function public.arena_save_menu(p_id uuid,p_name text,p_price numeric,p_available boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; begin
 if public.arena_role() is distinct from 'manager' then raise exception 'Manager access required'; end if;
 if length(trim(coalesce(p_name,''))) not between 2 and 100 or p_price is null or p_price<=0 or p_price>10000000 or p_price<>round(p_price,2) or p_available is null then raise exception 'Valid menu name, price and availability required'; end if;
 if p_id is null then insert into public.arena_service_menu(name,price,available) values(trim(p_name),p_price,p_available) returning id into v_id;
 else update public.arena_service_menu set name=trim(p_name),price=p_price,available=p_available where id=p_id returning id into v_id; if not found then raise exception 'Menu item not found'; end if; end if;
 insert into public.arena_audit(action,entity_id,detail) values('service_menu_saved',v_id::text,jsonb_build_object('name',trim(p_name),'price',p_price,'available',p_available)); return v_id;
end $$;

create function public.arena_create_service_order(p_booking uuid,p_item uuid,p_quantity integer,p_note text) returns uuid language plpgsql security definer set search_path='' as $$
declare b public.arena_bookings%rowtype; m public.arena_service_menu%rowtype; n text; v_id uuid; begin
 if coalesce(public.arena_role(),'') not in ('manager','reception') then raise exception 'Reception access required'; end if;
 if p_quantity is null or p_quantity not between 1 and 20 or length(coalesce(p_note,''))>200 then raise exception 'Invalid quantity or note'; end if;
 select * into b from public.arena_bookings where id=p_booking for update;
 if not found or b.status<>'checked_in' then raise exception 'Checked-in stay required'; end if;
 select * into m from public.arena_service_menu where id=p_item for share;
 if not found or not m.available then raise exception 'Menu item is unavailable'; end if;
 select number into n from public.arena_rooms where id=b.room_id;
 insert into public.arena_service_orders(booking_id,room_number,item_name,unit_price,quantity,note) values(b.id,n,m.name,m.price,p_quantity,trim(coalesce(p_note,''))) returning id into v_id;
 insert into public.arena_audit(action,entity_id,detail) values('service_order_created',v_id::text,jsonb_build_object('booking_id',b.id,'item',m.name,'quantity',p_quantity,'price',m.price)); return v_id;
end $$;

create function public.arena_update_service_order(p_order uuid,p_status text) returns void language plpgsql security definer set search_path='' as $$
declare role_name text:=public.arena_role(); bid uuid; b public.arena_bookings%rowtype; o public.arena_service_orders%rowtype; aid uuid; begin
 if coalesce(role_name,'') not in ('manager','reception','kitchen') then raise exception 'Service access required'; end if;
 select booking_id into bid from public.arena_service_orders where id=p_order;
 if not found then raise exception 'Order not found'; end if;
 select * into b from public.arena_bookings where id=bid for update;
 select * into o from public.arena_service_orders where id=p_order for update;
 if b.status<>'checked_in' then raise exception 'Checked-in stay required'; end if;
 if p_status='preparing' and o.status='new' and role_name in ('manager','kitchen') then null;
 elsif p_status='cancelled' and o.status='new' and role_name in ('manager','reception') then null;
 elsif p_status='delivered' and o.status='preparing' and role_name in ('manager','kitchen') then
  insert into public.arena_adjustments(booking_id,kind,description,amount) values(b.id,'charge',left('Room service: '||o.item_name||' × '||o.quantity,200),o.unit_price*o.quantity) returning id into aid;
 else raise exception 'Invalid order transition or permission'; end if;
 update public.arena_service_orders set status=p_status,adjustment_id=aid,updated_at=now() where id=o.id;
 insert into public.arena_audit(action,entity_id,detail) values('service_order_'||p_status,o.id::text,jsonb_build_object('booking_id',b.id,'adjustment_id',aid));
end $$;

-- The booking row is locked by order creation and status updates, so checkout
-- cannot race a new or outstanding order and leave an unbilled delivery.
create function public.arena_prevent_checkout_with_orders() returns trigger language plpgsql security definer set search_path='' as $$
begin if old.status='checked_in' and new.status<>'checked_in' and exists(select 1 from public.arena_service_orders where booking_id=old.id and status in ('new','preparing')) then raise exception 'Complete or cancel outstanding room service orders before checkout'; end if; return new; end $$;
create trigger arena_order_checkout_guard before update of status on public.arena_bookings for each row execute function public.arena_prevent_checkout_with_orders();
revoke all on function public.arena_save_menu(uuid,text,numeric,boolean), public.arena_create_service_order(uuid,uuid,integer,text), public.arena_update_service_order(uuid,text), public.arena_prevent_checkout_with_orders() from public,anon,authenticated;
grant execute on function public.arena_save_menu(uuid,text,numeric,boolean), public.arena_create_service_order(uuid,uuid,integer,text), public.arena_update_service_order(uuid,text) to authenticated;

create or replace function public.arena_export_operational_data() returns jsonb language plpgsql security definer set search_path='' as $$ declare result jsonb; begin if public.arena_role() is distinct from 'manager' then raise exception 'Manager access required'; end if; select jsonb_build_object('format','arena-operational-export-v1','exported_at',now(),'note','Contains sensitive hotel data. Not a full database backup; Auth accounts, secrets and storage are excluded.','tables',jsonb_build_object('staff_roles',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_staff x),'[]'::jsonb),'rooms',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_rooms x),'[]'::jsonb),'bookings',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_bookings x),'[]'::jsonb),'guest_checks',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_guest_checks x),'[]'::jsonb),'payments',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_payments x),'[]'::jsonb),'adjustments',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_adjustments x),'[]'::jsonb),'refunds',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_refunds x),'[]'::jsonb),'cash_closes',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_cash_closes x),'[]'::jsonb),'tasks',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_tasks x),'[]'::jsonb),'maintenance',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_maintenance x),'[]'::jsonb),'service_menu',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_service_menu x),'[]'::jsonb),'service_orders',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_service_orders x),'[]'::jsonb),'audit',coalesce((select jsonb_agg(to_jsonb(x)) from public.arena_audit x),'[]'::jsonb))) into result; insert into public.arena_audit(action,entity_id) values('operational_export_created','workspace'); return result; end $$;
