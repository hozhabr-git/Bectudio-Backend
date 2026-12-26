"use server";

import { revalidatePath } from "next/cache";

import { campaignStudioAssignableAgent } from "@/features/agents/catalog/schema";
import { requirePlatformOwner } from "@/features/auth/queries";
import { normalizeWebsite } from "@/features/brands/create-brand/schema";
import {
  type BrandAdminActionState,
  demoteRole,
  isBrandMembershipRole,
  brandRoleLabel,
  promoteRole,
  validateAddBrandMemberFormData,
} from "@/features/admin/brands/types";
import { logAudit } from "@/lib/audit/logAudit";
import { logServerError } from "@/lib/logging/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isMissingRelationInSchemaCacheError,
  isMissingTableError,
} from "@/lib/supabase/errors";

function errorState(message: string): BrandAdminActionState {
  return { status: "error", message };
}

function successState(message: string): BrandAdminActionState {
  return { status: "success", message };
}

function formString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

// Count the brand's remaining active owners. Used to block actions that would
// leave a brand with nobody able to manage it (an orphaned workspace).
async function countActiveOwners(
  admin: ReturnType<typeof createAdminClient>,
  brandId: string,
): Promise<number> {
  const { count, error } = await admin
    .from("brand_memberships")
    .select("id", { count: "exact", head: true })
    .eq("brand_id", brandId)
    .eq("role", "OWNER")
    .eq("status", "ACTIVE");
  if (error) throw error;
  return count ?? 0;
}

export async function createBrandAction(
  _previousState: BrandAdminActionState,
  formData: FormData,
): Promise<BrandAdminActionState> {
  const { profile } = await requirePlatformOwner("/admin/brands");

  const name = formString(formData, "brand_name");
  const industry = formString(formData, "industry");
  const websiteInput = formString(formData, "website");
  const ownerEmail = formString(formData, "owner_email").toLowerCase();

  if (!name) {
    return errorState("Enter the brand name.");
  }
  if (name.length > 120) {
    return errorState("Brand name must be 120 characters or fewer.");
  }

  let website: string | null = null;
  if (websiteInput) {
    website = normalizeWebsite(websiteInput);
    if (!website) {
      return errorState("Website must be a valid http or https URL.");
    }
  }

  const admin = createAdminClient();

  try {
    // Optional owner: only attach a membership when the email matches an
    // existing profile, otherwise create the brand and report it back so the
    // owner can be assigned later.
    let ownerProfileId: string | null = null;
    let ownerLookupMissed = false;
    if (ownerEmail) {
      const { data: ownerProfile, error: ownerError } = await admin
        .from("users_profile")
        .select("id")
        .eq("email", ownerEmail)
        .maybeSingle();
      if (ownerError) throw ownerError;
      if (ownerProfile) {
        ownerProfileId = (ownerProfile as { id: string }).id;
      } else {
        ownerLookupMissed = true;
      }
    }

    const { data: brandData, error: brandError } = await admin
      .from("brands")
      .insert({
        name,
        industry: industry || null,
        website,
        status: "CREATED",
        created_by: profile.id,
      })
      .select("id, name")
      .single();
    if (brandError) throw brandError;

    const brand = brandData as { id: string; name: string };

    // Every brand gets a draft intake session so the questionnaire flow has a
    // session to attach answers to (mirrors the create-brand RPC).
    const { error: sessionError } = await admin.from("intake_sessions").insert({
      brand_id: brand.id,
      status: "DRAFT",
      completion_percent: 0,
    });
    if (sessionError) {
      logServerError({
        label: "[admin-brands] intake session create failed",
        error: sessionError,
        metadata: { brandId: brand.id },
      });
    }

    if (ownerProfileId) {
      const { error: membershipError } = await admin
        .from("brand_memberships")
        .insert({
          brand_id: brand.id,
          user_id: ownerProfileId,
          role: "OWNER",
          status: "ACTIVE",
          invited_by: profile.id,
        });
      if (membershipError) {
        logServerError({
          label: "[admin-brands] owner membership create failed",
          error: membershipError,
          metadata: { brandId: brand.id },
        });
        ownerLookupMissed = true;
        ownerProfileId = null;
      }
    }

    await logAudit({
      actorUserId: profile.id,
      actorRole: profile.global_role,
      brandId: brand.id,
      action: "brand_created",
      entityType: "brand",
      entityId: brand.id,
      before: null,
      after: {
        brand: { id: brand.id, name: brand.name, status: "CREATED" },
        created_via: "admin_console",
        owner_user_id: ownerProfileId,
      },
    });

    revalidatePath("/admin/brands");

    if (ownerEmail && ownerLookupMissed) {
      return successState(
        `Brand "${brand.name}" created. No user found for ${ownerEmail} — assign an owner once they register.`,
      );
    }
    if (ownerProfileId) {
      return successState(
        `Brand "${brand.name}" created with ${ownerEmail} as owner.`,
      );
    }
    return successState(`Brand "${brand.name}" created.`);
  } catch (error) {
    logServerError({
      label: "[admin-brands] create failed",
      error,
      metadata: { actor: profile.id },
    });
    return errorState("Brand could not be created.");
  }
}

