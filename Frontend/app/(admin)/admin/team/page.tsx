import { redirect } from "next/navigation";
import { requireUserProfile } from "@/features/auth/queries";
import { isPlatformOwnerProfile } from "@/features/auth/roles";

export const dynamic = "force-dynamic";

// Keep saved links working while brand owners use the regular application shell.
export default async function AdminTeamPage() {
  const { profile } = await requireUserProfile("/admin/team");
  redirect(isPlatformOwnerProfile(profile) ? "/admin/members" : "/invitations");
}
