-- The function returns a column named document_version_id. In PL/pgSQL that
-- collides with the column named in the conflict target unless the primary key
-- constraint is named explicitly.
do $$
declare
  v_definition text;
  v_rewritten_definition text;
begin
  select pg_get_functiondef(proc.oid)
    into v_definition
    from pg_proc as proc
    join pg_namespace as namespace on namespace.oid = proc.pronamespace
   where namespace.nspname = 'public'
     and proc.proname = 'approve_campaign_pilot_document_atomic'
     and pg_get_function_identity_arguments(proc.oid) =
       'p_campaign_pilot_id uuid, p_document_type text, p_actor_id uuid, p_execution_track_keys text[]';

  if v_definition is null then
    raise exception 'Campaign document approval function is missing.';
  end if;

  v_rewritten_definition := replace(
    v_definition,
    'on conflict (campaign_pilot_id, document_version_id, asset_type_key)',
    'on conflict on constraint campaign_media_plan_execution_tracks_pkey'
  );

  if v_rewritten_definition = v_definition then
    raise exception 'Campaign document approval conflict target was not found.';
  end if;

  execute v_rewritten_definition;
end;
$$;

notify pgrst, 'reload schema';
