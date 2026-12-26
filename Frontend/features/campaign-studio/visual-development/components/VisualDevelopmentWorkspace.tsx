"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import {
  CheckCircle2Icon,
  ChevronRightIcon,
  FilePenLineIcon,
  ImageIcon,
  Layers3Icon,
  MessageSquareTextIcon,
  Maximize2Icon,
  MoreHorizontalIcon,
  PanelRightOpenIcon,
  PenLineIcon,
  RefreshCwIcon,
  ShuffleIcon,
  SparklesIcon,
  UploadIcon,
} from "lucide-react";

import { AgentSwitch } from "@/components/ui/agent-switch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InlineLoader } from "@/components/ui/inline-loader";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { CampaignStudioMessage } from "@/features/campaign-studio/components/CampaignStudioMessage";
import { formatVisualStaleReason } from "@/features/campaign-studio/stale-reason-display";
import type { ArtDirectionContent } from "@/features/campaign-studio/visual-development/art-direction";
import {
  evaluateArtDirectionUiAction,
  evaluateKeyVisualUiAction,
  evaluateMoodboardUiAction,
  generateArtDirectionUiAction,
  generateKeyVisualUiAction,
  generateMoodboardUiAction,
  markArtDirectionReadyUiAction,
  markMoodboardReadyUiAction,
  saveArtDirectionUiAction,
  selectKeyVisualUiAction,
  structureArtDirectionUiAction,
  uploadKeyVisualUiAction,
  uploadMoodboardUiAction,
  type VisualDevelopmentActionResult,
} from "@/features/campaign-studio/visual-development/ui-actions";
import type {
  KeyVisualCandidateView,
  MoodboardView,
  ReflectionState,
  VisualDevelopmentWorkspaceData,
  VisualReflection,
  VisualStageKey,
  VisualStageState,
} from "@/features/campaign-studio/visual-development/ui-types";
import { cn } from "@/lib/utils";

type VisualMessageTarget =
  | "ART_DRAFT"
  | "ART_CARD"
  | "ART_STALE"
  | "ART_COMPOSER"
  | "KEY_MAIN"
  | "MOODBOARD_MAIN"
  | "KEY_CONTEXT"
  | "MOODBOARD_CONTEXT";
type VisualMessage = {
  kind: "success" | "error";
  retry?: () => void;
  target: VisualMessageTarget;
  text: string;
};

const stages: Array<{
  key: VisualStageKey;
  number: string;
  title: string;
  short: string;
}> = [
  {
    key: "ART_DIRECTION",
    number: "01",
    title: "Visual Language",
    short: "Visual language",
  },
  {
    key: "KEY_VISUALS",
    number: "02",
    title: "Key Visual",
    short: "Concept candidates",
  },
  {
    key: "MOODBOARD",
    number: "03",
    title: "Moodboard",
    short: "Visual system",
  },
];

const artFields: Array<{
  key: keyof ArtDirectionContent;
  label: string;
  list?: boolean;
}> = [
  { key: "visual_principles", label: "Visual Principles" },
  { key: "form_structure", label: "Form & Structure" },
  { key: "color_logic", label: "Color Logic" },
  { key: "material_texture", label: "Material & Texture" },
  { key: "lighting_atmosphere", label: "Lighting & Atmosphere" },
  { key: "composition_framing", label: "Composition & Framing" },
  { key: "typography_relationship", label: "Typography" },
  { key: "pattern_visual_language", label: "Pattern & Visual Language" },
  { key: "casting_styling", label: "Styling / Casting" },
  { key: "environment", label: "Environment" },
  { key: "negative_space_logo_safe", label: "Negative Space / Logo Safety" },
  { key: "production_constraints", label: "Production Constraints" },
  { key: "style_constraints", label: "Style Constraints" },
  { key: "do", label: "Do", list: true },
  { key: "dont", label: "Don’t", list: true },
];

const stageStateLabel: Record<VisualStageState, string> = {
  AVAILABLE: "Ready to start",
  IN_PROGRESS: "In progress",
  AWAITING_APPROVAL: "Awaiting approval",
  READY: "Ready",
  LOCKED: "Locked",
  STALE: "Needs update",
};

type ArtMode = "BRAINSTORM" | "EVALUATE";

const artModeOptions = [
  {
    id: "visual-language-mode-brainstorm",
    label: "Brainstorm with Brain",
    panelId: "visual-language-panel",
    value: "BRAINSTORM",
  },
  {
    id: "visual-language-mode-evaluate",
    label: "Evaluate with Brain",
    panelId: "visual-language-panel",
    value: "EVALUATE",
  },
] as const;

const reflectionLabel: Record<ReflectionState, string> = {
  ALIGNED: "Strong alignment",
  NEEDS_ATTENTION: "Opportunities to develop",
  INSUFFICIENT_EVIDENCE: "Evidence is limited",
  NOT_EVALUATED: "Reflection not started",
};

const maxKeyVisualUploadBytes = 10 * 1024 * 1024;

function stageBadgeClass(state: VisualStageState) {
  if (state === "READY")
    return "border-emerald-200 bg-emerald-50 text-emerald-800";
  if (state === "STALE") return "border-amber-200 bg-amber-50 text-amber-800";
  if (state === "AWAITING_APPROVAL")
    return "border-violet-200 bg-violet-50 text-violet-800";
  if (state === "LOCKED")
    return "border-border bg-muted/50 text-muted-foreground";
  if (state === "IN_PROGRESS") return "border-sky-200 bg-sky-50 text-sky-800";
  return "border-border bg-background text-foreground";
}

function formatArtifactDate(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

function isArtDraftComplete(content: ArtDirectionContent) {
  return artFields.every((field) => {
    const value = content[field.key];
    return Array.isArray(value)
      ? value.some((item) => item.trim())
      : value.trim().length > 0;
  });
}

function differentVisualLanguageRequest(content: ArtDirectionContent) {
  const currentDirection = artFields
    .map((field) => {
      const value = content[field.key];
      const text = (Array.isArray(value) ? value.join("; ") : value)
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 180);
      return `${field.label}: ${text}`;
    })
    .join("\n");

  return `Explore a meaningfully different Visual Language direction for this campaign. Keep it grounded in the Approved Strategy and Campaign Brain, but do not repeat the current visual system below. Create a coherent, production-aware alternative across every required Visual Language field.\n\nCurrent Visual Language:\n${currentDirection}`;
}

