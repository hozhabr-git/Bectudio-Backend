-- Plan 1 is the general skill: one shared text, plus an optional per-brand
-- overwrite. Plan 2 is the specific brand skill (Vantori, Kondor, Ariachic).
-- Saving the same text keeps the current version. A real change appends the
-- next version and leaves the older text stored.
--
-- Brand Brain stays the fact feed. Each local re-index of a file records an
-- index version. The same chunk text and embedding model do not add one.

create table if not exists public.skill_plan_versions (
  id uuid primary key default gen_random_uuid(),
  plan_key text not null check (plan_key in ('general', 'brand_specific')),
  brand_id uuid references public.brands(id) on delete cascade,
  version integer not null check (version > 0),
  body text not null,
  content_hash text not null check (content_hash ~ '^[a-f0-9]{64}$'),
  created_by uuid references public.users_profile(id),
  created_at timestamptz not null default now(),
  constraint skill_plan_versions_scope check (
    (plan_key = 'general')
    or (plan_key = 'brand_specific' and brand_id is not null)
  ),
  constraint skill_plan_versions_body_length check (
    char_length(body) between 1 and 16000
  )
);

create unique index if not exists ux_skill_plan_versions_slot
  on public.skill_plan_versions (
    plan_key,
    coalesce(brand_id, '00000000-0000-0000-0000-000000000000'::uuid),
    version
  );

create index if not exists idx_skill_plan_versions_latest
  on public.skill_plan_versions (
    plan_key,
    coalesce(brand_id, '00000000-0000-0000-0000-000000000000'::uuid),
    version desc
  );

create table if not exists public.brand_skill_plans (
  brand_id uuid primary key references public.brands(id) on delete cascade,
  plan_key text not null default 'general' check (plan_key in ('general', 'brand_specific')),
  updated_by uuid references public.users_profile(id),
  updated_at timestamptz not null default now()
);

create table if not exists public.knowledge_index_versions (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  knowledge_file_id uuid not null references public.knowledge_files(id) on delete cascade,
  version integer not null check (version > 0),
  embedding_model text not null,
  content_hash text not null check (content_hash ~ '^[a-f0-9]{64}$'),
  chunk_count integer not null check (chunk_count > 0),
  created_at timestamptz not null default now(),
  unique (knowledge_file_id, version)
);

create index if not exists idx_knowledge_index_versions_latest
  on public.knowledge_index_versions (knowledge_file_id, version desc);

alter table public.skill_plan_versions enable row level security;
alter table public.skill_plan_versions force row level security;
alter table public.brand_skill_plans enable row level security;
alter table public.brand_skill_plans force row level security;
alter table public.knowledge_index_versions enable row level security;
alter table public.knowledge_index_versions force row level security;

revoke all on table public.skill_plan_versions from anon, authenticated;
revoke all on table public.brand_skill_plans from anon, authenticated;
revoke all on table public.knowledge_index_versions from anon, authenticated;
grant all on table public.skill_plan_versions to service_role;
grant all on table public.brand_skill_plans to service_role;
grant all on table public.knowledge_index_versions to service_role;

