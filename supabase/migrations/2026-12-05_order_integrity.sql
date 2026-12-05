-- =====================================================================
-- 2026-12-05 — Цялост на данните за продажбите (Наредба Н-18, Приложение 29)
-- Безопасно за live базата: нищо не се трие, пуска се само този файл.
--  * платените/активни поръчки и резервации с платено капаро не могат да се трият;
--  * сумите, начинът на плащане и редовете на поръчката не могат да се променят;
--  * всяка промяна по поръчка/резервация се записва в sales_audit_log.
-- =====================================================================

create table if not exists sales_audit_log (
  id          bigint generated always as identity primary key,
  table_name  text not null,
  record_id   uuid not null,
  action      text not null,            -- INSERT / UPDATE / DELETE
  old_data    jsonb,
  new_data    jsonb,
  changed_at  timestamptz not null default now()
);
create index if not exists sales_audit_log_record_idx on sales_audit_log (record_id, changed_at);
alter table sales_audit_log enable row level security;  -- без политики: само service role

-- Журналът се допълва, не се редактира
create or replace function sales_audit_log_readonly() returns trigger
language plpgsql as $$
begin
  raise exception 'sales_audit_log е само за добавяне';
end $$;
drop trigger if exists sales_audit_log_readonly on sales_audit_log;
create trigger sales_audit_log_readonly before update or delete on sales_audit_log
  for each row execute function sales_audit_log_readonly();

-- Запис на всяка промяна (само реално променените полета, без updated_at)
create or replace function sales_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare o jsonb; n jsonb; k text;
begin
  if tg_op = 'INSERT' then
    insert into sales_audit_log (table_name, record_id, action, new_data) values (tg_table_name, new.id, tg_op, to_jsonb(new));
    return new;
  elsif tg_op = 'DELETE' then
    insert into sales_audit_log (table_name, record_id, action, old_data) values (tg_table_name, old.id, tg_op, to_jsonb(old));
    return old;
  end if;
  o := to_jsonb(old) - 'updated_at';
  n := to_jsonb(new) - 'updated_at';
  for k in select jsonb_object_keys(o) loop
    if o->k is not distinct from n->k then o := o - k; n := n - k; end if;
  end loop;
  if o <> '{}'::jsonb then
    insert into sales_audit_log (table_name, record_id, action, old_data, new_data) values (tg_table_name, new.id, tg_op, o, n);
  end if;
  return new;
end $$;

drop trigger if exists orders_audit on orders;
create trigger orders_audit after insert or update or delete on orders for each row execute function sales_audit();
drop trigger if exists order_items_audit on order_items;
create trigger order_items_audit after insert or update or delete on order_items for each row execute function sales_audit();
drop trigger if exists bookings_audit on bookings;
create trigger bookings_audit after insert or update or delete on bookings for each row execute function sales_audit();

-- Поръчка: забрана за изтриване (освен изоставени неплатени) и за промяна на сумите
create or replace function orders_protect() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.status = 'expired' and old.paid_at is null and not old.stock_deducted then return old; end if;
    raise exception 'Поръчка № % не може да се изтрие (данни за продажба)', old.number;
  end if;
  if new.number is distinct from old.number
     or new.created_at is distinct from old.created_at
     or new.payment_method is distinct from old.payment_method
     or new.subtotal is distinct from old.subtotal
     or new.shipping_price is distinct from old.shipping_price
     or new.total is distinct from old.total
     or (old.paid_at is not null and new.paid_at is distinct from old.paid_at) then
    raise exception 'Сумите, номерът и начинът на плащане на поръчка № % не могат да се променят', old.number;
  end if;
  return new;
end $$;
drop trigger if exists orders_protect on orders;
create trigger orders_protect before update or delete on orders for each row execute function orders_protect();

-- Редовете на поръчката не се променят; трият се само заедно с изоставена поръчка
create or replace function order_items_protect() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    if new.order_id is distinct from old.order_id or new.name is distinct from old.name
       or new.price is distinct from old.price or new.quantity is distinct from old.quantity then
      raise exception 'Редовете на поръчка не могат да се променят';
    end if;
    return new;
  end if;
  if exists (select 1 from orders o where o.id = old.order_id
              and not (o.status = 'expired' and o.paid_at is null and not o.stock_deducted)) then
    raise exception 'Редовете на поръчка не могат да се изтрият';
  end if;
  return old;
end $$;
drop trigger if exists order_items_protect on order_items;
create trigger order_items_protect before update or delete on order_items for each row execute function order_items_protect();

-- Резервация с платено капаро: не се трие, сумата на капарото не се променя
create or replace function bookings_protect() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.deposit_paid or old.stripe_payment_intent_id is not null then
      raise exception 'Резервация № % с платено капаро не може да се изтрие', old.number;
    end if;
    return old;
  end if;
  if old.deposit_paid and (new.deposit_amount is distinct from old.deposit_amount
                           or new.number is distinct from old.number
                           or new.created_at is distinct from old.created_at) then
    raise exception 'Капарото и номерът на резервация № % не могат да се променят', old.number;
  end if;
  return new;
end $$;
drop trigger if exists bookings_protect on bookings;
create trigger bookings_protect before update or delete on bookings for each row execute function bookings_protect();
