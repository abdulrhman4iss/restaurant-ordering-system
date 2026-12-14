-- Per-item percentage discount (manager sets 0-100 per dish).
-- price stays the original price; the app/server compute the discounted
-- unit price. Safe to re-run.
alter table public.menu_items
  add column if not exists discount_percent numeric(5,2) not null default 0;

update public.menu_items set discount_percent = 0 where discount_percent is null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'menu_items_discount_percent_range'
      and conrelid = 'public.menu_items'::regclass
  ) then
    alter table public.menu_items
      add constraint menu_items_discount_percent_range
      check (discount_percent >= 0 and discount_percent <= 100);
  end if;
end $$;
