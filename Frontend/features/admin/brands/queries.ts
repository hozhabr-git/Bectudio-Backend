import "server-only";

import { getBrainBuildSchedulesForBrands } from "@/features/admin/brain-build/queries";
import type {
  AdminBrandMember,
  AdminBrandSummary,
  AdminBrandsPage,
} from "@/features/admin/brands/types";
import {
  type PaginationInput,
  paginatedRows,
  toSupabaseRange,
} from "@/lib/pagination";
import {
  isMissingRelationInSchemaCacheError,
  isMissingTableError,
} from "@/lib/supabase/errors";
import { createAdminClient } from "@/lib/supabase/admin";

type BrandRow = {
  id: string;
  name: string;
  industry: string | null;
  website: string | null;
  status: string;
  created_at: string | null;
};

type MembershipRow = {
  id: string;
  brand_id: string;
  user_id: string;
  role: string;
  status: string;
  created_at: string | null;
};

type ProfileRow = {
  id: string;
  email: string;
  full_name: string | null;
};

export async function getAdminBrandsWithMembers(
  paginationInput?: PaginationInput,
): Promise<AdminBrandsPage> {
  const admin = createAdminClient();
  const range = toSupabaseRange(paginationInput);

  const { data, error } = await admin
    .from("brands")
    .select("id, name, industry, website, status, created_at")
    .order("created_at", { ascending: false })
    .range(range.from, range.to + 1);

  if (error) {
    throw error;
  }

  const paginated = paginatedRows((data ?? []) as BrandRow[], range);
  const brands = paginated.rows;

  if (brands.length === 0) {
    return { brands: [], brains: [], pagination: paginated.pagination };
  }

  const brandIds = brands.map((brand) => brand.id);

  const { data: membershipData, error: membershipError } = await admin
    .from("brand_memberships")
    .select("id, brand_id, user_id, role, status, created_at")
    .in("brand_id", brandIds)
    .eq("status", "ACTIVE")
    .order("created_at", { ascending: true });

  if (membershipError) {
    throw membershipError;
  }

  const brainBuildByBrand = await getBrainBuildSchedulesForBrands(brandIds);

  const memberships = (membershipData ?? []) as MembershipRow[];
  const userIds = Array.from(new Set(memberships.map((row) => row.user_id)));

  const profiles = new Map<string, ProfileRow>();
  if (userIds.length > 0) {
    const { data: profileData, error: profileError } = await admin
      .from("users_profile")
      .select("id, email, full_name")
      .in("id", userIds);

    if (profileError) {
      throw profileError;
    }

    for (const profile of (profileData ?? []) as ProfileRow[]) {
      profiles.set(profile.id, profile);
    }
  }

  const membersByBrand = new Map<string, AdminBrandMember[]>();
  for (const membership of memberships) {
    const profile = profiles.get(membership.user_id);
    const member: AdminBrandMember = {
      membershipId: membership.id,
      userId: membership.user_id,
      email: profile?.email ?? "Unknown user",
      fullName: profile?.full_name ?? null,
      role: membership.role,
      status: membership.status,
      createdAt: membership.created_at,
      projectId: null,
      projectName: null,
    };
    const existing = membersByBrand.get(membership.brand_id);
    if (existing) {
      existing.push(member);
    } else {
      membersByBrand.set(membership.brand_id, [member]);
    }
  }

  const projectsByBrand = new Map<string, AdminBrandSummary["projects"]>();
  const { data: projectData, error: projectError } = await admin
    .from("campaign_pilots")
    .select("id, brand_id, name")
    .in("brand_id", brandIds)
    .neq("lifecycle_status", "ARCHIVED")
    .order("name", { ascending: true });

  if (
    projectError &&
    !isMissingTableError(projectError) &&
    !isMissingRelationInSchemaCacheError(projectError)
  ) {
    throw projectError;
  }

  for (const project of (projectData ?? []) as Array<{
    id: string;
    brand_id: string;
    name: string;
  }>) {
    const existing = projectsByBrand.get(project.brand_id) ?? [];
    existing.push({
      id: project.id,
      name: project.name,
      brandId: project.brand_id,
    });
    projectsByBrand.set(project.brand_id, existing);
  }

  const membershipIds = memberships.map((membership) => membership.id);
  if (membershipIds.length > 0) {
    const { data: assignmentData, error: assignmentError } = await admin
      .from("brand_member_project_assignments")
      .select("membership_id, campaign_pilot_id, campaign_pilots(name)")
      .in("membership_id", membershipIds);

    if (
      assignmentError &&
      !isMissingTableError(assignmentError) &&
      !isMissingRelationInSchemaCacheError(assignmentError)
    ) {
      throw assignmentError;
    }

    const assignmentByMembership = new Map<
      string,
      { projectId: string; projectName: string | null }
    >();
    for (const row of (assignmentData ?? []) as Array<{
      membership_id: string;
      campaign_pilot_id: string;
      campaign_pilots: { name: string } | { name: string }[] | null;
    }>) {
      const project = Array.isArray(row.campaign_pilots)
        ? row.campaign_pilots[0]
        : row.campaign_pilots;
      assignmentByMembership.set(row.membership_id, {
        projectId: row.campaign_pilot_id,
        projectName: project?.name ?? null,
      });
    }

    for (const members of membersByBrand.values()) {
      for (const member of members) {
        const assignment = assignmentByMembership.get(member.membershipId);
        if (!assignment) continue;
        member.projectId = assignment.projectId;
        member.projectName = assignment.projectName;
      }
    }
  }

  const { data: brainRows, error: brainError } = await admin
    .from("brands")
    .select("id, name")
    .order("name", { ascending: true });
  if (brainError) throw brainError;

  return {
    brains: ((brainRows ?? []) as Array<{ id: string; name: string }>).map(
      (brain) => ({ id: brain.id, name: brain.name }),
    ),
    brands: brands.map((brand): AdminBrandSummary => {
      const members = membersByBrand.get(brand.id) ?? [];
      return {
        id: brand.id,
        name: brand.name,
        industry: brand.industry,
        website: brand.website,
        status: brand.status,
        createdAt: brand.created_at,
        members,
        projects: projectsByBrand.get(brand.id) ?? [],
        memberCount: members.length,
        ownerCount: members.filter((member) => member.role === "OWNER").length,
        brainBuild: brainBuildByBrand.get(brand.id) ?? null,
      };
    }),
    pagination: paginated.pagination,
  };
}
