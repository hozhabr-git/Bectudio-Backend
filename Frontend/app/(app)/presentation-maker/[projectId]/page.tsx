import type { Metadata } from "next";

import { PluginMakerPage } from "@/features/plugin-maker/components/PluginMakerPage";

export const metadata: Metadata = {
  title: "Presentation Maker",
};

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export default async function Page({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  return <PluginMakerPage maker="presentation" projectId={projectId} />;
}
