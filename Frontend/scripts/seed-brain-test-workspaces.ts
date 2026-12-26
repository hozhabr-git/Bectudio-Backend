import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function requiredEnv(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}

const ADMIN = {
  email: "qa-admin@bextudio.test",
  password: "Bextudio-Admin-QA!2026",
  fullName: "Bextudio QA Admin",
} as const;

const BRANDS = [
  {
    ownerEmail: "qa-owner-01@bextudio.test",
    slug: "northstar-coffee-lab",
    expectedBrandId: "f4f65cb8-a8fe-411c-8043-93bec925f3f6",
  },
  {
    ownerEmail: "qa-owner-02@bextudio.test",
    slug: "atlas-urban-living",
    expectedBrandId: "9ad12b2f-9e92-4724-a621-b49e97d6c912",
  },
  {
    ownerEmail: "qa-owner-03@bextudio.test",
    slug: "luma-wellness-studio",
    expectedBrandId: "8ecead2b-850f-4ed6-ba4e-e8c5742ee905",
  },
] as const;

const CITY_DISTRICTS = [
  ["CITY_SLOGAN", "01-city-slogan.pdf"],
  ["SHARED_EXPERIENCE", "02-shared-experience.pdf"],
  ["RELEVANT_TOUCHPOINTS", "03-relevant-touchpoints.pdf"],
  ["STRATEGIC_RESOURCES", "04-strategic-resources.pdf"],
  ["REVENUE_MODEL", "05-revenue-model.pdf"],
  ["CITIZEN_PERSONA", "06-citizen-persona.pdf"],
  ["PERSONAL_HABITS", "07-personal-habits.pdf"],
  ["COMMUNICATIONS", "08-communications.pdf"],
  ["ATTRACTION_TO_THE_CITY", "09-attraction-to-the-city.pdf"],
  ["EXIT_FROM_THE_CITY", "10-exit-from-the-city.pdf"],
  ["PURPOSE", "11-purpose.pdf"],
  ["FRAMEWORK", "12-framework.pdf"],
  ["SUCCESS_DEFINITION", "13-success-definition.pdf"],
  ["ENEMIES_BARRIERS", "14-enemies-barriers.pdf"],
  ["CITY_HEROES", "15-city-heroes.pdf"],
] as const;

const AESTHETICS = [
  ["VISUAL_DIRECTION", "visual-direction.pdf"],
  ["COLOR_TYPE_SYSTEM", "color-type-system.pdf"],
  ["ASSET_LIBRARY", "asset-library.pdf"],
] as const;

type AdminClient = SupabaseClient;

async function ensureAdmin(admin: AdminClient) {
  const { data: listed, error: listError } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  if (listError) throw listError;

  let authUser = listed.users.find(
    (user) => user.email?.toLowerCase() === ADMIN.email,
  );
  if (authUser) {
    const { data, error } = await admin.auth.admin.updateUserById(authUser.id, {
      password: ADMIN.password,
      email_confirm: true,
      user_metadata: { full_name: ADMIN.fullName, test_account: true },
    });
    if (error) throw error;
    authUser = data.user;
  } else {
    const { data, error } = await admin.auth.admin.createUser({
      email: ADMIN.email,
      password: ADMIN.password,
      email_confirm: true,
      user_metadata: { full_name: ADMIN.fullName, test_account: true },
    });
    if (error) throw error;
    authUser = data.user;
  }

  const { data: profile, error: profileError } = await admin
    .from("users_profile")
    .upsert(
      {
        auth_user_id: authUser.id,
        email: ADMIN.email,
        full_name: ADMIN.fullName,
        global_role: "PLATFORM_OWNER",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "auth_user_id" },
    )
    .select("id")
    .single();
  if (profileError) throw profileError;

  return { authUserId: authUser.id, profileId: profile.id as string };
}

async function findWorkspace(admin: AdminClient, ownerEmail: string) {
  const { data: profile, error: profileError } = await admin
    .from("users_profile")
    .select("id, email")
    .eq("email", ownerEmail)
    .single();
  if (profileError) throw profileError;

  const { data: membership, error: membershipError } = await admin
    .from("brand_memberships")
    .select("brand_id, brands(id, name)")
    .eq("user_id", profile.id)
    .eq("role", "OWNER")
    .eq("status", "ACTIVE")
    .single();
  if (membershipError) throw membershipError;

  const related = Array.isArray(membership.brands)
    ? membership.brands[0]
    : membership.brands;
  if (!related) throw new Error(`No active brand for ${ownerEmail}`);

  return {
    ownerProfileId: profile.id as string,
    brandId: membership.brand_id as string,
    brandName: related.name as string,
  };
}

