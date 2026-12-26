import type { Metadata } from "next";
import Link from "next/link";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { setUserAgentAccessAction } from "@/features/admin/agent-access/actions";
import { getAdminAgentAccessWorkspace } from "@/features/admin/agent-access/queries";
import { requirePlatformOwner } from "@/features/auth/queries";

export const metadata: Metadata = {
  title: "User Agent Access",
};

export const dynamic = "force-dynamic";

function memberLabel(fullName: string | null, email: string) {
  return fullName?.trim() || email;
}

export default async function AdminAgentAccessPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePlatformOwner("/admin/agent-access");
  const resolved = (await searchParams) ?? {};
  const brandIdParam = resolved.brandId;
  const selectedBrandId =
    typeof brandIdParam === "string" ? brandIdParam : undefined;
  const workspace = await getAdminAgentAccessWorkspace(selectedBrandId);

  return (
    <main className="ds-page-gutter min-h-svh bg-background py-10 text-foreground">
      <section className="mx-auto w-full max-w-7xl space-y-6">
        <div>
          <p className="font-mono text-sm uppercase tracking-[0.2em] text-muted-foreground">
            Access & Activation
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-normal">
            User Agent Access
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
            Enable or disable specific agents for specific users inside each
            brand.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {workspace.brands.length === 0 ? (
            <p className="text-sm text-muted-foreground">No brands found.</p>
          ) : (
            workspace.brands.map((brand) => {
              const isActive = workspace.selectedBrand?.id === brand.id;
              return (
                <Button
                  asChild
                  key={brand.id}
                  size="sm"
                  variant={isActive ? "default" : "outline"}
                >
                  <Link href={`/admin/agent-access?brandId=${brand.id}`}>
                    {brand.name}
                  </Link>
                </Button>
              );
            })
          )}
        </div>

        {!workspace.selectedBrand ? (
          <p className="text-sm text-muted-foreground">
            Select a brand to manage per-user agent access.
          </p>
        ) : !workspace.supportsUserAgentOverrides ? (
          <Alert>
            <AlertTitle>Agent access table is not available yet</AlertTitle>
            <AlertDescription>
              Run the latest Supabase migrations and then refresh PostgREST
              schema cache with <code>NOTIFY pgrst, 'reload schema';</code>.
            </AlertDescription>
          </Alert>
        ) : workspace.members.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            This brand has no active members.
          </p>
        ) : workspace.agents.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No active catalog agents found.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border">
            <table className="min-w-full divide-y divide-border text-sm">
              <thead className="bg-muted/40">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">User</th>
                  <th className="px-3 py-2 text-left font-medium">Role</th>
                  {workspace.agents.map((agent) => (
                    <th className="px-3 py-2 text-left font-medium" key={agent.id}>
                      {agent.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-background">
                {workspace.members.map((member) => (
                  <tr key={member.userId}>
                    <td className="px-3 py-3 align-top">
                      <p className="font-medium">{memberLabel(member.fullName, member.email)}</p>
                      <p className="text-xs text-muted-foreground">{member.email}</p>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <Badge variant="outline">{member.role}</Badge>
                    </td>
                    {workspace.agents.map((agent) => {
                      const key = `${member.userId}:${agent.id}`;
                      const isEnabled = workspace.overrides[key] ?? false;
                      return (
                        <td className="px-3 py-3 align-top" key={key}>
                          <form action={setUserAgentAccessAction} className="space-y-2">
                            <input name="brand_id" type="hidden" value={workspace.selectedBrand!.id} />
                            <input name="user_id" type="hidden" value={member.userId} />
                            <input name="agent_id" type="hidden" value={agent.id} />
                            <input name="agent_key" type="hidden" value={agent.key} />
                            <input
                              name="is_enabled"
                              type="hidden"
                              value={isEnabled ? "false" : "true"}
                            />
                            <Badge variant={isEnabled ? "secondary" : "destructive"}>
                              {isEnabled ? "Active" : "Disabled"}
                            </Badge>
                            <Button
                              size="sm"
                              type="submit"
                              variant={isEnabled ? "outline" : "default"}
                            >
                              {isEnabled ? "Disable" : "Enable"}
                            </Button>
                          </form>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
