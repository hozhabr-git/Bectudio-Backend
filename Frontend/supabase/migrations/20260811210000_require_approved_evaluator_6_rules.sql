-- Evaluator 6 must remain unavailable until an authoritative Section 6 rule
-- and rubric package has been approved. This also safely disables the
-- unapproved bootstrap rule if an earlier branch migration was already run.

alter table public.campaign_execution_asset_rule_versions
  add column if not exists vector_store_id text;

update public.campaign_execution_asset_rule_versions
set is_current = false
where version = 'evaluator-6-v1'
  and is_current = true;

do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'campaign_execution_rule_current_requires_approved_manifest'
      and conrelid = 'public.campaign_execution_asset_rule_versions'::regclass
  ) then
    alter table public.campaign_execution_asset_rule_versions
      add constraint campaign_execution_rule_current_requires_approved_manifest
      check (
        not is_current
        or (
          coalesce(source_manifest->>'authority', '') = 'APPROVED'
          and coalesce(source_manifest->>'evaluator', '') = 'EVALUATOR_6'
          and nullif(btrim(vector_store_id), '') is not null
          and coalesce(jsonb_typeof(source_manifest->'sections'), '') = 'array'
          and coalesce(
            source_manifest->'sections' @> '["03","04","05","05_5","06"]'::jsonb,
            false
          )
          and case
            when jsonb_typeof(source_manifest->'documents') = 'array'
              then jsonb_array_length(source_manifest->'documents') > 0
            else false
          end
        )
      );
  end if;
end;
$$;

comment on table public.campaign_execution_asset_rule_versions is
  'Versioned Evaluator 6 authority. No rule may be current without an explicitly APPROVED Section 6 source manifest.';