async function lockQuestionnaire(
  admin: AdminClient,
  brandId: string,
  ownerProfileId: string,
) {
  const { data: session, error: sessionError } = await admin
    .from("intake_sessions")
    .select("id, status, completion_percent")
    .eq("brand_id", brandId)
    .order("created_at", { ascending: false })
    .limit(1)
    .single();
  if (sessionError) throw sessionError;
  if (Number(session.completion_percent) !== 100) {
    throw new Error(`Questionnaire is not complete for ${brandId}`);
  }

  const now = new Date().toISOString();
  if (session.status !== "LOCKED") {
    const { error } = await admin
      .from("intake_sessions")
      .update({
        status: "LOCKED",
        locked_at: now,
        locked_by: ownerProfileId,
        updated_at: now,
      })
      .eq("id", session.id);
    if (error) throw error;
  }

  const { data: existingSnapshot, error: snapshotLookupError } = await admin
    .from("intake_snapshots")
    .select("id")
    .eq("session_id", session.id)
    .limit(1)
    .maybeSingle();
  if (snapshotLookupError) throw snapshotLookupError;

  if (!existingSnapshot) {
    const { data: answers, error: answersError } = await admin
      .from("intake_answers")
      .select("question_id, value, questions(key, question_text)")
      .eq("session_id", session.id);
    if (answersError) throw answersError;

    const { error } = await admin.from("intake_snapshots").insert({
      session_id: session.id,
      brand_id: brandId,
      snapshot_json: {
        version: 1,
        source: "qa-brain-test-seed",
        generated_at: now,
        answers,
      },
    });
    if (error) throw error;
  }
}

async function uploadAndAttach({
  admin,
  brandId,
  localPath,
  attach,
}: {
  admin: AdminClient;
  brandId: string;
  localPath: string;
  attach: (args: {
    fileId: string;
    storagePath: string;
    originalName: string;
    sizeBytes: number;
  }) => Promise<void>;
}) {
  const fileId = randomUUID();
  const originalName = `qa-${path.basename(localPath)}`;
  const storagePath = `${brandId}/${fileId}/${originalName}`;
  const bytes = await readFile(localPath);

  const { error: uploadError } = await admin.storage
    .from("bextudio-files")
    .upload(storagePath, bytes, {
      contentType: "application/pdf",
      upsert: false,
    });
  if (uploadError) throw uploadError;

  try {
    await attach({
      fileId,
      storagePath,
      originalName,
      sizeBytes: bytes.byteLength,
    });
  } catch (error) {
    await admin.storage.from("bextudio-files").remove([storagePath]);
    throw error;
  }

  return fileId;
}

async function approveAndPromote(
  admin: AdminClient,
  table: string,
  rowId: string,
  fileId: string,
  ownerProfileId: string,
  adminProfileId: string,
) {
  const now = new Date().toISOString();
  const { error: approvalError } = await admin
    .from(table)
    .update({
      status: "APPROVED",
      approved_by: ownerProfileId,
      approved_at: now,
      updated_at: now,
    })
    .eq("id", rowId);
  if (approvalError) throw approvalError;

  const { error: promoteError } = await admin.rpc("promote_document_to_rag", {
    p_file_id: fileId,
    p_actor_id: adminProfileId,
  });
  if (promoteError) throw promoteError;
}

