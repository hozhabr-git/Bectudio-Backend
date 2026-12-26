-- A minimal, RLS-protected projection lets the Campaign Roadmap follow Brain
-- readiness in real time without exposing provider identifiers or errors from
-- the internal build queue.
create table if not exists public.campaign_pilot_brain_build_status (
  campaign_pilot_id uuid primary key references public.campaign_pilots(id) on delete cascade,
  brain_build_id uuid not null references public.campaign_pilot_brain_builds(id) on delete cascade,
  build_number integer not null check (build_number > 0),
  status text not null check (status in ('PENDING', 'BUILDING', 'READY', 'FAILED', 'STALE')),
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null,
  updated_at timestamptz not null
);

alter table public.campaign_pilot_brain_build_status enable row level security;
alter table public.campaign_pilot_brain_build_status force row level security;

create or replace function public.current_user_can_read_campaign_pilot_brain_status(
  p_campaign_pilot_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.users_profile as profile
    where profile.auth_user_id = auth.uid()
      and profile.global_role = 'PLATFORM_OWNER'
  )
  and exists (
    select 1
    from public.campaign_pilots as campaign
    where campaign.id = p_campaign_pilot_id
  );
$$;

revoke all on function public.current_user_can_read_campaign_pilot_brain_status(uuid)
  from public, anon;
grant execute on function public.current_user_can_read_campaign_pilot_brain_status(uuid)
  to authenticated;

drop policy if exists campaign_pilot_brain_build_status_select
  on public.campaign_pilot_brain_build_status;
create policy campaign_pilot_brain_build_status_select
  on public.campaign_pilot_brain_build_status
  for select
  to authenticated
  using (
    public.current_user_can_read_campaign_pilot_brain_status(campaign_pilot_id)
  );

revoke all on table public.campaign_pilot_brain_build_status from public, anon;
grant select on table public.campaign_pilot_brain_build_status to authenticated;
grant select, insert, update, delete on table public.campaign_pilot_brain_build_status to service_role;

create or replace function public.sync_campaign_pilot_brain_build_status()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  insert into public.campaign_pilot_brain_build_status (
    campaign_pilot_id,
    brain_build_id,
    build_number,
    status,
    started_at,
    completed_at,
    created_at,
    updated_at
  ) values (
    new.campaign_pilot_id,
    new.id,
    new.build_number,
    new.status,
    new.started_at,
    new.completed_at,
    new.created_at,
    new.updated_at
  )
  on conflict (campaign_pilot_id) do update
  set brain_build_id = excluded.brain_build_id,
      build_number = excluded.build_number,
      status = excluded.status,
      started_at = excluded.started_at,
      completed_at = excluded.completed_at,
      created_at = excluded.created_at,
      updated_at = excluded.updated_at
  where excluded.build_number >= public.campaign_pilot_brain_build_status.build_number;

  return new;
end;
$$;

revoke all on function public.sync_campaign_pilot_brain_build_status()
  from public, anon, authenticated, authenticator;

drop trigger if exists campaign_pilot_brain_build_status_sync
  on public.campaign_pilot_brain_builds;
create trigger campaign_pilot_brain_build_status_sync
after insert or update of status, started_at, completed_at, updated_at
on public.campaign_pilot_brain_builds
for each row execute function public.sync_campaign_pilot_brain_build_status();

insert into public.campaign_pilot_brain_build_status (
  campaign_pilot_id,
  brain_build_id,
  build_number,
  status,
  started_at,
  completed_at,
  created_at,
  updated_at
)
select distinct on (build.campaign_pilot_id)
  build.campaign_pilot_id,
  build.id,
  build.build_number,
  build.status,
  build.started_at,
  build.completed_at,
  build.created_at,
  build.updated_at
from public.campaign_pilot_brain_builds as build
order by build.campaign_pilot_id, build.build_number desc
on conflict (campaign_pilot_id) do update
set brain_build_id = excluded.brain_build_id,
    build_number = excluded.build_number,
    status = excluded.status,
    started_at = excluded.started_at,
    completed_at = excluded.completed_at,
    created_at = excluded.created_at,
    updated_at = excluded.updated_at
where excluded.build_number >= public.campaign_pilot_brain_build_status.build_number;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'campaign_pilot_brain_build_status'
  ) then
    alter publication supabase_realtime
      add table public.campaign_pilot_brain_build_status;
  end if;
end;
$$;

notify pgrst, 'reload schema';