create or replace function public.save_skill_plan_version(
  p_plan_key text,
  p_brand_id uuid,
  p_body text,
  p_actor_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_body text := btrim(coalesce(p_body, ''));
  v_hash text;
  v_latest_version integer;
  v_latest_hash text;
  v_next integer;
begin
  if p_plan_key not in ('general', 'brand_specific') then
    raise exception 'Unknown skill plan.';
  end if;
  if p_plan_key = 'brand_specific' and p_brand_id is null then
    raise exception 'A specific brand skill needs a brand.';
  end if;
  if char_length(v_body) < 1 or char_length(v_body) > 16000 then
    raise exception 'Skill text must be between 1 and 16000 characters.';
  end if;
  if not exists (
    select 1
    from public.users_profile
    where id = p_actor_id
      and global_role = 'PLATFORM_OWNER'
  ) then
    raise exception 'Platform Owner is required.';
  end if;
  if p_brand_id is not null and not exists (
    select 1 from public.brands where id = p_brand_id
  ) then
    raise exception 'Brand could not be found.';
  end if;

  v_hash := encode(
    extensions.digest(convert_to(v_body, 'UTF8'), 'sha256'),
    'hex'
  );

  perform pg_advisory_xact_lock(
    hashtextextended(
      'skill-plan-version:' || p_plan_key || ':' || coalesce(p_brand_id::text, 'shared'),
      0
    )
  );

  select version, content_hash
    into v_latest_version, v_latest_hash
  from public.skill_plan_versions
  where plan_key = p_plan_key
    and brand_id is not distinct from p_brand_id
  order by version desc
  limit 1;

  if v_latest_hash is not null and v_latest_hash = v_hash then
    return jsonb_build_object(
      'version', v_latest_version,
      'changed', false,
      'content_hash', v_hash
    );
  end if;

  v_next := coalesce(v_latest_version, 0) + 1;
  insert into public.skill_plan_versions (
    plan_key,
    brand_id,
    version,
    body,
    content_hash,
    created_by
  ) values (
    p_plan_key,
    p_brand_id,
    v_next,
    v_body,
    v_hash,
    p_actor_id
  );

  return jsonb_build_object(
    'version', v_next,
    'changed', true,
    'content_hash', v_hash
  );
end;
$$;

revoke all on function public.save_skill_plan_version(text, uuid, text, uuid)
  from public, anon, authenticated;
grant execute on function public.save_skill_plan_version(text, uuid, text, uuid)
  to service_role;

create or replace function public.set_brand_skill_plan(
  p_brand_id uuid,
  p_plan_key text,
  p_actor_id uuid
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_plan_key not in ('general', 'brand_specific') then
    raise exception 'Unknown skill plan.';
  end if;
  if not exists (
    select 1
    from public.users_profile
    where id = p_actor_id
      and global_role = 'PLATFORM_OWNER'
  ) then
    raise exception 'Platform Owner is required.';
  end if;
  if not exists (select 1 from public.brands where id = p_brand_id) then
    raise exception 'Brand could not be found.';
  end if;

  insert into public.brand_skill_plans (brand_id, plan_key, updated_by, updated_at)
  values (p_brand_id, p_plan_key, p_actor_id, now())
  on conflict (brand_id) do update
    set plan_key = excluded.plan_key,
        updated_by = excluded.updated_by,
        updated_at = now();

  return p_plan_key;
end;
$$;

revoke all on function public.set_brand_skill_plan(uuid, text, uuid)
  from public, anon, authenticated;
grant execute on function public.set_brand_skill_plan(uuid, text, uuid)
  to service_role;

create or replace function public.record_knowledge_index_version(
  p_brand_id uuid,
  p_knowledge_file_id uuid,
  p_content_hash text,
  p_embedding_model text,
  p_chunk_count integer
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_latest_version integer;
  v_latest_hash text;
  v_latest_model text;
  v_next integer;
begin
  if p_content_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid knowledge index hash.';
  end if;
  if btrim(coalesce(p_embedding_model, '')) = '' or p_chunk_count < 1 then
    raise exception 'Invalid knowledge index version.';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('knowledge-index-version:' || p_knowledge_file_id::text, 0)
  );

  select version, content_hash, embedding_model
    into v_latest_version, v_latest_hash, v_latest_model
  from public.knowledge_index_versions
  where knowledge_file_id = p_knowledge_file_id
  order by version desc
  limit 1;

  if v_latest_hash = p_content_hash and v_latest_model = p_embedding_model then
    return jsonb_build_object(
      'version', v_latest_version,
      'changed', false
    );
  end if;

  v_next := coalesce(v_latest_version, 0) + 1;
  insert into public.knowledge_index_versions (
    brand_id,
    knowledge_file_id,
    version,
    embedding_model,
    content_hash,
    chunk_count
  ) values (
    p_brand_id,
    p_knowledge_file_id,
    v_next,
    p_embedding_model,
    p_content_hash,
    p_chunk_count
  );

  return jsonb_build_object(
    'version', v_next,
    'changed', true
  );
end;
$$;

revoke all on function public.record_knowledge_index_version(uuid, uuid, text, text, integer)
  from public, anon, authenticated;
grant execute on function public.record_knowledge_index_version(uuid, uuid, text, text, integer)
  to service_role;

insert into public.knowledge_index_versions (
  brand_id,
  knowledge_file_id,
  version,
  embedding_model,
  content_hash,
  chunk_count
)
select
  chunks.brand_id,
  chunks.knowledge_file_id,
  1,
  'text-embedding-3-small',
  encode(
    extensions.digest(
      convert_to(string_agg(chunks.chunk_text, E'\n' order by chunks.chunk_index), 'UTF8'),
      'sha256'
    ),
    'hex'
  ),
  count(*)::integer
from public.knowledge_chunks chunks
group by chunks.brand_id, chunks.knowledge_file_id
having count(*) > 0
  and not exists (
    select 1
    from public.knowledge_index_versions existing
    where existing.knowledge_file_id = chunks.knowledge_file_id
  );

notify pgrst, 'reload schema';