async function ensureReviewDeliverable({
  admin,
  brandId,
  ownerProfileId,
  adminProfileId,
  workflow,
  table,
  discriminator,
  localPath,
}: {
  admin: AdminClient;
  brandId: string;
  ownerProfileId: string;
  adminProfileId: string;
  workflow: string;
  table: string;
  discriminator?: { column: string; value: string };
  localPath: string;
}) {
  let query = admin
    .from(table)
    .select("id, file_id, status")
    .eq("brand_id", brandId);
  if (discriminator) query = query.eq(discriminator.column, discriminator.value);
  const { data: existing, error: lookupError } = await query.maybeSingle();
  if (lookupError) throw lookupError;

  let rowId = existing?.id as string | undefined;
  let fileId = existing?.file_id as string | undefined;
  if (!fileId) {
    fileId = await uploadAndAttach({
      admin,
      brandId,
      localPath,
      attach: async ({ fileId, storagePath, originalName, sizeBytes }) => {
        const { data, error } = await admin.rpc("attach_review_deliverable", {
          p_workflow: workflow,
          p_brand_id: brandId,
          p_profile_id: ownerProfileId,
          p_file_id: fileId,
          p_storage_path: storagePath,
          p_original_name: originalName,
          p_mime_type: "application/pdf",
          p_size_bytes: sizeBytes,
          p_storyline: false,
        });
        if (error) throw error;
        rowId = data?.[0]?.report_id as string | undefined;
      },
    });
  }
  if (!rowId) {
    let rowQuery = admin.from(table).select("id").eq("brand_id", brandId);
    if (discriminator) {
      rowQuery = rowQuery.eq(discriminator.column, discriminator.value);
    }
    const { data, error } = await rowQuery.single();
    if (error) throw error;
    rowId = data.id as string;
  }

  await approveAndPromote(
    admin,
    table,
    rowId,
    fileId,
    ownerProfileId,
    adminProfileId,
  );
  return fileId;
}

async function ensureCityDeliverable({
  admin,
  brandId,
  ownerProfileId,
  adminProfileId,
  districtKey,
  localPath,
}: {
  admin: AdminClient;
  brandId: string;
  ownerProfileId: string;
  adminProfileId: string;
  districtKey: string;
  localPath: string;
}) {
  const { data: existing, error: lookupError } = await admin
    .from("city_model_district_files")
    .select("id, file_id, status")
    .eq("brand_id", brandId)
    .eq("district_key", districtKey)
    .maybeSingle();
  if (lookupError) throw lookupError;

  let rowId = existing?.id as string | undefined;
  let fileId = existing?.file_id as string | undefined;
  if (!fileId) {
    fileId = await uploadAndAttach({
      admin,
      brandId,
      localPath,
      attach: async ({ fileId, storagePath, originalName, sizeBytes }) => {
        const { data, error } = await admin.rpc(
          "attach_city_model_district_file",
          {
            p_brand_id: brandId,
            p_district_key: districtKey,
            p_profile_id: ownerProfileId,
            p_file_id: fileId,
            p_storage_path: storagePath,
            p_original_name: originalName,
            p_mime_type: "application/pdf",
            p_size_bytes: sizeBytes,
          },
        );
        if (error) throw error;
        rowId = data?.[0]?.deliverable_id as string | undefined;
      },
    });
  }
  if (!rowId) throw new Error(`Missing city deliverable row for ${districtKey}`);

  await approveAndPromote(
    admin,
    "city_model_district_files",
    rowId,
    fileId,
    ownerProfileId,
    adminProfileId,
  );
  return fileId;
}

async function verifyBrand(admin: AdminClient, brandId: string) {
  const [session, stakeholder, futures, city, aesthetics, knowledge] =
    await Promise.all([
      admin
        .from("intake_sessions")
        .select("status")
        .eq("brand_id", brandId)
        .order("created_at", { ascending: false })
        .limit(1)
        .single(),
      admin
        .from("stakeholder_interview_reports")
        .select("id", { count: "exact", head: true })
        .eq("brand_id", brandId)
        .eq("status", "APPROVED"),
      admin
        .from("futures_research_reports")
        .select("id", { count: "exact", head: true })
        .eq("brand_id", brandId)
        .eq("status", "APPROVED"),
      admin
        .from("city_model_district_files")
        .select("id", { count: "exact", head: true })
        .eq("brand_id", brandId)
        .eq("status", "APPROVED"),
      admin
        .from("aesthetics_deliverables")
        .select("id", { count: "exact", head: true })
        .eq("brand_id", brandId)
        .eq("status", "APPROVED"),
      admin
        .from("knowledge_files")
        .select("id", { count: "exact", head: true })
        .eq("brand_id", brandId)
        .eq("rag_status", "RAG_APPROVED"),
    ]);

  for (const result of [session, stakeholder, futures, city, aesthetics, knowledge]) {
    if (result.error) throw result.error;
  }
  const summary = {
    intake: session.data?.status ?? null,
    stakeholder: stakeholder.count ?? 0,
    futures: futures.count ?? 0,
    city: city.count ?? 0,
    aesthetics: aesthetics.count ?? 0,
    ragApproved: knowledge.count ?? 0,
  };
  if (
    summary.intake !== "LOCKED" ||
    summary.stakeholder !== 1 ||
    summary.futures !== 1 ||
    summary.city !== 15 ||
    summary.aesthetics !== 3 ||
    summary.ragApproved !== 20
  ) {
    throw new Error(`Verification failed for ${brandId}: ${JSON.stringify(summary)}`);
  }
  return summary;
}

