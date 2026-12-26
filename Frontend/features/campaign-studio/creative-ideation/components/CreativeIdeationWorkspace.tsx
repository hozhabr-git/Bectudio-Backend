"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import {
  ArrowUpIcon,
  CheckCircle2Icon,
  ChevronRightIcon,
  FileSearchIcon,
  LightbulbIcon,
  LockKeyholeIcon,
  MoreHorizontalIcon,
  ShuffleIcon,
  XIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { AgentSwitch } from "@/components/ui/agent-switch";
import { Button } from "@/components/ui/button";
import { InlineLoader } from "@/components/ui/inline-loader";
import { RoadmapStatusPill } from "@/components/review/RoadmapStatusPill";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { CampaignStudioMessage } from "@/features/campaign-studio/components/CampaignStudioMessage";
import {
  brainstormCreativeSectionAction,
  evaluateCreativeBriefAction,
} from "@/features/campaign-studio/creative-ideation/actions";
import {
  approveCreativeDirectionAction,
  clearApprovedCreativeDirectionAction,
  developCopilotDirectionAction,
  saveCopilotDirectionAction,
  updateCreativeDirectionAction,
} from "@/features/campaign-studio/creative-ideation/direction-actions";
import {
  revertCreativeFoundationToCurrentSnapshotAction,
} from "@/features/campaign-studio/creative-ideation/foundation-actions";
import {
  evaluateCreativeFoundationCandidateAction,
  prepareCreativeFoundationCandidateAction,
  publishCreativeFoundationCandidateAction,
} from "@/features/campaign-studio/creative-ideation/candidate-actions";
import {
  creativeFoundationSectionDefinitions,
  type CreativeBriefSectionKey,
  type CreativeDirection,
  type CreativeEvaluation,
  type CreativeFoundationSectionKey,
  type CreativeIdeationWorkspace as Workspace,
  type CreativeMessage as CreativeThreadMessage,
  type CreativeSource,
} from "@/features/campaign-studio/creative-ideation/types";
import {
  classifyStrategyStaleReason,
  formatStaleDate,
  type StrategyStaleReasonKind,
} from "@/features/campaign-studio/stale-reason-display";

type CopilotMode = "EXPLORE" | "REFINE";
type DevelopTarget = { kind: "DIRECTION"; directionId: string };
type DirectionCanvas = {
  directionId: string;
  expectedUpdatedAt: string;
};
type EvaluatingDirection = {
  directionId: string | null;
  label: string;
};
type CreativeMessageTarget =
  | "BRAINSTORM"
  | "PROPOSAL"
  | "EARLIER_SUGGESTIONS"
  | "REFLECTION"
  | "DIRECTION_EDITOR"
  | "APPROVAL"
  | "FOUNDATION"
  | "STRATEGY_UPDATE";
type CreativeMessage = {
  kind: "success" | "error";
  retry?: () => void;
  target: CreativeMessageTarget;
  text: string;
};

const copilotTabOptions: ReadonlyArray<{
  id: string;
  label: string;
  panelId: string;
  value: CopilotMode;
}> = [
  {
    id: "creative-copilot-tab-explore",
    label: "Brainstorm with Brain",
    panelId: "creative-copilot-panel-explore",
    value: "EXPLORE",
  },
  {
    id: "creative-copilot-tab-develop",
    label: "Evaluate with Brain",
    panelId: "creative-copilot-panel-develop",
    value: "REFINE",
  },
];

const defaultCreativeFoundationSection = creativeFoundationSectionDefinitions[0];

function provenanceChangeDescription(
  change: Workspace["foundationReadiness"]["pendingChanges"][number],
) {
  const changes: string[] = [];
  if (change.pinChanges.brainBuild) {
    changes.push(
      change.currentPins.brainBuildNumber === null
        ? "the current Campaign Brain build"
        : `Campaign Brain build ${change.currentPins.brainBuildNumber}`,
    );
  }
  if (change.pinChanges.ruleVersion || change.pinChanges.ruleContent) {
    changes.push(`Strategy evaluation rule ${change.currentPins.ruleVersion}`);
  }
  return changes.join(" and ");
}

function revealProposal(
  scroller: HTMLDivElement | null,
  proposal: HTMLElement | null,
  behavior: ScrollBehavior,
) {
  if (!proposal) return;
  if (
    window.matchMedia("(min-width: 1280px)").matches &&
    scroller &&
    scroller.scrollHeight > scroller.clientHeight
  ) {
    scroller?.scrollTo({ behavior: "auto", top: 0 });
    return;
  }
  proposal.scrollIntoView({ behavior, block: "nearest" });
}

