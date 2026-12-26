import type { BrainBuildSchedule } from "@/features/admin/brain-build/types";
import type { PaginationState } from "@/lib/pagination";

// Brand membership is a single flat role. Every assigned member is an owner.
export const brandRoleLadder = ["OWNER"] as const;

export type BrandMembershipRole = (typeof brandRoleLadder)[number];

const brandRoleLabels: Record<BrandMembershipRole, string> = {
  OWNER: "Owner",
};

export function isBrandMembershipRole(
  value: string,
): value is BrandMembershipRole {
  return (brandRoleLadder as readonly string[]).includes(value);
}

export function brandRoleLabel(role: string): string {
  return isBrandMembershipRole(role) ? brandRoleLabels[role] : role;
}

// The next role up the ladder (promotion), or null when already at the top.
export function promoteRole(role: string): BrandMembershipRole | null {
  if (!isBrandMembershipRole(role)) return null;
  const index = brandRoleLadder.indexOf(role);
  return index >= 0 && index < brandRoleLadder.length - 1
    ? brandRoleLadder[index + 1]
    : null;
}

// The next role down the ladder (demotion), or null when already at the bottom.
export function demoteRole(role: string): BrandMembershipRole | null {
  if (!isBrandMembershipRole(role)) return null;
  const index = brandRoleLadder.indexOf(role);
  return index > 0 ? brandRoleLadder[index - 1] : null;
}

export type AdminBrandProject = {
  id: string;
  name: string;
  brandId: string;
};

export type AdminBrandMember = {
  membershipId: string;
  userId: string;
  email: string;
  fullName: string | null;
  role: string;
  status: string;
  createdAt: string | null;
  projectId: string | null;
  projectName: string | null;
};

export type AdminBrandSummary = {
  id: string;
  name: string;
  industry: string | null;
  website: string | null;
  status: string;
  createdAt: string | null;
  memberCount: number;
  ownerCount: number;
  members: AdminBrandMember[];
  projects: AdminBrandProject[];
  brainBuild: BrainBuildSchedule | null;
};

export type AdminBrandsPage = {
  brands: AdminBrandSummary[];
  brains: Array<{ id: string; name: string }>;
  pagination: PaginationState;
};

export type BrandAdminActionState =
  | { status: "idle"; message: string }
  | { status: "error"; message: string }
  | { status: "success"; message: string };

export const initialBrandAdminActionState: BrandAdminActionState = {
  status: "idle",
  message: "",
};

const memberEmailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const memberAssignmentOptions = ["none", "brain", "project"] as const;

export type MemberAssignment = (typeof memberAssignmentOptions)[number];

export function isMemberAssignment(value: string): value is MemberAssignment {
  return (memberAssignmentOptions as readonly string[]).includes(value);
}

export type AddBrandMemberInput = {
  brandId: string;
  email: string;
  password: string;
  fullName: string;
  role: BrandMembershipRole;
  assignment: MemberAssignment;
  projectId: string | null;
};

export function validateAddBrandMemberFormData(formData: FormData): {
  data: AddBrandMemberInput | null;
  error: string | null;
} {
  const brandId = readMemberFormString(formData, "brand_id");
  const email = readMemberFormString(formData, "email").toLowerCase();
  const password = readMemberFormString(formData, "password");
  const fullName = readMemberFormString(formData, "full_name");
  const roleValue = "OWNER" as const;
  const assignmentValue = readMemberFormString(formData, "assignment") || "none";
  const projectId = readMemberFormString(formData, "project_id");

  if (!brandId) {
    return { data: null, error: "Brand reference is missing." };
  }
  if (!fullName) {
    return { data: null, error: "Enter a display name." };
  }
  if (fullName.length > 120) {
    return { data: null, error: "Display name must be 120 characters or fewer." };
  }
  if (!memberEmailPattern.test(email)) {
    return { data: null, error: "Enter a valid email address." };
  }
  if (password.length < 8) {
    return { data: null, error: "Use a password with at least 8 characters." };
  }
  if (!isMemberAssignment(assignmentValue)) {
    return { data: null, error: "Choose Brain, Project, or no assignment." };
  }
  if (assignmentValue === "project" && !projectId) {
    return { data: null, error: "Choose a project." };
  }

  return {
    data: {
      brandId,
      email,
      password,
      fullName,
      role: roleValue,
      assignment: assignmentValue,
      projectId: assignmentValue === "project" ? projectId : null,
    },
    error: null,
  };
}

function readMemberFormString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}
