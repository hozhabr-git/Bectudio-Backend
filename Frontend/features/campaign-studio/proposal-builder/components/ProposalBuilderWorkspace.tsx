"use client";

import Image from "next/image";
import dynamic from "next/dynamic";
import { useActionState, useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  FileImageIcon,
  InfoIcon,
  Loader2Icon,
  PencilIcon,
  PlusIcon,
  SendIcon,
  ShieldCheckIcon,
  SparklesIcon,
  XIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { InlineLoader } from "@/components/ui/inline-loader";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CampaignStudioMessage } from "@/features/campaign-studio/components/CampaignStudioMessage";
import { evaluateExecutionAssetAction } from "@/features/campaign-studio/proposal-builder/execution-assets-ui-actions";
import { CreativeAssetComposer } from "@/features/campaign-studio/proposal-builder/components/CreativeAssetComposer";
import { ProposalWorkflowWorkspace } from "@/features/campaign-studio/proposal-builder/components/ProposalWorkflowWorkspace";
import {
  initialCreativeAssetActionState,
  type CreativeAssetActionState,
} from "@/features/campaign-studio/proposal-builder/creative-assets-action-state";
import {
  finalizeCreativeAssetAction,
  generateCreativeAssetAction,
  saveCreativeAssetAction,
} from "@/features/campaign-studio/proposal-builder/creative-assets-actions";
import {
  initialExecutionAssetActionState,
  type ExecutionAssetGroupView,
  type ExecutionAssetsWorkspaceData,
  type ExecutionAssetVersionView,
} from "@/features/campaign-studio/proposal-builder/execution-assets-ui-types";
import type {
  Evaluator6Finding,
  Evaluator6Status,
} from "@/features/campaign-studio/proposal-builder/evaluator-6-contract";
import { toFinalizedPresentationAssets } from "@/features/campaign-studio/proposal-builder/presentation-assets";
import { createCampaignPresentationDraft } from "@/features/campaign-studio/proposal-builder/presentation-draft";
import { campaignPresentationTemplates } from "@/features/campaign-studio/proposal-builder/presentation-templates";
import { cn } from "@/lib/utils";
import type { ProposalWorkflowData } from "@/features/campaign-studio/proposal-builder/proposal-workflow";

type AssetActionFeedback = Pick<
  CreativeAssetActionState,
  | "status"
  | "message"
  | "outcome"
  | "executionAssetId"
  | "currentAssetId"
  | "candidateAssetId"
>;

const PresentationBuilderController = dynamic(
  () =>
    import(
      "@/features/campaign-studio/proposal-builder/components/PresentationBuilderController"
    ).then((module) => module.PresentationBuilderController),
  {
    loading: () => (
      <div className="grid min-h-[620px] place-items-center text-sm text-muted-foreground">
        <Loader2Icon className="size-5 animate-spin" />
        <span className="sr-only">Loading Proposal</span>
      </div>
    ),
  },
);

const statusLabels: Record<Evaluator6Status | "NOT_EVALUATED", string> = {
  ALIGNED: "Aligned",
  NEEDS_ATTENTION: "Needs attention",
  INSUFFICIENT_EVIDENCE: "Evidence is limited",
  NOT_EVALUATED: "Campaign Brain not asked",
};

function statusClass(status: Evaluator6Status | "NOT_EVALUATED") {
  if (status === "ALIGNED") return "text-emerald-700 dark:text-emerald-400";
  if (status === "NEEDS_ATTENTION") return "text-amber-700 dark:text-amber-400";
  return "text-muted-foreground";
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

/** Compact date for the saved-Assets rail, which is only 320px wide. */
function formatDay(value: string) {
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
  }).format(new Date(value));
}

export function ProposalBuilderWorkspace({
  data,
  workflow,
}: {
  data: ExecutionAssetsWorkspaceData;
  workflow?: ProposalWorkflowData | null;
}) {
  return (
    <section
      className="min-w-0 space-y-5"
      data-proposal-builder-workspace
      data-testid="proposal-builder-workspace"
    >
      <header>
        <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">
          Campaign Proposal · {data.brandName}
        </p>
        <h1 className="mt-1 text-2xl font-semibold">Campaign Proposal Builder</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Turn approved execution proposals into a presentation-ready campaign proposal.
        </p>
      </header>
      {workflow ? <ProposalWorkflowWorkspace data={workflow} /> : null}
    </section>
  );
}

