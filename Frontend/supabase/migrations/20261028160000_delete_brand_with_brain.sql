-- Brand deletion has to clear rows that do not cascade from brands.
-- Campaign document versions, campaign brain inputs, and knowledge files
-- reference files and modules with NO ACTION / RESTRICT, so a plain
-- delete from brands fails while those rows still exist. Creative
-- workflow tables also restrict one another, so they are removed in
-- an order that drops the referencing row before the referenced row.
create or replace function public.delete_brand_with_brain(p_brand_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_pilots uuid[] := '{}'::uuid[];
  v_items_trigger_disabled boolean := false;
begin
  if p_brand_id is null then
    raise exception using
      errcode = '22023',
      message = 'Brand reference is missing.';
  end if;

  perform 1
    from public.brands
   where id = p_brand_id
   for update;

  if not found then
    raise exception using
      errcode = 'P0002',
      message = 'Brand could not be found.';
  end if;

  select coalesce(array_agg(id), '{}'::uuid[])
    into v_pilots
    from public.campaign_pilots
   where brand_id = p_brand_id;

  update public.audit_logs
     set brand_id = null
   where brand_id = p_brand_id;

  delete from public.access_keys
   where target_brand_id = p_brand_id;

  delete from public.intake_snapshots
   where brand_id = p_brand_id;

  -- Brand brain: chunks and files also block module and file deletion.
  delete from public.knowledge_chunks
   where brand_id = p_brand_id;

  delete from public.knowledge_files
   where brand_id = p_brand_id;

  delete from public.campaign_pilot_brain_build_inputs
   where brain_build_id in (
           select build.id
             from public.campaign_pilot_brain_builds as build
            where build.campaign_pilot_id = any(v_pilots)
         )
      or file_id in (
           select files.id
             from public.files
            where files.brand_id = p_brand_id
         )
      or document_version_id in (
           select version.id
             from public.campaign_pilot_document_versions as version
             join public.campaign_pilot_documents as document
               on document.id = version.document_id
            where document.campaign_pilot_id = any(v_pilots)
         );

  delete from public.campaign_knowledge_sources
   where knowledge_set_id in (
           select knowledge_set.id
             from public.campaign_knowledge_sets as knowledge_set
            where knowledge_set.campaign_pilot_id = any(v_pilots)
               or knowledge_set.brand_id = p_brand_id
         )
      or document_version_id in (
           select version.id
             from public.campaign_pilot_document_versions as version
             join public.campaign_pilot_documents as document
               on document.id = version.document_id
            where document.campaign_pilot_id = any(v_pilots)
         )
      or creative_brief_id in (
           select brief.id
             from public.campaign_creative_briefs as brief
            where brief.campaign_pilot_id = any(v_pilots)
         );

  delete from public.campaign_pilot_document_versions
   where document_id in (
           select document.id
             from public.campaign_pilot_documents as document
            where document.campaign_pilot_id = any(v_pilots)
         )
      or file_id in (
           select files.id
             from public.files
            where files.brand_id = p_brand_id
         );

  delete from public.campaign_presentation_slide_visuals
   where presentation_id in (
           select presentation.id
             from public.campaign_presentations as presentation
            where presentation.campaign_pilot_id = any(v_pilots)
         );

  -- Candidates may point at snapshots and change sets. Those links are
  -- nullable, and clearing them lets the snapshot rows be deleted first.
  update public.campaign_creative_foundation_candidates
     set base_foundation_snapshot_id = null,
         base_foundation_snapshot_hash = null,
         change_set_id = null
   where campaign_pilot_id = any(v_pilots)
     and (
       base_foundation_snapshot_id is not null
       or change_set_id is not null
     );

  update public.campaign_creative_agent_runs
     set target_foundation_candidate_id = null,
         input_foundation_candidate_hash = null
   where campaign_pilot_id = any(v_pilots)
     and target_foundation_candidate_id is not null;

  delete from public.campaign_creative_foundation_publications
   where candidate_id in (
           select candidate.id
             from public.campaign_creative_foundation_candidates as candidate
            where candidate.campaign_pilot_id = any(v_pilots)
         );

  delete from public.campaign_creative_foundation_evaluation_summaries
   where candidate_id in (
           select candidate.id
             from public.campaign_creative_foundation_candidates as candidate
            where candidate.campaign_pilot_id = any(v_pilots)
         );

  if exists (
    select 1
      from pg_catalog.pg_trigger
     where tgname = 'campaign_creative_foundation_candidate_items_immutable'
       and tgrelid = 'public.campaign_creative_foundation_candidate_items'::regclass
       and not tgisinternal
  ) then
    alter table public.campaign_creative_foundation_candidate_items
      disable trigger campaign_creative_foundation_candidate_items_immutable;
    v_items_trigger_disabled := true;
  end if;

  delete from public.campaign_creative_foundation_candidate_items
   where candidate_id in (
           select candidate.id
             from public.campaign_creative_foundation_candidates as candidate
            where candidate.campaign_pilot_id = any(v_pilots)
         );

  delete from public.campaign_creative_strategy_change_items
   where change_set_id in (
           select change_set.id
             from public.campaign_creative_strategy_change_sets as change_set
            where change_set.campaign_pilot_id = any(v_pilots)
         );

  delete from public.campaign_execution_assets
   where campaign_pilot_id = any(v_pilots);

  delete from public.campaign_execution_asset_runs
   where campaign_pilot_id = any(v_pilots);

  delete from public.campaign_key_visual_moodboard_items
   where campaign_pilot_id = any(v_pilots);

  delete from public.campaign_key_visual_moodboards
   where campaign_pilot_id = any(v_pilots);

  delete from public.campaign_key_visual_moodboard_runs
   where campaign_pilot_id = any(v_pilots);

  delete from public.campaign_key_visual_concepts
   where campaign_pilot_id = any(v_pilots);

  delete from public.campaign_key_visual_runs
   where campaign_pilot_id = any(v_pilots);

  delete from public.campaign_art_directions
   where campaign_pilot_id = any(v_pilots);

  delete from public.campaign_art_direction_runs
   where campaign_pilot_id = any(v_pilots);

  delete from public.campaign_creative_foundation_snapshot_items
   where foundation_snapshot_id in (
           select snapshot.id
             from public.campaign_creative_foundation_snapshots as snapshot
            where snapshot.campaign_pilot_id = any(v_pilots)
         );

  delete from public.campaign_creative_agent_runs
   where campaign_pilot_id = any(v_pilots);

  delete from public.campaign_creative_direction_readiness
   where brain_build_id in (
           select build.id
             from public.campaign_pilot_brain_builds as build
            where build.campaign_pilot_id = any(v_pilots)
         )
      or creative_brief_id in (
           select brief.id
             from public.campaign_creative_briefs as brief
            where brief.campaign_pilot_id = any(v_pilots)
         );

  delete from public.campaign_creative_strategy_change_sets
   where campaign_pilot_id = any(v_pilots);

  delete from public.campaign_creative_foundation_snapshots
   where campaign_pilot_id = any(v_pilots);

  delete from public.campaign_creative_foundation_candidates
   where campaign_pilot_id = any(v_pilots);

  if v_items_trigger_disabled then
    alter table public.campaign_creative_foundation_candidate_items
      enable trigger campaign_creative_foundation_candidate_items_immutable;
    v_items_trigger_disabled := false;
  end if;

  delete from public.campaign_approved_knowledge_artifacts
   where campaign_pilot_id = any(v_pilots);

  update public.campaign_creative_briefs
     set pdf_file_id = null
   where campaign_pilot_id = any(v_pilots)
     and pdf_file_id is not null;

  delete from public.campaign_pilots
   where brand_id = p_brand_id;

  delete from public.brands
   where id = p_brand_id;

  if not found then
    raise exception using
      errcode = 'P0002',
      message = 'Brand could not be deleted.';
  end if;
exception
  when others then
    if v_items_trigger_disabled then
      alter table public.campaign_creative_foundation_candidate_items
        enable trigger campaign_creative_foundation_candidate_items_immutable;
    end if;
    raise;
end;
$$;

alter function public.delete_brand_with_brain(uuid)
  owner to postgres;

revoke all on function public.delete_brand_with_brain(uuid)
  from public, anon, authenticated, authenticator, service_role;
grant execute on function public.delete_brand_with_brain(uuid)
  to service_role;

comment on function public.delete_brand_with_brain(uuid) is
  'Permanently deletes one brand, its knowledge brain, and campaign records that do not cascade.';

notify pgrst, 'reload schema';
