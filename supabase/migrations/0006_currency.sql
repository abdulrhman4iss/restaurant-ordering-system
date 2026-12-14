-- Manager-selectable currency symbol/text (presets or custom), shown
-- across customer site, checkout, tracking, admin and cashier.
-- Safe to re-run.
alter table public.settings
  add column if not exists currency text not null default 'ر.س';

update public.settings set currency = 'ر.س'
  where currency is null or btrim(currency) = '' or char_length(btrim(currency)) > 12;