export async function renameBrandAction(
  _previousState: BrandAdminActionState,
  formData: FormData,
): Promise<BrandAdminActionState> {
  const { profile } = await requirePlatformOwner("/admin/brands");

  const brandId = formString(formData, "brand_id");
  const name = formString(formData, "brand_name");

  if (!brandId) {
    return errorState("Brand reference is missing.");
  }
  if (!name) {
    return errorState("Enter the brand name.");
  }
  if (name.length > 120) {
    return errorState("Brand name must be 120 characters or fewer.");
  }

  const admin = createAdminClient();

  try {
    const { data: brandData, error: brandError } = await admin
      .from("brands")
      .select("id, name")
      .eq("id", brandId)
      .maybeSingle();
    if (brandError) throw brandError;

    const brand = brandData as { id: string; name: string } | null;
    if (!brand) {
      return errorState("Brand could not be found.");
    }
    if (brand.name === name) {
      return successState("Brand name is unchanged.");
    }

    const { error: updateError } = await admin
      .from("brands")
      .update({ name })
      .eq("id", brandId);
    if (updateError) throw updateError;

    await logAudit({
      actorUserId: profile.id,
      actorRole: profile.global_role,
      brandId,
      action: "brand_renamed",
      entityType: "brand",
      entityId: brandId,
      before: { name: brand.name },
      after: { name },
    });

    revalidatePath("/admin/brands");
    return successState(`Brand renamed to "${name}".`);
  } catch (error) {
    logServerError({
      label: "[admin-brands] rename failed",
      error,
      metadata: { brandId, actor: profile.id },
    });
    return errorState("Brand could not be renamed.");
  }
}

