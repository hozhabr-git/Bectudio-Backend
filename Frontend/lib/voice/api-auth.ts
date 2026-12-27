import "server-only";

import { NextResponse } from "next/server";

import { getCurrentUser, getUserProfileByAuthUserId } from "@/features/auth/queries";

export async function requireVoiceApiProfile() {
  const user = await getCurrentUser();
  if (!user) {
    return {
      error: NextResponse.json(
        { message: "Sign in to use voice interview." },
        { status: 401 },
      ),
    };
  }

  const profile = await getUserProfileByAuthUserId(user.id);
  if (!profile) {
    return {
      error: NextResponse.json(
        { message: "Sign in to use voice interview." },
        { status: 401 },
      ),
    };
  }

  return { profile };
}
