import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { publishCampaignStudioAgentPromptAction } from "@/features/admin/campaign-studio-agent-prompts/actions";
import { retryCampaignKnowledgeCleanupAction } from "@/features/admin/campaign-studio-agent-prompts/cleanup-actions";
import { requirePlatformOwner } from "@/features/auth/queries";
import { campaignStudioAgentDefinitions } from "@/features/campaign-studio/agent-system-prompts";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Campaign Studio Agent Prompts" };
export const dynamic = "force-dynamic";

export default async function CampaignStudioAgentPromptsPage() {
  await requirePlatformOwner("/admin/campaign-studio/agents");
  const admin = createAdminClient();
  const { data } = await admin.from("campaign_studio_agent_prompt_versions")
    .select("agent_key,version,system_prompt,created_at").eq("is_active", true);
  const active = new Map((data ?? []).map((row) => [row.agent_key, row]));
  const { data: failedCleanups } = await admin
    .from("campaign_creative_foundation_publications")
    .select("id,knowledge_cleanup_status,knowledge_cleanup_attempt_count,knowledge_cleanup_last_error,updated_at")
    .in("knowledge_cleanup_status", ["FAILED", "FAILED_TERMINAL"])
    .order("updated_at", { ascending: false })
    .limit(20);

  return <main className="ds-page-gutter min-h-svh bg-background py-10 text-foreground">
    <section className="mx-auto w-full max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="font-mono text-sm uppercase tracking-[0.2em] text-muted-foreground">Campaign Studio · OpenAI</p>
          <h1 className="mt-3 text-3xl font-semibold">Agent system prompts</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Eleven independently versioned task prompts. File Search stores, schemas, approval authority and security rules remain server-controlled.</p></div>
        <Button asChild variant="outline"><Link href="/admin/campaign-studio">Back to operations</Link></Button>
      </header>
      <div className="grid gap-5 lg:grid-cols-2">
        {campaignStudioAgentDefinitions.map((agent) => { const row = active.get(agent.key); return <form action={publishCampaignStudioAgentPromptAction} className="rounded-xl border bg-card p-5 shadow-xs" key={agent.key}>
          <input name="agentKey" type="hidden" value={agent.key} />
          <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-medium text-primary">{agent.stage}</p><h2 className="mt-1 text-lg font-semibold">{agent.name}</h2></div><span className="rounded-full border px-2 py-1 font-mono text-[10px] text-muted-foreground">{row ? `v${row.version}` : "not active"}</span></div>
          <p className="mt-2 text-xs text-muted-foreground">{agent.knowledge}</p>
          <Textarea className="mt-4 min-h-56 resize-y" defaultValue={row?.system_prompt ?? agent.defaultPrompt} name="systemPrompt" placeholder="Define the agent role, judgment style and task priorities…" required />
          <div className="mt-4 flex items-center justify-between gap-3"><p className="text-xs text-muted-foreground">Publishing creates a new immutable version.</p><Button type="submit">Publish prompt</Button></div>
        </form>; })}
      </div>
      <section className="rounded-xl border bg-card p-5 shadow-xs">
        <h2 className="text-lg font-semibold">Knowledge cleanup reconciliation</h2>
        <p className="mt-2 text-sm text-muted-foreground">Transient provider failures retry automatically. Terminal failures remain visible here for an explicit Platform Owner retry.</p>
        {failedCleanups?.length ? <div className="mt-4 space-y-3">{failedCleanups.map((cleanup) => <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3" key={cleanup.id}>
          <div><p className="font-mono text-xs">{cleanup.id}</p><p className="mt-1 text-xs text-muted-foreground">{cleanup.knowledge_cleanup_status} · {cleanup.knowledge_cleanup_attempt_count} attempts · {cleanup.knowledge_cleanup_last_error ?? "Retry queued"}</p></div>
          <form action={retryCampaignKnowledgeCleanupAction}><input name="publicationId" type="hidden" value={cleanup.id} /><Button size="sm" type="submit">Retry cleanup</Button></form>
        </div>)}</div> : <p className="mt-4 text-sm text-muted-foreground">No failed cleanup jobs.</p>}
      </section>
    </section>
  </main>;
}
