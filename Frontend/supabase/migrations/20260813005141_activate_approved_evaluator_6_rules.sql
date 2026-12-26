-- Activate only the Product-Owner-approved Evaluator 6 authority package.
-- The external Vector Store ID is supplied at operation time so generated
-- provider identifiers never enter the migration source.

create or replace function public.activate_approved_evaluator_6_rules(
  p_vector_store_id text,
  p_rule_content text,
  p_source_manifest jsonb
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_content_hash text;
  v_source_manifest jsonb;
  v_rule public.campaign_execution_asset_rule_versions%rowtype;
begin
  if nullif(btrim(p_vector_store_id), '') is null
    or p_vector_store_id !~ '^vs_[A-Za-z0-9]+$'
    or nullif(btrim(p_rule_content), '') is null
    or coalesce(jsonb_typeof(p_source_manifest), '') <> 'object'
  then
    raise exception using errcode = '22023', message = 'Evaluator 6 activation input is invalid.';
  end if;

  v_content_hash := pg_catalog.encode(
    extensions.digest(pg_catalog.convert_to(p_rule_content, 'UTF8'), 'sha256'),
    'hex'
  );
  if v_content_hash <> '3d9307eaa6317e9b8eb1aba1523c1f3871555072ad251cd5904ab4af70ffad68'
  then
    raise exception using errcode = '23514', message = 'Evaluator 6 approved rule content hash is invalid.';
  end if;

  if p_source_manifest->>'authority' <> 'APPROVED'
    or p_source_manifest->>'evaluator' <> 'EVALUATOR_6'
    or p_source_manifest->>'ruleVersion' <> 'evaluator-6-v2'
    or p_source_manifest->>'rubricVersion' <> 'execution-asset-rubric-v1'
    or p_source_manifest->>'promptVersion' <> 'inline-evaluator-6-v2'
    or p_source_manifest->>'ruleContentHash' <> v_content_hash
    or p_source_manifest->'sections' <> '["03","04","05","05_5","06"]'::jsonb
    or p_source_manifest->>'createdBy' <> 'PRODUCT_OWNER_TASK_2026-08-13'
    or p_source_manifest->>'approvedBy' <> 'PRODUCT_OWNER_TASK_2026-08-13'
    or p_source_manifest->>'createdAt' <> '2026-08-13T00:43:42.000Z'
    or p_source_manifest->>'approvedAt' <> '2026-08-13T00:43:42.000Z'
    or p_source_manifest->'upstreamRuntime' <> $runtime$
      {
        "section05": {
          "version": "creative-foundation-v2",
          "contentHash": "625bc64773ac25db87b95e26e1f2de6062dbcdccf8c80765b95f0a3ddc313631"
        },
        "section05_5": {
          "version": "visual-development-v2",
          "contentHash": "dab06a0a986190b85de421deea76758bb91f4634a82693194c194728261a473f"
        }
      }
    $runtime$::jsonb
    or p_source_manifest->'documents' <> $documents$
      [
        {"section":"03","kind":"DO_DONT","path":"docs/rules/03_campaign_strategy_do_dont_fa.md","version":"git:93677739b76a072a2f83263b4b5d627e479c4e2b","hash":"d870d49d1377bcd7fdfe11a6c865b78c7f633bf5a4d38a5e39ec6113b7590c94"},
        {"section":"03","kind":"RUBRIC","path":"docs/rules/03_campaign_strategy_evaluator_rubric_fa.md","version":"git:93677739b76a072a2f83263b4b5d627e479c4e2b","hash":"02ec6b967d0debdaaae4d152c9323dc167a0a8fbdec15720d09761018d5d935c"},
        {"section":"04","kind":"DO_DONT","path":"docs/rules/04_media_strategy_do_dont_fa.md","version":"git:93677739b76a072a2f83263b4b5d627e479c4e2b","hash":"0a669b3b29f700fbd0fd1aad44d787625dffed7b505a4225ed5ec8283fc43087"},
        {"section":"04","kind":"RUBRIC","path":"docs/rules/04_media_strategy_evaluator_rubric_fa.md","version":"git:93677739b76a072a2f83263b4b5d627e479c4e2b","hash":"eb8529413fe22acbfb33e5b381ff34d69a23415f71c7736dcd358f6adbffcca5"},
        {"section":"05","kind":"DO_DONT","path":"docs/rules/05_creative_strategy_do_dont_fa.md","version":"git:93677739b76a072a2f83263b4b5d627e479c4e2b","hash":"64eaf745ef4fe95b4fdfca22e0cf6f1ec6bd679520d85d74d1ff920cdefa996c"},
        {"section":"05","kind":"RUBRIC","path":"docs/rules/05_creative_strategy_evaluator_rubric_fa.md","version":"git:93677739b76a072a2f83263b4b5d627e479c4e2b","hash":"b4c4756489cb7349638d1b1a47a9c973dffb57c236b16b15fea6ebb5d1f538cd"},
        {"section":"05_5","kind":"DO_DONT","path":"docs/rules/05_5_visual_identity_do_dont_fa.md","version":"git:93677739b76a072a2f83263b4b5d627e479c4e2b","hash":"ae80246ccd6b61b945c07fc72cb5f03fe5734a8527f60e7ac41ef3eb23fbc2f9"},
        {"section":"05_5","kind":"RUBRIC","path":"docs/rules/05_5_visual_identity_evaluator_rubric_fa.md","version":"git:93677739b76a072a2f83263b4b5d627e479c4e2b","hash":"dfea956092509e108fbab710c521a1704a9c2459527420adfaaf1258d3a8c724"},
        {"section":"06","kind":"DO_DONT","path":"docs/rules/06_execution_asset_do_dont_fa.md","version":"execution-asset-do-dont-v1","hash":"81256bf8a21c5b38c492c04e1c06966526aca36eb1cb44e102a9aa7e66a3c7b9"},
        {"section":"06","kind":"RUBRIC","path":"docs/rules/06_execution_asset_evaluator_rubric_fa.md","version":"execution-asset-rubric-v1","hash":"1331484b2d3b272bd19fc8b5a3a839e28251c47eadd726f888906e71759f6210"}
      ]
    $documents$::jsonb
  then
    raise exception using errcode = '23514', message = 'Evaluator 6 approved source manifest is invalid.';
  end if;

  v_source_manifest := jsonb_set(
    p_source_manifest,
    '{vectorStoreId}',
    to_jsonb(p_vector_store_id),
    true
  );

  perform pg_advisory_xact_lock(hashtextextended('EVALUATOR_6_RULE_ACTIVATION', 0));

  select * into v_rule
  from public.campaign_execution_asset_rule_versions
  where version = 'evaluator-6-v2'
  for update;

  if found then
    if v_rule.content is distinct from p_rule_content
      or v_rule.content_hash is distinct from v_content_hash
      or v_rule.vector_store_id is distinct from p_vector_store_id
      or v_rule.source_manifest is distinct from v_source_manifest
    then
      raise exception using errcode = '23514', message = 'Evaluator 6 rule version already exists with different immutable authority.';
    end if;
    update public.campaign_execution_asset_rule_versions
    set is_current = false
    where is_current and id <> v_rule.id;
    update public.campaign_execution_asset_rule_versions
    set is_current = true
    where id = v_rule.id;
    return v_rule.id;
  end if;

  update public.campaign_execution_asset_rule_versions
  set is_current = false
  where is_current;

  insert into public.campaign_execution_asset_rule_versions (
    version,
    content,
    content_hash,
    vector_store_id,
    source_manifest,
    is_current
  ) values (
    'evaluator-6-v2',
    p_rule_content,
    v_content_hash,
    p_vector_store_id,
    v_source_manifest,
    true
  )
  returning * into v_rule;

  return v_rule.id;
end;
$$;

revoke all on function public.activate_approved_evaluator_6_rules(text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.activate_approved_evaluator_6_rules(text, text, jsonb)
  to service_role;

comment on function public.activate_approved_evaluator_6_rules(text, text, jsonb) is
  'Server-only activation boundary for the exact Product-Owner-approved Evaluator 6 authority package.';

create or replace function public.complete_campaign_execution_asset_evaluation_atomic(
  p_run_id uuid,
  p_campaign_pilot_id uuid,
  p_execution_asset_id uuid,
  p_status text,
  p_findings jsonb,
  p_evidence_refs jsonb,
  p_usage jsonb,
  p_provider_response_id text,
  p_dependency_snapshot_hash text
)
returns uuid
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_run public.campaign_execution_asset_runs%rowtype;
  v_asset public.campaign_execution_assets%rowtype;
begin
  if p_status not in ('ALIGNED', 'NEEDS_ATTENTION', 'INSUFFICIENT_EVIDENCE')
    or jsonb_typeof(p_findings) <> 'array'
    or jsonb_typeof(p_evidence_refs) <> 'array'
    or (p_usage is not null and jsonb_typeof(p_usage) <> 'object')
    or nullif(btrim(p_provider_response_id), '') is null
    or p_dependency_snapshot_hash !~ '^[0-9a-f]{64}$'
  then
    raise exception using errcode = '22023', message = 'Evaluator 6 result is invalid.';
  end if;

  if jsonb_array_length(p_findings) <> 10
    or 10 <> (
      select count(distinct finding.value->>'criterionId')
      from jsonb_array_elements(p_findings) as finding(value)
      where finding.value->>'criterionId' in (
        'STRATEGIC_ALIGNMENT', 'MEDIA_FIT',
        'CREATIVE_FOUNDATION_ALIGNMENT', 'ART_DIRECTION_ALIGNMENT',
        'KEY_VISUAL_CONTINUITY', 'SEMANTIC_FITNESS',
        'MESSAGE_ACCURACY', 'COMPOSITION_LEGIBILITY',
        'PRODUCTION_FEASIBILITY', 'RIGHTS_PROVENANCE'
      )
    )
    or exists (
      select 1
      from jsonb_array_elements(p_evidence_refs) as evidence(value)
      where jsonb_typeof(evidence.value) <> 'object'
        or nullif(btrim(evidence.value->>'id'), '') is null
    )
  then
    raise exception using errcode = '22023', message = 'Evaluator 6 evidence is invalid.';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_findings) as finding(value)
    where jsonb_typeof(finding.value) <> 'object'
      or nullif(btrim(finding.value->>'criterionId'), '') is null
      or finding.value->>'status' not in ('ALIGNED', 'NEEDS_ATTENTION', 'INSUFFICIENT_EVIDENCE')
      or nullif(btrim(finding.value->>'impact'), '') is null
      or nullif(btrim(finding.value->>'explanation'), '') is null
      or jsonb_typeof(finding.value->'evidenceRefs') <> 'array'
      or exists (
        select 1
        from jsonb_array_elements_text(
          case
            when jsonb_typeof(finding.value->'evidenceRefs') = 'array'
              then finding.value->'evidenceRefs'
            else '[]'::jsonb
          end
        ) finding_ref(ref)
        where nullif(btrim(finding_ref.ref), '') is null
          or not exists (
            select 1
            from jsonb_array_elements(p_evidence_refs) as evidence(value)
            where evidence.value->>'id' = finding_ref.ref
          )
      )
      or case
        when jsonb_typeof(finding.value->'evidenceRefs') = 'array'
          then jsonb_array_length(finding.value->'evidenceRefs') = 0
        else false
      end
  ) then
    raise exception using errcode = '23514', message = 'Evaluator 6 evidence references are not allowlisted.';
  end if;

  if p_status is distinct from (
    case
      when exists (
        select 1 from jsonb_array_elements(p_findings) as finding(value)
        where finding.value->>'status' = 'NEEDS_ATTENTION'
      ) then 'NEEDS_ATTENTION'
      when exists (
        select 1 from jsonb_array_elements(p_findings) as finding(value)
        where finding.value->>'status' = 'INSUFFICIENT_EVIDENCE'
      ) then 'INSUFFICIENT_EVIDENCE'
      else 'ALIGNED'
    end
  ) then
    raise exception using errcode = '23514', message = 'Evaluator 6 status does not match its findings.';
  end if;

  select * into v_run
  from public.campaign_execution_asset_runs
  where id = p_run_id
    and campaign_pilot_id = p_campaign_pilot_id
    and execution_asset_id = p_execution_asset_id
  for update;
  if not found
    or v_run.status <> 'RUNNING'
    or v_run.dependency_snapshot_hash is distinct from p_dependency_snapshot_hash
    or nullif(btrim(v_run.rule_vector_store_id), '') is null
  then
    raise exception using errcode = '23514', message = 'Evaluator 6 run is not current.';
  end if;

  select * into v_asset
  from public.campaign_execution_assets
  where id = p_execution_asset_id
    and campaign_pilot_id = p_campaign_pilot_id
  for update;
  if not found
    or v_asset.lifecycle_state = 'STALE'
    or v_asset.dependency_snapshot_hash is distinct from p_dependency_snapshot_hash
  then
    raise exception using errcode = '23514', message = 'Campaign execution Asset dependencies changed.';
  end if;

  insert into public.campaign_execution_asset_evaluations (
    execution_asset_id,
    execution_asset_run_id,
    status,
    findings,
    evidence_refs
  ) values (
    p_execution_asset_id,
    p_run_id,
    p_status,
    p_findings,
    p_evidence_refs
  );

  update public.campaign_execution_assets
  set evaluation_state = p_status, updated_at = now()
  where id = p_execution_asset_id;

  update public.campaign_execution_asset_runs
  set status = 'COMPLETED',
      evidence_refs = p_evidence_refs,
      usage = p_usage,
      provider_response_id = p_provider_response_id,
      completed_at = now()
  where id = p_run_id;

  return p_execution_asset_id;
end;
$$;

revoke all on function public.complete_campaign_execution_asset_evaluation_atomic(
  uuid, uuid, uuid, text, jsonb, jsonb, jsonb, text, text
) from public, anon, authenticated;
grant execute on function public.complete_campaign_execution_asset_evaluation_atomic(
  uuid, uuid, uuid, text, jsonb, jsonb, jsonb, text, text
) to service_role;
