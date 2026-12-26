import type { Metadata } from "next";

import { BrandPluginChat } from "@/features/agents/brand-chat/page";
import { requireUserProfile } from "@/features/auth/queries";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Brand chat",
};

export const dynamic = "force-dynamic";
export const maxDuration = 800;

export default async function BrandChatPage() {
  const { profile } = await requireUserProfile(ROUTES.brandChat);
  return <BrandPluginChat profileId={profile.id} />;
}
