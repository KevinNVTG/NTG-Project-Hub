-- Additive migration: existing documents, amounts, and saved preparer names remain unchanged.
begin;
alter table public.estimates add column if not exists prepared_by_name text;
alter table public.commercial_proposals add column if not exists prepared_by_name text;
commit;
