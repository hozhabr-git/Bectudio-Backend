-- Uploaded plugins keep every skill and reference. The earlier 1 MB cap
-- rejected those packages after the file-count check was removed.

alter table public.plugin_maker_projects
  drop constraint if exists plugin_maker_projects_files_check;

alter table public.plugin_maker_projects
  add constraint plugin_maker_projects_files_check
  check (
    jsonb_typeof(files) = 'array'
    and octet_length(files::text) <= 16000000
  );
