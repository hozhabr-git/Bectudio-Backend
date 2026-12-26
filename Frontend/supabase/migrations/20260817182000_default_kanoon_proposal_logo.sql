-- Platform-controlled Kanoon Iran Novin mark for every proposal workflow.
alter table public.campaign_proposal_workflows
  alter column kanoon_logo_path set default 'system/kanoon-iran-novin.png';

update public.campaign_proposal_workflows
set kanoon_logo_path = 'system/kanoon-iran-novin.png',
    updated_at = now()
where kanoon_logo_path is null;
