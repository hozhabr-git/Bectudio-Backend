import { Suspense } from "react";
import type { Metadata } from "next";

import { AuthShell } from "@/features/auth/components/AuthShell";
import { JoinForm } from "@/features/team/JoinForm";

export const metadata: Metadata = { title: "Join a brand" };

export default function JoinPage() {
  return (
    <AuthShell>
      <Suspense>
        <JoinForm />
      </Suspense>
    </AuthShell>
  );
}
