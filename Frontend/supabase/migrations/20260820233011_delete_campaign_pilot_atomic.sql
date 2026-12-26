create or replace function public.delete_campaign_pilot_atomic(
  p_campaign_pilot_id uuid,
  p_actor_profile_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_created_by uuid;
  v_actor_role text;
  v_file_ids uuid[] := array[]::uuid[];
  v_file record;
begin
  if p_campaign_pilot_id is null or p_actor_profile_id is null then
    raise exception using
      errcode = '22023',
      message = 'Campaign and actor are required.';
  end if;

  select created_by
    into v_created_by
    from public.campaign_pilots
   where id = p_campaign_pilot_id
   for update;

  if not found then
    raise exception using
      errcode = 'P0002',
      message = 'Campaign could not be found.';
  end if;

  select global_role
    into v_actor_role
    from public.users_profile
   where id = p_actor_profile_id;

  if not found then
    raise exception using
      errcode = '42501',
      message = 'Campaign actor could not be authorized.';
  end if;

  if v_actor_role <> 'PLATFORM_OWNER'
     and v_created_by <> p_actor_profile_id then
    raise exception using
      errcode = '42501',
      message = 'Only the Campaign creator or a Platform Owner can delete this Campaign.';
  end if;

  select coalesce(array_agg(distinct version.file_id), array[]::uuid[])
    into v_file_ids
    from public.campaign_pilot_documents as document
    join public.campaign_pilot_document_versions as version
      on version.document_id = document.id
   where document.campaign_pilot_id = p_campaign_pilot_id;

  for v_file in
    select id, storage_path
      from public.files
     where id = any(v_file_ids)
  loop
    perform public.enqueue_storage_cleanup(
      v_file.storage_path,
      v_file.id,
      'CAMPAIGN_DELETED'
    );
  end loop;

  delete from public.campaign_pilots
   where id = p_campaign_pilot_id;

  delete from public.knowledge_files
   where file_id = any(v_file_ids);

  delete from public.files
   where id = any(v_file_ids);

  return p_campaign_pilot_id;
end;
$$;

alter function public.delete_campaign_pilot_atomic(uuid, uuid)
  owner to postgres;

revoke all on function public.delete_campaign_pilot_atomic(uuid, uuid)
  from public, anon, authenticated, authenticator, service_role;
grant execute on function public.delete_campaign_pilot_atomic(uuid, uuid)
  to service_role;

comment on function public.delete_campaign_pilot_atomic(uuid, uuid) is
  'Permanently deletes one Campaign and its cascading workflow data when the server-derived actor created it or is a Platform Owner.';

notify pgrst, 'reload schema';
