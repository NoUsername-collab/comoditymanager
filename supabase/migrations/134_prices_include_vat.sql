-- 134: Prices are what the guest pays, VAT included.
--
-- A property could say its prices were before VAT; the invoice then added VAT
-- on top, so a guest shown 600 RON was invoiced 666 and the stay's "total to
-- pay" never matched its invoice. Prices shown to guests include VAT, always.
-- Invoices issued before keep the amounts they were issued with.
--
-- The code no longer reads this column; it is kept (true, and checked so) only
-- so code deployed before this migration keeps working, and is dropped by a
-- later migration.

update public.pension_settings
set invoice_prices_include_vat = true
where invoice_prices_include_vat is distinct from true;

alter table public.pension_settings
  drop constraint if exists pension_settings_prices_include_vat_check;

alter table public.pension_settings
  add constraint pension_settings_prices_include_vat_check
    check (invoice_prices_include_vat);

comment on column public.pension_settings.invoice_prices_include_vat is
  'Neutilizat: prețurile includ mereu TVA (migrarea 134). Se șterge într-o migrare ulterioară.';
