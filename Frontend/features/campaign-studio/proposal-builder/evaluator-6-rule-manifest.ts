import approvedManifest from "@/docs/rules/06_execution_asset_manifest.json";

export const evaluator6RuleVersion = approvedManifest.ruleVersion;
export const evaluator6RubricVersion = approvedManifest.rubricVersion;
export const evaluator6PromptVersion = approvedManifest.promptVersion;
export const evaluator6RuleContentHash = approvedManifest.ruleContentHash;
export const evaluator6RuleDocuments = approvedManifest.documents;
export const evaluator6UpstreamRuntimeAuthorities =
  approvedManifest.upstreamRuntime;

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function exactStringArray(value: unknown, expected: readonly string[]) {
  return (
    Array.isArray(value) &&
    value.length === expected.length &&
    value.every((item, index) => item === expected[index])
  );
}

function matchesRuntimeAuthority(
  value: unknown,
  expected: { version: string; contentHash: string },
) {
  return (
    isObject(value) &&
    value.version === expected.version &&
    value.contentHash === expected.contentHash
  );
}

export function hasApprovedEvaluator6RuleManifest(
  value: unknown,
  expected: {
    vectorStoreId: string;
    ruleVersion: string;
    ruleContentHash: string;
    promptVersion: string;
  },
) {
  if (!isObject(value) || !expected.vectorStoreId.trim()) return false;
  if (
    value.authority !== "APPROVED" ||
    value.evaluator !== "EVALUATOR_6" ||
    value.ruleVersion !== evaluator6RuleVersion ||
    value.ruleVersion !== expected.ruleVersion ||
    value.rubricVersion !== evaluator6RubricVersion ||
    value.promptVersion !== evaluator6PromptVersion ||
    value.promptVersion !== expected.promptVersion ||
    value.ruleContentHash !== evaluator6RuleContentHash ||
    value.ruleContentHash !== expected.ruleContentHash ||
    value.vectorStoreId !== expected.vectorStoreId ||
    !exactStringArray(value.sections, ["03", "04", "05", "05_5", "06"]) ||
    typeof value.createdBy !== "string" ||
    !value.createdBy.trim() ||
    typeof value.approvedBy !== "string" ||
    !value.approvedBy.trim() ||
    typeof value.createdAt !== "string" ||
    !value.createdAt.trim() ||
    typeof value.approvedAt !== "string" ||
    !value.approvedAt.trim()
  ) {
    return false;
  }

  if (!Array.isArray(value.documents)) return false;
  const documents = new Map(
    value.documents.flatMap((document) =>
      isObject(document) && typeof document.path === "string"
        ? [[document.path, document] as const]
        : [],
    ),
  );
  if (documents.size !== evaluator6RuleDocuments.length) return false;
  for (const expectedDocument of evaluator6RuleDocuments) {
    const document = documents.get(expectedDocument.path);
    if (
      !document ||
      document.section !== expectedDocument.section ||
      document.kind !== expectedDocument.kind ||
      document.version !== expectedDocument.version ||
      document.hash !== expectedDocument.hash
    ) {
      return false;
    }
  }

  if (!isObject(value.upstreamRuntime)) return false;
  return (
    matchesRuntimeAuthority(
      value.upstreamRuntime.section05,
      evaluator6UpstreamRuntimeAuthorities.section05,
    ) &&
    matchesRuntimeAuthority(
      value.upstreamRuntime.section05_5,
      evaluator6UpstreamRuntimeAuthorities.section05_5,
    )
  );
}
