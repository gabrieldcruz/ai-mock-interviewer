-- Add onboarding column to store target industries/companies/roles
alter table profiles add column if not exists onboarding jsonb;
