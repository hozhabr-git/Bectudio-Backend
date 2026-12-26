import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { BrandVipAssignForm } from "@/features/admin/skill-lines/components/BrandVipAssignForm";
import { ImportVipSkillForm } from "@/features/admin/skill-lines/components/ImportVipSkillForm";
import { PluginLibraryRow } from "@/features/admin/skill-lines/components/PluginLibraryRow";
import { RemoveVipSkillButton } from "@/features/admin/skill-lines/components/RemoveVipSkillButton";
import { UpdateVipSkillForm } from "@/features/admin/skill-lines/components/UpdateVipSkillForm";
import {
  CoreStudioSkillRow,
  WaitingSkillList,
} from "@/features/admin/skill-lines/components/WaitingSkillList";
import type { SkillLineWorkspace } from "@/features/admin/skill-lines/queries";
import { vipAgentTypeLabel } from "@/features/admin/skill-lines/types";
import {
  brandAssignChoices,
  generalColumnSkills,
  groupPluginSkills,
  shownSkillName,
} from "@/features/admin/skill-lines/zip-skills";
import {
  catalogAgentDefinitionForKey,
  isCatalogAgentKey,
} from "@/features/agents/catalog/schema";
import { cn } from "@/lib/utils";

function agentTypeName(key: string) {
  return (
    vipAgentTypeLabel(key) ??
    (isCatalogAgentKey(key)
      ? catalogAgentDefinitionForKey(key)?.name
      : null) ??
    "Secure chat"
  );
}

function listedSkillName(name: string) {
  return shownSkillName(name);
}

function stripeClass(index: number) {
  return index % 2 === 1 ? "bg-muted" : "bg-background";
}

function LineDivider({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="h-px flex-1 bg-border" />
      <p className="shrink-0 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
        {label}
      </p>
      <div className="h-px flex-1 bg-border" />
    </div>
  );
}

function LineColumns({
  vip,
  general,
}: {
  vip?: ReactNode;
  general: ReactNode;
}) {
  if (!vip) {
    return (
      <div className="overflow-hidden rounded-xl border border-border bg-background">
        {general}
      </div>
    );
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="overflow-hidden rounded-xl border border-border bg-background">
        {general}
      </div>
      <div className="overflow-hidden rounded-xl border border-border bg-background">
        {vip}
      </div>
    </div>
  );
}

