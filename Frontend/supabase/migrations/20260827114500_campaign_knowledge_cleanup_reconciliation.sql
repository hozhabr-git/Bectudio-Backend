-- Durable reconciliation for post-activation Campaign Strategy knowledge cleanup.
-- Activation remains successful when an external provider deletion is transiently
-- unavailable; this queue retries cleanup without ever selecting the active ledger.

alter table public.campaign_creative_foundation_publications
  drop constraint campaign_creative_publication_cleanup_status_check;

alter table public.campaign_creative_foundation_publications
  add constraint campaign_creative_publication_cleanup_status_check
  check (knowledge_cleanup_status in (
    'NOT_REQUIRED','PENDING','PROCESSING','COMPLETE','FAILED','FAILED_TERMINAL'
  )),
  add column knowledge_cleanup_attempt_count integer not null default 0
    check (knowledge_cleanup_attempt_count >= 0),
  add column knowledge_cleanup_next_attempt_at timestamptz,
  add column knowledge_cleanup_lease_expires_at timestamptz,
  add column knowledge_cleanup_last_error text,
  add column knowledge_cleanup_completed_at timestamptz;

update public.campaign_creative_foundation_publications
set knowledge_cleanup_next_attempt_at = coalesce(knowledge_cleanup_attempted_at, now())
where status = 'ACTIVE'
  and knowledge_cleanup_status in ('PENDING','FAILED');

drop index if exists public.campaign_creative_foundation_publications_cleanup_idx;
create index campaign_creative_foundation_publications_cleanup_idx
  on public.campaign_creative_foundation_publications
    (knowledge_cleanup_next_attempt_at, knowledge_cleanup_lease_expires_at)
  where status = 'ACTIVE'
    and knowledge_cleanup_status in ('PENDING','PROCESSING','FAILED');

create or replace function public.initialize_campaign_creative_foundation_cleanup_queue()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if new.status = 'ACTIVE'
     and new.knowledge_cleanup_status = 'PENDING'
     and (old.knowledge_cleanup_status is distinct from 'PENDING'
       or new.knowledge_cleanup_next_attempt_at is null) then
    new.knowledge_cleanup_next_attempt_at := now();
    new.knowledge_cleanup_lease_expires_at := null;
    new.knowledge_cleanup_last_error := null;
  end if;
  return new;
end;
$$;

drop trigger if exists initialize_campaign_creative_foundation_cleanup_queue
  on public.campaign_creative_foundation_publications;
create trigger initialize_campaign_creative_foundation_cleanup_queue
before update on public.campaign_creative_foundation_publications
for each row execute function public.initialize_campaign_creative_foundation_cleanup_queue();

