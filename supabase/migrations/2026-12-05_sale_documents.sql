-- =====================================================================
-- 2026-12-05 — Документ за регистриране на продажбата (чл. 52о Н-18)
-- Безопасно за live базата: пуска се само този файл (след order_integrity).
--  * 10-разряден номер, възходящ със стъпка 1, без пропуски (брояч под заключване);
--  * един документ на поръчка / на платено капаро; не се променя и не се трие.
-- =====================================================================

create table if not exists sale_documents (
  number           bigint primary key,
  kind             text not null check (kind in ('order', 'booking')),
  order_id         uuid unique references orders(id) on delete restrict,
  booking_id       uuid unique references bookings(id) on delete restrict,
  payment          text not null check (payment in ('card', 'cod')),
  transaction_ref  text not null default '',
  total            numeric(10,2) not null,
  issued_at        timestamptz not null default now(),
  check ((order_id is null) <> (booking_id is null))
);
create index if not exists sale_documents_issued_idx on sale_documents (issued_at);
alter table sale_documents enable row level security;  -- без политики: само service role

create or replace function sale_documents_readonly() returns trigger
language plpgsql as $$
begin
  raise exception 'Документ за продажба № % не може да се променя или трие', old.number;
end $$;
drop trigger if exists sale_documents_readonly on sale_documents;
create trigger sale_documents_readonly before update or delete on sale_documents
  for each row execute function sale_documents_readonly();

-- Издава (или връща вече издадения) документ. Идемпотентна.
create or replace function issue_sale_document(
  p_kind text, p_id uuid, p_payment text, p_transaction_ref text, p_total numeric
) returns sale_documents
language plpgsql security definer set search_path = public as $$
declare d sale_documents%rowtype;
begin
  -- сериализира издаването → номерата вървят 1, 2, 3… без пропуски
  lock table sale_documents in share row exclusive mode;

  if p_kind = 'order' then
    select * into d from sale_documents where order_id = p_id;
  else
    select * into d from sale_documents where booking_id = p_id;
  end if;
  if found then return d; end if;

  insert into sale_documents (number, kind, order_id, booking_id, payment, transaction_ref, total)
  values ((select coalesce(max(number), 0) + 1 from sale_documents), p_kind,
          case when p_kind = 'order' then p_id end, case when p_kind = 'booking' then p_id end,
          p_payment, coalesce(p_transaction_ref, ''), p_total)
  returning * into d;
  return d;
end $$;

revoke all on function issue_sale_document(text, uuid, text, text, numeric) from public, anon, authenticated;
grant execute on function issue_sale_document(text, uuid, text, text, numeric) to service_role;

-- Нови настройки: уникален номер на е-магазина от НАП (след уведомлението по чл. 52р)
insert into settings (key, label, value) values
  ('nap_eshop_number', 'Уникален номер на е-магазина (НАП)', '""')
on conflict (key) do nothing;

-- Търговецът не е регистриран по ДДС → данъчна група „А“, без ДДС
insert into settings (key, label, value) values
  ('company_name',   'Наименование на търговеца', '"ЕВРО ССБ ЕООД"'),
  ('company_eik',    'ЕИК',                       '"207604304"'),
  ('company_vat',    'ДДС номер (ако има)',       '""'),
  ('vat_registered', 'Регистриран по ДДС',        'false')
on conflict (key) do update set value = excluded.value;
