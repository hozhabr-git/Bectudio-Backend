import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PresentationBuilderPreview } from "@/features/campaign-studio/proposal-builder/components/PresentationBuilderPreview";

export const metadata: Metadata = {
  title: "Creative Development Preview | Bextudio",
};

export function isCampaignProposalBuilderPreviewEnabled(
  environment = process.env.NODE_ENV,
) {
  return environment === "development";
}

export default function CampaignProposalBuilderPreviewPage() {
  if (!isCampaignProposalBuilderPreviewEnabled()) notFound();

  return <PresentationBuilderPreview />;
}
