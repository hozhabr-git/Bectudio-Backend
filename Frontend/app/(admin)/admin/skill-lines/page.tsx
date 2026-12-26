import type { Metadata } from "next";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { SkillLineBoard } from "@/features/admin/skill-lines/components/SkillLineBoard";
import { getSkillLineWorkspace } from "@/features/admin/skill-lines/queries";
import { requirePlatformOwner } from "@/features/auth/queries";

export const metadata: Metadata = {
  title: "VIP–General Skills",
};

export const dynamic = "force-dynamic";

export default async function AdminSkillLinesPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePlatformOwner("/admin/skill-lines");
  const resolved = (await searchParams) ?? {};
  const brandIdParam = resolved.brandId;
  const pluginKeyParam = resolved.pluginKey;
  const selectedBrandId =
    typeof brandIdParam === "string" ? brandIdParam : undefined;
  const selectedPluginKey =
    typeof pluginKeyParam === "string" ? pluginKeyParam : null;
  const workspace = await getSkillLineWorkspace(selectedBrandId);

  return (
    <main className="ds-page-gutter min-h-svh bg-background py-10 text-foreground">
      <section className="mx-auto w-full max-w-6xl space-y-8">
        <div>
          <p className="font-mono text-sm uppercase tracking-[0.2em] text-muted-foreground">
            VIP–General skills
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-normal">
            Skill line controller
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
            VIP and General are separate columns, split by a divider. Light
            stripes mark each row. Every brand agent starts on General, which
            uses Brand Brain. Assign a VIP skill to open that line on the brand
            host, such as brand.bextudio.com.
          </p>
        </div>

        {!workspace.storageReady ? (
          <Alert>
            <AlertTitle>VIP skill tables are not available yet</AlertTitle>
            <AlertDescription>
              Apply the latest Supabase migration, then refresh the API schema
              with NOTIFY pgrst, &apos;reload schema&apos;.
            </AlertDescription>
          </Alert>
        ) : null}

        <SkillLineBoard
          selectedPluginKey={selectedPluginKey}
          workspace={workspace}
        />
      </section>
    </main>
  );
}
