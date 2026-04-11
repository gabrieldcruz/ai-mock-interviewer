-- Store the user's preferred display name for account UI
alter table profiles add column if not exists display_name text;
