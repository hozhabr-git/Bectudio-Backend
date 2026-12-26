-- Campaign Brain builds are durable background jobs.  The queue lives next to
-- the immutable build record so source snapshots remain the single source of
-- truth while a scheduler can safely resume work without a browser session.
alter table public.campaign_pilot_brain_builds
  add column if not exists attempt_count integer not null default 0,
  add column if not exists next_attempt_at timestamptz not null default now(),
  add column if not exists last_attempt_at timestamptz,
  add column if not exists lease_expires_at timestamptz,
  add constraint campaign_pilot_brain_builds_attempt_count_check
    check (attempt_count >= 0);

update public.campaign_pilot_brain_builds
set next_attempt_at = coalesce(next_attempt_at, updated_at, created_at, now())
where status = 'PENDING';

create index if not exists campaign_pilot_brain_builds_queue_idx
  on public.campaign_pilot_brain_builds (next_attempt_at asc, created_at asc)
  where status = 'PENDING';

create index if not exists campaign_pilot_brain_builds_lease_idx
  on public.campaign_pilot_brain_builds (lease_expires_at asc)
  where status = 'BUILDING';

create or replace function public.claim_next_campaign_pilot_brain_build(
  p_campaign_pilot_id uuid default null
)
returns table (
  brain_build_id uuid,
  campaign_pilot_id uuid,
  build_number integer,
  attempt_count integer
)
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  -- A worker can disappear during an OpenAI or network call.  Its lease makes
  -- the job recoverable without allowing two workers to process it at once.
  update public.campaign_pilot_brain_builds as expired
  set status = 'PENDING',
      next_attempt_at = now(),
      lease_expires_at = null,
      sanitized_error = 'The previous Campaign Brain worker lease expired. Retrying automatically.',
      updated_at = now()
  where expired.status = 'BUILDING'
    and expired.lease_expires_at is not null
    and expired.lease_expires_at <= now()
    and (p_campaign_pilot_id is null or expired.campaign_pilot_id = p_campaign_pilot_id);

  return query
  with candidate as (
    select build.id
    from public.campaign_pilot_brain_builds as build
    where build.status = 'PENDING'
      and build.next_attempt_at <= now()
      and (p_campaign_pilot_id is null or build.campaign_pilot_id = p_campaign_pilot_id)
      and not exists (
        select 1
        from public.campaign_pilot_brain_builds as active
        where active.campaign_pilot_id = build.campaign_pilot_id
          and active.status = 'BUILDING'
      )
    order by build.next_attempt_at asc, build.created_at asc
    for update skip locked
    limit 1
  ), claimed as (
    update public.campaign_pilot_brain_builds as build
    set status = 'BUILDING',
        attempt_count = build.attempt_count + 1,
        started_at = coalesce(build.started_at, now()),
        last_attempt_at = now(),
        lease_expires_at = now() + interval '30 minutes',
        sanitized_error = null,
        updated_at = now()
    from candidate
    where build.id = candidate.id
      and build.status = 'PENDING'
    returning build.id, build.campaign_pilot_id, build.build_number, build.attempt_count
  )
  select id, campaign_pilot_id, build_number, attempt_count
  from claimed;
end;
$$;

comment on function public.claim_next_campaign_pilot_brain_build(uuid) is
  'Atomically claims one due Campaign Brain background job and recovers expired worker leases.';

-- A newer source snapshot must never silently fall back to an older READY
-- Brain.  While the latest build is queued, building, or failed, downstream
-- agents stay correctly locked instead of using stale campaign knowledge.
create or replace function public.get_current_applicable_campaign_brain_build(
  p_campaign_pilot_id uuid
)
returns table (
  brain_build_id uuid,
  build_number integer,
  vector_store_id text
)
language sql
stable
security invoker
set search_path = pg_catalog, public
as $$
  with required_document_types(document_type, ordinal) as (
    values
      ('CLIENT_BRIEF'::text, 1),
      ('RESEARCH_REPORT'::text, 2),
      ('STRATEGIC_DIAGNOSIS'::text, 3),
      ('CAMPAIGN_STRATEGY'::text, 4),
      ('MEDIA_PLAN'::text, 5)
  )
  select build.id, build.build_number, build.vector_store_id
  from public.campaign_pilot_brain_builds as build
  where build.campaign_pilot_id = p_campaign_pilot_id
    and build.build_number = (
      select max(latest.build_number)
      from public.campaign_pilot_brain_builds as latest
      where latest.campaign_pilot_id = p_campaign_pilot_id
    )
    and build.status = 'READY'
    and nullif(btrim(build.vector_store_id), '') is not null
    and (
      select count(*)
      from public.campaign_pilot_brain_build_inputs as input
      where input.brain_build_id = build.id
    ) = 5
    and not exists (
      select 1
      from required_document_types as required
      left join public.campaign_pilot_documents as document
        on document.campaign_pilot_id = p_campaign_pilot_id
       and document.document_type = required.document_type
      left join public.campaign_pilot_document_versions as version
        on version.document_id = document.id
       and version.is_current = true
      left join public.campaign_pilot_brain_build_inputs as input
        on input.brain_build_id = build.id
       and input.document_type = required.document_type
      where document.id is null
         or version.id is null
         or input.id is null
         or input.document_version_id is distinct from version.id
         or input.file_id is distinct from version.file_id
         or input.ingestion_status <> 'READY'
         or nullif(btrim(input.openai_file_id), '') is null
         or nullif(btrim(input.vector_store_file_id), '') is null
         or (
           required.document_type in ('CAMPAIGN_STRATEGY', 'MEDIA_PLAN')
           and version.review_status <> 'APPROVED'
         )
    )
  order by build.build_number desc
  limit 1;
$$;

revoke all on function public.claim_next_campaign_pilot_brain_build(uuid)
  from public, anon, authenticated, authenticator;
grant execute on function public.claim_next_campaign_pilot_brain_build(uuid)
  to service_role;

-- Supabase Cron owns scheduling, while the protected application endpoint owns
-- the long-running OpenAI/File Search work.  The Vault secret is provisioned
-- after this migration from the server-only SUPABASE_SERVICE_ROLE_KEY; without
-- it the job intentionally makes no network call.
create extension if not exists pg_net;
create extension if not exists pg_cron;

do $$
declare
  v_job_id bigint;
begin
  select jobid into v_job_id
  from cron.job
  where jobname = 'campaign-brain-build-worker';

  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;

  perform cron.schedule(
    'campaign-brain-build-worker',
    '* * * * *',
    $job$
      select net.http_post(
        url := 'https://app.bextudio.com/api/internal/campaign-brain-build',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || secret.decrypted_secret
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 295000
      )
      from vault.decrypted_secrets as secret
      where secret.name = 'campaign_brain_worker_service_role_key';
    $job$
  );
end;
$$;

notify pgrst, 'reload schema';
