-- The creation RPC performs authoritative dependency checks and writes an
-- immutable Asset version. Keep its elevated scope behind service_role only;
-- direct table privileges and RLS posture remain unchanged.

alter function public.create_campaign_execution_asset_version_atomic(
  uuid, uuid, uuid, uuid, uuid, text, uuid, text, text, text, text, bigint,
  integer, integer, text, jsonb, text, text, jsonb, uuid, text, text, jsonb, uuid,
  text, uuid, integer, text, uuid[], jsonb, uuid, integer, text, uuid, uuid,
  text, text, jsonb, text, uuid
) security definer;

alter function public.create_campaign_execution_asset_version_atomic(
  uuid, uuid, uuid, uuid, uuid, text, uuid, text, text, text, text, bigint,
  integer, integer, text, jsonb, text, text, jsonb, uuid, text, text, jsonb, uuid,
  text, uuid, integer, text, uuid[], jsonb, uuid, integer, text, uuid, uuid,
  text, text, jsonb, text, uuid
) set search_path = pg_catalog, public;

revoke all on function public.create_campaign_execution_asset_version_atomic(
  uuid, uuid, uuid, uuid, uuid, text, uuid, text, text, text, text, bigint,
  integer, integer, text, jsonb, text, text, jsonb, uuid, text, text, jsonb, uuid,
  text, uuid, integer, text, uuid[], jsonb, uuid, integer, text, uuid, uuid,
  text, text, jsonb, text, uuid
) from public, anon, authenticated, authenticator;

grant execute on function public.create_campaign_execution_asset_version_atomic(
  uuid, uuid, uuid, uuid, uuid, text, uuid, text, text, text, text, bigint,
  integer, integer, text, jsonb, text, text, jsonb, uuid, text, text, jsonb, uuid,
  text, uuid, integer, text, uuid[], jsonb, uuid, integer, text, uuid, uuid,
  text, text, jsonb, text, uuid
) to service_role;
