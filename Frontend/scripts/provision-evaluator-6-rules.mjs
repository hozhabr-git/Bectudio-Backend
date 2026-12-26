import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import OpenAI, { toFile } from "openai";

const root = process.cwd();
const envPath = resolve(root, ".env.local");
const manifestPath = resolve(root, "docs/rules/06_execution_asset_manifest.json");
const approvedFiles = [
  "docs/rules/03_campaign_strategy_do_dont_fa.md",
  "docs/rules/03_campaign_strategy_evaluator_rubric_fa.md",
  "docs/rules/04_media_strategy_do_dont_fa.md",
  "docs/rules/04_media_strategy_evaluator_rubric_fa.md",
  "docs/rules/05_creative_strategy_do_dont_fa.md",
  "docs/rules/05_creative_strategy_evaluator_rubric_fa.md",
  "docs/rules/05_5_visual_identity_do_dont_fa.md",
  "docs/rules/05_5_visual_identity_evaluator_rubric_fa.md",
  "docs/rules/06_execution_asset_do_dont_fa.md",
  "docs/rules/06_execution_asset_evaluator_rubric_fa.md",
];

function readLocalEnv() {
  if (!existsSync(envPath)) return {};
  const values = {};
  for (const rawLine of readFileSync(envPath, "utf8").split(/\r?\n/)) {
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

function updateLocalStoreId(storeId) {
  const key = "OPENAI_PROPOSAL_EVALUATOR_RULES_VECTOR_STORE_ID";
  const current = existsSync(envPath) ? readFileSync(envPath, "utf8") : "";
  const pattern = new RegExp(`^\\s*${key}\\s*=.*$`, "gm");
  const replacement = `${key}=${storeId}`;
  const next = pattern.test(current)
    ? current.replace(pattern, replacement)
    : `${current.trimEnd()}\n${replacement}\n`;
  writeFileSync(envPath, next, { encoding: "utf8", mode: 0o600 });
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

async function listStoreDocuments(client, storeId) {
  const page = await client.vectorStores.files.list(storeId, { limit: 100 });
  const documents = [];
  for (const item of page.data) {
    const file = await client.files.retrieve(item.id);
    documents.push({
      id: item.id,
      name: file.filename,
      hash:
        typeof item.attributes?.sha256 === "string"
          ? item.attributes.sha256
          : "",
      status: item.status,
    });
  }
  return documents.sort((left, right) => left.name.localeCompare(right.name));
}

const env = readLocalEnv();
if (!env.OPENAI_API_KEY) {
  throw new Error("OPENAI_API_KEY is not configured in the server-only local environment.");
}

const documents = approvedFiles.map((path) => {
  const bytes = readFileSync(resolve(root, path));
  return { path, bytes, hash: sha256(bytes) };
});
const manifestHash = sha256(readFileSync(manifestPath));

const expectedDocuments = documents
  .map(({ path, hash }) => ({ name: path.split("/").at(-1), hash }))
  .sort((left, right) => left.name.localeCompare(right.name));
const client = new OpenAI({ apiKey: env.OPENAI_API_KEY });
const configuredStoreId =
  env.OPENAI_PROPOSAL_EVALUATOR_RULES_VECTOR_STORE_ID?.trim() ?? "";

let validConfiguredStore = false;
if (configuredStoreId) {
  try {
    const store = await client.vectorStores.retrieve(configuredStoreId);
    const storedDocuments = await listStoreDocuments(client, configuredStoreId);
    validConfiguredStore =
      store.status === "completed" &&
      store.metadata?.authority === "APPROVED" &&
      store.metadata?.evaluator_key === "EVALUATOR_6" &&
      store.metadata?.rule_version === "evaluator-6-v2" &&
      store.metadata?.manifest_hash === manifestHash &&
      storedDocuments.length === expectedDocuments.length &&
      storedDocuments.every(
        (document, index) =>
          document.status === "completed" &&
          document.name === expectedDocuments[index].name &&
          document.hash === expectedDocuments[index].hash,
      );
  } catch {
    validConfiguredStore = false;
  }
}

if (validConfiguredStore) {
  console.log(
    JSON.stringify({
      result: "REUSED",
      status: "completed",
      approvedFileCount: expectedDocuments.length,
      manifestHashes: Object.fromEntries(
        documents.map(({ path, hash }) => [path, hash]),
      ),
    }),
  );
} else {
  const store = await client.vectorStores.create({
    name: "Bextudio Evaluator 6 approved rules v2",
    metadata: {
      evaluator_key: "EVALUATOR_6",
      authority: "APPROVED",
      rule_version: "evaluator-6-v2",
      manifest_hash: manifestHash,
    },
  });
  try {
    const files = await Promise.all(
      documents.map(({ path, bytes }) =>
        toFile(bytes, path.split("/").at(-1), { type: "text/markdown" }),
      ),
    );
    const batch = await client.vectorStores.fileBatches.uploadAndPoll(store.id, {
      files,
      fileIds: [],
    });
    const storedDocuments = await listStoreDocuments(client, store.id);
    if (
      batch.status !== "completed" ||
      storedDocuments.length !== expectedDocuments.length ||
      !storedDocuments.every(
        (document, index) =>
          document.status === "completed" &&
          document.name === expectedDocuments[index].name,
      )
    ) {
      throw new Error("The approved Evaluator 6 rule store did not ingest exactly the approved artifacts.");
    }
    for (const [index, document] of storedDocuments.entries()) {
      await client.vectorStores.files.update(document.id, {
        vector_store_id: store.id,
        attributes: {
          authority: "APPROVED",
          evaluator_key: "EVALUATOR_6",
          sha256: expectedDocuments[index].hash,
        },
      });
    }
    const sealedDocuments = await listStoreDocuments(client, store.id);
    if (
      !sealedDocuments.every(
        (document, index) =>
          document.status === "completed" &&
          document.name === expectedDocuments[index].name &&
          document.hash === expectedDocuments[index].hash,
      )
    ) {
      throw new Error("The approved Evaluator 6 rule store could not be sealed to the manifest.");
    }
    updateLocalStoreId(store.id);
    console.log(
      JSON.stringify({
        result: "CREATED",
        status: batch.status,
        approvedFileCount: sealedDocuments.length,
        manifestHashes: Object.fromEntries(
          documents.map(({ path, hash }) => [path, hash]),
        ),
      }),
    );
  } catch (error) {
    await client.vectorStores.delete(store.id).catch(() => undefined);
    throw error;
  }
}
