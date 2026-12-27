import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PageShell } from "@/components/ds/PageShell";
import { PaginationControls } from "@/components/PaginationControls";
import { requireUserProfile } from "@/features/auth/queries";
import { DocumentList } from "@/features/documents/components/DocumentList";
import { DocumentUploader } from "@/features/documents/components/DocumentUploader";
import { getBrandDocumentsWorkspace } from "@/features/documents/queries";
import { getI18n } from "@/lib/i18n/get-locale";
import { paginationInputFromSearchParams } from "@/lib/pagination";

export const metadata: Metadata = {
  title: "Documents",
};

export const dynamic = "force-dynamic";

export default async function DocumentsPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { profile } = await requireUserProfile("/documents");
  const { t } = await getI18n();
  const workspace = await getBrandDocumentsWorkspace(
    profile.id,
    paginationInputFromSearchParams((await searchParams) ?? {}),
  );

  if (!workspace) {
    redirect("/home");
  }

  return (
    <PageShell
      eyebrow={t("docs.eyebrow")}
      subtitle={t("docs.subtitle")}
      title={t("docs.title")}
    >
      <DocumentUploader access={workspace.access} />
      <DocumentList
        access={workspace.access}
        files={workspace.files}
        profileId={profile.id}
      />
      <PaginationControls
        basePath="/documents"
        pagination={workspace.pagination}
      />
    </PageShell>
  );
}
