import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { createClient } from "@supabase/supabase-js";

const root = process.cwd();

function readLocalEnv() {
  const values = {};
  for (const rawLine of readFileSync(resolve(root, ".env.local"), "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[match[1]] = value;
  }
  return values;
}

const env = readLocalEnv();
const url = env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const vectorStoreId =
  env.OPENAI_PROPOSAL_EVALUATOR_RULES_VECTOR_STORE_ID?.trim();
if (!url || !serviceRoleKey || !vectorStoreId) {
  throw new Error("Evaluator 6 server-only activation configuration is incomplete.");
}

const manifest = JSON.parse(
  readFileSync(resolve(root, "docs/rules/06_execution_asset_manifest.json"), "utf8"),
);
const content = [
  "docs/rules/06_execution_asset_do_dont_fa.md",
  "docs/rules/06_execution_asset_evaluator_rubric_fa.md",
]
  .map((path) => readFileSync(resolve(root, path), "utf8").trimEnd())
  .join("\n\n---\n\n") + "\n";

const supabase = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const { data, error } = await supabase.rpc(
  "activate_approved_evaluator_6_rules",
  {
    p_vector_store_id: vectorStoreId,
    p_rule_content: content,
    p_source_manifest: manifest,
  },
);
if (error || typeof data !== "string") {
  throw new Error("Evaluator 6 approved rule activation did not complete.");
}
console.log("Evaluator 6 approved rule authority is active.");
