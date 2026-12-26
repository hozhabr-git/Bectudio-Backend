import type { Metadata } from "next";

import { AssignedVipSkillChat } from "@/features/agents/skills/assigned-skill-page";
import { requireUserProfile } from "@/features/auth/queries";
import { studioPath } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Studio",
};

export const dynamic = "force-dynamic";
export const maxDuration = 800;

export default async function StudioSkillPage({
  params,
}: {
  params: Promise<{ skillKey: string }>;
}) {
  const { skillKey } = await params;
  const { profile } = await requireUserProfile(studioPath(skillKey));
  return (
    <AssignedVipSkillChat
      profileId={profile.id}
      routeKey={skillKey}
      surface="studio"
    />
  );
}