export async function changeBrandMemberRoleAction(
  _previousState: BrandAdminActionState,
  formData: FormData,
): Promise<BrandAdminActionState> {
  const { profile } = await requirePlatformOwner("/admin/brands");

  const membershipId = formString(formData, "membership_id");
  const brandId = formString(formData, "brand_id");
  const direction = formString(formData, "direction");

  if (!membershipId || !brandId) {
    return errorState("Member reference is missing.");
  }
  if (direction !== "promote" && direction !== "demote") {
    return errorState("Choose a valid role change.");
  }

  const admin = createAdminClient();

  try {
    const { data: membershipData, error: membershipError } = await admin
      .from("brand_memberships")
      .select("id, brand_id, user_id, role, status")
      .eq("id", membershipId)
      .eq("brand_id", brandId)
      .maybeSingle();
    if (membershipError) throw membershipError;

    const membership = membershipData as
      | { id: string; brand_id: string; user_id: string; role: string }
      | null;
    if (!membership) {
      return errorState("Membership could not be found.");
    }

    if (!isBrandMembershipRole(membership.role)) {
      return errorState(
        `This member has an unrecognized role (${membership.role}) and can't be changed here.`,
      );
    }

    const targetRole =
      direction === "promote"
        ? promoteRole(membership.role)
        : demoteRole(membership.role);

    if (!targetRole) {
      return errorState(
        direction === "promote"
          ? "This member is already at the highest role."
          : "This member is already at the lowest role.",
      );
    }

    // Never demote the last owner — it would leave the brand unmanageable.
    if (direction === "demote" && membership.role === "OWNER") {
      const owners = await countActiveOwners(admin, brandId);
      if (owners <= 1) {
        return errorState(
          "Can't demote the only owner. Promote another member to owner first.",
        );
      }
    }

    const { error: updateError } = await admin
      .from("brand_memberships")
      .update({ role: targetRole })
      .eq("id", membershipId)
      .eq("brand_id", brandId);

    if (updateError) {
      if ((updateError as { code?: string }).code === "23505") {
        return errorState("This user already holds the target role.");
      }
      throw updateError;
    }

    await logAudit({
      actorUserId: profile.id,
      actorRole: profile.global_role,
      brandId,
      action: "brand_member_role_changed",
      entityType: "brand_membership",
      entityId: membershipId,
      before: { role: membership.role, user_id: membership.user_id },
      after: { role: targetRole, direction },
    });

    revalidatePath("/admin/brands");
    return successState(
      `Role updated to ${brandRoleLabel(targetRole)}.`,
    );
  } catch (error) {
    logServerError({
      label: "[admin-brands] role change failed",
      error,
      metadata: { membershipId, brandId, direction },
    });
    return errorState("Role could not be updated.");
  }
}

export async function removeBrandMemberAction(
  _previousState: BrandAdminActionState,
  formData: FormData,
): Promise<BrandAdminActionState> {
  const { profile } = await requirePlatformOwner("/admin/brands");

  const membershipId = formString(formData, "membership_id");
  const brandId = formString(formData, "brand_id");

  if (!membershipId || !brandId) {
    return errorState("Member reference is missing.");
  }

  const admin = createAdminClient();

  try {
    const { data: membershipData, error: membershipError } = await admin
      .from("brand_memberships")
      .select("id, brand_id, user_id, role")
      .eq("id", membershipId)
      .eq("brand_id", brandId)
      .maybeSingle();
    if (membershipError) throw membershipError;

    const membership = membershipData as
      | { id: string; user_id: string; role: string }
      | null;
    if (!membership) {
      return errorState("Membership could not be found.");
    }

    // Removing the last owner would orphan the brand.
    if (membership.role === "OWNER") {
      const owners = await countActiveOwners(admin, brandId);
      if (owners <= 1) {
        return errorState(
          "Can't remove the only owner. Promote another member first, or delete the brand.",
        );
      }
    }

    const { error: deleteError } = await admin
      .from("brand_memberships")
      .delete()
      .eq("id", membershipId)
      .eq("brand_id", brandId);
    if (deleteError) throw deleteError;

    await logAudit({
      actorUserId: profile.id,
      actorRole: profile.global_role,
      brandId,
      action: "brand_member_removed",
      entityType: "brand_membership",
      entityId: membershipId,
      before: { role: membership.role, user_id: membership.user_id },
      after: null,
    });

    revalidatePath("/admin/brands");
    return successState("Member removed from the brand.");
  } catch (error) {
    logServerError({
      label: "[admin-brands] member remove failed",
      error,
      metadata: { membershipId, brandId },
    });
    return errorState("Member could not be removed.");
  }
}