// Kept while the legacy execution-asset implementation is migrated; it is no
// longer part of this page's visible navigation.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function CreativeDevelopmentWorkspace({
  data,
}: {
  data: ExecutionAssetsWorkspaceData;
}) {
  return (
    <ExecutionAssetsWorkspace data={data} />
  );
}

function ExecutionAssetsWorkspace({
  data,
}: {
  data: ExecutionAssetsWorkspaceData;
}) {
  const revisionWorkflowReady = data.revisionWorkflow.state === "READY";
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(() =>
    revisionWorkflowReady ? null : (data.assetGroups[0]?.current.id ?? null),
  );
  const [assetActionFeedback, setAssetActionFeedback] =
    useState<AssetActionFeedback | null>(null);
  const [finalizeState, finalizeAction, finalizePending] = useActionState(
    finalizeCreativeAssetAction,
    initialCreativeAssetActionState,
  );
  const [evaluationState, evaluationAction, evaluationPending] = useActionState(
    evaluateExecutionAssetAction,
    initialExecutionAssetActionState,
  );
  const selectedGroup =
    data.assetGroups.find((group) =>
      [group.current, group.candidate, ...group.history].some(
        (asset) => asset?.id === selectedAssetId,
      ),
    ) ?? null;
  const selectedAsset = selectedGroup?.current ?? null;
  const selectAsset = useCallback((assetId: string) => {
    setAssetActionFeedback(null);
    setSelectedAssetId(assetId);
  }, []);
  const createAsset = useCallback(() => {
    setAssetActionFeedback(null);
    setSelectedAssetId(null);
  }, []);
  const selectSavedAsset = useCallback(
    (executionAssetId: string, feedback: AssetActionFeedback) => {
      setAssetActionFeedback(feedback);
      setSelectedAssetId(executionAssetId);
    },
    [],
  );

  return (
    <div className="space-y-3" data-execution-assets-workspace>
      <div
        className="grid min-h-[640px] items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]"
        data-build-evaluate-workbench
      >
      <main
        className="min-w-0 overflow-hidden rounded-lg border bg-card shadow-sm"
        data-asset-editor-panel
      >
        {selectedAsset ? (
          <AssetDetail
            assetActionFeedback={assetActionFeedback}
            assetTypeAvailable={data.assetTypes.some(
              (type) =>
                type.key === selectedAsset.assetType &&
                type.kind ===
                  (selectedAsset.contentText === null ? "IMAGE" : "TEXT"),
            )}
            campaignId={data.campaignId}
            evaluationAction={evaluationAction}
            evaluationPending={evaluationPending}
            evaluationState={evaluationState}
            finalizeAction={finalizeAction}
            finalizePending={finalizePending}
            finalizeState={finalizeState}
            group={selectedGroup!}
            key={`${selectedAsset.id}:${selectedGroup?.candidate?.id ?? "none"}`}
            onAssetSaved={selectSavedAsset}
            revisionWorkflowReady={revisionWorkflowReady}
          />
        ) : (
          <section aria-labelledby="build-asset-heading">
            <div className="border-b px-4 py-4 sm:px-5">
              <h2 className="text-base font-semibold" id="build-asset-heading">
                Create an Asset
              </h2>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                Write, generate, or upload the exact version you want to evaluate.
              </p>
            </div>
            <div className="p-4 sm:p-5">
              {revisionWorkflowReady ? (
                <CreativeAssetComposer
                  assetTypes={data.assetTypes}
                  campaignId={data.campaignId}
                  enabledAssetTypeKeys={data.enabledAssetTypeKeys}
                  onAssetSaved={selectSavedAsset}
                />
              ) : (
                <div className="grid min-h-48 place-items-center px-4 text-center">
                  <div className="max-w-sm">
                    <FileImageIcon className="mx-auto size-6 text-muted-foreground" />
                    <p className="mt-2 text-sm font-medium">
                      Review a saved Asset
                    </p>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">
                      Select an Asset from the Saved Assets column to review its
                      content and evaluation.
                    </p>
                  </div>
                </div>
              )}
              {assetActionFeedback ? (
                <div data-asset-action-feedback>
                  <CampaignStudioMessage
                    className="mt-3"
                    kind={
                      assetActionFeedback.status === "success"
                        ? "success"
                        : "error"
                    }
                  >
                    {assetActionFeedback.message}
                  </CampaignStudioMessage>
                </div>
              ) : null}
            </div>
          </section>
        )}
      </main>

      <SavedAssetsRail
        groups={data.assetGroups}
        mutationDisabled={!revisionWorkflowReady}
        onCreateAsset={createAsset}
        onSelectAsset={selectAsset}
        selected={selectedAsset}
      />
      </div>
    </div>
  );
}