function formatDirectionDate(value: string | null) {
  if (!value) return "Existing section direction";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Existing section direction";

  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function compactDirectionText(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function directionTitle(direction: CreativeDirection) {
  const persistedTitle = direction.title?.trim();
  if (persistedTitle) return persistedTitle;

  const content = compactDirectionText(direction.content)
    .replace(/^[#>*\-\s]+/, "")
    .replace(/^[“”"']+|[“”"']+$/g, "");
  const firstSentence = content.split(/(?<=[.!?])\s+/)[0]?.trim() || content;
  if (firstSentence.length <= 84) return firstSentence;
  return firstSentence.slice(0, 81).trimEnd() + "…";
}

function directionContentTitle(value: string) {
  const content = compactDirectionText(value);
  return content.length <= 84
    ? content
    : content.slice(0, 81).trimEnd() + "…";
}

function resizeCopilotComposer(element: HTMLTextAreaElement | null) {
  if (!element) return;

  element.style.height = "0px";
  const nextHeight = Math.min(140, Math.max(64, element.scrollHeight));
  element.style.height = nextHeight + "px";
  element.style.overflowY = element.scrollHeight > 140 ? "auto" : "hidden";
}

function resizeReflectionComposer(element: HTMLTextAreaElement | null) {
  if (!element) return;

  element.style.height = "0px";
  element.style.height = Math.max(64, element.scrollHeight) + "px";
  element.style.overflowY = "hidden";
}

function directionExcerpt(direction: CreativeDirection) {
  const content = compactDirectionText(direction.content);
  return content.length <= 140 ? content : content.slice(0, 137).trimEnd() + "…";
}

function approvedDirectionStatus(
  direction: CreativeDirection,
  approverNamesById: Readonly<Record<string, string>> | undefined,
) {
  if (!direction.approvedAt) return null;
  const approverName = direction.approvedBy
    ? approverNamesById?.[direction.approvedBy]?.trim()
    : "";
  if (!approverName) return "Approved";

  return `Approved by ${approverName} · ${formatDirectionDate(direction.approvedAt)}`;
}

function mergeDirectionLibraries(
  current: Partial<Record<CreativeFoundationSectionKey, CreativeDirection[]>>,
  incoming: Partial<Record<CreativeFoundationSectionKey, CreativeDirection[]>>,
) {
  const keys = new Set<CreativeFoundationSectionKey>([
    ...(Object.keys(current) as CreativeFoundationSectionKey[]),
    ...(Object.keys(incoming) as CreativeFoundationSectionKey[]),
  ]);
  let changed = false;
  const next = { ...current };

  for (const key of keys) {
    const local = current[key] ?? [];
    const server = incoming[key] ?? [];
    const serverById = new Map(
      server.map((direction) => [direction.id, direction]),
    );
    const merged = local.map((direction) => {
      const fromServer = serverById.get(direction.id);
      if (!fromServer) return direction;
      serverById.delete(direction.id);
      if (
        fromServer.approvedAt === direction.approvedAt &&
        fromServer.approvedBy === direction.approvedBy &&
        fromServer.updatedAt === direction.updatedAt &&
        fromServer.title === direction.title &&
        fromServer.content === direction.content
      ) {
        return direction;
      }
      changed = true;
      return fromServer;
    });
    for (const direction of serverById.values()) {
      merged.push(direction);
      changed = true;
    }
    next[key] = merged;
  }

  return changed ? next : current;
}

function presentCreativeMessage(message: string) {
  return message
    .replaceAll("Validation failed", "Let's explore another direction.")
    .replaceAll("validation failed", "Let's explore another direction.")
    .replaceAll("Brainstormer", "Campaign Brain")
    .replaceAll("Evaluator", "Campaign Brain")
    .replaceAll("Evaluation", "Campaign Brain comparison")
    .replaceAll("evaluation", "Campaign Brain comparison")
    .replaceAll("Validation", "Campaign Brain comparison")
    .replaceAll("validation", "Campaign Brain comparison")
    .replaceAll("Reviewer", "Campaign Brain")
    .replaceAll("reviewer", "Campaign Brain")
    .replaceAll("Failed", "Could not be completed")
    .replaceAll("failed", "could not be completed");
}

function presentCreativePerspective(message: string) {
  return presentCreativeMessage(message)
    .replaceAll(
      "The idea lacks differentiation.",
      "This direction could become more distinctive by exploring a sharper point of view.",
    )
    .replaceAll(
      "The idea is not aligned.",
      "There may be an opportunity to connect this direction more closely with the Campaign strategy.",
    )
    .replaceAll(
      "Needs improvement.",
      "This direction could be strengthened through further development.",
    );
}

function Sources({
  sources,
  showEmpty = false,
}: {
  sources: CreativeSource[];
  showEmpty?: boolean;
}) {
  if (!sources.length) {
    return showEmpty ? (
      <div className="mt-3 text-xs">
        <p className="font-medium text-foreground">Sources</p>
        <p className="mt-1 text-muted-foreground">
          No sources cited for this proposal.
        </p>
      </div>
    ) : null;
  }

  return (
    <details className="mt-3 text-xs text-muted-foreground">
      <summary className="w-fit cursor-pointer rounded-sm font-medium underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        Sources ({sources.length})
      </summary>
      <ul className="mt-2 space-y-1 border-s ps-3 text-muted-foreground">
        {sources.map((source) => (
          <li dir="auto" key={source.fileId}>
            {source.filename}
          </li>
        ))}
      </ul>
    </details>
  );
}

const creativeRubricCriterionLabels: Readonly<Record<string, string>> = {
  brand_fit: "Brand fit",
  conceptual_distinction: "Conceptual distinction",
  creative_platform_integrity: "Creative platform integrity",
  message_discipline: "Message discipline",
  single_minded_coherence: "Single-minded coherence",
};

function presentCreativeRubricCriterion(criterion: string) {
  const normalized = criterion.trim();
  if (!normalized.includes("_")) {
    return presentCreativePerspective(normalized);
  }

  return (
    creativeRubricCriterionLabels[normalized] ??
    normalized
      .split("_")
      .filter(Boolean)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(" ")
  );
}

function EvaluationSourceReference({ reference }: { reference: string | null }) {
  return reference ? (
    <div className="mt-2 text-[13px] leading-5 text-muted-foreground">
      <p className="text-[11px] font-medium text-foreground">Source reference</p>
      <p className="mt-1" dir="auto">
        {presentCreativePerspective(reference)}
      </p>
    </div>
  ) : (
    <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
      No specific source reference was cited.
    </p>
  );
}

function ReflectionSections({ evaluation }: { evaluation: CreativeEvaluation }) {
  return (
    <div className="space-y-5">
      <section>
        <p className="text-[11px] font-medium">What feels strong</p>
        <p className="mt-1 text-[13px] leading-5 text-muted-foreground" dir="auto">
          {presentCreativePerspective(evaluation.explanation)}
        </p>
      </section>
      {evaluation.violatedCriteria.length ? (
        <section>
          <p className="text-[11px] font-medium">Questions worth considering</p>
          <ul className="mt-2 list-disc space-y-1 ps-4 text-[13px] leading-5 text-muted-foreground">
            {evaluation.violatedCriteria.map((criterion) => (
              <li dir="auto" key={criterion}>
                {presentCreativeRubricCriterion(criterion)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section>
        <p className="text-[11px] font-medium">Connection to campaign thinking</p>
        <EvaluationSourceReference reference={evaluation.evidenceSource} />
      </section>
      <section>
        <p className="text-[11px] font-medium">Evidence</p>
        <Sources showEmpty sources={evaluation.sources} />
      </section>
    </div>
  );
}

function LockedWorkspace({ workspace }: { workspace: Workspace }) {
  return (
    <div
      className="mx-auto mt-12 max-w-2xl rounded-lg border bg-card p-8 text-center shadow-sm"
      data-creative-ideation-locked="true"
    >
      <span className="mx-auto grid size-12 place-items-center rounded-xl bg-muted text-muted-foreground">
        <LockKeyholeIcon className="size-5" />
      </span>
      <h1 className="mt-5 text-2xl font-semibold">Creative Brief</h1>
      <CampaignStudioMessage
        className="mx-auto mt-3 max-w-lg text-left"
        kind="blocked"
        recovery={
          <Button asChild variant="outline">
            <Link href={"/campaign-studio/" + workspace.campaign.id}>
              Back to Campaign
            </Link>
          </Button>
        }
      >
        <p>
          Your creative workspace becomes available when all five Campaign
          Knowledge sources are ready.
        </p>
        <p className="mt-2 font-medium">Campaign Knowledge is being prepared</p>
        <ul className="mt-1 space-y-1">
          {workspace.gate.missingDocumentTitles.map((title) => (
            <li key={title}>• {title}</li>
          ))}
        </ul>
      </CampaignStudioMessage>
    </div>
  );
}

function EarlierSuggestionCard({
  disabled,
  expanded,
  message,
  onSave,
  onToggle,
  saved,
  saving,
}: {
  disabled: boolean;
  expanded: boolean;
  message: CreativeThreadMessage;
  onSave: () => void;
  onToggle: () => void;
  saved: boolean;
  saving: boolean;
}) {
  const previewRef = useRef<HTMLParagraphElement>(null);
  const [canExpand, setCanExpand] = useState(false);

  useEffect(() => {
    const preview = previewRef.current;
    if (!preview || expanded) return;

    const measure = () => {
      setCanExpand(preview.scrollHeight > preview.clientHeight + 1);
    };

    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }

    const observer = new ResizeObserver(measure);
    observer.observe(preview);
    return () => observer.disconnect();
  }, [expanded, message.content]);

  return (
    <article className="rounded-lg border bg-background p-3">
      <div className="flex items-center justify-between gap-3">
        <time
          className="text-[11px] text-muted-foreground"
          dateTime={message.createdAt}
        >
          {formatDirectionDate(message.createdAt)}
        </time>
        {saved ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
            <CheckCircle2Icon aria-hidden="true" className="size-3.5" />
            Saved
          </span>
        ) : (
          <Button
            aria-busy={saving}
            disabled={disabled}
            onClick={onSave}
            size="xs"
            type="button"
            variant="outline"
          >
            {saving ? <InlineLoader label="Saving Direction" size={14} /> : null}
            Save
          </Button>
        )}
      </div>
      <p
        className={
          "mt-2 whitespace-pre-wrap text-[13px] leading-5 text-foreground/90 [overflow-wrap:anywhere] " +
          (expanded ? "" : "line-clamp-2")
        }
        dir="auto"
        id={"earlier-suggestion-" + message.id}
        ref={previewRef}
      >
        {message.content}
      </p>
      {canExpand ? (
        <Button
          aria-controls={"earlier-suggestion-" + message.id}
          aria-expanded={expanded}
          className="mt-2"
          onClick={onToggle}
          size="xs"
          type="button"
          variant="ghost"
        >
          {expanded ? "Show less" : "Show more"}
        </Button>
      ) : null}
    </article>
  );
}

export function CreativeIdeationWorkspace({
  workspace,
}: {
  workspace: Workspace;
}) {
  const router = useRouter();
  const visibleDefinitions = creativeFoundationSectionDefinitions;
  const [activeKey, setActiveKey] = useState<CreativeFoundationSectionKey>(
    defaultCreativeFoundationSection.key,
  );
  const [copilotMode, setCopilotMode] =
    useState<CopilotMode>("EXPLORE");
  const [directionsOpen, setDirectionsOpen] = useState(false);
  const [earlierSuggestionsOpen, setEarlierSuggestionsOpen] = useState(false);
  const [expandedEarlierSuggestionId, setExpandedEarlierSuggestionId] =
    useState<string | null>(null);
  const [visibleEarlierSuggestionCount, setVisibleEarlierSuggestionCount] =
    useState(4);
  const [contextOpen, setContextOpen] = useState(false);
  const [directionCanvas, setDirectionCanvas] =
    useState<DirectionCanvas | null>(null);
  const [developTarget, setDevelopTarget] = useState<DevelopTarget | null>(null);
  const [clearApprovalOpen, setClearApprovalOpen] = useState(false);
  const [strategyReviewOpen, setStrategyReviewOpen] = useState(false);
  const [publishDialogOpen, setPublishDialogOpen] = useState(false);
  const [riskAcceptance, setRiskAcceptance] = useState("");
  const [ownDirectionTitle, setOwnDirectionTitle] = useState("");
  const [ownDirectionContent, setOwnDirectionContent] = useState("");
  const [compactContext, setCompactContext] = useState(false);
  const contextPanelRef = useRef<HTMLElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const reflectionComposerRef = useRef<HTMLTextAreaElement>(null);
  const [chatInput, setChatInput] = useState("");
  const [reflectionContent, setReflectionContent] = useState("");
  const [reflectionDirectionId, setReflectionDirectionId] = useState<string | null>(null);
  const [evaluatingDirection, setEvaluatingDirection] =
    useState<EvaluatingDirection | null>(null);
  const [newProposalId, setNewProposalId] = useState<string | null>(null);
  const [savingProposalId, setSavingProposalId] = useState<string | null>(null);
  const [message, setMessage] = useState<CreativeMessage | null>(null);
  const [localEvaluations, setLocalEvaluations] = useState<
    CreativeEvaluation[]
  >(workspace.evaluations);
  const [localMessages, setLocalMessages] = useState(
    workspace.messagesBySection,
  );
  const [localDirectionsBySection, setLocalDirectionsBySection] = useState(
    workspace.directionsBySection,
  );
  useEffect(() => {
    setLocalDirectionsBySection((current) =>
      mergeDirectionLibraries(current, workspace.directionsBySection),
    );
  }, [workspace.directionsBySection]);
  const [workingDirectionIdsBySection, setWorkingDirectionIdsBySection] =
    useState<Partial<Record<CreativeFoundationSectionKey, string>>>(() =>
      Object.fromEntries(
        creativeFoundationSectionDefinitions.flatMap(({ key }) => {
          const directions = workspace.directionsBySection[key] ?? [];
          const working =
            directions.find((direction) => direction.approvedAt) ?? directions[0];
          return working ? [[key, working.id]] : [];
        }),
      ),
    );
  const activeProposalScrollRef = useRef<HTMLDivElement>(null);
  const activeProposalRef = useRef<HTMLElement>(null);
  const activeProposalHeadingRef = useRef<HTMLHeadingElement>(null);
  const proposalRequestTriggerRef = useRef<HTMLElement | null>(null);
  const revealedProposalKeyRef = useRef<string | null>(null);
  const [pending, startTransition] = useTransition();
  const clearMessage = () => setMessage(null);
  const showError = (
    target: CreativeMessageTarget,
    text: string,
    retry?: () => void,
  ) => {
    setMessage({ kind: "error", retry, target, text });
  };
  const showSuccess = (target: CreativeMessageTarget, text: string) => {
    setMessage({ kind: "success", target, text });
  };
  const renderMessage = (target: CreativeMessageTarget) => {
    if (!message || message.target !== target) return null;
    return (
      <CampaignStudioMessage
        className="mt-3"
        kind={message.kind}
        recovery={
          message.kind === "error" && message.retry ? (
            <Button
              className="h-7 border-red-300 bg-transparent px-2 text-[11px] text-red-800 hover:bg-red-100 hover:text-red-900"
              onClick={message.retry}
              size="sm"
              type="button"
              variant="outline"
            >
              Try again
            </Button>
          ) : undefined
        }
      >
        {message.text}
      </CampaignStudioMessage>
    );
  };
  useEffect(() => {
    const query = window.matchMedia("(max-width: 1535px)");
    const syncLayout = () => setCompactContext(query.matches);
    syncLayout();
    query.addEventListener("change", syncLayout);
    return () => query.removeEventListener("change", syncLayout);
  }, []);
  useEffect(() => {
    if (!compactContext || !contextOpen) return;

    const panel = contextPanelRef.current;
    const focusableSelector =
      'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    (panel?.querySelector<HTMLElement>(focusableSelector) ?? panel)?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setContextOpen(false);
        return;
      }
      if (event.key !== "Tab" || !panel) return;

      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(focusableSelector),
      );
      if (!focusable.length) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousBodyOverflow;
      previouslyFocused?.focus();
    };
  }, [compactContext, contextOpen]);
  useEffect(() => {
    resizeCopilotComposer(composerRef.current);
  }, [chatInput, copilotMode]);
  useEffect(() => {
    resizeReflectionComposer(reflectionComposerRef.current);
  }, [reflectionContent, copilotMode]);
  const activeDefinition =
    visibleDefinitions.find((section) => section.key === activeKey) ??
    defaultCreativeFoundationSection;
  const activeIdeas = useMemo(
    () =>
      (localMessages[activeKey] ?? []).filter(
        (message) => message.role === "ASSISTANT",
      ),
    [activeKey, localMessages],
  );
  const activeProposal = activeIdeas[activeIdeas.length - 1] ?? null;
  const activeProposalIsNew = newProposalId === activeProposal?.id;
  const earlierSuggestions = (activeProposal
    ? activeIdeas.slice(0, -1)
    : activeIdeas
  )
    .slice()
    .reverse();
  const visibleEarlierSuggestions = earlierSuggestions.slice(
    0,
    visibleEarlierSuggestionCount,
  );
  const activeProposalRevealKey = activeProposal
    ? activeKey + ":" + activeProposal.id
    : null;
  useEffect(() => {
    if (
      !activeProposal ||
      !activeProposalRevealKey ||
      copilotMode !== "EXPLORE" ||
      newProposalId === activeProposal.id ||
      revealedProposalKeyRef.current === activeProposalRevealKey
    ) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      revealProposal(
        activeProposalScrollRef.current,
        activeProposalRef.current,
        "auto",
      );
      revealedProposalKeyRef.current = activeProposalRevealKey;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [
    activeProposal,
    activeProposalRevealKey,
    copilotMode,
    newProposalId,
  ]);
  useEffect(() => {
    if (!newProposalId || activeProposal?.id !== newProposalId) return;

    const frame = window.requestAnimationFrame(() => {
      revealProposal(
        activeProposalScrollRef.current,
        activeProposalRef.current,
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      );
      revealedProposalKeyRef.current = activeProposalRevealKey;

      const activeElement = document.activeElement;
      const activelyTyping =
        activeElement instanceof HTMLInputElement ||
        activeElement instanceof HTMLTextAreaElement ||
        (activeElement instanceof HTMLElement && activeElement.isContentEditable);
      const requestTrigger = proposalRequestTriggerRef.current;
      const focusCanMove =
        activeElement === document.body ||
        activeElement === requestTrigger;
      if (!activelyTyping && focusCanMove) {
        activeProposalHeadingRef.current?.focus({ preventScroll: true });
      }
      proposalRequestTriggerRef.current = null;
    });
    const highlightTimer = window.setTimeout(() => {
      setNewProposalId((current) =>
        current === newProposalId ? null : current,
      );
    }, 2400);

    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(highlightTimer);
    };
  }, [activeProposal?.id, activeProposalRevealKey, newProposalId]);
  const activeDirectionLibrary = localDirectionsBySection[activeKey] ?? [];
  const activeProposalDirection = activeProposal
    ? activeDirectionLibrary.find(
        (direction) => direction.sourceMessageId === activeProposal.id,
      ) ?? null
    : null;
  const activeProposalEvaluated = Boolean(
    activeProposalDirection &&
      localEvaluations.some(
        (evaluation) =>
          evaluation.sectionKey === activeKey &&
          evaluation.creativeDirectionId === activeProposalDirection.id,
      ),
  );
  const approvedDirection = activeDirectionLibrary.find(
    (direction) => direction.approvedAt,
  );
  const workingDirection =
    activeDirectionLibrary.find(
      (direction) =>
        direction.id === workingDirectionIdsBySection[activeKey],
    ) ??
    approvedDirection ??
    activeDirectionLibrary[0] ??
    null;
  const approvedSectionCount = creativeFoundationSectionDefinitions.filter(
    ({ key }) =>
      (localDirectionsBySection[key] ?? []).some(
        (direction) => direction.approvedAt,
      ),
  ).length;
  const allDirectionsApproved =
    approvedSectionCount === creativeFoundationSectionDefinitions.length;
  const foundationReady = Boolean(
    workspace.foundationReadiness.currentSnapshot,
  );
  const foundationReview = workspace.foundationReview ?? {
    candidate: null,
    evaluation: null,
    publication: null,
  };
  const foundationCandidate = foundationReview.candidate;
  const wholeEvaluation = foundationReview.evaluation;
  const wholeEvaluationHardBlocked =
    wholeEvaluation?.verdict === "INSUFFICIENT_EVIDENCE" ||
    wholeEvaluation?.verdict === "REJECTED";
  const wholeEvaluationNeedsRiskAcceptance =
    wholeEvaluation?.verdict === "NEEDS_ATTENTION";
  const canConfirmCandidate = Boolean(
    foundationCandidate &&
      wholeEvaluation &&
      !wholeEvaluationHardBlocked &&
      (!wholeEvaluationNeedsRiskAcceptance || riskAcceptance.trim()),
  );
  const pendingChangeBySection = new Map(
    workspace.foundationReadiness.pendingChanges.map((change) => [
      change.sectionKey,
      change,
    ]),
  );
  const reviewDefinitions =
    workspace.foundationReadiness.pendingChanges.length === 1
      ? creativeFoundationSectionDefinitions.filter(
          ({ key }) => key === workspace.foundationReadiness.pendingChanges[0]?.sectionKey,
        )
      : creativeFoundationSectionDefinitions;
  const nextStrategyVersion =
    (workspace.foundationReadiness.currentSnapshot?.version ?? 0) + 1;
  const foundationChanged =
    !foundationReady && workspace.foundationReadiness.hasHistoricalSnapshot;
  const staleSections = creativeFoundationSectionDefinitions.flatMap(
    (section) => {
      const readiness =
        workspace.foundationReadiness.sectionReadinessBySection[section.key];
      return readiness?.state === "STALE"
        ? [{ ...section, ...readiness }]
        : [];
    },
  );
  const staleReasonKinds = new Set(
    staleSections.map((section) =>
      classifyStrategyStaleReason(section.staleReason),
    ),
  );
  const strategyStaleReasonKind: StrategyStaleReasonKind =
    staleReasonKinds.size === 1
      ? (staleReasonKinds.values().next().value ?? "UNKNOWN")
      : "UNKNOWN";
  const staleSectionDates = staleSections.map((section) =>
    formatStaleDate(section.staleAt),
  );
  const commonStaleDate =
    staleSectionDates.length > 0 &&
    staleSectionDates.every(Boolean) &&
    new Set(staleSectionDates).size === 1
      ? staleSectionDates[0]
      : null;
  const directionCanvasOpen = directionCanvas !== null;
  const directionCanvasHasUnsavedChanges = Boolean(
    directionCanvas &&
      workingDirection &&
      (ownDirectionTitle !== (workingDirection.title ?? "") ||
        ownDirectionContent !== workingDirection.content),
  );
  const reflectionDirection = activeDirectionLibrary.find(
    (direction) => direction.id === reflectionDirectionId && direction.content.trim() === reflectionContent.trim(),
  ) ?? null;
  const reflectionEvaluations = useMemo(
    () =>
      reflectionDirection
        ? localEvaluations.filter(
            (evaluation) =>
              evaluation.sectionKey === activeKey &&
              evaluation.creativeDirectionId === reflectionDirection.id,
          )
        : [],
    [activeKey, localEvaluations, reflectionDirection],
  );
  const evaluationPending = evaluatingDirection !== null;
  const currentReflection = evaluationPending
    ? null
    : reflectionEvaluations.find((evaluation) => !evaluation.resolvedAt) ?? null;
  const approvalBlockedByEvidence =
    currentReflection?.status === "INSUFFICIENT_EVIDENCE";
  const reflectionHistory = evaluationPending
    ? []
    : currentReflection
      ? reflectionEvaluations.filter((evaluation) => evaluation.id !== currentReflection.id)
      : reflectionEvaluations;
  // Moving to another section, or to another saved version of the same
  // Direction, abandons whatever was in the reflection editor. Reloading it
  // while rendering means the textarea never paints one Direction's text under
  // another's heading. See https://react.dev/learn/you-might-not-need-an-effect.
  const reflectionSource = `${activeKey}:${workingDirection?.id ?? ""}:${workingDirection?.updatedAt ?? ""}`;
  // Starts unset so the first render loads the editor, as the effect did.
  const [loadedReflectionSource, setLoadedReflectionSource] = useState<string | null>(null);
  if (loadedReflectionSource !== reflectionSource) {
    setLoadedReflectionSource(reflectionSource);
    setReflectionContent(workingDirection?.content ?? "");
    setReflectionDirectionId(workingDirection?.id ?? null);
  }
  const savedDirectionLibrary = [
    ...activeDirectionLibrary.filter((direction) => direction.approvedAt),
    ...activeDirectionLibrary.filter((direction) => !direction.approvedAt),
  ];
  const readOnly = workspace.brief.status === "APPROVED";

  if (!workspace.gate.unlocked) {
    return <LockedWorkspace workspace={workspace} />;
  }

  const selectDirection = (key: CreativeFoundationSectionKey) => {
    if (directionCanvas || pending) return;
    revealedProposalKeyRef.current = null;
    setActiveKey(key);
    setDirectionCanvas(null);
    setDevelopTarget(null);
    setEarlierSuggestionsOpen(false);
    setExpandedEarlierSuggestionId(null);
    setVisibleEarlierSuggestionCount(4);
    setNewProposalId(null);
    setCopilotMode("EXPLORE");
    clearMessage();
    window.history.replaceState(
      null,
      "",
      "?section=" + key.toLowerCase(),
    );
  };

  const directionStatus = (key: CreativeBriefSectionKey) => {
    const directions = localDirectionsBySection[key] ?? [];
    const approved = directions.find((direction) => direction.approvedAt);
    const approvedStatus = approved
      ? approvedDirectionStatus(approved, workspace.approverNamesById)
      : null;
    if (approvedStatus) return approvedStatus;
    return directions.length
      ? `${directions.length} ${directions.length === 1 ? "Direction" : "Directions"}`
      : "No Direction";
  };

  const brainstorm = (requestOverride?: string) => {
    const request = (requestOverride ?? chatInput).trim();
    if (!request) return;
    const submittedFromComposer = requestOverride === undefined;
    proposalRequestTriggerRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setNewProposalId(null);
    clearMessage();
    startTransition(async () => {
      const result = await brainstormCreativeSectionAction({
        campaignId: workspace.campaign.id,
        sectionKey: activeKey,
        request,
        directionId: workingDirection?.id ?? null,
      });
      if (!result.ok) {
        proposalRequestTriggerRef.current = null;
        showError(
          "BRAINSTORM",
          presentCreativeMessage(result.message),
          () => brainstorm(request),
        );
        return;
      }
      setLocalMessages((current) => ({
        ...current,
        [activeKey]: [
          ...(current[activeKey] ?? []),
          {
            id: "user-" + Date.now(),
            role: "USER",
            content: request,
            sources: [],
            createdAt: new Date().toISOString(),
          },
          {
            id: result.assistantMessageId,
            role: "ASSISTANT",
            content: result.suggestion,
            sources: result.sources,
            createdAt: result.assistantMessageCreatedAt,
          },
        ],
      }));
      if (submittedFromComposer) {
        setChatInput((current) =>
          current.trim() === request ? "" : current,
        );
      }
      setCopilotMode("EXPLORE");
      setNewProposalId(result.assistantMessageId);
      if (result.evidenceStatus === "INSUFFICIENT") {
        showError(
          "PROPOSAL",
          "Campaign Knowledge did not contain enough context. Treat this as exploratory thinking.",
          () => brainstorm(request),
        );
      }
    });
  };

  const storeLocalDirection = (direction: CreativeDirection) => {
    setLocalDirectionsBySection((current) => {
      const existing = current[direction.sectionKey] ?? [];
      const next = existing.some((item) => item.id === direction.id)
        ? existing.map((item) =>
            item.id === direction.id ? direction : item,
          )
        : [direction, ...existing];
      return {
        ...current,
        [direction.sectionKey]: direction.approvedAt
          ? next.map((item) =>
              item.id === direction.id
                ? item
                : { ...item, approvedAt: null, approvedBy: null },
            )
          : next,
      };
    });
  };

  const saveActiveProposal = (
    assistantMessageId: string,
    target: "PROPOSAL" | "EARLIER_SUGGESTIONS" = "PROPOSAL",
  ) => {
    const savedDirection = activeDirectionLibrary.find(
      (direction) => direction.sourceMessageId === assistantMessageId,
    );
    if (
      savingProposalId === assistantMessageId ||
      savedDirection
    ) {
      return;
    }

    clearMessage();
    setSavingProposalId(assistantMessageId);
    startTransition(async () => {
      try {
        const result = await saveCopilotDirectionAction({
          campaignId: workspace.campaign.id,
          sectionKey: activeKey,
          assistantMessageId,
        });
        if (!result.ok) {
          showError(target, result.message, () =>
            saveActiveProposal(assistantMessageId, target),
          );
          return;
        }
        storeLocalDirection(result.direction);
      } catch {
        const message = "We couldn’t save this Creative Direction. Try again.";
        showError(target, message, () =>
          saveActiveProposal(assistantMessageId, target),
        );
      } finally {
        setSavingProposalId(null);
      }
    });
  };

  const completeDirectionEvaluation = async ({
    content,
    directionId,
    retry,
  }: {
    content: string;
    directionId: string | null;
    retry: () => void;
  }) => {
    try {
      const result = await evaluateCreativeBriefAction({
        campaignId: workspace.campaign.id,
        sectionKey: activeKey,
        directionId,
        directionContent: content,
      });
      if (!result.ok) {
        showError(
          "REFLECTION",
          presentCreativeMessage(result.message),
          retry,
        );
        return;
      }
      if (!result.direction) {
        showError(
          "REFLECTION",
          "The Direction could not be prepared for the Campaign Brain.",
          retry,
        );
        return;
      }
      storeLocalDirection(result.direction);
      setReflectionContent(result.direction.content);
      setReflectionDirectionId(result.direction.id);
      setLocalEvaluations((current) => [
        ...result.evaluations.map((evaluation) => ({
          ...evaluation,
          createdAt: new Date().toISOString(),
        })),
        ...current,
      ]);
      showSuccess("REFLECTION", "The Campaign Brain response is ready.");
    } finally {
      setEvaluatingDirection(null);
    }
  };

  const evaluateProposalDirection = (assistantMessageId: string) => {
    const proposal = activeIdeas.find((idea) => idea.id === assistantMessageId);
    const existingDirection =
      workingDirection?.sourceMessageId === assistantMessageId
        ? workingDirection
        : null;
    const initialContent = existingDirection?.content ?? proposal?.content ?? "";
    if (!initialContent.trim()) return;

    clearMessage();
    setCopilotMode("REFINE");
    setContextOpen(true);
    setReflectionContent(initialContent);
    setReflectionDirectionId(existingDirection?.id ?? null);
    setEvaluatingDirection({
      directionId: existingDirection?.id ?? null,
      label: existingDirection
        ? directionTitle(existingDirection)
        : directionContentTitle(initialContent),
    });
    startTransition(async () => {
      let preparedDirection: CreativeDirection;
      if (existingDirection) {
        preparedDirection = existingDirection;
      } else {
        const result = await developCopilotDirectionAction({
          campaignId: workspace.campaign.id,
          sectionKey: activeKey,
          assistantMessageId,
        });
        if (!result.ok) {
          showError(
            "REFLECTION",
            result.message,
            () => evaluateProposalDirection(assistantMessageId),
          );
          setEvaluatingDirection(null);
          return;
        }
        preparedDirection = result.direction;
      }
      storeLocalDirection(preparedDirection);
      setWorkingDirectionIdsBySection((current) => ({
        ...current,
        [activeKey]: preparedDirection.id,
      }));
      setReflectionContent(preparedDirection.content);
      setReflectionDirectionId(preparedDirection.id);
      setEvaluatingDirection({
        directionId: preparedDirection.id,
        label: directionTitle(preparedDirection),
      });
      setDevelopTarget(null);
      await completeDirectionEvaluation({
        content: preparedDirection.content,
        directionId: preparedDirection.id,
        retry: () => evaluateProposalDirection(assistantMessageId),
      });
    });
  };

  const requestDevelopDirection = (assistantMessageId: string) => {
    evaluateProposalDirection(assistantMessageId);
  };

  const openSavedDirectionForEvaluation = (directionId: string): void => {
    const direction = activeDirectionLibrary.find(
      (candidate) => candidate.id === directionId,
    );
    if (!direction) return;

    clearMessage();
    setWorkingDirectionIdsBySection((current) => ({
      ...current,
      [activeKey]: directionId,
    }));
    setReflectionContent(direction.content);
    setReflectionDirectionId(direction.id);
    setCopilotMode("REFINE");
    setContextOpen(false);
    setDevelopTarget(null);

    const storedEvaluation = localEvaluations.find(
      (evaluation) =>
        evaluation.sectionKey === activeKey &&
        evaluation.creativeDirectionId === direction.id &&
        !evaluation.resolvedAt,
    );
    if (storedEvaluation) {
      setEvaluatingDirection(null);
      return;
    }

    setEvaluatingDirection({
      directionId: direction.id,
      label: directionTitle(direction),
    });
    startTransition(async () => {
      await completeDirectionEvaluation({
        content: direction.content,
        directionId: direction.id,
        retry: () => openSavedDirectionForEvaluation(direction.id),
      });
    });
  };

  const requestDevelopSavedDirection = (directionId: string) => {
    if (workingDirection?.id === directionId) {
      openSavedDirectionForEvaluation(directionId);
      return;
    }
    if (workingDirection) {
      setDevelopTarget({ kind: "DIRECTION", directionId });
      return;
    }
    openSavedDirectionForEvaluation(directionId);
  };

  const clearApprovedDirection = () => {
    clearMessage();
    startTransition(async () => {
      const result = await clearApprovedCreativeDirectionAction({
        campaignId: workspace.campaign.id,
        sectionKey: activeKey,
      });
      if (!result.ok) {
        showError("APPROVAL", result.message, clearApprovedDirection);
        return;
      }
      setLocalDirectionsBySection((current) => ({
        ...current,
        [activeKey]: (current[activeKey] ?? []).map((direction) => ({
          ...direction,
          approvedAt: null,
          approvedBy: null,
        })),
      }));
      setClearApprovalOpen(false);
      showSuccess(
        "DIRECTION_EDITOR",
        "Approval removed. The Direction remains available.",
      );
      router.refresh();
    });
  };

  const reflectOnDirection = () => {
    const content = reflectionContent.trim();
    if (!content) return;
    const directionId = reflectionDirection?.id ?? reflectionDirectionId;
    clearMessage();
    setEvaluatingDirection({
      directionId,
      label: reflectionDirection
        ? directionTitle(reflectionDirection)
        : directionContentTitle(content),
    });
    startTransition(async () => {
      await completeDirectionEvaluation({
        content,
        directionId,
        retry: reflectOnDirection,
      });
    });
  };

  const editDirection = (direction: CreativeDirection) => {
    setWorkingDirectionIdsBySection((current) => ({
      ...current,
      [activeKey]: direction.id,
    }));
    setOwnDirectionTitle(direction.title ?? "");
    setOwnDirectionContent(direction.content);
    setDirectionCanvas({
      directionId: direction.id,
      expectedUpdatedAt: direction.updatedAt,
    });
    setContextOpen(true);
  };

  const cancelDirectionCanvas = () => {
    setOwnDirectionTitle("");
    setOwnDirectionContent("");
    setDirectionCanvas(null);
  };

  const saveDirectionCanvas = () => {
    const content = ownDirectionContent.trim();
    if (!content || !directionCanvas) return;
    clearMessage();
    startTransition(async () => {
      const updated = await updateCreativeDirectionAction({
        campaignId: workspace.campaign.id,
        sectionKey: activeKey,
        directionId: directionCanvas.directionId,
        expectedUpdatedAt: directionCanvas.expectedUpdatedAt,
        title: ownDirectionTitle,
        content,
      });
      if (!updated.ok) {
        showError("DIRECTION_EDITOR", updated.message, saveDirectionCanvas);
        return;
      }
      storeLocalDirection(updated.direction);
      cancelDirectionCanvas();
      showSuccess(
        "DIRECTION_EDITOR",
        updated.direction.approvedAt
          ? "Creative Direction saved."
          : "Creative Direction saved. Approve it again when it is final.",
      );
      router.refresh();
    });
  };

  const prepareDifferentDirection = () => {
    if (!activeProposal || chatInput.trim()) return;

    setChatInput(
      `Explore a meaningfully different direction for ${activeDefinition.label}.`,
    );
    window.requestAnimationFrame(() => {
      composerRef.current?.focus();
      resizeCopilotComposer(composerRef.current);
    });
  };

  const approveWorkingDirection = () => {
    if (!workingDirection) return;
    clearMessage();
    startTransition(async () => {
      const result = await approveCreativeDirectionAction({
        campaignId: workspace.campaign.id,
        sectionKey: activeKey,
        directionId: workingDirection.id,
      });
      if (!result.ok) {
        showError("REFLECTION", result.message, approveWorkingDirection);
        return;
      }
      storeLocalDirection(result.direction);
      if ("readinessError" in result) {
        showError(
          "REFLECTION",
          `Direction approved, but it is not ready to publish: ${result.readinessError}`,
        );
        router.refresh();
        return;
      }
      showSuccess(
        "REFLECTION",
        "Direction approved for this Section.",
      );
      router.refresh();
    });
  };

  const runFinalCoherenceReview = () => {
    if (!allDirectionsApproved) return;
    if (foundationCandidate && wholeEvaluation) {
      setPublishDialogOpen(true);
      return;
    }
    clearMessage();
    startTransition(async () => {
      let candidateId =
        foundationCandidate?.status === "PENDING_EVALUATION"
          ? foundationCandidate.id
          : null;
      if (!candidateId) {
        const prepared = await prepareCreativeFoundationCandidateAction({
          campaignId: workspace.campaign.id,
        });
        if (!prepared.ok) {
          showError("FOUNDATION", prepared.message, runFinalCoherenceReview);
          return;
        }
        candidateId = prepared.candidate.id;
      }
      const evaluated = await evaluateCreativeFoundationCandidateAction({
        campaignId: workspace.campaign.id,
        candidateId,
      });
      if (!evaluated.ok) {
        showError("FOUNDATION", evaluated.message, runFinalCoherenceReview);
        return;
      }
      showSuccess(
        "FOUNDATION",
        evaluated.summary.verdict === "APPROVED"
          ? "Final Coherence Review passed. Human confirmation is now available."
          : `Final Coherence Review completed with ${evaluated.summary.verdict.replaceAll("_", " ")}.`,
      );
      router.refresh();
    });
  };

  const publishStrategyVersion = () => {
    if (!foundationCandidate || !canConfirmCandidate) return;
    clearMessage();
    startTransition(async () => {
      const result = await publishCreativeFoundationCandidateAction({
        campaignId: workspace.campaign.id,
        candidateId: foundationCandidate.id,
        riskAcceptance: riskAcceptance.trim() || undefined,
      });
      if (result.ok) {
        setPublishDialogOpen(false);
        setStrategyReviewOpen(false);
        setRiskAcceptance("");
        showSuccess(
          "STRATEGY_UPDATE",
          `Strategy V${result.snapshot.version} is now live.${result.cleanupPending ? " Knowledge cleanup is queued for reconciliation." : ""}`,
        );
      } else {
        showError("STRATEGY_UPDATE", result.message, publishStrategyVersion);
      }
      router.refresh();
    });
  };

  const revertStrategyVersion = () => {
    const currentSnapshot = workspace.foundationReadiness.currentSnapshot;
    if (!currentSnapshot) return;
    const hasContentChanges = workspace.foundationReadiness.pendingChanges.some(
      (change) => change.contentChanged,
    );
    clearMessage();
    startTransition(async () => {
      const result =
        await revertCreativeFoundationToCurrentSnapshotAction({
          campaignId: workspace.campaign.id,
        });
      if (result.ok) {
        showSuccess(
          "STRATEGY_UPDATE",
          hasContentChanges
            ? `Working Directions now match Strategy V${currentSnapshot.version}.`
            : "The live Directions already match. Provenance changes still need to be published.",
        );
      } else {
        showError("STRATEGY_UPDATE", result.message, revertStrategyVersion);
      }
      router.refresh();
    });
  };

  const renderDirectionNavigation = (
    closeAfterSelect = false,
    inSheet = false,
  ) => (
    <nav
      aria-label="Sections"
      className={
        "flex min-h-0 flex-col overflow-hidden bg-card p-3 " +
        (inSheet
          ? "h-full"
          : "h-full rounded-lg border")
      }
      >
      <div className="shrink-0 px-2 pb-2">
        <p className="text-sm font-semibold">Sections</p>
      </div>
      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain [scrollbar-gutter:stable]">
        {visibleDefinitions.map((section, index) => {
          const active = section.key === activeKey;
          const outOfDate =
            workspace.foundationReadiness.sectionReadinessBySection[section.key]
              ?.state === "STALE";
          return (
            <button
              aria-current={active ? "page" : undefined}
              className={
                "group flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset " +
                (active
                  ? "bg-muted font-medium text-foreground"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground")
              }
              disabled={pending || directionCanvas !== null}
              key={section.key}
              onClick={() => {
                selectDirection(section.key);
                if (closeAfterSelect) setDirectionsOpen(false);
              }}
              type="button"
            >
              <span
                aria-hidden="true"
                className="shrink-0 font-mono text-[10px] tabular-nums text-muted-foreground"
              >
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-foreground">
                  {section.label}
                </span>
                {outOfDate ? (
                  <Badge
                    className="mt-1 border-amber-300 bg-amber-50 px-1.5 py-0 text-[10px] font-medium text-amber-800"
                    variant="outline"
                  >
                    Out of date
                  </Badge>
                ) : (
                  <span className="mt-0.5 block truncate text-[11px] font-normal text-muted-foreground">
                    {directionStatus(section.key)}
                  </span>
                )}
              </span>
              <ChevronRightIcon
                aria-hidden="true"
                className={
                  "size-4 shrink-0 transition-transform " +
                  (active
                    ? "translate-x-0 text-foreground"
                    : "-translate-x-0.5 text-muted-foreground/60 group-hover:translate-x-0 group-hover:text-foreground")
                }
              />
            </button>
          );
        })}
      </div>
    </nav>
  );

  const renderCopilotPanel = (inSheet = false) => (
    <section
      className={
        "flex min-h-0 flex-col bg-card " +
        (inSheet
          ? "h-full overflow-hidden scrollbar-hide"
          : "overflow-visible rounded-lg border shadow-sm " +
            (copilotMode === "REFINE"
              ? "2xl:h-full 2xl:overflow-hidden"
              : "2xl:overflow-visible"))
      }
    >
      <div className="shrink-0 border-b px-4 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold tracking-tight">
            {activeDefinition.label}
          </h2>
          <AgentSwitch
            aria-label="Creative Strategy actions"
            className="ml-auto"
            onValueChange={setCopilotMode}
            options={copilotTabOptions}
            value={copilotMode}
          />
        </div>
        {directionCanvasOpen ? (
          <CampaignStudioMessage className="mt-3" kind="status">
            Save the Direction before asking the Campaign Brain.
          </CampaignStudioMessage>
        ) : null}
      </div>

      <div
        aria-labelledby="creative-copilot-tab-explore"
        className={
          copilotMode === "EXPLORE"
            ? "flex flex-col"
            : "hidden"
        }
        hidden={copilotMode !== "EXPLORE"}
        id="creative-copilot-panel-explore"
        role="tabpanel"
      >
          <div
            className="p-4"
            data-creative-copilot-thread="true"
            ref={activeProposalScrollRef}
          >
            <section>
              <article
                aria-label={activeProposal ? undefined : "Explore a creative direction"}
                aria-labelledby={
                  activeProposal
                    ? "active-creative-direction-heading"
                    : undefined
                }
                className={
                  "w-full overflow-hidden rounded-lg border bg-background transition-[border-color,box-shadow] duration-500 " +
                  (activeProposalIsNew
                    ? "animate-in border-primary/60 shadow-md ring-2 ring-primary/20 fade-in-0 slide-in-from-bottom-1 zoom-in-95 motion-reduce:animate-none"
                    : "shadow-sm")
                }
                data-active-creative-direction-proposal={
                  activeProposal ? "true" : "false"
                }
                data-new-proposal={activeProposalIsNew ? "true" : "false"}
                ref={activeProposalRef}
              >
                {activeProposal ? (
                  <div
                    className={
                      "p-4 transition-colors duration-500 " +
                      (activeProposalIsNew
                        ? "bg-primary/[0.07]"
                        : "bg-muted/20")
                    }
                    data-active-proposal-surface="true"
                  >
                    <div className="flex min-w-0 items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <p className="text-xs font-semibold text-muted-foreground">
                          Direction
                        </p>
                        {activeProposalDirection?.approvedAt ? (
                          <RoadmapStatusPill label="Approved" state="done" />
                        ) : null}
                        {activeProposalIsNew ? (
                          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                            New
                          </span>
                        ) : null}
                      </div>
                      {!readOnly && activeProposalDirection?.approvedAt ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              aria-label="More direction actions"
                              disabled={pending}
                              size="icon-sm"
                              type="button"
                              variant="ghost"
                            >
                              <MoreHorizontalIcon className="size-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onSelect={() => setClearApprovalOpen(true)}
                            >
                              Remove approval
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : null}
                    </div>
                    <h3
                      className="mt-4 whitespace-pre-wrap text-base font-semibold leading-7 outline-none focus-visible:ring-2 focus-visible:ring-ring [overflow-wrap:anywhere]"
                      dir="auto"
                      id="active-creative-direction-heading"
                      ref={activeProposalHeadingRef}
                      tabIndex={-1}
                    >
                      {activeProposal.content}
                    </h3>
                    <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                      <Button
                        className="text-muted-foreground"
                        disabled={pending || readOnly || directionCanvasOpen}
                        onClick={prepareDifferentDirection}
                        size="sm"
                        type="button"
                        variant="ghost"
                      >
                        <ShuffleIcon className="size-3.5" />
                        Try a different direction
                      </Button>
                      <Button
                        aria-busy={savingProposalId === activeProposal.id}
                        aria-disabled={
                          activeProposalDirection ||
                          savingProposalId === activeProposal.id
                            ? true
                            : undefined
                        }
                        className={
                          activeProposalEvaluated
                            ? "aria-disabled:pointer-events-none aria-disabled:opacity-80"
                            : "aria-disabled:pointer-events-none aria-disabled:bg-muted/30 aria-disabled:text-muted-foreground aria-disabled:opacity-80"
                        }
                        disabled={
                          directionCanvasOpen ||
                          readOnly ||
                          (pending && savingProposalId !== activeProposal.id)
                        }
                        onClick={() => saveActiveProposal(activeProposal.id)}
                        size="sm"
                        variant="outline"
                      >
                        {savingProposalId === activeProposal.id
                          ? "Saving…"
                          : activeProposalDirection?.approvedAt
                            ? (
                                <>
                                  Approved
                                  <CheckCircle2Icon
                                    aria-hidden="true"
                                    className="size-3.5"
                                  />
                                </>
                              )
                            : activeProposalDirection
                              ? (
                                  <>
                                    Saved
                                    <CheckCircle2Icon
                                      aria-hidden="true"
                                      className="size-3.5"
                                    />
                                  </>
                                )
                              : "Save"}
                      </Button>
                      <Button
                        disabled={pending || directionCanvasOpen}
                        onClick={() =>
                          requestDevelopDirection(activeProposal.id)
                        }
                        size="sm"
                      >
                        Evaluate with Brain
                      </Button>
                    </div>
                    {message?.target === "PROPOSAL" ? (
                      <div className="mt-3">{renderMessage("PROPOSAL")}</div>
                    ) : null}
                  </div>
                ) : (
                  <div className="p-4 text-center">
                    <span className="mx-auto grid size-10 place-items-center rounded-full bg-background text-muted-foreground shadow-sm">
                      <LightbulbIcon className="size-4" />
                    </span>
                    <p className="mx-auto mt-3 max-w-56 text-[13px] leading-5 text-muted-foreground">
                      Describe a creative possibility to Explore. The latest
                      Direction will appear here.
                    </p>
                  </div>
                )}
                <div className="border-t p-3">
                  <div className="flex items-end gap-2">
                    <textarea
                      aria-label="Brainstorm with Brain"
                      className="h-9 min-h-9 max-h-[140px] min-w-0 flex-1 resize-none overflow-y-hidden border-0 bg-transparent px-1 py-2 text-sm leading-5 outline-none disabled:text-muted-foreground"
                      dir="auto"
                      disabled={pending || readOnly || directionCanvasOpen}
                      onChange={(event) => {
                        setChatInput(event.target.value);
                        resizeCopilotComposer(event.currentTarget);
                      }}
                      onKeyDown={(event) => {
                        if (
                          event.key !== "Enter" ||
                          event.shiftKey ||
                          event.nativeEvent.isComposing ||
                          pending ||
                          readOnly ||
                          directionCanvasOpen ||
                          !chatInput.trim()
                        ) {
                          return;
                        }

                        event.preventDefault();
                        brainstorm();
                      }}
                      placeholder="Describe the creative possibility you want to explore..."
                      ref={composerRef}
                      rows={1}
                      value={chatInput}
                    />
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          aria-label="Brainstorm with Brain"
                          disabled={
                            pending ||
                            readOnly ||
                            directionCanvasOpen ||
                            !chatInput.trim()
                          }
                          onClick={() => brainstorm()}
                          size="icon-sm"
                          type="button"
                        >
                          {pending ? (
                            <InlineLoader
                              label="The Campaign Brain is thinking"
                              size={16}
                            />
                          ) : (
                            <ArrowUpIcon className="size-4" />
                          )}
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="top">
                        Brainstorm with Brain
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  {message?.target === "BRAINSTORM" ? (
                    <div className="mt-2">{renderMessage("BRAINSTORM")}</div>
                  ) : null}
                </div>
              </article>
            </section>
            {earlierSuggestions.length ? (
              <section
                className="mt-3 w-full rounded-lg border bg-background"
                data-earlier-suggestions="true"
              >
                <button
                  aria-controls="creative-copilot-earlier-suggestions"
                  aria-expanded={earlierSuggestionsOpen}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-4 py-3 text-left text-sm font-medium hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() =>
                    setEarlierSuggestionsOpen((current) => !current)
                  }
                  type="button"
                >
                  <span>Earlier suggestions ({earlierSuggestions.length})</span>
                  <ChevronRightIcon
                    aria-hidden="true"
                    className={
                      "size-4 shrink-0 text-muted-foreground transition-transform " +
                      (earlierSuggestionsOpen ? "rotate-90" : "")
                    }
                  />
                </button>
                {earlierSuggestionsOpen ? (
                  <div
                    className="space-y-2 border-t p-3"
                    id="creative-copilot-earlier-suggestions"
                  >
                    {visibleEarlierSuggestions.map((suggestion) => {
                      const savedDirection = activeDirectionLibrary.find(
                        (direction) =>
                          direction.sourceMessageId === suggestion.id,
                      );
                      return (
                        <EarlierSuggestionCard
                          disabled={
                            readOnly ||
                            directionCanvasOpen ||
                            pending
                          }
                          expanded={
                            expandedEarlierSuggestionId === suggestion.id
                          }
                          key={suggestion.id}
                          message={suggestion}
                          onSave={() =>
                            saveActiveProposal(
                              suggestion.id,
                              "EARLIER_SUGGESTIONS",
                            )
                          }
                          onToggle={() =>
                            setExpandedEarlierSuggestionId((current) =>
                              current === suggestion.id ? null : suggestion.id,
                            )
                          }
                          saved={Boolean(savedDirection)}
                          saving={savingProposalId === suggestion.id}
                        />
                      );
                    })}
                    {renderMessage("EARLIER_SUGGESTIONS")}
                    {visibleEarlierSuggestions.length <
                    earlierSuggestions.length ? (
                      <Button
                        className="w-full"
                        onClick={() =>
                          setVisibleEarlierSuggestionCount((current) =>
                            current + 4,
                          )
                        }
                        size="sm"
                        type="button"
                        variant="ghost"
                      >
                        Show more
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </section>
            ) : null}
          </div>
      </div>
      <div
        aria-labelledby="creative-copilot-tab-develop"
        className={
          copilotMode === "REFINE"
            ? "flex min-h-0 flex-1 flex-col"
            : "hidden"
        }
        hidden={copilotMode !== "REFINE"}
        id="creative-copilot-panel-develop"
        role="tabpanel"
      >
          <div className="scrollbar-hide space-y-3 p-4 2xl:min-h-0 2xl:flex-1 2xl:overflow-y-auto 2xl:overscroll-contain">
            <div className="w-full overflow-hidden rounded-lg border bg-background shadow-xs transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
              <div className="p-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-medium">Direction</p>
                  {reflectionDirection?.approvedAt ? (
                    <RoadmapStatusPill label="Approved Direction" state="done" />
                  ) : null}
                </div>
                <label className="sr-only" htmlFor="creative-direction-reflection-editor">
                  Direction
                </label>
                <textarea
                  className="mt-2 h-16 min-h-14 w-full resize-none overflow-y-hidden border-0 bg-transparent p-0 text-sm leading-6 outline-none disabled:text-muted-foreground"
                  dir="auto"
                  disabled={pending || readOnly || directionCanvasOpen}
                  id="creative-direction-reflection-editor"
                  onChange={(event) => {
                    setReflectionContent(event.target.value);
                    resizeReflectionComposer(event.currentTarget);
                  }}
                  placeholder="Write the Direction you want to compare against the Campaign Brain…"
                  ref={reflectionComposerRef}
                  rows={2}
                  value={reflectionContent}
                />
                {!evaluationPending ? (
                  <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
                    {reflectionDirection
                      ? "The Campaign Brain response stays attached to this saved Direction."
                      : reflectionContent.trim()
                        ? "This Direction will be saved before asking the Campaign Brain so the response stays attached to the exact version."
                        : "Enter your own Direction here. It will be saved and compared without changing your words."}
                  </p>
                ) : null}
                <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                  {reflectionDirection && (!reflectionDirection.approvedAt || foundationReady) ? (
                    <Button
                      disabled={
                        pending ||
                        readOnly ||
                        directionCanvasOpen ||
                        !currentReflection ||
                        approvalBlockedByEvidence
                      }
                      onClick={approveWorkingDirection}
                      size="sm"
                      variant={
                        currentReflection && !approvalBlockedByEvidence
                          ? "default"
                          : "outline"
                      }
                    >
                      <CheckCircle2Icon className="size-3.5" />
                      Approve Direction
                    </Button>
                  ) : null}
                  <Button
                    disabled={pending || readOnly || directionCanvasOpen || !reflectionContent.trim()}
                    onClick={reflectOnDirection}
                    size="sm"
                    type="button"
                    variant={currentReflection ? "secondary" : "default"}
                  >
                    {pending ? (
                      <InlineLoader label="The Campaign Brain is thinking" size={14} />
                    ) : (
                      <ArrowUpIcon className="size-3.5" />
                    )}
                    Evaluate with Brain
                  </Button>
                </div>
                {renderMessage("REFLECTION")}
              </div>
              <section
                aria-labelledby="campaign-brain-response-heading"
                className="border-t p-4"
              >
                <h3 className="text-xs font-medium" id="campaign-brain-response-heading">
                  Campaign Brain response
                </h3>
                {evaluationPending && evaluatingDirection ? (
                  <div
                    aria-live="polite"
                    className="mt-4 flex items-start gap-3 text-[13px] leading-5"
                  >
                    <InlineLoader
                      className="mt-0.5 shrink-0"
                      label={`Evaluating ${evaluatingDirection.label}`}
                      size={16}
                    />
                    <div className="min-w-0">
                      <p className="font-medium">Evaluating Direction</p>
                      <p className="mt-1 text-muted-foreground" dir="auto">
                        {evaluatingDirection.label}
                      </p>
                    </div>
                  </div>
                ) : currentReflection ? (
                  <div className="mt-4">
                    <ReflectionSections evaluation={currentReflection} />
                  </div>
                ) : (
                  <p className="mt-2 text-[13px] leading-5 text-muted-foreground">
                    {reflectionContent.trim()
                      ? "The Campaign Brain response will appear here after you Evaluate with Brain."
                      : "Enter a Direction above, then Evaluate with Brain to see the response here."}
                  </p>
                )}
              </section>
            </div>
            {reflectionHistory.length ? (
              <section aria-labelledby="reflection-history-heading">
                <h3 className="text-xs font-semibold" id="reflection-history-heading">Alignment history</h3>
                <div className="mt-2 space-y-2">
                  {reflectionHistory.map((evaluation) => (
                    <details className="rounded-lg border bg-background" key={evaluation.id}>
                      <summary className="cursor-pointer px-3 py-2 text-[13px] font-medium">
                        <span className="block">Campaign Brain response</span>
                        <span className="mt-0.5 block text-[11px] font-normal text-muted-foreground">
                          {formatDirectionDate(evaluation.createdAt)}
                        </span>
                      </summary>
                      <div className="border-t p-3"><ReflectionSections evaluation={evaluation} /></div>
                    </details>
                  ))}
                </div>
              </section>
            ) : null}
          </div>
      </div>
    </section>
  );

  return (
    <div
      className="w-full pb-4"
      data-creative-ideation-workspace="true"
    >
      {readOnly || workspace.gate.testBypassActive ? (
        <div className="mb-5 flex flex-wrap justify-end gap-2">
          {readOnly ? (
            <Button asChild size="sm">
              <a
                href={
                  "/api/campaign-studio/" +
                  workspace.campaign.id +
                  "/creative-brief/pdf"
                }
              >
                <FileSearchIcon className="size-3.5" />
                Download PDF
              </a>
            </Button>
          ) : null}
          {workspace.gate.testBypassActive ? (
            <CampaignStudioMessage kind="status">
              Test bypass active
            </CampaignStudioMessage>
          ) : null}
        </div>
      ) : null}

      <header>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">
            Campaign Brain · {workspace.brand.name}
          </p>
          <h1 className="mt-1 text-2xl font-semibold">
            Creative Brief
          </h1>
      </header>

      {approvalBlockedByEvidence ? (
        <CampaignStudioMessage
          className="mt-5"
          kind="blocked"
          recovery={
            <Button
              onClick={() => {
                setCopilotMode("REFINE");
                window.requestAnimationFrame(() =>
                  reflectionComposerRef.current?.focus(),
                );
              }}
              size="sm"
              type="button"
              variant="outline"
            >
              Revise Direction
            </Button>
          }
        >
          Campaign Knowledge does not provide enough evidence to approve this
          direction yet. Revise the direction or update Campaign Knowledge,
          then Evaluate with Brain again.
        </CampaignStudioMessage>
      ) : null}

      <section
        aria-label="Approved Strategy readiness"
        className="mt-5 flex flex-wrap items-center justify-between gap-3 border-y py-3"
      >
        {foundationReady ? (
          <CampaignStudioMessage
            className="font-medium text-emerald-700"
            icon={<CheckCircle2Icon className="size-3.5 shrink-0" />}
            kind="status"
          >
            <span>
              Strategy V{workspace.foundationReadiness.currentSnapshot?.version} {workspace.foundationReadiness.pendingChanges.length ? "live" : "active"}
              {workspace.foundationReadiness.pendingChanges.length ? (
                <>
                  <span aria-hidden="true"> · </span>
                  {workspace.foundationReadiness.pendingChanges.length} {workspace.foundationReadiness.pendingChanges.length === 1 ? "change" : "changes"} pending
                </>
              ) : (
                <>
                  <span aria-hidden="true"> · </span>
                  {approvedSectionCount} of {creativeFoundationSectionDefinitions.length} sections
                </>
              )}
            </span>
          </CampaignStudioMessage>
        ) : (
          <CampaignStudioMessage className="font-medium" kind="status">
            {approvedSectionCount} of {creativeFoundationSectionDefinitions.length} sections
          </CampaignStudioMessage>
        )}
        {foundationReady && workspace.foundationReadiness.pendingChanges.length && !readOnly ? (
          <Button
            className="ml-auto"
            onClick={() => setStrategyReviewOpen(true)}
            size="sm"
            variant="outline"
          >
            Review changes
          </Button>
        ) : foundationReady ? (
          <Link
            className="ml-auto text-xs font-medium text-foreground hover:text-primary"
            href={`/campaign-studio/${workspace.campaign.id}/visual-development`}
          >
            Go to Visual Development ›
          </Link>
        ) : allDirectionsApproved && !foundationChanged && !readOnly ? (
          <Button
            disabled={pending}
            onClick={runFinalCoherenceReview}
            size="sm"
            variant="outline"
          >
            {pending ? <InlineLoader label="Updating Creative Brief" size={16} /> : null}
            Run Final Coherence Review
          </Button>
        ) : null}
        <div className="basis-full">{renderMessage("FOUNDATION")}</div>
      </section>

      {foundationCandidate ? (
        <section
          aria-label="Final Coherence Review"
          className="mt-4 overflow-hidden rounded-xl border bg-card shadow-xs"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b bg-muted/20 px-4 py-3">
            <div>
              <p className="text-sm font-semibold">Final Coherence Review</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Whole-Strategy evaluation is pinned to Candidate {foundationCandidate.id.slice(0, 8)} and its exact six-section hash.
              </p>
            </div>
            <Badge variant="outline">
              {wholeEvaluation?.verdict.replaceAll("_", " ") ?? "PENDING EVALUATION"}
            </Badge>
          </div>

          {wholeEvaluation ? (
            <div className="space-y-4 px-4 py-4 text-sm">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-medium">Overall score</span>
                <span className="font-mono text-xs tabular-nums">
                  {wholeEvaluation.overallScore ?? "—"}/100
                </span>
              </div>
              {wholeEvaluation.crossSectionFindings.length ? (
                <div>
                  <p className="text-xs font-semibold">Cross-section findings</p>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-5 text-muted-foreground">
                    {wholeEvaluation.crossSectionFindings.map((finding, index) => (
                      <li key={`${index}:${finding}`}>{finding}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {wholeEvaluation.criticalFailures.length ? (
                <CampaignStudioMessage kind="blocked">
                  <div>
                    <p className="font-medium">Critical failures</p>
                    <ul className="mt-1 list-disc space-y-1 pl-5">
                      {wholeEvaluation.criticalFailures.map((failure, index) => (
                        <li key={`${index}:${failure}`}>{failure}</li>
                      ))}
                    </ul>
                  </div>
                </CampaignStudioMessage>
              ) : null}
              {wholeEvaluation.recommendedHumanDecision ? (
                <p className="text-xs leading-5 text-muted-foreground">
                  {wholeEvaluation.recommendedHumanDecision}
                </p>
              ) : null}
              {wholeEvaluationHardBlocked ? (
                <CampaignStudioMessage kind="blocked">
                  {wholeEvaluation.verdict === "INSUFFICIENT_EVIDENCE"
                    ? "Publication is blocked. Insufficient evidence cannot be overridden."
                    : "Publication is blocked by the Whole Strategy evaluation."}
                </CampaignStudioMessage>
              ) : null}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
              <CampaignStudioMessage kind="status">
                The Candidate is immutable and ready for Whole Strategy evaluation.
              </CampaignStudioMessage>
              {!readOnly ? (
                <Button disabled={pending} onClick={runFinalCoherenceReview} size="sm">
                  {pending ? <InlineLoader label="Evaluating whole Strategy" size={16} /> : null}
                  Evaluate Candidate
                </Button>
              ) : null}
            </div>
          )}

          {wholeEvaluation && !readOnly ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/20 px-4 py-3">
              <div>
                {foundationReview.publication?.status === "FAILED_RETRYABLE" ? (
                  <CampaignStudioMessage kind="blocked">
                    The provider or activation step needs a safe retry. The current published Strategy is still active.
                  </CampaignStudioMessage>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Publication still requires explicit human confirmation and matching READY knowledge.
                  </p>
                )}
              </div>
              <Button
                disabled={pending || wholeEvaluationHardBlocked}
                onClick={() => setPublishDialogOpen(true)}
                size="sm"
              >
                Confirm publication
              </Button>
            </div>
          ) : null}
        </section>
      ) : null}

      {foundationChanged ? (
        <CampaignStudioMessage
          className="mt-4"
          kind="blocked"
          recovery={
            allDirectionsApproved && !readOnly ? (
              <Button
                disabled={pending}
                onClick={runFinalCoherenceReview}
                size="sm"
                variant="outline"
              >
                {pending ? <InlineLoader label="Updating Creative Brief" size={16} /> : null}
                Run Final Coherence Review
              </Button>
            ) : undefined
          }
        >
          <div aria-label="Out-of-date Approved Strategy">
            <p className="font-medium text-amber-800">
              Approved Strategy is out of date
            </p>
            <p className="text-muted-foreground">
              {strategyStaleReasonKind === "SECTION" && staleSections.length ? (
                <>
                  {staleSections.map((section, index) => (
                    <span key={section.key}>
                      {index > 0 ? ", " : null}
                      <Link
                        className="font-medium text-foreground underline underline-offset-2"
                        href={`/campaign-studio/${workspace.campaign.id}/creative-ideation?section=${section.key.toLowerCase()}`}
                      >
                        {section.label}
                      </Link>
                    </span>
                  ))}
                  {" changed"}
                  {commonStaleDate ? ` on ${commonStaleDate}` : ""}. Review {staleSections.length === 1 ? "it" : "them"}, then reconfirm the Strategy.
                </>
              ) : strategyStaleReasonKind === "CAMPAIGN_BRAIN" ? (
                <>Campaign Brain knowledge changed{commonStaleDate ? ` on ${commonStaleDate}` : ""}. Review the approved directions, then reconfirm the Strategy.</>
              ) : strategyStaleReasonKind === "RULE" ? (
                <>The Strategy evaluation rules changed{commonStaleDate ? ` on ${commonStaleDate}` : ""}. Review the approved directions, then reconfirm the Strategy.</>
              ) : (
                <>An approved direction or Campaign Brain knowledge changed after the last confirmation. Review all six approved directions, then reconfirm the Strategy to continue to Visual Development.</>
              )}
            </p>
          </div>
        </CampaignStudioMessage>
      ) : null}

      {strategyReviewOpen && workspace.foundationReadiness.pendingChanges.length ? (
        <section
          aria-label="Strategy change review"
          className="mt-4 overflow-hidden rounded-xl border bg-card shadow-xs"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b bg-muted/20 px-4 py-3">
            <div>
              <p className="text-sm font-semibold">Review Strategy V{nextStrategyVersion}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {workspace.foundationReadiness.pendingChanges.length === 1
                  ? "This Section opens directly because it is the only pending change."
                  : "Changed Sections are open. Unchanged Sections remain collapsed for a quick six-part check."}
              </p>
            </div>
            <Button
              aria-label="Close Strategy review"
              onClick={() => setStrategyReviewOpen(false)}
              size="icon-sm"
              variant="ghost"
            >
              <XIcon className="size-4" />
            </Button>
          </div>

          <div className="divide-y">
            {reviewDefinitions.map((section) => {
              const change = pendingChangeBySection.get(section.key);
              if (!change) {
                return (
                  <div
                    className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                    key={section.key}
                  >
                    <span className="font-medium">{section.label}</span>
                    <span className="text-muted-foreground">No change</span>
                  </div>
                );
              }
              const provenance = provenanceChangeDescription(change);
              return (
                <article className="px-4 py-4" key={section.key}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold">{section.label}</p>
                    <Badge variant="outline">
                      {change.contentChanged ? "Content changed" : "Provenance changed"}
                    </Badge>
                  </div>
                  {change.contentChanged ? (
                    <div className="mt-3 grid gap-3 text-xs leading-5 md:grid-cols-2">
                      <div className="min-w-0 rounded-lg border bg-muted/20 p-3">
                        <p className="font-medium text-muted-foreground">
                          Strategy V{workspace.foundationReadiness.currentSnapshot?.version}
                        </p>
                        {change.baseline.title ? (
                          <p className="mt-2 font-semibold">{change.baseline.title}</p>
                        ) : null}
                        <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">
                          {change.baseline.content}
                        </p>
                      </div>
                      <div className="min-w-0 rounded-lg border border-primary/25 bg-primary/[0.035] p-3">
                        <p className="font-medium text-muted-foreground">Current working Direction</p>
                        {change.current.title ? (
                          <p className="mt-2 font-semibold">{change.current.title}</p>
                        ) : null}
                        <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">
                          {change.current.content}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <CampaignStudioMessage className="mt-3" kind="status">
                      No content change. V{nextStrategyVersion} re-pins to {provenance}.
                    </CampaignStudioMessage>
                  )}
                  {change.contentChanged && provenance ? (
                    <CampaignStudioMessage className="mt-3" kind="status">
                      V{nextStrategyVersion} also re-pins to {provenance}.
                    </CampaignStudioMessage>
                  ) : null}
                </article>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/20 px-4 py-3">
            <div>
              {!workspace.foundationReadiness.canPublish ? (
                <CampaignStudioMessage kind="status">
                  Approve every changed Direction before publishing.
                </CampaignStudioMessage>
              ) : null}
              {renderMessage("STRATEGY_UPDATE")}
            </div>
            {!readOnly ? (
              <div className="flex items-center gap-2">
                <Button
                  disabled={pending}
                  onClick={revertStrategyVersion}
                  size="sm"
                  variant="outline"
                >
                  Revert to V{workspace.foundationReadiness.currentSnapshot?.version}
                </Button>
                <Button
                  disabled={pending || !workspace.foundationReadiness.canPublish}
                  onClick={runFinalCoherenceReview}
                  size="sm"
                >
                  Final Coherence Review
                </Button>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      <div
        className="mt-5 grid grid-cols-[minmax(0,59.5rem)] items-start justify-center gap-5 2xl:h-[clamp(44rem,calc(100dvh-2rem),56rem)] 2xl:min-h-max 2xl:grid-cols-[18rem_minmax(0,59.5rem)_20rem] 2xl:items-stretch"
      >
        <aside className="hidden min-h-0 2xl:col-start-1 2xl:row-start-1 2xl:block 2xl:h-full">
          {renderDirectionNavigation()}
        </aside>

        {contextOpen ? (
          <button
            aria-label="Close Saved Directions"
            className="fixed inset-0 z-40 bg-black/30 2xl:hidden"
            onClick={() => setContextOpen(false)}
            type="button"
          />
        ) : null}

        <aside
          aria-hidden={compactContext && !contextOpen ? true : undefined}
          aria-label="Saved Directions"
          aria-modal={compactContext && contextOpen ? true : undefined}
          className={
            "fixed inset-y-0 right-0 z-50 w-full max-w-none overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden bg-background p-4 pt-12 shadow-2xl transition-transform duration-300 sm:max-w-[380px] sm:p-6 sm:pt-12 2xl:static 2xl:col-start-3 2xl:row-start-1 2xl:z-auto 2xl:h-full 2xl:max-w-none 2xl:translate-x-0 2xl:overflow-hidden 2xl:bg-transparent 2xl:p-0 2xl:shadow-none " +
            (contextOpen
              ? "block translate-x-0"
              : "hidden translate-x-full 2xl:block")
          }
          id="creative-direction-context"
          ref={contextPanelRef}
          role={compactContext && contextOpen ? "dialog" : undefined}
          tabIndex={compactContext && contextOpen ? -1 : undefined}
        >

          <section className="rounded-lg border bg-card shadow-sm 2xl:flex 2xl:h-full 2xl:min-h-0 2xl:flex-col 2xl:overflow-hidden">
            <div className="rounded-t-lg border-b bg-card p-5 2xl:shrink-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold tracking-tight">
                    Saved Directions
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    {savedDirectionLibrary.length} {savedDirectionLibrary.length === 1 ? "Direction" : "Directions"} for {activeDefinition.label}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    aria-label="Close Saved Directions"
                    className="2xl:hidden"
                    onClick={() => setContextOpen(false)}
                    size="icon-sm"
                    variant="ghost"
                  >
                    <XIcon className="size-4" />
                  </Button>
                </div>
              </div>
            </div>

            <div
              className="p-4 sm:p-5 2xl:min-h-0 2xl:flex-1 2xl:overflow-y-auto 2xl:overscroll-contain 2xl:[contain:size] 2xl:[scrollbar-width:none] 2xl:[&::-webkit-scrollbar]:hidden"
              data-saved-directions-scroll="true"
            >
              {!directionCanvas ? renderMessage("DIRECTION_EDITOR") : null}

              {directionCanvas ? (
                <section
                  aria-label="Edit saved direction"
                  className="min-w-0"
                  data-creative-direction-canvas="true"
                >
                  <h3 className="text-base font-semibold">Edit direction</h3>
                  <div className="mt-4 rounded-lg border bg-background p-3 text-xs">
                    <div>
                      <p className="text-[11px] font-medium text-muted-foreground">
                        Updated
                      </p>
                      <p className="mt-1 font-medium">
                        {workingDirection
                          ? formatDirectionDate(
                              workingDirection.updatedAt,
                            )
                          : "Not saved"}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 grid gap-4">
                    <label className="grid gap-2 text-xs font-medium">
                      <span>
                        Title{" "}
                        <span className="font-normal text-muted-foreground">
                          Optional
                        </span>
                      </span>
                      <input
                        className="h-10 rounded-md border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        dir="auto"
                        disabled={pending}
                        maxLength={200}
                        onChange={(event) =>
                          setOwnDirectionTitle(event.target.value)
                        }
                        value={ownDirectionTitle}
                      />
                    </label>
                    <label className="grid gap-2 text-xs font-medium">
                      Creative direction
                      <textarea
                        className="min-h-64 resize-y rounded-md border bg-background p-3 text-sm leading-6 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        dir="auto"
                        disabled={pending}
                        maxLength={20000}
                        onChange={(event) =>
                          setOwnDirectionContent(event.target.value)
                        }
                        required
                        value={ownDirectionContent}
                      />
                    </label>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2 border-t pt-4">
                    <Button
                      disabled={
                        pending ||
                        !ownDirectionContent.trim() ||
                        !directionCanvasHasUnsavedChanges
                      }
                      onClick={saveDirectionCanvas}
                      size="sm"
                    >
                      {pending ? (
                        <InlineLoader label="Saving Direction" size={16} />
                      ) : null}
                      Save changes
                    </Button>
                    <Button
                      disabled={pending}
                      onClick={cancelDirectionCanvas}
                      size="sm"
                      variant="outline"
                    >
                      Cancel
                    </Button>
                  </div>
                  {renderMessage("DIRECTION_EDITOR")}
                </section>
              ) : (
                <section aria-label="Saved Directions">
                  {savedDirectionLibrary.length ? (
                    <div className="mt-4 space-y-3">
                      {savedDirectionLibrary.map((direction) => (
                        <article
                          aria-current={
                            workingDirection?.id === direction.id || undefined
                          }
                          className={
                            "rounded-lg p-4 " +
                            (workingDirection?.id === direction.id
                              ? "bg-muted"
                              : "border bg-background")
                          }
                          key={direction.id}
                        >
                          <div className="flex min-w-0 flex-col items-start gap-4">
                            {direction.approvedAt ? (
                              <RoadmapStatusPill
                                label="Approved Direction"
                                state="done"
                              />
                            ) : null}
                            <h3
                              className="w-full truncate text-sm font-semibold"
                              dir="auto"
                            >
                              {directionTitle(direction)}
                            </h3>
                          </div>
                          <p
                            className="mt-2 line-clamp-3 text-[13px] leading-5 text-muted-foreground"
                            dir="auto"
                          >
                            {directionExcerpt(direction)}
                          </p>
                          <p className="mt-3 text-[11px] text-muted-foreground">
                            {formatDirectionDate(direction.updatedAt)}
                          </p>
                          {approvedDirectionStatus(
                            direction,
                            workspace.approverNamesById,
                          ) ? (
                            <p className="mt-2 text-[11px] font-medium text-foreground">
                              {approvedDirectionStatus(
                                direction,
                                workspace.approverNamesById,
                              )}
                            </p>
                          ) : null}

                          {!readOnly ? (
                            <div className="mt-3 grid grid-cols-[max-content_minmax(4rem,1fr)_auto] items-center gap-2 border-t pt-3">
                              <Button
                                disabled={pending}
                                onClick={() =>
                                  requestDevelopSavedDirection(direction.id)
                                }
                                size="sm"
                                variant="outline"
                              >
                                Evaluate with Brain
                              </Button>
                              <Button
                                className="w-full"
                                disabled={pending}
                                onClick={() => editDirection(direction)}
                                size="sm"
                                variant="outline"
                              >
                                Edit
                              </Button>
                              {direction.approvedAt ? (
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button
                                      aria-label="More direction actions"
                                      disabled={pending}
                                      size="icon-sm"
                                      variant="ghost"
                                    >
                                      <MoreHorizontalIcon className="size-4" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <DropdownMenuItem
                                      onSelect={() => setClearApprovalOpen(true)}
                                    >
                                      Remove approval
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              ) : null}
                            </div>
                          ) : null}
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-4 rounded-lg border border-dashed bg-muted/20 p-8 text-center">
                      <p className="text-sm font-medium">
                        No Saved Directions yet.
                      </p>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">
                        Explore a possibility or add a Direction of your own.
                      </p>
                    </div>
                  )}
                </section>
              )}
            </div>
          </section>

        </aside>

        <main className="min-w-0 space-y-3 xl:flex xl:flex-col xl:gap-3 xl:space-y-0 2xl:col-start-2 2xl:row-start-1 2xl:h-full">
          <div className="grid gap-2 sm:grid-cols-2 2xl:hidden">
            <button
              aria-haspopup="dialog"
              className="flex w-full cursor-pointer items-center gap-3 rounded-lg border bg-muted/25 px-4 py-3 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              onClick={() => setDirectionsOpen(true)}
              type="button"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                  Sections
                </span>
                <span className="mt-0.5 block truncate text-sm font-semibold text-foreground">
                  {activeDefinition.label}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-primary">
                Change
                <ChevronRightIcon aria-hidden="true" className="size-4" />
              </span>
            </button>
            <button
              aria-controls="creative-direction-context"
              aria-expanded={contextOpen}
              className="flex w-full cursor-pointer items-center gap-3 rounded-lg border bg-muted/25 px-4 py-3 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              onClick={() => setContextOpen(true)}
              type="button"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                  Saved Directions
                </span>
                <span className="mt-0.5 block truncate text-sm font-semibold text-foreground">
                  {savedDirectionLibrary.length} saved for {activeDefinition.label}
                </span>
              </span>
              <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-primary" />
            </button>
          </div>
          {renderCopilotPanel()}
        </main>
      </div>

      <Dialog open={publishDialogOpen} onOpenChange={setPublishDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Strategy V{nextStrategyVersion} publication?</DialogTitle>
            <DialogDescription>
              This confirms the exact evaluated Candidate. Approved knowledge must become READY before the new immutable Strategy can activate.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-lg border bg-muted/20 p-3 text-xs leading-5">
            <p className="font-semibold text-foreground">Downstream impact</p>
            {workspace.foundationReadiness.affectedArtifacts.length ? (
              <>
                <p className="mt-1 text-muted-foreground">
                  The following Art {workspace.foundationReadiness.affectedArtifacts.length === 1 ? "Direction is" : "Directions are"} pinned to Strategy V{workspace.foundationReadiness.currentSnapshot?.version} and will be marked out of date:
                </p>
                <ul className="mt-2 space-y-1">
                  {workspace.foundationReadiness.affectedArtifacts.map((artifact) => (
                    <li className="flex items-center justify-between gap-3" key={artifact.id}>
                      <span>Art Direction V{artifact.version}</span>
                      <Badge variant="outline">{artifact.status.replaceAll("_", " ")}</Badge>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="mt-1 text-muted-foreground">
                {workspace.foundationReadiness.currentSnapshot
                  ? `No current Art Directions are pinned to Strategy V${workspace.foundationReadiness.currentSnapshot.version}.`
                  : "This is the first published Strategy, so no downstream Art Direction is being replaced."}
              </p>
            )}
          </div>
          {wholeEvaluationNeedsRiskAcceptance ? (
            <div>
              <label className="text-xs font-semibold" htmlFor="strategy-risk-acceptance">
                Explicit risk acceptance
              </label>
              <textarea
                className="mt-2 min-h-24 w-full resize-y rounded-md border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                id="strategy-risk-acceptance"
                onChange={(event) => setRiskAcceptance(event.target.value)}
                placeholder="State why publishing with NEEDS ATTENTION is an informed and acceptable decision."
                value={riskAcceptance}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                This statement is stored in the publication audit record.
              </p>
            </div>
          ) : null}
          {wholeEvaluationHardBlocked ? (
            <CampaignStudioMessage kind="blocked">
              This Candidate cannot be published. Revise the affected Direction, then run a new Final Coherence Review.
            </CampaignStudioMessage>
          ) : null}
          {renderMessage("STRATEGY_UPDATE")}
          <DialogFooter>
            <Button
              disabled={pending}
              onClick={() => setPublishDialogOpen(false)}
              variant="outline"
            >
              Cancel
            </Button>
            <Button
              disabled={pending || !canConfirmCandidate}
              onClick={publishStrategyVersion}
            >
              {pending ? <InlineLoader label="Publishing Strategy" size={16} /> : null}
              Confirm and activate V{nextStrategyVersion}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={clearApprovalOpen} onOpenChange={setClearApprovalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove approval?</DialogTitle>
            <DialogDescription>
              This Direction will remain available, but this Section will need
              another approved Direction before you can approve the Strategy.
            </DialogDescription>
          </DialogHeader>
          {renderMessage("APPROVAL")}
          <DialogFooter>
            <Button
              disabled={pending}
              onClick={() => setClearApprovalOpen(false)}
              variant="outline"
            >
              Cancel
            </Button>
            <Button disabled={pending} onClick={clearApprovedDirection}>
              {pending ? <InlineLoader label="Updating Direction approval" size={16} /> : null}
              Remove approval
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        onOpenChange={(open) => {
          if (!open) {
            setDevelopTarget(null);
          }
        }}
        open={developTarget !== null}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Evaluate this Direction with Brain?</DialogTitle>
            <DialogDescription>
              This opens the Direction in Evaluate with Brain. The currently approved
              Direction stays unchanged unless you approve this one.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              disabled={pending}
              onClick={() => {
                setDevelopTarget(null);
              }}
              variant="outline"
            >
              Keep current direction
            </Button>
            <Button
              disabled={pending || developTarget === null}
              onClick={() => {
                if (developTarget?.kind === "DIRECTION") {
                  openSavedDirectionForEvaluation(developTarget.directionId);
                }
              }}
            >
              {pending ? <InlineLoader label="Opening the Campaign Brain" size={16} /> : null}
              Evaluate with Brain
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Sheet open={directionsOpen} onOpenChange={setDirectionsOpen}>
        <SheetContent
          className="h-dvh w-full max-w-none overflow-hidden p-0 sm:max-w-sm"
          side="left"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Sections</SheetTitle>
            <SheetDescription>
              Choose a Strategy Section to Explore.
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 p-3 pt-12 sm:p-4 sm:pt-12">
            {renderDirectionNavigation(true, true)}
          </div>
        </SheetContent>
      </Sheet>

    </div>
  );
}