export async function assignMemberBrainAction(
  _previousState: BrandAdminActionState,
  formData: FormData,
): Promise<BrandAdminActionState> {
  const { profile } = await requirePlatformOwner("/admin/brands");

  const membershipId = formString(formData, "membership_id");
  const brandId = formString(formData, "brand_id");
  const nextBrandId = formString(formData, "next_brand_id");

  if (!membershipId || !brandId || !nextBrandId) {
    return errorState("Choose a brain for this member.");
  }
  if (nextBrandId === brandId) {
    return successState("This member is already assigned to that brain.");
  }

  const admin = createAdminClient();

  try {
    const { data: membershipData, error: membershipError } = await admin
      .from("brand_memberships")
      .select("id, brand_id, user_id, role")
      .eq("id", membershipId)
      .eq("brand_id", brandId)
      .eq("status", "ACTIVE")
      .maybeSingle();
    if (membershipError) throw membershipError;

    const membership = membershipData as
      | { id: string; user_id: string; role: string }
      | null;
    if (!membership) {
      return errorState("Membership could not be found.");
    }

    if (membership.role === "OWNER") {
      const owners = await countActiveOwners(admin, brandId);
      if (owners <= 1) {
        return errorState(
          "Can't move the only owner. Promote another member first.",
        );
      }
    }

    const { data: nextBrandData, error: nextBrandError } = await admin
      .from("brands")
      .select("id, name")
      .eq("id", nextBrandId)
      .maybeSingle();
    if (nextBrandError) throw nextBrandError;
    const nextBrand = nextBrandData as { id: string; name: string } | null;
    if (!nextBrand) {
      return errorState("That brain could not be found.");
    }

    const { data: existingOnTarget, error: existingError } = await admin
      .from("brand_memberships")
      .select("id")
      .eq("brand_id", nextBrandId)
      .eq("user_id", membership.user_id)
      .eq("status", "ACTIVE")
      .limit(1);
    if (existingError) throw existingError;
    if ((existingOnTarget ?? []).length > 0) {
      return errorState("This user is already a member of that brain.");
    }

    const { error: updateError } = await admin
      .from("brand_memberships")
      .update({ brand_id: nextBrandId })
      .eq("id", membershipId)
      .eq("brand_id", brandId);
    if (updateError) {
      if ((updateError as { code?: string }).code === "23505") {
        return errorState("This user is already a member of that brain.");
      }
      throw updateError;
    }

    const { error: assignmentError } = await admin
      .from("brand_member_project_assignments")
      .delete()
      .eq("membership_id", membershipId);
    if (
      assignmentError &&
      !isMissingTableError(assignmentError) &&
      !isMissingRelationInSchemaCacheError(assignmentError)
    ) {
      throw assignmentError;
    }

    await logAudit({
      actorUserId: profile.id,
      actorRole: profile.global_role,
      brandId: nextBrandId,
      action: "brand_member_brain_changed",
      entityType: "brand_membership",
      entityId: membershipId,
      before: { brand_id: brandId, user_id: membership.user_id },
      after: { brand_id: nextBrandId, brain: nextBrand.name },
    });

    revalidatePath("/admin/brands");
    revalidatePath("/home");
    revalidatePath("/campaign-studio", "layout");

    return successState(`Assigned to ${nextBrand.name}.`);
  } catch (error) {
    logServerError({
      label: "[admin-brands] brain assignment failed",
      error,
      metadata: { membershipId, brandId, nextBrandId },
    });
    return errorState("Brain assignment could not be saved.");
  }
}

async function findAuthUserIdByEmail(
  admin: ReturnType<typeof createAdminClient>,
  email: string,
) {
  let page = 1;
  const perPage = 200;

  while (page <= 20) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error) throw error;

    const match = data.users.find(
      (user) => user.email?.trim().toLowerCase() === email,
    );
    if (match) return match.id;
    if (data.users.length < perPage) return null;
    page += 1;
  }

  return null;
}

function isExistingAuthUserError(error: { message?: string } | null) {
  const message = error?.message?.toLowerCase() ?? "";
  return message.includes("already") && message.includes("registered");
}

