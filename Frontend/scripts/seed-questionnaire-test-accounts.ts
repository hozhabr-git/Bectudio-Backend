import { createClient } from "@supabase/supabase-js";

function requiredEnv(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}

const TEST_ACCOUNTS = [
  {
    email: "qa-owner-01@bextudio.test",
    password: "Bextudio-QA-01!2026",
    fullName: "Nora Northstar",
    brandName: "Northstar Coffee Lab QA",
    industry: "Specialty coffee and hospitality",
    website: "https://northstar.example.com",
    proposition:
      "A calm, design-led specialty coffee brand that makes expert coffee approachable for busy urban professionals.",
    audience:
      "Design-conscious professionals aged 25–40 who value quality, ritual, convenience, and transparent sourcing.",
    offer:
      "Flagship cafés, seasonal drinks, home-brewing kits, workshops, and a flexible coffee subscription.",
    context:
      "The brand is preparing a Tehran launch and needs a coherent foundation that can scale across physical and digital touchpoints.",
    voice:
      "Warm, precise, quietly confident, sensory, and never elitist or overly technical.",
  },
  {
    email: "qa-owner-02@bextudio.test",
    password: "Bextudio-QA-02!2026",
    fullName: "Arman Atlas",
    brandName: "Atlas Urban Living QA",
    industry: "PropTech and residential services",
    website: "https://atlasliving.example.com",
    proposition:
      "A digital residential platform that simplifies finding, renting, and managing well-designed city homes.",
    audience:
      "Mobile-first renters, young families, and relocating professionals who want transparent pricing and reliable service.",
    offer:
      "Verified listings, virtual tours, digital contracts, maintenance coordination, and resident support.",
    context:
      "The business is moving from a single-city pilot to a multi-city platform and must build trust without feeling corporate.",
    voice:
      "Clear, practical, reassuring, modern, inclusive, and direct about costs and responsibilities.",
  },
  {
    email: "qa-owner-03@bextudio.test",
    password: "Bextudio-QA-03!2026",
    fullName: "Lina Luma",
    brandName: "Luma Wellness Studio QA",
    industry: "Wellness and preventative health",
    website: "https://lumawellness.example.com",
    proposition:
      "A science-informed wellness studio that turns sustainable wellbeing into simple weekly habits.",
    audience:
      "Health-aware adults aged 30–55 who are overwhelmed by conflicting advice and want supportive, measurable progress.",
    offer:
      "Small-group movement, nutrition coaching, recovery sessions, habit plans, and corporate wellbeing programmes.",
    context:
      "The studio is evolving into a hybrid membership brand and needs consistency across in-person care, content, and its app.",
    voice:
      "Encouraging, evidence-aware, human, optimistic, and free from fear-based or miracle-result language.",
  },
] as const;

type TestAccount = (typeof TEST_ACCOUNTS)[number];

type QuestionRow = {
  id: string;
  key: string;
  question_text: string;
  section_id: string;
  question_sections:
    | { key: string; title: string }
    | Array<{ key: string; title: string }>
    | null;
};

