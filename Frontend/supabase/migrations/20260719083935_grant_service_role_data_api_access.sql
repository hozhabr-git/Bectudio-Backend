-- New Supabase projects no longer expose SQL-created objects through the Data
-- API automatically. The application accesses business data only from trusted
-- server code, so grant the privileged server role explicitly while keeping
-- anon and authenticated denied by the existing RLS hardening migration.
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant all privileges on all routines in schema public to service_role;

-- Keep future migration-created objects available to the server role too.
alter default privileges in schema public
  grant all privileges on tables to service_role;
alter default privileges in schema public
  grant all privileges on sequences to service_role;
alter default privileges in schema public
  grant all privileges on routines to service_role;

notify pgrst, 'reload schema';
