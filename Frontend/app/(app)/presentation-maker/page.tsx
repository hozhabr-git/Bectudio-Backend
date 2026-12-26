import type { Metadata } from "next";

import { PluginMakerPage } from "@/features/plugin-maker/components/PluginMakerPage";

export const metadata: Metadata = {
  title: "Presentation Maker",
};

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export default function Page() {
  return <PluginMakerPage maker="presentation" />;
}