export async function addBrandMemberAction(
  _previousState: BrandAdminActionState,
  formData: FormData,
): Promise<BrandAdminActionState> {
  const { profile } = await requirePlatformOwner("/admin/brands");
  const validation = validateAddBrandMemberFormData(formData);

  if (validation.error || !validation.data) {
    return errorState(validation.error ?? "Enter the member details.");
  }

  const { brandId, email, password, fullName, role, assignment, projectId } =
    validation.data;
  const admin = createAdminClient();

  try {
    const { data: brandData, error: brandError } = await admin
      .from("brands")
      .select("id, name")
      .eq("id", brandId)
      .maybeSingle();
    if (brandError) throw brandError;
    if (!brandData) {
      return errorState("Brand could not be found.");
    }

    const { data: existingProfile, error: profileLookupError } = await admin
      .from("users_profile")
      .select("id, auth_user_id")
      .eq("email", email)
      .maybeSingle();
    if (profileLookupError) throw profileLookupError;

    let profileId = (existingProfile as { id: string } | null)?.id ?? null;
    let authUserId =
      (existingProfile as { auth_user_id: string } | null)?.auth_user_id ??
      null;
    let createdAccount = false;

    let existingMembershipId: string | null = null;
    if (profileId && assignment !== "none") {
      const { data: membershipData, error: membershipLookupError } = await admin
        .from("brand_memberships")
        .select("id")
        .eq("brand_id", brandId)
        .eq("user_id", profileId)
        .eq("status", "ACTIVE")
        .limit(1);
      if (membershipLookupError) throw membershipLookupError;
      existingMembershipId =
        (membershipData?.[0] as { id: string } | undefined)?.id ?? null;
    }

    if (authUserId) {
      const { error: updateError } = await admin.auth.admin.updateUserById(
        authUserId,
        {
          password,
          email_confirm: true,
          user_metadata: { full_name: fullName },
        },
      );
      if (updateError) {
        return errorState(updateError.message || "The password could not be set.");
      }
    } else {
      const { data: created, error: createError } =
        await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { full_name: fullName },
        });

      if (createError || !created.user) {
        if (!isExistingAuthUserError(createError)) {
          return errorState(
            createError?.message || "The account could not be created.",
          );
        }
        authUserId = await findAuthUserIdByEmail(admin, email);
        if (!authUserId) {
          return errorState("That email is already registered.");
        }
        const { error: updateError } = await admin.auth.admin.updateUserById(
          authUserId,
          {
            password,
            email_confirm: true,
            user_metadata: { full_name: fullName },
          },
        );
        if (updateError) {
          return errorState(updateError.message || "The password could not be set.");
        }
      } else {
        authUserId = created.user.id;
        createdAccount = true;
      }
    }

    const { data: savedProfile, error: profileError } = await admin
      .from("users_profile")
      .upsert(
        {
          auth_user_id: authUserId,
          email,
          full_name: fullName,
          ...(profileId ? {} : { global_role: "REGISTERED_USER" }),
          updated_at: new Date().toISOString(),
        },
        { onConflict: "auth_user_id" },
      )
      .select("id")
      .single();
    if (profileError) throw profileError;
    profileId = (savedProfile as { id: string }).id;

    let membershipId = existingMembershipId;
    if (assignment !== "none" && !membershipId) {
      const { data: membership, error: membershipError } = await admin
        .from("brand_memberships")
        .insert({
          brand_id: brandId,
          user_id: profileId,
          role,
          status: "ACTIVE",
          invited_by: profile.id,
        })
        .select("id")
        .single();
      if (membershipError) {
        if ((membershipError as { code?: string }).code === "23505") {
          return errorState(`${email} is already a member of this brand.`);
        }
        throw membershipError;
      }
      membershipId = (membership as { id: string }).id;
    }

    let projectName: string | null = null;
    if (assignment === "project" && profileId && membershipId && projectId) {
      const { data: project, error: projectLookupError } = await admin
        .from("campaign_pilots")
        .select("id, name, brand_id")
        .eq("id", projectId)
        .eq("brand_id", brandId)
        .neq("lifecycle_status", "ARCHIVED")
        .maybeSingle();
      if (projectLookupError) throw projectLookupError;
      if (!project) {
        return errorState("Choose a project from this brain.");
      }
      projectName = (project as { name: string }).name;

      const { error: assignmentError } = await admin
        .from("brand_member_project_assignments")
        .upsert(
          {
            membership_id: membershipId,
            campaign_pilot_id: projectId,
          },
          { onConflict: "membership_id" },
        );
      if (assignmentError) throw assignmentError;

      const { data: agent, error: agentError } = await admin
        .from("agents")
        .select("id")
        .eq("key", campaignStudioAssignableAgent.key)
        .eq("is_active", true)
        .maybeSingle();
      if (agentError) throw agentError;
      if (!agent) {
        return errorState("Campaign Studio is not available to assign yet.");
      }

      const { error: overrideError } = await admin
        .from("user_agent_overrides")
        .upsert(
          {
            brand_id: brandId,
            user_id: profileId,
            agent_id: (agent as { id: string }).id,
            is_enabled: true,
            updated_by: profile.id,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "brand_id,user_id,agent_id" },
        );
      if (overrideError) throw overrideError;
    }

    await logAudit({
      actorUserId: profile.id,
      actorRole: profile.global_role,
      brandId: assignment === "none" ? null : brandId,
      action: "brand_member_added",
      entityType: assignment === "none" ? "users_profile" : "brand_membership",
      entityId: membershipId ?? profileId,
      before: null,
      after: {
        user_id: profileId,
        email,
        full_name: fullName,
        role: assignment === "none" ? null : role,
        assignment,
        created_account: createdAccount,
      },
    });

    revalidatePath("/admin/brands");
    revalidatePath("/admin/agent-access");
    revalidatePath("/home");
    revalidatePath("/campaign-studio", "layout");

    const roleLabel = brandRoleLabel(role);
    const brainName = (brandData as { name: string }).name;
    if (assignment === "none") {
      return successState(
        `Created ${fullName} (${email}) with no brain or project. They will see the access key box after signing in.`,
      );
    }
    if (assignment === "project") {
      return successState(
        `Added ${fullName} (${email}) as ${roleLabel}. Brain: ${brainName}. Project: ${projectName ?? "selected project"}.`,
      );
    }
    return successState(
      `Added ${fullName} (${email}) as ${roleLabel}. Brain: ${brainName}.`,
    );
  } catch (error) {
    logServerError({
      label: "[admin-brands] add member failed",
      error,
      metadata: { brandId, actor: profile.id },
    });
    return errorState("Member could not be added.");
  }
}