async function main() {
  const url = requiredEnv("NEXT_PUBLIC_SUPABASE_URL");
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    requiredEnv("SUPABASE_ROLE_KEY");
  const admin = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const repoRoot = path.resolve(import.meta.dirname, "..");
  const pdfRoot = path.join(repoRoot, "output", "pdf", "brain-test");

  const adminIdentity = await ensureAdmin(admin);
  console.log(`Admin ready: ${ADMIN.email}`);

  const results = [];
  let completedFiles = 0;
  for (const brandConfig of BRANDS) {
    const workspace = await findWorkspace(admin, brandConfig.ownerEmail);
    if (workspace.brandId !== brandConfig.expectedBrandId) {
      throw new Error(`Unexpected brand binding for ${brandConfig.ownerEmail}`);
    }
    await lockQuestionnaire(
      admin,
      workspace.brandId,
      workspace.ownerProfileId,
    );

    const base = path.join(pdfRoot, brandConfig.slug);
    await ensureReviewDeliverable({
      admin,
      brandId: workspace.brandId,
      ownerProfileId: workspace.ownerProfileId,
      adminProfileId: adminIdentity.profileId,
      workflow: "STAKEHOLDER_INTERVIEWS",
      table: "stakeholder_interview_reports",
      localPath: path.join(base, "stakeholder-interviews.pdf"),
    });
    completedFiles += 1;
    await ensureReviewDeliverable({
      admin,
      brandId: workspace.brandId,
      ownerProfileId: workspace.ownerProfileId,
      adminProfileId: adminIdentity.profileId,
      workflow: "FUTURES_RESEARCH",
      table: "futures_research_reports",
      localPath: path.join(base, "futures-research.pdf"),
    });
    completedFiles += 1;

    for (const [districtKey, filename] of CITY_DISTRICTS) {
      await ensureCityDeliverable({
        admin,
        brandId: workspace.brandId,
        ownerProfileId: workspace.ownerProfileId,
        adminProfileId: adminIdentity.profileId,
        districtKey,
        localPath: path.join(base, "city-model", filename),
      });
      completedFiles += 1;
      if (completedFiles % 10 === 0) {
        console.log(`Uploaded, approved, and promoted ${completedFiles}/60 PDFs`);
      }
    }

    for (const [kind, filename] of AESTHETICS) {
      await ensureReviewDeliverable({
        admin,
        brandId: workspace.brandId,
        ownerProfileId: workspace.ownerProfileId,
        adminProfileId: adminIdentity.profileId,
        workflow: kind,
        table: "aesthetics_deliverables",
        discriminator: { column: "kind", value: kind },
        localPath: path.join(base, "aesthetics", filename),
      });
      completedFiles += 1;
    }

    const today = new Date().toISOString().slice(0, 10);
    const { error: scheduleError } = await admin
      .from("brain_build_schedule")
      .upsert(
        {
          brand_id: workspace.brandId,
          target_date: today,
          scheduled_by: adminIdentity.profileId,
          notes: "QA Brain and per-brand cost attribution test",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "brand_id" },
      );
    if (scheduleError) throw scheduleError;

    const verified = await verifyBrand(admin, workspace.brandId);
    results.push({ ...workspace, ...verified });
    console.log(`${workspace.brandName}: Roadmap content ready`);
  }

  const publicKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    requiredEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  const loginClient = createClient(url, publicKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: login, error: loginError } = await loginClient.auth.signInWithPassword({
    email: ADMIN.email,
    password: ADMIN.password,
  });
  if (loginError || !login.user) throw loginError ?? new Error("Admin login failed");
  await loginClient.auth.signOut();

  console.log(
    JSON.stringify(
      {
        ok: true,
        admin: { email: ADMIN.email, profileId: adminIdentity.profileId, login: true },
        pdfs: completedFiles,
        brands: results,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
