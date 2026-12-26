import { requireUserProfile } from "@/features/auth/queries";

export async function AuthOutlet({
  children,
  nextPath = "/home",
}: {
  children: React.ReactNode;
  nextPath?: string;
}) {
  await requireUserProfile(nextPath);
  return children;
}