/**
 * The archive: one row per Asset, newest first.
 *
 * Versions still exist underneath — an evaluation verdict is bound to an exact
 * content hash, so an edit has to produce a new immutable row rather than
 * overwrite the one a verdict was issued against. None of that is the reader's
 * problem, so the rail shows the Asset, not its history.
 */
function SavedAssetsRail({
  groups,
  mutationDisabled,
  onCreateAsset,
  onSelectAsset,
  selected,
}: {
  groups: ExecutionAssetGroupView[];
  mutationDisabled: boolean;
  onCreateAsset: () => void;
  onSelectAsset: (id: string) => void;
  selected: ExecutionAssetVersionView | null;
}) {
  return (
    <aside
      className="overflow-hidden rounded-lg border bg-card shadow-sm xl:sticky xl:top-4 xl:col-start-2 xl:row-start-1"
      data-saved-assets-rail
    >
      <div className="flex items-center justify-between gap-3 border-b px-4 py-4">
        <div>
          <h2 className="text-sm font-semibold">Saved Assets</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {groups.length} Asset{groups.length === 1 ? "" : "s"}
          </p>
        </div>
        <Button
          disabled={mutationDisabled}
          onClick={onCreateAsset}
          size="sm"
          type="button"
          variant="outline"
        >
          <PlusIcon className="size-4" />
          New
        </Button>
      </div>

      <div className="max-h-[34rem] overflow-y-auto p-2">
        {groups.length ? (
          <div className="space-y-1">
            {groups.map(({ candidate, current: asset, logicalAssetId }) => (
              <button
                aria-current={selected?.logicalAssetId === asset.logicalAssetId}
                className={cn(
                  "w-full rounded-md px-3 py-3 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected?.logicalAssetId === asset.logicalAssetId && "bg-muted",
                )}
                key={logicalAssetId}
                onClick={() => onSelectAsset(asset.id)}
                type="button"
              >
                <span className="block truncate text-sm font-medium">
                  {asset.title}
                </span>
                <span className="mt-1 block truncate text-xs text-muted-foreground">
                  {asset.assetType.replaceAll("_", " ")} · {formatDay(asset.createdAt)}
                </span>
                <span className={cn("mt-1 block text-xs", statusClass(asset.evaluationState))}>
                  {candidate?.versionState === "EVALUATION_PENDING"
                    ? "Updating and evaluating..."
                    : candidate
                      ? "Edited revision preserved"
                      : asset.lifecycleState === "FINALIZED_FOR_PROPOSAL"
                    ? "Sent to Proposal"
                    : statusLabels[asset.evaluationState]}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="grid min-h-40 place-items-center px-4 text-center">
            <div>
              <FileImageIcon className="mx-auto size-6 text-muted-foreground" />
              <p className="mt-2 text-sm font-medium">No saved Assets yet</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                Your saved versions will appear here.
              </p>
            </div>
          </div>
        )}
      </div>

    </aside>
  );
}

function AssetDetail({
  assetActionFeedback,
  assetTypeAvailable,
  campaignId,
  evaluationAction,
  finalizeAction,
  finalizePending,
  finalizeState,
  evaluationPending,
  evaluationState,
  group,
  onAssetSaved,
  revisionWorkflowReady,
}: {
  assetActionFeedback: AssetActionFeedback | null;
  assetTypeAvailable: boolean;
  campaignId: string;
  evaluationAction: (formData: FormData) => void;
  finalizeAction: (formData: FormData) => void;
  finalizePending: boolean;
  finalizeState: CreativeAssetActionState;
  evaluationPending: boolean;
  evaluationState: typeof initialExecutionAssetActionState;
  group: ExecutionAssetGroupView;
  onAssetSaved: (id: string, feedback: AssetActionFeedback) => void;
  revisionWorkflowReady: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [showCandidate, setShowCandidate] = useState(Boolean(group.candidate));
  const selected = group.current;
  const candidate = group.candidate;
  const displayed = showCandidate && candidate ? candidate : selected;
  const candidatePending = candidate?.versionState === "EVALUATION_PENDING";
  const latestEvaluation =
    selected.evaluations.find(
      (evaluation) => evaluation.contentHash === selected.contentHash,
    ) ?? null;
  const isSentToProposal =
    selected.lifecycleState === "FINALIZED_FOR_PROPOSAL" ||
    (finalizeState.status === "success" &&
      finalizeState.executionAssetId === selected.id);
  const canEvaluate =
    revisionWorkflowReady &&
    !isSentToProposal;
  const canEdit =
    revisionWorkflowReady &&
    assetTypeAvailable &&
    !isSentToProposal && !candidatePending;
  const canSendToProposal =
    revisionWorkflowReady &&
    !isSentToProposal;

  return (
    <div className="min-w-0" data-selected-asset-workspace>
      <div className="border-b px-4 py-4 sm:px-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-base font-semibold">{selected.title}</h3>
            {selected.lifecycleState === "STALE" ? (
              <Badge className="border-amber-300 bg-amber-50 text-amber-900" variant="outline">
                Out of date
              </Badge>
            ) : null}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {selected.assetType.replaceAll("_", " ")} · {selected.touchpoint.replaceAll("_", " ")} · {formatDate(selected.createdAt)}
          </p>
        </div>
      </div>

      <section aria-labelledby="asset-content-heading" className="p-4 sm:p-5">
        <h4 className="sr-only" id="asset-content-heading">
          Asset content
        </h4>
        {editing ? (
          <AssetRevisionEditor
            campaignId={campaignId}
            onCancel={() => setEditing(false)}
            onAssetSaved={onAssetSaved}
            selected={candidate ?? selected}
          />
        ) : candidate ? (
          <RecoverableRevision
            campaignId={campaignId}
            candidate={candidate}
            current={selected}
            evaluationAction={evaluationAction}
            evaluationPending={evaluationPending}
            onContinueEditing={() => {
              setShowCandidate(true);
              setEditing(true);
            }}
            onShowCandidate={() => setShowCandidate(true)}
            onShowCurrent={() => setShowCandidate(false)}
            showCandidate={showCandidate}
          />
        ) : displayed.contentText !== null ? (
          <div className="max-h-[28rem] min-h-56 overflow-y-auto rounded-md border bg-background p-4">
            <p className="whitespace-pre-wrap text-sm leading-6" dir="auto">
              {displayed.contentText}
            </p>
          </div>
        ) : (
          <div className="relative aspect-[16/10] overflow-hidden rounded-md border bg-muted/30">
            {displayed.previewUrl ? (
              <Image
                alt={displayed.title}
                className="object-contain"
                fill
                sizes="(min-width: 1280px) 65vw, 100vw"
                src={displayed.previewUrl}
                unoptimized
              />
            ) : (
              <div className="flex h-full items-center justify-center text-muted-foreground">
                <FileImageIcon className="size-7" />
              </div>
            )}
          </div>
        )}

        {!editing && !candidate ? (
          <div
            className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4"
            data-asset-editor-actions
          >
          <Button
            disabled={!canEdit || evaluationPending}
            onClick={() => setEditing(true)}
            size="sm"
            title={
              !assetTypeAvailable
                ? "This Asset type is no longer active."
                : undefined
            }
            type="button"
            variant="outline"
          >
            <PencilIcon />
            Edit asset
          </Button>
          <form action={evaluationAction} id={`evaluate-asset-${selected.id}`}>
            <input name="campaignId" type="hidden" value={campaignId} />
            <input name="executionAssetId" type="hidden" value={selected.id} />
            <Button
              disabled={!canEvaluate || evaluationPending}
              size="sm"
              type="submit"
            >
              {evaluationPending ? (
                <InlineLoader
                  label="The Campaign Brain is evaluating this asset"
                  size={16}
                />
              ) : (
                <ShieldCheckIcon />
              )}
              Evaluate with Brain
            </Button>
          </form>
          {isSentToProposal ? (
            <Button disabled size="sm" type="button" variant="outline">
              <CheckCircle2Icon />
              Sent to Proposal
            </Button>
          ) : (
            <form action={finalizeAction} id={`finalize-asset-${selected.id}`}>
              <input name="campaignId" type="hidden" value={campaignId} />
              <input name="executionAssetId" type="hidden" value={selected.id} />
              <Button
                disabled={
                  !canSendToProposal || finalizePending || evaluationPending
                }
                size="sm"
                type="submit"
                variant="outline"
              >
                {finalizePending ? (
                  <Loader2Icon className="size-4 animate-spin" />
                ) : (
                  <SendIcon />
                )}
                Send to Proposal
              </Button>
            </form>
          )}
          </div>
        ) : null}

        {evaluationState.status !== "idle" &&
        (!evaluationState.executionAssetId ||
          evaluationState.executionAssetId === selected.id) ? (
          <CampaignStudioMessage
            className="mt-2"
            kind={evaluationState.status === "success" ? "success" : "error"}
            recovery={
              evaluationState.status !== "success" ? (
                <Button
                  form={`evaluate-asset-${selected.id}`}
                  size="sm"
                  type="submit"
                  variant="outline"
                >
                  Try again
                </Button>
              ) : undefined
            }
          >
            {evaluationState.message}
          </CampaignStudioMessage>
        ) : null}
        {finalizeState.status !== "idle" &&
        (!finalizeState.executionAssetId ||
          finalizeState.executionAssetId === selected.id) ? (
          <CampaignStudioMessage
            className="mt-2"
            kind={finalizeState.status === "success" ? "success" : "error"}
            recovery={
              finalizeState.status !== "success" ? (
                <Button
                  form={`finalize-asset-${selected.id}`}
                  size="sm"
                  type="submit"
                  variant="outline"
                >
                  Try again
                </Button>
              ) : undefined
            }
          >
            {finalizeState.message}
          </CampaignStudioMessage>
        ) : null}
      </section>

      {!editing && !candidate ? (
        <section
        aria-labelledby="evaluation-heading"
        className="border-t bg-muted/15 p-4 sm:p-5"
        data-evaluator-result
      >
        <div className="flex items-center justify-between gap-3">
          <h4 className="flex items-center gap-2 text-sm font-semibold" id="evaluation-heading">
            <ShieldCheckIcon className="size-4" />
            Campaign Brain
          </h4>
          <span className={cn("text-xs font-medium", statusClass(selected.evaluationState))}>
            {statusLabels[selected.evaluationState]}
          </span>
        </div>

        {assetActionFeedback?.executionAssetId === selected.id ? (
          <CampaignStudioMessage
            className="mt-3"
            kind={assetActionFeedback.status === "success" ? "success" : "error"}
          >
            {assetActionFeedback.message}
          </CampaignStudioMessage>
        ) : null}

        {latestEvaluation ? (
          <Findings findings={latestEvaluation.findings} />
        ) : (
          <div className="mt-3 rounded-md border border-dashed bg-background p-4 text-sm text-muted-foreground">
            Evaluate this exact saved version with Brain to see the response here.
          </div>
        )}

        {selected.runs.length ? (
          <details className="mt-4 border-t pt-3">
            <summary className="cursor-pointer text-xs font-medium text-muted-foreground">
              Prior evaluation runs ({selected.runs.length})
            </summary>
            <ul className="mt-3 space-y-2">
              {selected.runs.map((run) => (
                <li className="flex items-start justify-between gap-3 text-xs" key={run.id}>
                  <CampaignStudioMessage kind="status">
                    {run.status === "BLOCKED" ? run.message || "The Campaign Brain request was blocked." : `Request ${run.status.toLowerCase()}`}
                  </CampaignStudioMessage>
                  <span className="shrink-0 text-muted-foreground">{formatDate(run.createdAt)}</span>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
        </section>
      ) : null}

      <details className="border-t px-4 py-3 sm:px-5">
        <summary className="cursor-pointer text-sm font-semibold">Asset Brief</summary>
        <dl className="mt-3 grid gap-x-5 gap-y-3 text-sm md:grid-cols-2">
          <BriefItem label="Purpose" value={selected.brief.purpose} />
          <BriefItem label="Audience" value={selected.brief.audience || "Not specified"} />
          <BriefItem className="md:col-span-2" label="Intended message" value={selected.brief.intended_message} />
          <BriefItem className="md:col-span-2" label="Constraints" value={selected.brief.constraints.length ? selected.brief.constraints.join(" · ") : "None recorded"} />
          <BriefItem label="Rights" value={selected.rightsStatus.replaceAll("_", " ")} />
          <BriefItem label="Provenance" value={selected.provenanceNote} />
        </dl>
      </details>

    </div>
  );
}

function AssetRevisionEditor({
  campaignId,
  onCancel,
  onAssetSaved,
  selected,
}: {
  campaignId: string;
  onCancel: () => void;
  onAssetSaved: (id: string, feedback: AssetActionFeedback) => void;
  selected: ExecutionAssetVersionView;
}) {
  const [content, setContent] = useState(selected.contentText ?? "");
  const [instruction, setInstruction] = useState("");
  const [saveState, saveAction, savePending] = useActionState(
    saveCreativeAssetAction,
    initialCreativeAssetActionState,
  );
  const [generateState, generateAction, generatePending] = useActionState(
    generateCreativeAssetAction,
    initialCreativeAssetActionState,
  );

  useEffect(() => {
    const completedAction = saveState.executionAssetId
      ? saveState
      : generateState.executionAssetId
        ? generateState
        : null;
    if (completedAction?.executionAssetId) {
      onAssetSaved(completedAction.executionAssetId, completedAction);
    }
  }, [generateState, onAssetSaved, saveState]);

  if (selected.contentText !== null) {
    return (
      <form
        action={saveAction}
        aria-busy={savePending}
        className="space-y-3 rounded-md border bg-muted/20 p-4"
        id={`save-revision-${selected.id}`}
      >
        <input name="campaignId" type="hidden" value={campaignId} />
        <input name="assetType" type="hidden" value={selected.assetType} />
        <input name="parentAssetVersionId" type="hidden" value={selected.id} />
        <Label htmlFor={`edit-asset-${selected.id}`}>Edit {selected.title}</Label>
        <Textarea
          className="min-h-64 text-sm"
          disabled={savePending}
          dir="auto"
          id={`edit-asset-${selected.id}`}
          name="content"
          onChange={(event) => setContent(event.target.value)}
          value={content}
        />
        <div
          className="flex flex-wrap items-center gap-2"
          data-asset-editor-actions
        >
          <Button
            disabled={savePending}
            onClick={onCancel}
            size="sm"
            type="button"
            variant="outline"
          >
            <XIcon />
            Cancel
          </Button>
          <Button
            disabled={savePending || !content.trim()}
            name="intent"
            size="sm"
            type="submit"
            value="evaluate"
          >
            {savePending ? (
              <InlineLoader
                label="The Campaign Brain is evaluating your update"
                size={16}
              />
            ) : (
              <ShieldCheckIcon />
            )}
            {savePending ? "Updating & evaluating..." : "Update & evaluate"}
          </Button>
        </div>
        {saveState.status === "error" || saveState.status === "blocked" ? (
          <CampaignStudioMessage
            kind="error"
            recovery={
              <Button
                form={`save-revision-${selected.id}`}
                size="sm"
                type="submit"
                variant="outline"
              >
                Try again
              </Button>
            }
          >
            {saveState.message}
          </CampaignStudioMessage>
        ) : null}
      </form>
    );
  }

  return (
    <div className="space-y-4 rounded-md border bg-muted/20 p-4">
      <div className="relative aspect-[16/10] overflow-hidden rounded-md border bg-background">
        {selected.previewUrl ? (
          <Image
            alt={selected.title}
            className="object-contain"
            fill
            sizes="(min-width: 1280px) 55vw, 100vw"
            src={selected.previewUrl}
            unoptimized
          />
        ) : (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            <FileImageIcon className="size-7" />
          </div>
        )}
      </div>
      <form
        action={generateAction}
        aria-busy={generatePending}
        className="space-y-3"
        id={`generate-revision-${selected.id}`}
      >
        <input name="campaignId" type="hidden" value={campaignId} />
        <input name="assetType" type="hidden" value={selected.assetType} />
        <input name="parentAssetVersionId" type="hidden" value={selected.id} />
        <Label htmlFor={`revise-asset-${selected.id}`}>Describe the change</Label>
        <Textarea
          id={`revise-asset-${selected.id}`}
          disabled={generatePending}
          name="instruction"
          onChange={(event) => setInstruction(event.target.value)}
          placeholder="What should change while preserving the approved visual direction?"
          value={instruction}
        />
        <div
          className="flex flex-wrap items-center gap-2"
          data-asset-editor-actions
        >
          <Button
            disabled={generatePending || savePending}
            onClick={onCancel}
            size="sm"
            type="button"
            variant="outline"
          >
            <XIcon />
            Cancel
          </Button>
          <Button
            disabled={generatePending || !instruction.trim()}
            name="intent"
            size="sm"
            type="submit"
            value="evaluate"
          >
            {generatePending ? (
              <InlineLoader
                label="The Campaign Brain is generating and evaluating a revision"
                size={16}
              />
            ) : (
              <SparklesIcon />
            )}
            {generatePending
              ? "Updating & evaluating..."
              : "Generate revision & evaluate"}
          </Button>
        </div>
        {generateState.status === "error" || generateState.status === "blocked" ? (
          <CampaignStudioMessage
            kind="error"
            recovery={
              <Button
                form={`generate-revision-${selected.id}`}
                size="sm"
                type="submit"
                variant="outline"
              >
                Try again
              </Button>
            }
          >
            {generateState.message}
          </CampaignStudioMessage>
        ) : null}
      </form>
    </div>
  );
}

function RecoverableRevision({
  campaignId,
  candidate,
  current,
  evaluationAction,
  evaluationPending,
  onContinueEditing,
  onShowCandidate,
  onShowCurrent,
  showCandidate,
}: {
  campaignId: string;
  candidate: ExecutionAssetVersionView;
  current: ExecutionAssetVersionView;
  evaluationAction: (formData: FormData) => void;
  evaluationPending: boolean;
  onContinueEditing: () => void;
  onShowCandidate: () => void;
  onShowCurrent: () => void;
  showCandidate: boolean;
}) {
  const pending =
    candidate.versionState === "EVALUATION_PENDING" || evaluationPending;
  const displayed = showCandidate ? candidate : current;

  return (
    <div className="space-y-4" data-recoverable-asset-revision>
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-md border bg-muted/20 p-3">
        <div>
          <p className="text-sm font-semibold">
            {pending
              ? "Updating and evaluating"
              : "Edited revision preserved"}
          </p>
          {pending ? (
            <CampaignStudioMessage className="mt-1" kind="status">
              The previous evaluated version remains current until this evaluation completes.
            </CampaignStudioMessage>
          ) : null}
        </div>
        <div className="flex items-center gap-1 rounded-md border bg-background p-1">
          <Button
            aria-pressed={showCandidate}
            disabled={pending}
            onClick={onShowCandidate}
            size="sm"
            type="button"
            variant={showCandidate ? "secondary" : "ghost"}
          >
            Edited revision
          </Button>
          <Button
            aria-pressed={!showCandidate}
            disabled={pending}
            onClick={onShowCurrent}
            size="sm"
            type="button"
            variant={!showCandidate ? "secondary" : "ghost"}
          >
            Current version
          </Button>
        </div>
      </div>

      {displayed.contentText !== null ? (
        <div className="max-h-[28rem] min-h-56 overflow-y-auto rounded-md border bg-background p-4">
          <p className="whitespace-pre-wrap text-sm leading-6" dir="auto">
            {displayed.contentText}
          </p>
        </div>
      ) : (
        <div className="relative aspect-[16/10] overflow-hidden rounded-md border bg-muted/30">
          {displayed.previewUrl ? (
            <Image
              alt={displayed.title}
              className="object-contain"
              fill
              sizes="(min-width: 1280px) 65vw, 100vw"
              src={displayed.previewUrl}
              unoptimized
            />
          ) : (
            <div className="flex h-full items-center justify-center text-muted-foreground">
              <FileImageIcon className="size-7" />
            </div>
          )}
        </div>
      )}

      {showCandidate ? (
        <div className="flex flex-wrap items-center gap-2 border-t pt-4">
          <Button
            disabled={pending}
            onClick={onContinueEditing}
            size="sm"
            type="button"
            variant="outline"
          >
            <PencilIcon />
            Continue editing
          </Button>
          <form action={evaluationAction} id={`retry-evaluation-${candidate.id}`}>
            <input name="campaignId" type="hidden" value={campaignId} />
            <input name="executionAssetId" type="hidden" value={candidate.id} />
            {pending ? (
              <Button disabled size="sm" type="submit">
                <InlineLoader
                  label="The Campaign Brain is evaluating this revision"
                  size={16}
                />
                Updating & evaluating...
              </Button>
            ) : null}
          </form>
          {!pending ? (
            <div className="basis-full">
              <CampaignStudioMessage
                kind="error"
                recovery={
                  <Button
                    form={`retry-evaluation-${candidate.id}`}
                    size="sm"
                    type="submit"
                    variant="outline"
                  >
                    Try again
                  </Button>
                }
              >
                The Campaign Brain could not complete the request. Your edited revision has been preserved.
              </CampaignStudioMessage>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function BriefItem({ className, label, value }: { className?: string; label: string; value: string }) {
  return (
    <div className={className}>
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-1 whitespace-pre-wrap leading-6" dir="auto">{value}</dd>
    </div>
  );
}

function Findings({ findings }: { findings: Evaluator6Finding[] }) {
  const groups: Array<{
    status: Evaluator6Status;
    label: string;
    icon: typeof CheckCircle2Icon;
    className: string;
  }> = [
    { status: "ALIGNED", label: "Strong alignment", icon: CheckCircle2Icon, className: "text-emerald-700 dark:text-emerald-400" },
    { status: "NEEDS_ATTENTION", label: "Opportunities to address", icon: AlertTriangleIcon, className: "text-amber-700 dark:text-amber-400" },
    { status: "INSUFFICIENT_EVIDENCE", label: "Evidence is limited", icon: InfoIcon, className: "text-muted-foreground" },
  ];
  return (
    <div className="mt-3 space-y-4">
      {groups.map((group) => {
        const groupFindings = findings.filter((finding) => finding.status === group.status);
        if (!groupFindings.length) return null;
        const Icon = group.icon;
        return (
          <section key={group.status}>
            <h5 className={cn("flex items-center gap-2 text-xs font-semibold", group.className)}>
              <Icon className="size-4" />
              {group.label}
            </h5>
            <ul className="mt-2 space-y-2">
              {groupFindings.map((finding) => (
                <li className="rounded-md border p-3" key={finding.criterionId}>
                  <p className="text-xs font-semibold">{finding.criterionId.replaceAll("_", " ")}</p>
                  <p className="mt-1 text-sm leading-5" dir="auto">{finding.explanation}</p>
                  <p className="mt-1 text-xs text-muted-foreground" dir="auto">{finding.impact}</p>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

const presentationChecklist = [
  { id: "check-story", label: "The story supports the client decision", checked: false },
  { id: "check-evidence", label: "Claims are connected to available evidence", checked: false },
  { id: "check-assets", label: "Only intended Assets are included", checked: false },
] as const;

// Retained temporarily while existing presentation data is migrated to the new workflow.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function CampaignPresentationBuilder({
  data,
}: {
  data: ExecutionAssetsWorkspaceData;
}) {
  const assets = useMemo(
    () => toFinalizedPresentationAssets(data.assets),
    [data.assets],
  );
  const presentation = useMemo(
    () =>
      createCampaignPresentationDraft({
        assets,
        campaignId: data.campaignId,
        campaignName: data.campaignName,
      }),
    [assets, data.campaignId, data.campaignName],
  );

  return (
    <div className="overflow-hidden rounded-lg border bg-card" data-campaign-presentation-builder>
      <PresentationBuilderController
        assets={assets}
        brandName={data.brandName}
        initialChecklist={presentationChecklist.map((item) => ({ ...item }))}
        initialPresentation={presentation}
        initialSelectedAssetIds={assets.map((asset) => asset.id)}
        reviewIssues={[]}
        templates={campaignPresentationTemplates}
      />
    </div>
  );
}
