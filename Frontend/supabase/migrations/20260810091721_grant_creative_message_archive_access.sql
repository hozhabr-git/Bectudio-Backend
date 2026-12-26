-- Creative Ideation archives stale messages through the server-only
-- service-role client after Campaign Knowledge changes. RLS remains enabled
-- and forced; this grants no direct mutation access to browser roles.
grant update on table public.campaign_creative_messages to service_role;