function ColumnHead({
  tone,
  title,
  detail,
  count,
}: {
  tone: "vip" | "general";
  title: string;
  detail: string;
  count: number;
}) {
  return (
    <div
      className={cn(
        "border-b border-border px-4 py-4",
        tone === "vip" ? "bg-primary/10" : "bg-muted",
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
          {tone === "vip" ? "VIP" : "General"}
        </p>
        <Badge variant="outline">{count}</Badge>
      </div>
      <h2 className="mt-1 text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
    </div>
  );
}

export function SkillLineBoard({
  workspace,
  selectedPluginKey = null,
}: {
  workspace: SkillLineWorkspace;
  selectedPluginKey?: string | null;
}) {
  const imported = workspace.agents.filter((agent) => agent.vipBody);
  const plugins = groupPluginSkills(imported);
  const pluginSkillKeys = new Set(
    plugins.flatMap((plugin) => plugin.skills.map((skill) => skill.key)),
  );
  const standalone = imported.filter((agent) => !pluginSkillKeys.has(agent.key));
  const brandPlugins = plugins.map((plugin) => ({
    key: plugin.key,
    name: plugin.name,
  }));
  const selectedPlugin =
    plugins.find((plugin) => plugin.key === selectedPluginKey) ?? null;
  const coreKeys = new Set(
    generalColumnSkills(
      brandAssignChoices(
        (selectedPlugin?.skills ?? []).map((agent) => ({
          ...agent,
          name: listedSkillName(agent.name),
        })),
        workspace.selectedBrand?.name ?? "",
      ),
    )?.skillKeys ?? [],
  );
  const coreAgents = (selectedPlugin?.skills ?? [])
    .filter((agent) => coreKeys.has(agent.key))
    .sort((left, right) => listedSkillName(left.name).localeCompare(listedSkillName(right.name)));
  const coreWaiting = coreAgents.filter((agent) => !agent.assigned);
  const coreVip = coreAgents.filter((agent) => agent.assigned);
  const brandId = workspace.selectedBrand?.id;

  return (
    <div className="space-y-8">
      <section className="space-y-4 rounded-xl border border-border bg-muted/30 p-4">
        <div>
          <h2 className="text-lg font-semibold">Add a skill</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Add a general skill package, or paste a VIP skill and assign it to a brand.
          </p>
        </div>
        <ImportVipSkillForm />
      </section>

      <LineDivider label="Libraries" />

      <LineColumns
        general={
          <>
            <ColumnHead
              count={workspace.generalProjects.length}
              detail="Plugins saved for the general skill. The matching brand uses this package on every agent that is not assigned to VIP."
              title="General skill plugins"
              tone="general"
            />
            {workspace.generalProjects.length === 0 ? (
              <p className="bg-background px-4 py-4 text-sm text-muted-foreground">
                No general skill plugins yet. Add one above and it lands in this column.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {workspace.generalProjects.map((project, index) => (
                  <li className={cn("px-4 py-3", stripeClass(index))} key={project.key}>
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-medium">{project.name}</p>
                      {project.activeForBrand ? (
                        <Badge variant="secondary">This brand</Badge>
                      ) : (
                        <Badge variant="outline">General</Badge>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {project.brandNames.join(", ")}
                      {project.assetCount > 0
                        ? ` · ${project.assetCount} image${project.assetCount === 1 ? "" : "s"}`
                        : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </>
        }
        vip={
          <>
            <ColumnHead
              count={plugins.length + standalone.length}
              detail="Standalone VIP skills and plugins. Import does not assign them. Assign one below to open it on the brand host."
              title="VIP skill library"
              tone="vip"
            />
            {plugins.length === 0 && standalone.length === 0 ? (
              <p className="bg-background px-4 py-4 text-sm text-muted-foreground">
                No VIP skills yet. Brands stay on the general skill.
              </p>
            ) : (
              <div>
                {plugins.length > 0 ? (
                  <ul className="divide-y divide-border">
                    {plugins.map((plugin, index) => (
                      <li className={cn("px-4 py-3", stripeClass(index))} key={plugin.key}>
                        <PluginLibraryRow
                          brandId={brandId}
                          pluginKey={plugin.key}
                          pluginName={plugin.name}
                        />
                      </li>
                    ))}
                  </ul>
                ) : null}
                {standalone.length > 0 ? (
                  <div className={plugins.length > 0 ? "border-t border-border" : undefined}>
                    {plugins.length > 0 ? (
                      <p className="border-b border-border bg-muted/40 px-4 py-2 text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
                        Other VIP skills
                      </p>
                    ) : null}
                    <ul className="divide-y divide-border">
                      {standalone.map((agent, index) => {
                        const skillName = listedSkillName(agent.name);
                        return (
                          <li className={cn("px-4 py-3", stripeClass(index))} key={agent.key}>
                            <div className="flex items-center justify-between gap-3">
                              <p className="text-sm font-medium">
                                {skillName}
                                <span className="ml-2 font-normal text-muted-foreground">
                                  {agentTypeName(agent.runtimeAgentKey)}
                                  {agent.assetCount > 0
                                    ? ` · ${agent.assetCount} package files`
                                    : ""}
                                </span>
                              </p>
                              <RemoveVipSkillButton
                                agentKey={agent.key}
                                agentName={skillName}
                                brandId={brandId}
                              />
                            </div>
                            <details
                              className="mt-2"
                              open={standalone.length === 1 && plugins.length === 0}
                            >
                              <summary className="inline-flex h-8 cursor-pointer list-none items-center rounded-lg border border-input bg-background px-3 text-sm font-medium">
                                Update
                              </summary>
                              <div className="pt-3">
                                <UpdateVipSkillForm
                                  agentKey={agent.key}
                                  agentName={skillName}
                                  body={agent.vipBody ?? ""}
                                  brandId={brandId}
                                  runtimeAgentKey={agent.runtimeAgentKey}
                                  studio={agent.studio}
                                />
                              </div>
                            </details>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : null}
              </div>
            )}
          </>
        }
      />

      <LineDivider label="This brand" />

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Assign brand</h2>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Choose a brand and a plugin name, then assign it. The plugin's
            brand skills stay waiting until you assign each one to VIP.
            Assigned skills show on the brand as their agent type.
          </p>
        </div>
        <BrandVipAssignForm
          brands={workspace.brands.map((brand) => ({
            id: brand.id,
            name: brand.name,
          }))}
          key={`${workspace.selectedBrand?.id ?? "no-brand"}:${selectedPlugin?.key ?? "plugin"}`}
          plugins={brandPlugins}
          selectedBrandId={workspace.selectedBrand?.id ?? null}
          selectedPluginKey={selectedPlugin?.key ?? null}
        />
        {!workspace.selectedBrand || !selectedPlugin ? (
          <p className="text-sm text-muted-foreground">
            Assign a brand and a plugin to list its skills.
          </p>
        ) : (
          <LineColumns
            general={
              <>
                <ColumnHead
                  count={coreWaiting.length}
                  detail={`Skills in this plugin that are still waiting for VIP on ${workspace.selectedBrand.name}.`}
                  title="Waiting to assign to VIP"
                  tone="general"
                />
                {coreWaiting.length === 0 ? (
                  <p className="bg-background px-4 py-4 text-sm text-muted-foreground">
                    Nothing is waiting. Every listed skill is assigned.
                  </p>
                ) : (
                  <WaitingSkillList
                    brandId={workspace.selectedBrand.id}
                    skills={coreWaiting}
                  />
                )}
              </>
            }
            vip={
              <>
                <ColumnHead
                  count={coreVip.length}
                  detail="Assigned skills. Each one shows on the brand as its agent type."
                  title="Assigned"
                  tone="vip"
                />
                {coreVip.length === 0 ? (
                  <p className="bg-background px-4 py-4 text-sm text-muted-foreground">
                    No skills from this plugin are assigned to VIP yet.
                  </p>
                ) : (
                  <div className="divide-y divide-border">
                    {coreVip.map((agent, index) => (
                      <CoreStudioSkillRow
                        agent={agent}
                        brandId={workspace.selectedBrand!.id}
                        index={index}
                        key={agent.key}
                      />
                    ))}
                  </div>
                )}
              </>
            }
          />
        )}
      </section>
    </div>
  );
}