function firstRelated<T>(value: T | T[] | null) {
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function answerForQuestion(account: TestAccount, question: QuestionRow) {
  const section = firstRelated(question.question_sections);
  const sectionKey = section?.key ?? "GENERAL";
  const lead =
    sectionKey === "COMPANY"
      ? account.proposition
      : sectionKey === "CONSUMER_MARKET_SEGMENTATION"
        ? account.audience
        : sectionKey === "USER_PERSONA"
          ? `${account.audience} Their main need is a dependable experience that saves time, reduces uncertainty, and feels personally relevant.`
          : sectionKey === "PRODUCTS_SERVICES"
            ? account.offer
            : sectionKey === "CONTEXT"
              ? account.context
              : sectionKey === "STYLE_TONE_OF_VOICE"
                ? account.voice
                : account.proposition;

  return `${lead} For “${question.question_text.trim()}”, this QA profile prioritises a specific, credible answer that can be validated through customer interviews and product analytics. [${question.key}]`;
}

async function main() {
  const url = requiredEnv("NEXT_PUBLIC_SUPABASE_URL");
  const serviceRoleKey = requiredEnv("SUPABASE_SERVICE_ROLE_KEY");
  const publicKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    requiredEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");

  const admin = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: questionData, error: questionError } = await admin
    .from("questions")
    .select("id, key, question_text, section_id, question_sections(key, title)")
    .eq("is_active", true)
    .order("section_id", { ascending: true })
    .order("order_index", { ascending: true });
  if (questionError) throw questionError;

  const questions = (questionData ?? []) as unknown as QuestionRow[];
  if (questions.length !== 72) {
    throw new Error(`Expected 72 active questions, found ${questions.length}`);
  }

  const { data: plan, error: planError } = await admin
    .from("plans")
    .select("id, name")
    .eq("name", "ADVANCED")
    .eq("is_active", true)
    .single();
  if (planError) throw planError;

  const { data: listed, error: listError } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  if (listError) throw listError;

  const results: Array<{
    email: string;
    userId: string;
    profileId: string;
    brandId: string;
    sessionId: string;
    answers: number;
  }> = [];

  for (const account of TEST_ACCOUNTS) {
    let authUser = listed.users.find(
      (user) => user.email?.toLowerCase() === account.email,
    );

    if (authUser) {
      const { data, error } = await admin.auth.admin.updateUserById(authUser.id, {
        password: account.password,
        email_confirm: true,
        user_metadata: { full_name: account.fullName, test_account: true },
      });
      if (error) throw error;
      authUser = data.user;
    } else {
      const { data, error } = await admin.auth.admin.createUser({
        email: account.email,
        password: account.password,
        email_confirm: true,
        user_metadata: { full_name: account.fullName, test_account: true },
      });
      if (error) throw error;
      authUser = data.user;
    }

    const { data: profile, error: profileError } = await admin
      .from("users_profile")
      .upsert(
        {
          auth_user_id: authUser.id,
          email: account.email,
          full_name: account.fullName,
          global_role: "REGISTERED_USER",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "auth_user_id" },
      )
      .select("id")
      .single();
    if (profileError) throw profileError;

    const { data: existingBrand, error: brandLookupError } = await admin
      .from("brands")
      .select("id")
      .eq("name", account.brandName)
      .eq("created_by", profile.id)
      .maybeSingle();
    if (brandLookupError) throw brandLookupError;

    let brand = existingBrand;

    if (!brand) {
      const { data, error } = await admin
        .from("brands")
        .insert({
          name: account.brandName,
          industry: account.industry,
          website: account.website,
          status: "CREATED",
          created_by: profile.id,
        })
        .select("id")
        .single();
      if (error) throw error;
      brand = data;
    } else {
      const { error } = await admin
        .from("brands")
        .update({
          industry: account.industry,
          website: account.website,
          status: "CREATED",
          updated_at: new Date().toISOString(),
        })
        .eq("id", brand.id);
      if (error) throw error;
    }

    const { error: membershipError } = await admin
      .from("brand_memberships")
      .upsert(
        {
          brand_id: brand.id,
          user_id: profile.id,
          role: "OWNER",
          status: "ACTIVE",
          expires_at: null,
        },
        { onConflict: "brand_id,user_id,role" },
      );
    if (membershipError) throw membershipError;

    const { data: existingEntitlement, error: entitlementLookupError } =
      await admin
        .from("brand_entitlements")
        .select("id")
        .eq("brand_id", brand.id)
        .eq("status", "ACTIVE")
        .maybeSingle();
    if (entitlementLookupError) throw entitlementLookupError;

    if (existingEntitlement) {
      const { error } = await admin
        .from("brand_entitlements")
        .update({
          plan_id: plan.id,
          starts_at: new Date().toISOString(),
          expires_at: null,
          source: "TEST_SEED",
          manual_reference: "qa-questionnaire-accounts",
          internal_note: "Generated for QA; safe to remove.",
        })
        .eq("id", existingEntitlement.id);
      if (error) throw error;
    } else {
      const { error } = await admin.from("brand_entitlements").insert({
        brand_id: brand.id,
        plan_id: plan.id,
        source: "TEST_SEED",
        status: "ACTIVE",
        starts_at: new Date().toISOString(),
        expires_at: null,
        manual_reference: "qa-questionnaire-accounts",
        internal_note: "Generated for QA; safe to remove.",
      });
      if (error) throw error;
    }

    const { data: existingSession, error: sessionLookupError } = await admin
      .from("intake_sessions")
      .select("id, status")
      .eq("brand_id", brand.id)
      .eq("status", "DRAFT")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (sessionLookupError) throw sessionLookupError;

    let session = existingSession;
    if (!session) {
      const { data, error } = await admin
        .from("intake_sessions")
        .insert({
          brand_id: brand.id,
          status: "DRAFT",
          completion_percent: 0,
        })
        .select("id, status")
        .single();
      if (error) throw error;
      session = data;
    }

    const now = new Date().toISOString();
    const answerRows = questions.map((question) => ({
      session_id: session.id,
      question_id: question.id,
      value: { value: answerForQuestion(account, question) },
      updated_by: profile.id,
      marked_done_at: now,
      updated_at: now,
    }));

    const { error: answersError } = await admin
      .from("intake_answers")
      .upsert(answerRows, { onConflict: "session_id,question_id" });
    if (answersError) throw answersError;

    const { error: sessionUpdateError } = await admin
      .from("intake_sessions")
      .update({
        status: "DRAFT",
        completion_percent: 100,
        locked_at: null,
        locked_by: null,
        updated_at: now,
      })
      .eq("id", session.id);
    if (sessionUpdateError) throw sessionUpdateError;

    results.push({
      email: account.email,
      userId: authUser.id,
      profileId: profile.id,
      brandId: brand.id,
      sessionId: session.id,
      answers: answerRows.length,
    });
  }

  const signInChecks = [];
  for (const account of TEST_ACCOUNTS) {
    const client = createClient(url, publicKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await client.auth.signInWithPassword({
      email: account.email,
      password: account.password,
    });
    if (error || !data.user) {
      throw error ?? new Error(`Sign-in failed for ${account.email}`);
    }
    signInChecks.push({ email: account.email, signedIn: true });
    await client.auth.signOut();
  }

  console.log(
    JSON.stringify({ ok: true, accounts: results, signInChecks }, null, 2),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