function Reflection({
  reflection,
  compact = false,
}: {
  reflection: VisualReflection | null;
  compact?: boolean;
}) {
  if (!reflection) {
    return (
      <div className="rounded-xl border border-dashed bg-muted/20 p-4 text-sm text-muted-foreground">
        Creative Reflection will appear here after you Evaluate with Brain about
        the work.
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <Badge
        className={cn(
          "shadow-none",
          reflection.status === "ALIGNED"
            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
            : reflection.status === "NEEDS_ATTENTION"
              ? "border-amber-200 bg-amber-50 text-amber-800"
              : "border-slate-200 bg-slate-50 text-slate-700",
        )}
        variant="outline"
      >
        {reflectionLabel[reflection.status]}
      </Badge>
      {!reflection.findings.length ? (
        <p className="text-sm leading-6 text-muted-foreground">
          This earlier evaluation recorded only the overall result. Evaluate
          with Brain again to generate the detailed analysis.
        </p>
      ) : null}
      <div className="space-y-2">
        {reflection.findings
          .slice(0, compact ? 3 : undefined)
          .map((finding, index) => (
            <article
              className="rounded-lg border bg-background p-3"
              key={`${finding.criterion}-${index}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold" dir="auto">
                  {finding.criterion}
                </p>
                <span className="text-[11px] text-muted-foreground">
                  {reflectionLabel[finding.status]}
                </span>
              </div>
              <p
                className="mt-1 text-xs leading-5 text-muted-foreground"
                dir="auto"
              >
                {finding.explanation}
              </p>
              {finding.impact ? (
                <p className="mt-2 text-xs leading-5" dir="auto">
                  <span className="font-medium">Creative impact:</span>{" "}
                  {finding.impact}
                </p>
              ) : null}
            </article>
          ))}
      </div>
    </div>
  );
}

function StageRail({
  active,
  data,
  onSelect,
}: {
  active: VisualStageKey;
  data: VisualDevelopmentWorkspaceData;
  onSelect: (stage: VisualStageKey) => void;
}) {
  return (
    <nav
      aria-label="Visual Development stages"
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border bg-card p-3"
    >
      <div className="shrink-0 px-2 pb-2">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold">Visual Development</p>
          <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
            3 stages
          </span>
        </div>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          Build the visual system one stage at a time.
        </p>
      </div>
      <div className="min-h-0 flex-1 space-y-1">
        {stages.map((stage, index) => {
          const state = data.stages[stage.key];
          return (
            <button
              aria-current={active === stage.key ? "page" : undefined}
              className={cn(
                "group flex w-full cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-left transition-colors focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                active === stage.key
                  ? "bg-muted font-medium text-foreground"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              )}
              key={stage.key}
              onClick={() => onSelect(stage.key)}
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
                  {stage.title}
                </span>
                <span
                  className={cn(
                    "mt-0.5 block truncate text-[11px] font-normal",
                    state === "STALE"
                      ? "text-amber-700"
                      : "text-muted-foreground",
                  )}
                >
                  {stageStateLabel[state]} · {stage.short}
                </span>
              </span>
              <ChevronRightIcon
                aria-hidden="true"
                className={cn(
                  "size-4 shrink-0 transition-transform",
                  active === stage.key
                    ? "translate-x-0 text-foreground"
                    : "-translate-x-0.5 text-muted-foreground/60 group-hover:translate-x-0 group-hover:text-foreground",
                )}
              />
            </button>
          );
        })}
      </div>
      <div className="mt-3 border-t px-2 pt-3">
        <CampaignStudioMessage kind="status">
          {data.brain.applicable
            ? "Campaign Brain context ready"
            : "Campaign Brain context needs attention"}
        </CampaignStudioMessage>
      </div>
    </nav>
  );
}

function StageHeader({
  stage,
  state,
  onContext,
  actions,
}: {
  stage: (typeof stages)[number];
  state: VisualStageState;
  onContext: () => void;
  actions?: ReactNode;
}) {
  return (
    <header className="flex shrink-0 items-center justify-between gap-3 border-b bg-card px-4 py-3">
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          Stage {stage.number}
        </p>
        <h2 className="truncate text-base font-semibold">{stage.title}</h2>
      </div>
      {actions ?? (
        <div className="flex items-center gap-2">
          <Badge
            className={cn("shadow-none", stageBadgeClass(state))}
            variant="outline"
          >
            {stageStateLabel[state]}
          </Badge>
          <Button
            aria-label="Open context panel"
            className="2xl:hidden"
            onClick={onContext}
            size="icon-sm"
            variant="outline"
          >
            <PanelRightOpenIcon />
          </Button>
        </div>
      )}
    </header>
  );
}

function ArtDirectionFields({
  draft,
  editing,
  onDraft,
}: {
  draft: ArtDirectionContent;
  editing: boolean;
  onDraft: (draft: ArtDirectionContent) => void;
}) {
  return (
    <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
      {artFields.map((field) => {
        const value = draft[field.key];
        const text = Array.isArray(value) ? value.join("\n") : value;
        return (
          <div key={field.key}>
            <label
              className="text-xs font-semibold"
              htmlFor={`art-${field.key}`}
            >
              {field.label}
            </label>
            {editing ? (
              <Textarea
                className="mt-1 min-h-20 resize-y"
                dir="auto"
                id={`art-${field.key}`}
                onChange={(event) =>
                  onDraft({
                    ...draft,
                    [field.key]: field.list
                      ? event.target.value
                          .split("\n")
                          .map((item) => item.trim())
                          .filter(Boolean)
                      : event.target.value,
                  })
                }
                value={text}
              />
            ) : (
              <p
                className="mt-1 whitespace-pre-wrap text-sm leading-6 text-muted-foreground"
                dir="auto"
              >
                {Array.isArray(value)
                  ? value.map((item) => `• ${item}`).join("\n")
                  : value}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ArtDraftReview({
  draft,
  feedback,
  pending,
  onDraft,
  onCancel,
  onSave,
}: {
  draft: ArtDirectionContent;
  feedback?: ReactNode;
  pending: boolean;
  onDraft: (draft: ArtDirectionContent) => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const complete = isArtDraftComplete(draft);
  return (
    <section
      aria-labelledby="user-visual-language-review-heading"
      className="rounded-xl border border-primary/30 bg-primary/[0.03]"
    >
      <div className="border-b px-4 py-3">
        <div className="flex items-start gap-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
            <FilePenLineIcon className="size-4" />
          </span>
          <div>
            <h3
              className="text-sm font-semibold"
              id="user-visual-language-review-heading"
            >
              Review your Visual Language
            </h3>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              The text has been structured for this workspace. Review every
              field before saving it as a draft.
            </p>
          </div>
        </div>
      </div>
      <div className="grid gap-4 p-4 lg:grid-cols-2">
        {artFields.map((field) => {
          const value = draft[field.key];
          const text = Array.isArray(value) ? value.join("\n") : value;
          const missing = Array.isArray(value)
            ? !value.some((item) => item.trim())
            : !value.trim();
          return (
            <div key={field.key}>
              <label
                className="text-xs font-semibold"
                htmlFor={`user-art-${field.key}`}
              >
                {field.label}
              </label>
              <Textarea
                aria-invalid={missing || undefined}
                className={cn(
                  "mt-1 min-h-24 resize-y",
                  missing && "border-amber-400",
                )}
                dir="auto"
                disabled={pending}
                id={`user-art-${field.key}`}
                onChange={(event) =>
                  onDraft({
                    ...draft,
                    [field.key]: field.list
                      ? event.target.value
                          .split("\n")
                          .map((item) => item.trim())
                          .filter(Boolean)
                      : event.target.value,
                  })
                }
                value={text}
              />
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-2 border-t bg-background/60 p-4">
        <Button disabled={pending || !complete} onClick={onSave}>
          Save Visual Language
        </Button>
        <Button disabled={pending} onClick={onCancel} variant="outline">
          Cancel
        </Button>
        {!complete ? (
          <span className="self-center text-xs text-amber-800">
            Complete the highlighted fields before saving.
          </span>
        ) : null}
        <div className="basis-full">{feedback}</div>
      </div>
    </section>
  );
}

function CandidateImage({
  candidate,
  className,
  onOpen,
}: {
  candidate: KeyVisualCandidateView;
  className?: string;
  onOpen?: () => void;
}) {
  if (!candidate.asset.signedUrl)
    return (
      <div
        className={cn(
          "grid aspect-[4/3] place-items-center bg-muted",
          className,
        )}
      >
        <ImageIcon className="size-6 text-muted-foreground" />
      </div>
    );
  const image = (
    <div
      className={cn(
        "relative aspect-[4/3] overflow-hidden bg-muted/40",
        className,
      )}
    >
      <Image
        alt={candidate.title}
        className="object-contain"
        fill
        sizes="(min-width: 1536px) 560px, 90vw"
        src={candidate.asset.signedUrl}
        unoptimized
      />
      {onOpen ? (
        <span className="absolute right-2 top-2 rounded-full bg-black/65 p-1.5 text-white">
          <Maximize2Icon className="size-3.5" />
        </span>
      ) : null}
    </div>
  );
  return onOpen ? (
    <button
      aria-label={`Open ${candidate.title}`}
      className="block w-full cursor-zoom-in"
      onClick={onOpen}
      type="button"
    >
      {image}
    </button>
  ) : (
    image
  );
}

function CandidateContext({
  candidate,
  message,
  pending,
  onEvaluate,
  onSelect,
  onOpen,
}: {
  candidate: KeyVisualCandidateView | null;
  message?: ReactNode;
  pending: boolean;
  onEvaluate: () => void;
  onSelect: () => void;
  onOpen: () => void;
}) {
  if (!candidate)
    return (
      <div className="p-5">
        <p className="text-sm font-semibold">Concept context</p>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Choose a Key Visual to review its Visual Brief, check alignment, and
          decide whether to use it for the Moodboard.
        </p>
      </div>
    );
  const brief = candidate.visualBrief;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
              Selected Key Visual
            </p>
            <h3 className="mt-1 truncate font-semibold" dir="auto">
              {candidate.title}
            </h3>
          </div>
          {candidate.selectedForMoodboard ? (
            <Badge
              className="border-emerald-200 bg-emerald-50 text-emerald-800"
              variant="outline"
            >
              Selected
            </Badge>
          ) : null}
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 [scrollbar-gutter:stable]">
        <CandidateImage
          candidate={candidate}
          className="rounded-xl border"
          onOpen={onOpen}
        />
        <section>
          <h4 className="text-sm font-semibold">Visual Brief</h4>
          <div className="mt-3 space-y-3">
            {Object.entries(brief).map(([key, value]) => (
              <div key={key}>
                <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                  {key.replaceAll("_", " ")}
                </p>
                <p className="mt-1 text-sm leading-6" dir="auto">
                  {String(value)}
                </p>
              </div>
            ))}
          </div>
        </section>
        <section>
          <h4 className="mb-3 text-sm font-semibold">Creative Reflection</h4>
          <Reflection reflection={candidate.reflection} compact />
        </section>
        <section>
          <h4 className="text-sm font-semibold">Vision Manifest</h4>
          <dl className="mt-3 grid grid-cols-2 gap-3 rounded-xl border bg-muted/20 p-3 text-xs">
            <div>
              <dt className="text-muted-foreground">Dimensions</dt>
              <dd className="mt-1 font-medium">
                {candidate.asset.width ?? "—"} × {candidate.asset.height ?? "—"}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Rights</dt>
              <dd className="mt-1 font-medium">
                {candidate.rightsStatus.replaceAll("_", " ")}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Created</dt>
              <dd className="mt-1 font-medium">
                {formatArtifactDate(candidate.createdAt)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Mode</dt>
              <dd className="mt-1 font-medium">
                {candidate.route === "TEXT_TO_IMAGE"
                  ? "Text to image"
                  : "Uploaded visual"}
              </dd>
            </div>
          </dl>
          <p
            className="mt-3 text-xs leading-5 text-muted-foreground"
            dir="auto"
          >
            {candidate.visionManifest.mood_narrative}
          </p>
        </section>
      </div>
      <div className="shrink-0 space-y-2 border-t bg-card p-4">
        <div className="grid gap-2">
          <Button
            className="w-full justify-center"
            disabled={
              pending ||
              candidate.status === "STALE" ||
              (!candidate.selectedForMoodboard &&
                candidate.evaluationState !== "ALIGNED")
            }
            onClick={onSelect}
          >
            {candidate.selectedForMoodboard
              ? "Deselect from Moodboard"
              : "Select for Moodboard"}
          </Button>
          {!candidate.selectedForMoodboard &&
          candidate.evaluationState !== "ALIGNED" ? (
            <p className="text-xs leading-5 text-muted-foreground">
              Only a Key Visual with an aligned pixel-level evaluation can be
              selected for the Moodboard.
            </p>
          ) : null}
          <Button
            className="w-full justify-center"
            disabled={pending || candidate.status === "STALE"}
            onClick={onEvaluate}
            variant="outline"
          >
            {pending ? (
              <InlineLoader
                label="The Campaign Brain is reviewing this Key Visual"
                size={16}
              />
            ) : null}
            {candidate.evaluationState === "NOT_EVALUATED"
              ? "Check alignment"
              : "Recheck alignment"}
          </Button>
        </div>
        {message}
      </div>
    </div>
  );
}

function MoodboardContext({
  board,
  message,
  pending,
  onEvaluate,
  onReady,
}: {
  board: MoodboardView | null;
  message?: ReactNode;
  pending: boolean;
  onEvaluate: () => void;
  onReady: () => void;
}) {
  if (!board)
    return (
      <div className="p-5">
        <p className="text-sm font-semibold">Selected Moodboard</p>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Build a board to review its visual rationale, provenance, and Creative
          Reflection.
        </p>
      </div>
    );
  const composite = board.items[0] ?? null;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
              Selected Moodboard
            </p>
            <h3 className="mt-1 font-semibold">Moodboard · v{board.version}</h3>
          </div>
          <Badge variant={board.status === "STALE" ? "destructive" : "outline"}>
            {board.status === "READY_FOR_PROPOSAL"
              ? "Approved for Proposal"
              : board.status === "STALE"
                ? "Out of date"
                : "Draft"}
          </Badge>
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 [scrollbar-gutter:stable]">
        {composite?.asset.signedUrl ? (
          <div className="overflow-hidden rounded-xl border bg-muted/20">
            <div className="relative aspect-video">
              <Image
                alt={composite.caption}
                className="object-contain"
                fill
                sizes="(min-width: 1536px) 24vw, 90vw"
                src={composite.asset.signedUrl}
                unoptimized
              />
            </div>
          </div>
        ) : null}
        <section>
          <h4 className="text-sm font-semibold">Moodboard rationale</h4>
          <p
            className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground"
            dir="auto"
          >
            {board.visualRationale}
          </p>
        </section>
        <section>
          <h4 className="mb-3 text-sm font-semibold">Creative Reflection</h4>
          <Reflection reflection={board.reflection} />
        </section>
        <section>
          <h4 className="text-sm font-semibold">Provenance & rights</h4>
          <div className="mt-2 rounded-xl border bg-muted/20 p-3 text-xs">
            <p>
              {board.items.length} independently versioned board item
              {board.items.length === 1 ? "" : "s"}
            </p>
            <p className="mt-1 text-muted-foreground">
              Rights state:{" "}
              {board.rightsStatus === "ACCEPTABLE"
                ? "Ready for human review"
                : "Needs review"}
            </p>
          </div>
        </section>
      </div>
      <div className="shrink-0 border-t bg-card p-4">
        <div className="grid gap-2">
          <Button
            aria-label={
              board.evaluationState !== "NOT_EVALUATED"
                ? "Recheck alignment"
                : "Check alignment"
            }
            disabled={
              pending ||
              board.status === "STALE" ||
              board.evaluationState !== "NOT_EVALUATED"
            }
            onClick={onEvaluate}
            className="w-full justify-center"
            variant="outline"
          >
            {pending ? (
              <InlineLoader
                label="The Campaign Brain is reviewing this Moodboard"
                size={16}
              />
            ) : null}
            {board.evaluationState !== "NOT_EVALUATED"
              ? "Recheck alignment"
              : "Check alignment"}
          </Button>
          {board.status === "DRAFT" ? (
            <Button
              className="w-full justify-center"
              disabled={pending || board.evaluationState !== "ALIGNED"}
              onClick={onReady}
            >
              Approve for Proposal
            </Button>
          ) : null}
        </div>
        {message}
        {board.status === "DRAFT" && board.evaluationState !== "ALIGNED" ? (
          <p className="mt-2 text-xs text-muted-foreground">
            Only a Moodboard with Strong alignment can be approved for Proposal.
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function VisualDevelopmentWorkspace({
  data,
}: {
  data: VisualDevelopmentWorkspaceData;
}) {
  const router = useRouter();
  const [activeStage, setActiveStage] =
    useState<VisualStageKey>("ART_DIRECTION");
  const [contextOpen, setContextOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<VisualMessage | null>(null);
  const [artMode, setArtMode] = useState<ArtMode>("BRAINSTORM");
  const [replacingOwnArt, setReplacingOwnArt] = useState(false);
  const replaceReturnModeRef = useRef<ArtMode>("BRAINSTORM");
  const [evaluatingArt, setEvaluatingArt] = useState(false);
  const [preview, setPreview] = useState<{ src: string; alt: string } | null>(
    null,
  );
  const keyUploadInputRef = useRef<HTMLInputElement>(null);
  const moodboardUploadInputRef = useRef<HTMLInputElement>(null);
  const artComposerRef = useRef<HTMLTextAreaElement>(null);
  const shouldFocusOwnArtComposerRef = useRef(false);
  const [artRequest, setArtRequest] = useState("");
  const [artGenerationSource, setArtGenerationSource] = useState<
    "COMPOSER" | "DIFFERENT" | null
  >(null);
  const [ownArtText, setOwnArtText] = useState("");
  const [structuredArtDraft, setStructuredArtDraft] =
    useState<ArtDirectionContent | null>(null);
  const currentArt =
    data.artDirections.find((art) => art.status !== "STALE") ??
    data.artDirections[0] ??
    null;
  const [artDraft, setArtDraft] = useState<ArtDirectionContent | null>(
    currentArt?.content ?? null,
  );
  const [editingArt, setEditingArt] = useState(false);
  // A new current Art Direction abandons whatever was being edited against the
  // previous one. Resetting while rendering discards the stale draft in the
  // same pass that introduced it, so the editor never paints another version's
  // content. See https://react.dev/learn/you-might-not-need-an-effect.
  const [draftedArtId, setDraftedArtId] = useState(currentArt?.id ?? null);
  if (draftedArtId !== (currentArt?.id ?? null)) {
    setDraftedArtId(currentArt?.id ?? null);
    setArtDraft(currentArt?.content ?? null);
    setEditingArt(false);
  }
  const [selectedCandidateId, setSelectedCandidateId] = useState(
    data.candidates.find((candidate) => candidate.status === "ACTIVE")?.id ??
      data.candidates[0]?.id ??
      null,
  );
  const [selectedBoardId, setSelectedBoardId] = useState(
    data.moodboards.find((board) => board.status !== "STALE")?.id ??
      data.moodboards[0]?.id ??
      null,
  );
  // A refresh can retire whatever was selected. Both lookups already fall back
  // to the first row, so a selection that no longer exists resolves during
  // render rather than through an effect that writes state back.
  const selectedCandidate =
    data.candidates.find((candidate) => candidate.id === selectedCandidateId) ??
    data.candidates[0] ??
    null;
  const selectedBoard =
    data.moodboards.find((board) => board.id === selectedBoardId) ??
    data.moodboards[0] ??
    null;
  const staleArt =
    data.artDirections.find((art) => art.status === "STALE") ?? null;
  const staleCandidate =
    data.candidates.find((candidate) => candidate.status === "STALE") ?? null;
  const staleBoard =
    data.moodboards.find((board) => board.status === "STALE") ?? null;
  const artStageStaleReason = staleArt
    ? formatVisualStaleReason(staleArt.staleReason, staleArt.staleAt)
    : data.foundation?.status === "STALE"
      ? formatVisualStaleReason(
          data.foundation.staleReason,
          data.foundation.staleAt,
        )
      : null;
  const keyVisualStageStaleReason = staleCandidate
    ? formatVisualStaleReason(
        staleCandidate.staleReason,
        staleCandidate.staleAt,
      )
    : staleArt
      ? formatVisualStaleReason(staleArt.staleReason, staleArt.staleAt)
      : null;
  const moodboardStageStaleReason = staleBoard
    ? formatVisualStaleReason(staleBoard.staleReason, staleBoard.staleAt)
    : staleCandidate
      ? formatVisualStaleReason(
          staleCandidate.staleReason,
          staleCandidate.staleAt,
        )
      : null;
  const activeDefinition = stages.find((stage) => stage.key === activeStage)!;
  const stageState = data.stages[activeStage];

  // A prior failed attempt can finish after the successful run has refreshed
  // the workspace. Do not leave its generic error above a saved evaluation.
  // Whether that error still applies is a question about the board on screen
  // right now, so it is answered here rather than by clearing the notice from
  // an effect a render too late.
  const visibleMessage =
    message?.kind === "error" &&
    message.text === "Moodboard could not be evaluated." &&
    selectedBoard?.evaluationState !== "NOT_EVALUATED" &&
    selectedBoard.reflection
      ? null
      : message;
  useEffect(() => {
    if (!preview) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreview(null);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [preview]);

  useEffect(() => {
    if (!replacingOwnArt) return;
    const focusComposer = window.requestAnimationFrame(() => {
      const composer = artComposerRef.current;
      if (!composer) return;
      composer.focus({ preventScroll: true });
      const caretPosition = composer.value.length;
      composer.setSelectionRange(caretPosition, caretPosition);
      composer.scrollIntoView({ behavior: "smooth", block: "center" });
    });
    return () => window.cancelAnimationFrame(focusComposer);
  }, [replacingOwnArt]);

  const selectedForMoodboard = data.candidates.filter(
    (candidate) =>
      candidate.status === "ACTIVE" && candidate.selectedForMoodboard,
  );

  function execute(
    action: () => Promise<VisualDevelopmentActionResult>,
    target: VisualMessageTarget,
    after?: (result: VisualDevelopmentActionResult) => void,
  ) {
    setMessage(null);
    startTransition(async () => {
      const result = await action();
      setMessage({
        kind: result.ok ? "success" : "error",
        retry: result.ok ? undefined : () => execute(action, target, after),
        target,
        text: result.message,
      });
      if (result.ok) {
        after?.(result);
        router.refresh();
      }
    });
  }

  function renderMessage(target: VisualMessageTarget) {
    if (!visibleMessage || visibleMessage.target !== target) return null;
    return (
      <CampaignStudioMessage
        className="mt-3"
        kind={visibleMessage.kind}
        recovery={
          visibleMessage.kind === "error" && visibleMessage.retry ? (
            <Button
              className="h-7 border-red-300 bg-transparent px-2 text-[11px] text-red-800 hover:bg-red-100 hover:text-red-900"
              onClick={visibleMessage.retry}
              size="sm"
              type="button"
              variant="outline"
            >
              Try again
            </Button>
          ) : undefined
        }
      >
        {visibleMessage.text}
      </CampaignStudioMessage>
    );
  }

  function renderArtError(target: VisualMessageTarget) {
    if (visibleMessage?.kind !== "error") return null;
    return renderMessage(target);
  }

  function structureOwnVisualLanguage() {
    if (!data.foundation || !ownArtText.trim()) return;
    setMessage(null);
    startTransition(async () => {
      const result = await structureArtDirectionUiAction({
        campaignId: data.campaignId,
        foundationSnapshotId: data.foundation!.id,
        text: ownArtText,
      });
      setStructuredArtDraft(result.content);
      setMessage(
        result.complete
          ? null
          : {
              kind: "error",
              retry: structureOwnVisualLanguage,
              target: "ART_DRAFT",
              text: result.message,
            },
      );
    });
  }

  function openOwnArtComposer() {
    shouldFocusOwnArtComposerRef.current = true;
    replaceReturnModeRef.current = artMode;
    setArtMode("EVALUATE");
    setReplacingOwnArt(true);
    setEditingArt(false);
    setMessage(null);
  }

  function cancelOwnArtComposer() {
    shouldFocusOwnArtComposerRef.current = false;
    setReplacingOwnArt(false);
    setArtMode(replaceReturnModeRef.current);
    setMessage(null);
  }

  function evaluateCurrentArt() {
    if (!currentArt || currentArt.status === "STALE") return;
    setArtMode("EVALUATE");
    setReplacingOwnArt(false);
    setMessage(null);
    setEvaluatingArt(true);
    startTransition(async () => {
      try {
        const result = await evaluateArtDirectionUiAction({
          campaignId: data.campaignId,
          artDirectionId: currentArt.id,
        });
        if (result.ok) {
          router.refresh();
          return;
        }
        setMessage({
          kind: "error",
          retry: evaluateCurrentArt,
          target: "ART_CARD",
          text: result.message,
        });
      } catch {
        setMessage({
          kind: "error",
          retry: evaluateCurrentArt,
          target: "ART_CARD",
          text: "The Visual Language could not be evaluated.",
        });
      } finally {
        setEvaluatingArt(false);
      }
    });
  }

  function generateDifferentArtDirection(
    target: "ART_CARD" | "ART_STALE" = "ART_CARD",
  ) {
    if (!data.foundation || data.foundation.status !== "READY" || !currentArt) {
      return;
    }
    setArtGenerationSource("DIFFERENT");
    execute(
      () =>
        generateArtDirectionUiAction({
          campaignId: data.campaignId,
          foundationSnapshotId: data.foundation!.id,
          request: differentVisualLanguageRequest(currentArt.content),
        }).finally(() => setArtGenerationSource(null)),
      target,
    );
  }

  function renderArtMain() {
    if (stageState === "LOCKED") return null;

    const artifactStatus = editingArt
      ? "Draft"
      : currentArt?.status === "READY_FOR_KEY_VISUALS"
        ? "Approved"
        : currentArt?.status === "STALE"
          ? "Out of date"
          : "Draft";
    const artifactStatusClass = editingArt
      ? "border-border bg-background text-muted-foreground"
      : currentArt?.status === "READY_FOR_KEY_VISUALS"
        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
        : currentArt?.status === "STALE"
          ? "border-amber-200 bg-amber-50 text-amber-800"
          : "border-border bg-background text-muted-foreground";

    return (
      <div
        aria-labelledby={
          artMode === "BRAINSTORM"
            ? "visual-language-mode-brainstorm"
            : "visual-language-mode-evaluate"
        }
        className="flex min-h-0 flex-1 flex-col"
        id="visual-language-panel"
        role="tabpanel"
      >
        {structuredArtDraft ? (
          <div className="p-4">
            <ArtDraftReview
              draft={structuredArtDraft}
              feedback={renderArtError("ART_DRAFT")}
              onCancel={() => {
                setStructuredArtDraft(null);
                setMessage(null);
              }}
              onDraft={setStructuredArtDraft}
              onSave={() =>
                data.foundation &&
                execute(
                  () =>
                    saveArtDirectionUiAction({
                      campaignId: data.campaignId,
                      foundationSnapshotId: data.foundation!.id,
                      content: structuredArtDraft,
                    }),
                  "ART_DRAFT",
                  () => {
                    setStructuredArtDraft(null);
                    setOwnArtText("");
                    setReplacingOwnArt(false);
                  },
                )
              }
              pending={pending}
            />
          </div>
        ) : (
          <>
            <div className="space-y-5 p-4">
              {currentArt && artDraft ? (
                <section
                  aria-labelledby="current-visual-language-heading"
                  className="bg-muted/20 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3
                        className="text-sm font-semibold"
                        id="current-visual-language-heading"
                      >
                        Visual Language
                      </h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Version {currentArt.version} ·{" "}
                        {formatArtifactDate(currentArt.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      {artifactStatus !== "Draft" ? (
                        <Badge
                          className={cn("shadow-none", artifactStatusClass)}
                          variant="outline"
                        >
                          {artifactStatus}
                        </Badge>
                      ) : null}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            aria-label="More Visual Language actions"
                            disabled={pending || editingArt}
                            size="icon-sm"
                            type="button"
                            variant="ghost"
                          >
                            <MoreHorizontalIcon className="size-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align="end"
                          onCloseAutoFocus={(event) => {
                            if (!shouldFocusOwnArtComposerRef.current) return;
                            event.preventDefault();
                            shouldFocusOwnArtComposerRef.current = false;
                            window.requestAnimationFrame(() => {
                              const composer = artComposerRef.current;
                              if (!composer) return;
                              composer.focus({ preventScroll: true });
                              const caretPosition = composer.value.length;
                              composer.setSelectionRange(
                                caretPosition,
                                caretPosition,
                              );
                              composer.scrollIntoView({
                                behavior: "smooth",
                                block: "center",
                              });
                            });
                          }}
                        >
                          <DropdownMenuItem
                            disabled={currentArt.status === "STALE"}
                            onSelect={() => setEditingArt(true)}
                          >
                            <FilePenLineIcon />
                            Edit Visual Language
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={openOwnArtComposer}>
                            <PenLineIcon />
                            Write my own direction
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>

                  <div className="mt-5">
                    <ArtDirectionFields
                      draft={artDraft}
                      editing={editingArt}
                      onDraft={setArtDraft}
                    />
                  </div>

                  <div className="mt-5 border-t pt-4">
                    {editingArt ? (
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <Button
                          disabled={pending || !isArtDraftComplete(artDraft)}
                          onClick={() =>
                            data.foundation &&
                            execute(
                              () =>
                                saveArtDirectionUiAction({
                                  campaignId: data.campaignId,
                                  foundationSnapshotId: data.foundation!.id,
                                  content: artDraft,
                                }),
                              "ART_CARD",
                              () => setEditingArt(false),
                            )
                          }
                          size="sm"
                          type="button"
                        >
                          Save changes
                        </Button>
                        <Button
                          disabled={pending}
                          onClick={() => {
                            setArtDraft(currentArt.content);
                            setEditingArt(false);
                            setMessage(null);
                          }}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : replacingOwnArt ? null : artMode === "BRAINSTORM" ? (
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <Button
                          className="text-muted-foreground"
                          disabled={
                            pending ||
                            !data.foundation ||
                            data.foundation.status !== "READY"
                          }
                          onClick={() => generateDifferentArtDirection()}
                          size="sm"
                          type="button"
                          variant="ghost"
                        >
                          {artGenerationSource === "DIFFERENT" ? (
                            <InlineLoader
                              label="The Campaign Brain is developing a different Visual Language"
                              size={14}
                            />
                          ) : (
                            <ShuffleIcon className="size-3.5" />
                          )}
                          Try a different direction
                        </Button>
                        <Button
                          aria-disabled="true"
                          className="pointer-events-none"
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          <CheckCircle2Icon className="size-3.5" />
                          Saved
                        </Button>
                        <Button
                          disabled={pending || currentArt.status === "STALE"}
                          onClick={evaluateCurrentArt}
                          size="sm"
                          type="button"
                        >
                          <MessageSquareTextIcon className="size-3.5" />
                          Evaluate with Brain
                        </Button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {currentArt.reflection ? (
                          <Button
                            disabled={pending || currentArt.status === "STALE"}
                            onClick={evaluateCurrentArt}
                            size="sm"
                            type="button"
                            variant="outline"
                          >
                            <MessageSquareTextIcon className="size-3.5" />
                            Evaluate with Brain
                          </Button>
                        ) : null}
                        {currentArt.reflection &&
                        currentArt.status === "DRAFT" ? (
                          <Button
                            disabled={pending}
                            onClick={() =>
                              execute(
                                () =>
                                  markArtDirectionReadyUiAction({
                                    campaignId: data.campaignId,
                                    artDirectionId: currentArt.id,
                                  }),
                                "ART_CARD",
                              )
                            }
                            size="sm"
                            type="button"
                          >
                            <CheckCircle2Icon className="size-3.5" />
                            Approve Visual Language
                          </Button>
                        ) : currentArt.reflection &&
                          currentArt.status === "READY_FOR_KEY_VISUALS" ? (
                          <Button disabled size="sm" type="button">
                            <CheckCircle2Icon className="size-3.5" />
                            Approved
                          </Button>
                        ) : !currentArt.reflection ? (
                          <Button
                            disabled={pending || currentArt.status === "STALE"}
                            onClick={evaluateCurrentArt}
                            size="sm"
                            type="button"
                          >
                            {evaluatingArt ? (
                              <InlineLoader
                                label="The Campaign Brain is evaluating this Visual Language"
                                size={14}
                              />
                            ) : (
                              <MessageSquareTextIcon className="size-3.5" />
                            )}
                            Evaluate with Brain
                          </Button>
                        ) : null}
                      </div>
                    )}
                    {renderArtError("ART_CARD")}
                  </div>
                </section>
              ) : (
                <div className="px-4 py-8 text-center">
                  <SparklesIcon className="mx-auto size-6 text-muted-foreground" />
                  <h3 className="mt-3 font-semibold">
                    Start developing the visual language of this campaign.
                  </h3>
                  <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
                    Explore a new direction or bring your own Visual Language to
                    structure and compare.
                  </p>
                </div>
              )}
            </div>

            <div className="border-t bg-card p-4">
              {artMode === "BRAINSTORM" ? (
                <div>
                  <Textarea
                    className="max-h-40 min-h-24 resize-none"
                    dir="auto"
                    id="art-direction-composer"
                    onChange={(event) => setArtRequest(event.target.value)}
                    placeholder="Describe the visual direction…"
                    ref={artComposerRef}
                    value={artRequest}
                  />
                  <div className="mt-2 flex justify-end">
                    <Button
                      disabled={
                        pending ||
                        !data.foundation ||
                        data.foundation.status !== "READY" ||
                        !artRequest.trim()
                      }
                      onClick={() => {
                        setArtGenerationSource("COMPOSER");
                        execute(
                          () =>
                            generateArtDirectionUiAction({
                              campaignId: data.campaignId,
                              foundationSnapshotId: data.foundation!.id,
                              request: artRequest,
                            }).finally(() => setArtGenerationSource(null)),
                          "ART_COMPOSER",
                          () => setArtRequest(""),
                        );
                      }}
                      size="sm"
                      type="button"
                      variant={
                        currentArt && currentArt.status !== "STALE"
                          ? "secondary"
                          : "default"
                      }
                    >
                      {artGenerationSource === "COMPOSER" ? (
                        <InlineLoader
                          label="The Campaign Brain is developing Visual Language"
                          size={14}
                        />
                      ) : (
                        <SparklesIcon className="size-3.5" />
                      )}
                      Brainstorm with Brain
                    </Button>
                  </div>
                  {renderArtError("ART_COMPOSER")}
                </div>
              ) : !currentArt || replacingOwnArt ? (
                <div>
                  <Textarea
                    className="max-h-40 min-h-24 resize-none"
                    dir="auto"
                    id="own-art-direction-composer"
                    onChange={(event) => setOwnArtText(event.target.value)}
                    placeholder="Paste your own Visual Language…"
                    ref={artComposerRef}
                    value={ownArtText}
                  />
                  <p className="mt-2 text-xs leading-5 text-muted-foreground">
                    You will review the structured fields before anything is
                    saved.
                  </p>
                  <div className="mt-2 flex flex-wrap justify-end gap-2">
                    {replacingOwnArt ? (
                      <Button
                        disabled={pending}
                        onClick={cancelOwnArtComposer}
                        size="sm"
                        type="button"
                        variant="outline"
                      >
                        Cancel
                      </Button>
                    ) : null}
                    <Button
                      disabled={
                        pending ||
                        !data.foundation ||
                        data.foundation.status !== "READY" ||
                        !ownArtText.trim()
                      }
                      onClick={structureOwnVisualLanguage}
                      size="sm"
                      type="button"
                    >
                      {pending ? (
                        <InlineLoader
                          label="The Campaign Brain is structuring your Visual Language"
                          size={14}
                        />
                      ) : (
                        <FilePenLineIcon className="size-3.5" />
                      )}
                      Structure it
                    </Button>
                  </div>
                </div>
              ) : editingArt ? (
                <p className="text-sm leading-6 text-muted-foreground">
                  Save or cancel your changes to return to the Campaign Brain
                  response.
                </p>
              ) : evaluatingArt ? (
                <div
                  aria-live="polite"
                  className="text-sm text-muted-foreground"
                >
                  <InlineLoader
                    label={
                      "The Campaign Brain is evaluating Visual Language version " +
                      currentArt.version
                    }
                    size={16}
                  />
                </div>
              ) : currentArt.reflection ? (
                <section aria-labelledby="visual-language-response-heading">
                  <h3
                    className="text-sm font-semibold"
                    id="visual-language-response-heading"
                  >
                    Campaign Brain response
                  </h3>
                  <div className="mt-3">
                    <Reflection reflection={currentArt.reflection} />
                  </div>
                </section>
              ) : (
                <p className="text-sm leading-6 text-muted-foreground">
                  The Campaign Brain response will appear here after you
                  Evaluate with Brain.
                </p>
              )}
            </div>
          </>
        )}
      </div>
    );
  }
  function renderKeyMain() {
    if (stageState === "LOCKED") return null;
    const active = data.candidates.filter(
      (candidate) => candidate.status === "ACTIVE",
    );
    const stale = data.candidates.filter(
      (candidate) => candidate.status === "STALE",
    );
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto p-4 [scrollbar-gutter:stable]">
          {active.length ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-2">
              {active.map((candidate) => (
                <article
                  className={cn(
                    "overflow-hidden rounded-xl border bg-card text-left shadow-sm",
                    selectedCandidate?.id === candidate.id
                      ? "border-primary ring-1 ring-primary/20"
                      : "hover:border-foreground/20",
                  )}
                  key={candidate.id}
                >
                  <CandidateImage
                    candidate={candidate}
                    onOpen={() =>
                      candidate.asset.signedUrl &&
                      setPreview({
                        src: candidate.asset.signedUrl,
                        alt: candidate.title,
                      })
                    }
                  />
                  <button
                    className="w-full p-3 text-left"
                    onClick={() => setSelectedCandidateId(candidate.id)}
                    type="button"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3
                        className="line-clamp-2 text-sm font-semibold"
                        dir="auto"
                      >
                        {candidate.title}
                      </h3>
                      {candidate.selectedForMoodboard ? (
                        <CheckCircle2Icon className="size-4 shrink-0 text-emerald-600" />
                      ) : null}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatArtifactDate(candidate.createdAt)} ·{" "}
                      {reflectionLabel[candidate.evaluationState]}
                    </p>
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <div className="grid min-h-64 place-items-center rounded-2xl border border-dashed bg-muted/20 p-8 text-center">
              <div>
                <ImageIcon className="mx-auto size-6 text-muted-foreground" />
                <h3 className="mt-3 font-semibold">
                  Generate or upload a Key Visual.
                </h3>
              </div>
            </div>
          )}
          {stale.length ? (
            <p className="mt-5 text-xs text-muted-foreground">
              {stale.length} historical concept(s) are preserved.
            </p>
          ) : null}
        </div>
        <div className="shrink-0 border-t bg-card p-4">
          <div className="grid w-full max-w-[360px] grid-cols-2 gap-2">
            <Button
              className="w-full justify-center"
              data-generate-key-visual="true"
              disabled={pending || !data.readyArtDirectionId}
              onClick={() =>
                execute(
                  () =>
                    generateKeyVisualUiAction({
                      campaignId: data.campaignId,
                      artDirectionId: data.readyArtDirectionId!,
                    }),
                  "KEY_MAIN",
                  (result) => {
                    if ("id" in result && result.id)
                      setSelectedCandidateId(result.id);
                  },
                )
              }
            >
              {pending ? (
                <InlineLoader
                  label="The Campaign Brain is generating a Key Visual"
                  size={16}
                />
              ) : (
                <ImageIcon />
              )}
              Generate Key Visual
            </Button>
            <input
              accept="image/png"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file || !data.readyArtDirectionId) return;
                if (file.size > maxKeyVisualUploadBytes) {
                  setMessage({
                    kind: "error",
                    target: "KEY_MAIN",
                    text: "PNG must be 10 MB or smaller.",
                  });
                  event.target.value = "";
                  return;
                }
                const form = new FormData();
                form.set("campaignId", data.campaignId);
                form.set("artDirectionId", data.readyArtDirectionId);
                form.set("file", file);
                execute(
                  () => uploadKeyVisualUiAction(form),
                  "KEY_MAIN",
                  (result) => {
                    if (keyUploadInputRef.current)
                      keyUploadInputRef.current.value = "";
                    if (result.ok && result.id)
                      setSelectedCandidateId(result.id);
                  },
                );
              }}
              ref={keyUploadInputRef}
              type="file"
            />
            <Button
              className="w-full justify-center"
              disabled={pending || !data.readyArtDirectionId}
              onClick={() => keyUploadInputRef.current?.click()}
              type="button"
              variant="outline"
            >
              <UploadIcon />
              Upload image
            </Button>
          </div>
          {renderMessage("KEY_MAIN")}
        </div>
      </div>
    );
  }

  function renderMoodboardMain() {
    if (stageState === "LOCKED") return null;
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 [scrollbar-gutter:stable]">
          <section className="rounded-xl border bg-muted/20 p-3">
            <p className="text-xs font-semibold">
              Selected Key Visual source context
            </p>
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {selectedForMoodboard.map((candidate) => (
                <div className="w-24 shrink-0" key={candidate.id}>
                  <CandidateImage
                    candidate={candidate}
                    className="rounded-lg border"
                    onOpen={() =>
                      candidate.asset.signedUrl &&
                      setPreview({
                        src: candidate.asset.signedUrl,
                        alt: candidate.title,
                      })
                    }
                  />
                  <p className="mt-1 truncate text-[11px]" dir="auto">
                    {candidate.title}
                  </p>
                </div>
              ))}
            </div>
          </section>
          {selectedBoard ? (
            <section>
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-semibold">
                    Moodboard · version {selectedBoard.version}
                  </h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {selectedBoard.items.length} independently versioned item
                    {selectedBoard.items.length === 1 ? "" : "s"}
                  </p>
                </div>
                <Badge variant="outline">
                  {selectedBoard.status === "READY_FOR_PROPOSAL"
                    ? "Ready for Proposal"
                    : selectedBoard.status === "STALE"
                      ? "Reference only"
                      : "Draft"}
                </Badge>
              </div>
              <div>
                {selectedBoard.items.map((item) => (
                  <article
                    className="overflow-hidden rounded-xl border bg-card"
                    key={item.id}
                  >
                    {item.asset.signedUrl ? (
                      <button
                        aria-label={`Open ${item.caption}`}
                        className="relative block aspect-video w-full cursor-zoom-in bg-muted/40"
                        onClick={() =>
                          setPreview({
                            src: item.asset.signedUrl!,
                            alt: item.caption,
                          })
                        }
                        type="button"
                      >
                        <Image
                          alt={item.caption}
                          className="object-contain"
                          fill
                          sizes="90vw"
                          src={item.asset.signedUrl}
                          unoptimized
                        />
                        <span className="absolute right-3 top-3 rounded-full bg-black/65 p-2 text-white">
                          <Maximize2Icon className="size-4" />
                        </span>
                      </button>
                    ) : null}
                    <div className="p-3">
                      <p className="text-sm font-semibold" dir="auto">
                        {item.caption}
                      </p>
                      <p
                        className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground"
                        dir="auto"
                      >
                        {item.visualRationale.length > 160
                          ? `${item.visualRationale.slice(0, 157).trimEnd()}…`
                          : item.visualRationale}
                      </p>
                      {item.reflections[0] ? (
                        <p className="mt-2 border-t pt-2 text-[11px] text-muted-foreground">
                          Campaign Brain ·{" "}
                          {reflectionLabel[item.reflections[0].status]}
                        </p>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ) : (
            <div className="grid min-h-64 place-items-center rounded-2xl border border-dashed bg-muted/20 p-8 text-center">
              <div>
                <Layers3Icon className="mx-auto size-6 text-muted-foreground" />
                <h3 className="mt-3 font-semibold">
                  Build or upload one campaign Moodboard.
                </h3>
              </div>
            </div>
          )}
        </div>
        <div className="shrink-0 border-t bg-card p-4">
          <div className="grid w-full max-w-[360px] grid-cols-2 gap-2">
            <Button
              className="w-full justify-center"
              data-generate-moodboard="true"
              disabled={
                pending ||
                !data.readyArtDirectionId ||
                !selectedForMoodboard.length
              }
              onClick={() =>
                execute(
                  () =>
                    generateMoodboardUiAction({
                      campaignId: data.campaignId,
                      artDirectionId: data.readyArtDirectionId!,
                      intent: "",
                    }),
                  "MOODBOARD_MAIN",
                  (result) => {
                    if (result.ok && result.id) setSelectedBoardId(result.id);
                  },
                )
              }
            >
              {pending ? (
                <InlineLoader
                  label="The Campaign Brain is building a Moodboard"
                  size={16}
                />
              ) : (
                <Layers3Icon />
              )}
              Generate Moodboard
            </Button>
            <input
              accept="image/png"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (
                  !file ||
                  !data.readyArtDirectionId ||
                  !selectedForMoodboard.length
                )
                  return;
                const form = new FormData();
                form.set("campaignId", data.campaignId);
                form.set("artDirectionId", data.readyArtDirectionId);
                form.set("file", file);
                form.set("caption", "");
                execute(
                  () => uploadMoodboardUiAction(form),
                  "MOODBOARD_MAIN",
                  (result) => {
                    if (moodboardUploadInputRef.current)
                      moodboardUploadInputRef.current.value = "";
                    if (result.ok && result.id) setSelectedBoardId(result.id);
                  },
                );
              }}
              ref={moodboardUploadInputRef}
              type="file"
            />
            <Button
              className="w-full justify-center"
              disabled={
                pending ||
                !data.readyArtDirectionId ||
                !selectedForMoodboard.length
              }
              onClick={() => moodboardUploadInputRef.current?.click()}
              type="button"
              variant="outline"
            >
              <UploadIcon />
              Upload image
            </Button>
          </div>
          {renderMessage("MOODBOARD_MAIN")}
        </div>
      </div>
    );
  }

  const context =
    activeStage === "KEY_VISUALS" ? (
      <CandidateContext
        candidate={selectedCandidate}
        message={renderMessage("KEY_CONTEXT")}
        pending={pending}
        onEvaluate={() =>
          selectedCandidate &&
          execute(
            () =>
              evaluateKeyVisualUiAction({
                campaignId: data.campaignId,
                candidateId: selectedCandidate.id,
              }),
            "KEY_CONTEXT",
          )
        }
        onOpen={() =>
          selectedCandidate?.asset.signedUrl &&
          setPreview({
            src: selectedCandidate.asset.signedUrl,
            alt: selectedCandidate.title,
          })
        }
        onSelect={() =>
          selectedCandidate &&
          execute(
            () =>
              selectKeyVisualUiAction({
                campaignId: data.campaignId,
                candidateId: selectedCandidate.id,
                selected: !selectedCandidate.selectedForMoodboard,
              }),
            "KEY_CONTEXT",
          )
        }
      />
    ) : activeStage === "MOODBOARD" ? (
      <MoodboardContext
        board={selectedBoard}
        message={renderMessage("MOODBOARD_CONTEXT")}
        pending={pending}
        onEvaluate={() =>
          selectedBoard &&
          execute(
            () =>
              evaluateMoodboardUiAction({
                campaignId: data.campaignId,
                moodboardId: selectedBoard.id,
              }),
            "MOODBOARD_CONTEXT",
          )
        }
        onReady={() =>
          selectedBoard &&
          execute(
            () =>
              markMoodboardReadyUiAction({
                campaignId: data.campaignId,
                moodboardId: selectedBoard.id,
              }),
            "MOODBOARD_CONTEXT",
          )
        }
      />
    ) : null;

  const visualDevelopmentComplete = stages.every(
    (stage) => data.stages[stage.key] === "READY",
  );

  return (
    <div className="w-full pb-4" data-visual-development-workspace="true">
      <div className="mb-4 flex flex-col items-start gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">
            Campaign Brain · {data.brandName}
          </p>
          <h1 className="mt-1 text-2xl font-semibold">Visual Development</h1>
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
            Turn the Approved Strategy into an executable visual system.
          </p>
        </div>
      </div>
      {visualDevelopmentComplete ? (
        <section
          aria-label="Visual Development readiness"
          className="mb-4 flex flex-wrap items-center justify-between gap-3 border-y py-3"
        >
          <CampaignStudioMessage
            className="font-medium text-emerald-700"
            icon={<CheckCircle2Icon className="size-3.5 shrink-0" />}
            kind="status"
          >
            Visual Development active · 3 of 3 stages
          </CampaignStudioMessage>
          <Link
            className="ml-auto text-xs font-medium text-foreground hover:text-primary"
            href={`/campaign-studio/${data.campaignId}/proposal-builder`}
          >
            Go to Creative Development ›
          </Link>
        </section>
      ) : null}
      {stageState === "LOCKED" ? (
        <CampaignStudioMessage
          className="mb-3"
          kind="blocked"
          recovery={
            activeStage === "ART_DIRECTION" ? (
              <Button
                onClick={() =>
                  router.push(
                    `/campaign-studio/${data.campaignId}/creative-ideation`,
                  )
                }
                size="sm"
                type="button"
                variant="outline"
              >
                Go to Strategy
              </Button>
            ) : (
              <Button
                onClick={() =>
                  setActiveStage(
                    activeStage === "KEY_VISUALS"
                      ? "ART_DIRECTION"
                      : "KEY_VISUALS",
                  )
                }
                size="sm"
                type="button"
                variant="outline"
              >
                {activeStage === "KEY_VISUALS"
                  ? "Go to Visual Language"
                  : "Go to Key Visuals"}
              </Button>
            )
          }
        >
          <p className="font-medium">This stage is not available yet</p>
          <p>
            {activeStage === "ART_DIRECTION"
              ? "Approve the Strategy before developing Visual Language."
              : activeStage === "KEY_VISUALS"
                ? "Visual Language needs to be ready before a Key Visual can be developed."
                : "Select at least one Key Visual before building the Moodboard."}
          </p>
        </CampaignStudioMessage>
      ) : null}
      {activeStage === "ART_DIRECTION" &&
      (stageState === "STALE" || currentArt?.status === "STALE") ? (
        <>
          <CampaignStudioMessage
            className="mb-3"
            icon={<RefreshCwIcon className="mt-0.5 size-3.5 shrink-0" />}
            kind="blocked"
            recovery={
              data.foundation?.status === "READY" && currentArt ? (
                <Button
                  disabled={pending}
                  onClick={() => generateDifferentArtDirection("ART_STALE")}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  {artGenerationSource === "DIFFERENT" ? (
                    <InlineLoader
                      label="The Campaign Brain is developing a current Visual Language"
                      size={14}
                    />
                  ) : (
                    <SparklesIcon className="size-3.5" />
                  )}
                  Develop new Visual Language
                </Button>
              ) : (
                <Button
                  onClick={() =>
                    router.push(
                      `/campaign-studio/${data.campaignId}/creative-ideation`,
                    )
                  }
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  Go to Strategy
                </Button>
              )
            }
          >
            {stageState === "STALE" ? (
              <p>
                {artStageStaleReason
                  ? `${artStageStaleReason}. `
                  : "The Approved Strategy changed. "}
                Reference-only Visual Language work is preserved; create a fresh
                direction from the current snapshot.
              </p>
            ) : null}
            {currentArt?.status === "STALE" ? (
              <p className={stageState === "STALE" ? "mt-1" : undefined}>
                {formatVisualStaleReason(
                  currentArt.staleReason,
                  currentArt.staleAt,
                )
                  ? `${formatVisualStaleReason(currentArt.staleReason, currentArt.staleAt)}. This version is Reference only. Develop a new Visual Language before continuing downstream.`
                  : "This version is Reference only. Reconfirm the Strategy or develop a new Visual Language before continuing downstream."}
              </p>
            ) : null}
          </CampaignStudioMessage>
          {renderArtError("ART_STALE")}
        </>
      ) : null}
      {activeStage === "KEY_VISUALS" &&
      (stageState === "STALE" || selectedCandidate?.status === "STALE") ? (
        <CampaignStudioMessage
          className="mb-3"
          icon={<RefreshCwIcon className="mt-0.5 size-3.5 shrink-0" />}
          kind="blocked"
          recovery={
            <Button
              onClick={() => {
                setContextOpen(false);
                window.requestAnimationFrame(() =>
                  document
                    .querySelector<HTMLElement>("[data-generate-key-visual]")
                    ?.focus(),
                );
              }}
              size="sm"
              type="button"
              variant="outline"
            >
              Generate current Key Visual
            </Button>
          }
        >
          {stageState === "STALE" ? (
            <p>
              {keyVisualStageStaleReason
                ? `${keyVisualStageStaleReason}. `
                : "Upstream creative work changed. "}
              Existing concepts remain visible; generate a current concept
              before continuing.
            </p>
          ) : null}
          {selectedCandidate?.status === "STALE" ? (
            <p className={stageState === "STALE" ? "mt-1" : undefined}>
              {formatVisualStaleReason(
                selectedCandidate.staleReason,
                selectedCandidate.staleAt,
              )
                ? `${formatVisualStaleReason(selectedCandidate.staleReason, selectedCandidate.staleAt)}. This candidate is Reference only. Generate a current concept before selecting it.`
                : "This candidate is Reference only because its Visual Language dependency changed. Generate a current concept before selecting it."}
            </p>
          ) : null}
        </CampaignStudioMessage>
      ) : null}
      {activeStage === "MOODBOARD" &&
      (stageState === "STALE" || selectedBoard?.status === "STALE") ? (
        <CampaignStudioMessage
          className="mb-3"
          icon={<RefreshCwIcon className="mt-0.5 size-3.5 shrink-0" />}
          kind="blocked"
          recovery={
            <Button
              onClick={() => {
                setContextOpen(false);
                window.requestAnimationFrame(() =>
                  document
                    .querySelector<HTMLElement>("[data-generate-moodboard]")
                    ?.focus(),
                );
              }}
              size="sm"
              type="button"
              variant="outline"
            >
              Generate current Moodboard
            </Button>
          }
        >
          {stageState === "STALE" ? (
            <p>
              {moodboardStageStaleReason
                ? `${moodboardStageStaleReason}. `
                : "The selected Key Visual set or an upstream dependency changed. "}
              The previous board is preserved.
            </p>
          ) : null}
          {selectedBoard?.status === "STALE" ? (
            <p className={stageState === "STALE" ? "mt-1" : undefined}>
              {formatVisualStaleReason(
                selectedBoard.staleReason,
                selectedBoard.staleAt,
              )
                ? `${formatVisualStaleReason(selectedBoard.staleReason, selectedBoard.staleAt)}. This board remains available as history.`
                : "The selected concept set or an upstream dependency changed. This board remains available as history."}
            </p>
          ) : null}
        </CampaignStudioMessage>
      ) : null}
      <div className="mb-3 grid grid-cols-3 gap-2 2xl:hidden">
        {stages.map((stage) => {
          const state = data.stages[stage.key];
          return (
            <button
              aria-current={activeStage === stage.key ? "step" : undefined}
              className={cn(
                "rounded-xl border px-2 py-2 text-left",
                activeStage === stage.key
                  ? "border-primary bg-primary/5"
                  : "bg-card",
              )}
              key={stage.key}
              onClick={() => setActiveStage(stage.key)}
              type="button"
            >
              <span className="block text-[10px] text-muted-foreground">
                {stage.number}
              </span>
              {/* Wrap rather than truncate the three stage labels. */}
              <span className="block text-xs font-semibold">{stage.title}</span>
              <span className="mt-1 block text-[10px] text-muted-foreground">
                {stageStateLabel[state]}
              </span>
            </button>
          );
        })}
      </div>
      <div
        className={cn(
          "grid min-h-0 gap-5",
          activeStage === "ART_DIRECTION"
            ? "2xl:grid-cols-[18rem_minmax(0,59.5rem)] 2xl:items-start"
            : "2xl:h-[calc(100dvh-17.5rem)] 2xl:grid-cols-[18rem_minmax(0,1fr)_20rem] 2xl:overflow-hidden",
        )}
      >
        <aside className="hidden min-h-0 2xl:block">
          <StageRail
            active={activeStage}
            data={data}
            onSelect={setActiveStage}
          />
        </aside>
        {/* The floor only bites when a stage is sparse — a dense stage already
            exceeds it — so keep it just tall enough to read as a panel rather
            than reserving room for the fullest sibling state. */}
        <main className="flex min-h-[420px] min-w-0 flex-col overflow-hidden rounded-2xl border bg-card shadow-sm 2xl:min-h-0">
          <StageHeader
            actions={
              activeStage === "ART_DIRECTION" ? (
                <AgentSwitch
                  aria-label="Visual Language actions"
                  className="ml-auto"
                  disabled={pending}
                  onValueChange={(mode) => {
                    setArtMode(mode);
                    setReplacingOwnArt(false);
                    setMessage(null);
                  }}
                  options={artModeOptions}
                  value={artMode}
                />
              ) : undefined
            }
            onContext={() => setContextOpen(true)}
            stage={activeDefinition}
            state={stageState}
          />
          {activeStage === "ART_DIRECTION"
            ? renderArtMain()
            : activeStage === "KEY_VISUALS"
              ? renderKeyMain()
              : renderMoodboardMain()}
        </main>
        {activeStage !== "ART_DIRECTION" ? (
          <aside className="hidden min-h-0 overflow-hidden rounded-2xl border bg-card shadow-sm 2xl:block">
            {context}
          </aside>
        ) : null}
      </div>
      {activeStage !== "ART_DIRECTION" ? (
        <Sheet onOpenChange={setContextOpen} open={contextOpen}>
          <SheetContent
            className="flex h-dvh w-full max-w-none flex-col overflow-hidden p-0 sm:max-w-lg"
            side="right"
          >
            <SheetHeader className="sr-only">
              <SheetTitle>{activeDefinition.title} context</SheetTitle>
              <SheetDescription>
                Saved output details, Creative Reflection, and stage actions.
              </SheetDescription>
            </SheetHeader>
            <div className="min-h-0 flex-1 overflow-hidden pt-10">
              {context}
            </div>
          </SheetContent>
        </Sheet>
      ) : null}
      {preview ? (
        <div
          aria-label="Image preview"
          aria-modal="true"
          className="fixed inset-0 z-50 grid cursor-zoom-out place-items-center bg-black/80 p-4"
          onClick={(event) => {
            if (event.currentTarget === event.target) setPreview(null);
          }}
          onMouseDown={(event) => {
            if (event.currentTarget === event.target) setPreview(null);
          }}
          role="dialog"
        >
          <div className="relative h-[92dvh] w-[94vw] cursor-default rounded-xl bg-black/95 p-3 shadow-2xl">
            <button
              aria-label="Close"
              className="absolute right-4 top-4 z-10 rounded-full bg-white/90 p-2 text-black shadow"
              onClick={() => setPreview(null)}
              type="button"
            >
              <span aria-hidden="true">×</span>
            </button>
            <Image
              alt={preview.alt}
              className="object-contain"
              fill
              sizes="94vw"
              src={preview.src}
              unoptimized
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