export async function deleteBrandAction(
  _previousState: BrandAdminActionState,
  formData: FormData,
): Promise<BrandAdminActionState> {
  const { profile } = await requirePlatformOwner("/admin/brands");

  const brandId = formString(formData, "brand_id");
  const confirmName = formString(formData, "confirm_name");

  if (!brandId) {
    return errorState("Brand reference is missing.");
  }

  const admin = createAdminClient();

  try {
    const { data: brandData, error: brandError } = await admin
      .from("brands")
      .select("id, name")
      .eq("id", brandId)
      .maybeSingle();
    if (brandError) throw brandError;

    const brand = brandData as { id: string; name: string } | null;
    if (!brand) {
      return errorState("Brand could not be found.");
    }

    // Type-to-confirm: the typed name must match exactly. Guards against
    // deleting the wrong brand from a long list.
    if (confirmName !== brand.name) {
      return errorState("The typed brand name does not match.");
    }

    // Campaign documents, campaign brain inputs, and the brand knowledge
    // brain do not cascade cleanly from brands. The database function removes
    // those rows, then the brand.
    const { error: deleteError } = await admin.rpc("delete_brand_with_brain", {
      p_brand_id: brandId,
    });
    if (deleteError) throw deleteError;

    // The brand row is gone, so this audit entry can't reference brand_id (FK).
    // Record the id in entity_id / after_json instead.
    await logAudit({
      actorUserId: profile.id,
      actorRole: profile.global_role,
      brandId: null,
      action: "brand_deleted",
      entityType: "brand",
      entityId: brandId,
      before: { id: brandId, name: brand.name },
      after: { deleted_via: "admin_console" },
    });

    revalidatePath("/admin/brands");
    return successState(`Brand "${brand.name}" was permanently deleted.`);
  } catch (error) {
    logServerError({
      label: "[admin-brands] delete failed",
      error,
      metadata: { brandId, actor: profile.id },
    });
    const detail =
      error &&
      typeof error === "object" &&
      "message" in error &&
      typeof error.message === "string"
        ? error.message.trim()
        : "";
    return errorState(
      detail ? `Brand could not be deleted. ${detail}` : "Brand could not be deleted.",
    );
  }
}
