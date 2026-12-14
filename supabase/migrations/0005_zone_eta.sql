-- Delivery zone estimated time (manager editable, 5-180 minutes).
-- Safe to re-run.
alter table public.delivery_zones
  add column if not exists eta_minutes int not null default 30;

update public.delivery_zones set eta_minutes = 30 where id = 'z1';
update public.delivery_zones set eta_minutes = 35 where id = 'z2';
update public.delivery_zones set eta_minutes = 45 where id = 'z3';
update public.delivery_zones set eta_minutes = 30
  where eta_minutes is null or eta_minutes < 5 or eta_minutes > 180;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'delivery_zones_eta_minutes_range'
      and conrelid = 'public.delivery_zones'::regclass
  ) then
    alter table public.delivery_zones
      add constraint delivery_zones_eta_minutes_range
      check (eta_minutes >= 5 and eta_minutes <= 180);
  end if;
end $$;