create or replace function public.claim_campaign_creative_foundation_knowledge_cleanup(
  p_publication_id uuid default null
)
returns table (
  publication_id uuid,
  campaign_pilot_id uuid,
  brain_build_id uuid,
  campaign_vector_store_id text,
  knowledge_ledger_id uuid,
  attempt_count integer
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_publication_id uuid;
begin
  select publication.id into v_publication_id
  from public.campaign_creative_foundation_publications as publication
  where publication.status = 'ACTIVE'
    and publication.knowledge_ledger_id is not null
    and (p_publication_id is null or publication.id = p_publication_id)
    and publication.knowledge_cleanup_attempt_count < 8
    and (
      (publication.knowledge_cleanup_status in ('PENDING','FAILED')
        and publication.knowledge_cleanup_next_attempt_at is not null
        and publication.knowledge_cleanup_next_attempt_at <= now())
      or
      (publication.knowledge_cleanup_status = 'PROCESSING'
        and publication.knowledge_cleanup_lease_expires_at < now())
    )
  order by publication.knowledge_cleanup_next_attempt_at nulls first, publication.created_at
  for update skip locked
  limit 1;

  if v_publication_id is null then return; end if;

  update public.campaign_creative_foundation_publications as publication
  set knowledge_cleanup_status = 'PROCESSING',
      knowledge_cleanup_attempt_count = publication.knowledge_cleanup_attempt_count + 1,
      knowledge_cleanup_attempted_at = now(),
      knowledge_cleanup_lease_expires_at = now() + interval '5 minutes',
      knowledge_cleanup_next_attempt_at = null,
      knowledge_cleanup_last_error = null,
      updated_at = now()
  where publication.id = v_publication_id;

  return query
  select publication.id, candidate.campaign_pilot_id, candidate.brain_build_id,
    candidate.campaign_vector_store_id, publication.knowledge_ledger_id,
    publication.knowledge_cleanup_attempt_count
  from public.campaign_creative_foundation_publications as publication
  join public.campaign_creative_foundation_candidates as candidate
    on candidate.id = publication.candidate_id
  where publication.id = v_publication_id
    and publication.status = 'ACTIVE'
    and publication.knowledge_cleanup_status = 'PROCESSING';
end;
$$;

create or replace function public.complete_campaign_creative_foundation_knowledge_cleanup(
  p_publication_id uuid,
  p_knowledge_ledger_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  update public.campaign_creative_foundation_publications
  set knowledge_cleanup_status = 'COMPLETE',
      knowledge_cleanup_lease_expires_at = null,
      knowledge_cleanup_next_attempt_at = null,
      knowledge_cleanup_last_error = null,
      knowledge_cleanup_completed_at = now(),
      updated_at = now()
  where id = p_publication_id
    and status = 'ACTIVE'
    and knowledge_cleanup_status = 'PROCESSING'
    and knowledge_ledger_id = p_knowledge_ledger_id
    and exists (
      select 1 from public.campaign_approved_knowledge_artifacts as ledger
      where ledger.id = p_knowledge_ledger_id
        and ledger.ingestion_status = 'READY'
    );
  return found;
end;
$$;

create or replace function public.fail_campaign_creative_foundation_knowledge_cleanup(
  p_publication_id uuid,
  p_knowledge_ledger_id uuid,
  p_sanitized_error text
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_attempt_count integer;
  v_status text;
begin
  select knowledge_cleanup_attempt_count into v_attempt_count
  from public.campaign_creative_foundation_publications
  where id = p_publication_id
    and status = 'ACTIVE'
    and knowledge_cleanup_status = 'PROCESSING'
    and knowledge_ledger_id = p_knowledge_ledger_id
  for update;
  if v_attempt_count is null then return 'STALE'; end if;

  v_status := case when v_attempt_count >= 8 then 'FAILED_TERMINAL' else 'FAILED' end;
  update public.campaign_creative_foundation_publications
  set knowledge_cleanup_status = v_status,
      knowledge_cleanup_lease_expires_at = null,
      knowledge_cleanup_next_attempt_at = case
        when v_status = 'FAILED_TERMINAL' then null
        else now() + make_interval(secs => least(3600, 30 * power(2, greatest(v_attempt_count - 1, 0)))::integer)
      end,
      knowledge_cleanup_last_error = left(coalesce(nullif(btrim(p_sanitized_error), ''),
        'Provider cleanup needs another attempt.'), 500),
      updated_at = now()
  where id = p_publication_id;
  return v_status;
end;
$$;

create or replace function public.retry_campaign_creative_foundation_knowledge_cleanup(
  p_publication_id uuid,
  p_requested_by uuid
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if not exists (
    select 1 from public.users_profile
    where id = p_requested_by and global_role = 'PLATFORM_OWNER'
  ) then
    raise exception using errcode = '42501', message = 'Platform Owner is required.';
  end if;
  update public.campaign_creative_foundation_publications
  set knowledge_cleanup_status = 'PENDING',
      knowledge_cleanup_attempt_count = 0,
      knowledge_cleanup_next_attempt_at = now(),
      knowledge_cleanup_lease_expires_at = null,
      knowledge_cleanup_last_error = null,
      updated_at = now()
  where id = p_publication_id
    and status = 'ACTIVE'
    and knowledge_ledger_id is not null
    and knowledge_cleanup_status in ('FAILED','FAILED_TERMINAL');
  return found;
end;
$$;

revoke all on function public.claim_campaign_creative_foundation_knowledge_cleanup(uuid)
  from public, anon, authenticated, authenticator;
revoke all on function public.complete_campaign_creative_foundation_knowledge_cleanup(uuid, uuid)
  from public, anon, authenticated, authenticator;
revoke all on function public.fail_campaign_creative_foundation_knowledge_cleanup(uuid, uuid, text)
  from public, anon, authenticated, authenticator;
revoke all on function public.retry_campaign_creative_foundation_knowledge_cleanup(uuid, uuid)
  from public, anon, authenticated, authenticator;
grant execute on function public.claim_campaign_creative_foundation_knowledge_cleanup(uuid) to service_role;
grant execute on function public.complete_campaign_creative_foundation_knowledge_cleanup(uuid, uuid) to service_role;
grant execute on function public.fail_campaign_creative_foundation_knowledge_cleanup(uuid, uuid, text) to service_role;
grant execute on function public.retry_campaign_creative_foundation_knowledge_cleanup(uuid, uuid) to service_role;
revoke all on function public.initialize_campaign_creative_foundation_cleanup_queue()
  from public, anon, authenticated, authenticator;

create extension if not exists pg_net;
create extension if not exists pg_cron;

do $$
declare
  v_job_id bigint;
begin
  select jobid into v_job_id from cron.job
  where jobname = 'campaign-knowledge-cleanup-worker';
  if v_job_id is not null then perform cron.unschedule(v_job_id); end if;

  perform cron.schedule(
    'campaign-knowledge-cleanup-worker',
    '*/5 * * * *',
    $job$
      select net.http_post(
        url := 'https://app.bextudio.com/api/internal/campaign-knowledge-cleanup',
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
