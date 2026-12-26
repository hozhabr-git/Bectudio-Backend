"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftIcon,
  BrainCircuitIcon,
  CheckCircle2Icon,
  ImageIcon,
  LightbulbIcon,
  LockKeyholeIcon,
  PresentationIcon,
} from "lucide-react";

import { PageShell } from "@/components/ds/PageShell";
import { Button } from "@/components/ui/button";
import { RoadmapStatusPill } from "@/components/review/RoadmapStatusPill";
import {
  campaignPilotBrainBuildStatuses,
  type CampaignPilotBrainBuildPresentation,
  type CampaignPilotBrainBuildStatus,
  type CampaignPilotDocumentSlotPresentation,
  type CampaignPilotWorkspaceData,
} from "@/features/admin/campaign-studio/types";
import { createClient } from "@/lib/supabase/client";

const phaseCopy = {
  1: {
    eyebrow: "Phase 01",
    title: "Campaign Reference Documents",
    description:
      "Collect the three source documents that define the Campaign assignment, context, and strategic opportunity.",
  },
  2: {
    eyebrow: "Phase 02",
    title: "Campaign Strategy and Media Plan",
    description:
      "Review and approve the Campaign Strategy and Media Plan before they become Campaign Brain inputs.",
  },
} as const;

const campaignAgents = [
  {
    title: "Creative Brief",
    description: "Develop and evaluate the campaign's creative directions.",
    agentLabel: "Brainstorm + Evaluator · 2 agents",
    icon: LightbulbIcon,
    href: "creative-ideation",
  },
  {
    title: "Visual Development",
    description: "Develop and evaluate the approved campaign visual system.",
    agentLabel: "Brainstorm + Evaluator · 2 agents",
    icon: ImageIcon,
    href: "visual-development",
  },
  {
    title: "Creative Development",
    description: "Turn approved campaign thinking into a client-ready proposal.",
    agentLabel: "Brainstorm + Evaluator · 2 agents",
    icon: PresentationIcon,
    href: "proposal-builder",
  },
] as const;

const CAMPAIGN_AGENT_COUNT = campaignAgents.length * 2;
const EXPECTED_BUILD_SECONDS = 60;
const BUILD_STATUS_POLL_INTERVAL_MS = 15_000;
const BUILD_DISPATCH_RETRY_INTERVAL_MS = 30_000;

type RoadmapMilestoneState = "complete" | "active" | "inactive";

function roadmapMilestoneStyle(state: RoadmapMilestoneState) {
  return {
    background:
      state === "complete"
        ? "linear-gradient(140deg, var(--bv-brand), var(--bv-brand-mid))"
        : state === "active"
          ? "#fff"
          : "var(--bv-bg)",
    borderColor:
      state === "complete"
        ? "transparent"
        : state === "active"
          ? "var(--bv-brand-deep)"
          : "var(--bv-line-2)",
    boxShadow:
      state === "complete"
        ? "0 0 0 4px var(--bv-brand-tint-16), 0 0 12px var(--bv-brand-tint-32)"
        : state === "active"
          ? "0 0 0 4px var(--bv-brand-tint-16)"
          : undefined,
    transitionTimingFunction: "var(--bv-ease)",
  };
}

function roadmapTerminalMilestoneStyle(state: RoadmapMilestoneState) {
  if (state !== "inactive") return roadmapMilestoneStyle(state);

  return {
    background: "var(--bv-ink-4)",
    borderColor: "#fff",
    boxShadow: undefined,
    transitionTimingFunction: "var(--bv-ease)",
  };
}

function roadmapHorizontalConnectorStyle(active: boolean) {
  return {
    backgroundImage: active
      ? "linear-gradient(90deg, transparent, var(--bv-accent), transparent)"
      : "linear-gradient(to right, var(--bv-line-dashed) 0 4px, transparent 4px 8px)",
    backgroundSize: active ? "100% 2px" : "8px 2px",
  };
}

function roadmapVerticalConnectorStyle(state: RoadmapMilestoneState) {
  const active = state !== "inactive";
  return {
    background: active
      ? "linear-gradient(180deg, var(--bv-brand-mid), var(--bv-accent))"
      : "var(--bv-line-2)",
    height: "calc(100% + 4rem)",
  };
}

type BrainBuildStatusRow = {
  brain_build_id: string;
  build_number: number;
  status: string;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

function isBrainBuildStatus(value: string): value is CampaignPilotBrainBuildStatus {
  return campaignPilotBrainBuildStatuses.some((status) => status === value);
}

function presentBrainBuildStatus(
  row: BrainBuildStatusRow | null | undefined,
): CampaignPilotBrainBuildPresentation | null {
  if (!row || !isBrainBuildStatus(row.status)) return null;

  return {
    id: row.brain_build_id,
    buildNumber: row.build_number,
    status: row.status,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function useCampaignBrainBuildStatus(workspace: CampaignPilotWorkspaceData) {
  const serverBuild = workspace.latestBrainBuild ?? workspace.brainBuild ?? null;
  const [realtimeBuild, setRealtimeBuild] =
    useState<CampaignPilotBrainBuildPresentation | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    const acceptRow = (row: BrainBuildStatusRow | null | undefined) => {
      const next = presentBrainBuildStatus(row);
      if (!active || !next) return;
      setRealtimeBuild((current) =>
        !current || next.buildNumber >= current.buildNumber ? next : current,
      );
    };

    const refreshStatus = async () => {
      const { data } = await supabase
        .from("campaign_pilot_brain_build_status")
        .select(
          "brain_build_id, build_number, status, started_at, completed_at, created_at, updated_at",
        )
        .eq("campaign_pilot_id", workspace.campaign.id)
        .maybeSingle();
      acceptRow(data as BrainBuildStatusRow | null);
    };

    const channel = supabase
      .channel(`campaign-brain-status:${workspace.campaign.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "campaign_pilot_brain_build_status",
          filter: `campaign_pilot_id=eq.${workspace.campaign.id}`,
        },
        (payload) => acceptRow(payload.new as BrainBuildStatusRow),
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void refreshStatus();
      });

    const fallbackPoll = window.setInterval(
      () => void refreshStatus(),
      BUILD_STATUS_POLL_INTERVAL_MS,
    );

    return () => {
      active = false;
      window.clearInterval(fallbackPoll);
      void supabase.removeChannel(channel);
    };
  }, [workspace.campaign.id]);

  const effectiveBuild = realtimeBuild &&
    (!serverBuild || realtimeBuild.buildNumber >= serverBuild.buildNumber)
    ? realtimeBuild
    : serverBuild;

  useEffect(() => {
    if (effectiveBuild?.status !== "PENDING") return;

    let active = true;
    let requestInFlight = false;

    const dispatchPendingBuild = async () => {
      if (!active || requestInFlight) return;
      requestInFlight = true;

      try {
        await fetch(
          `/api/campaign-studio/${workspace.campaign.id}/brain-build`,
          {
            method: "POST",
            credentials: "same-origin",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ brainBuildId: effectiveBuild.id }),
          },
        );
      } catch {
        // Realtime/polling keeps the UI truthful. The next interval retries the
        // authenticated dispatcher when the durable worker is unavailable.
      } finally {
        requestInFlight = false;
      }
    };

    void dispatchPendingBuild();
    const retryTimer = window.setInterval(
      () => void dispatchPendingBuild(),
      BUILD_DISPATCH_RETRY_INTERVAL_MS,
    );

    return () => {
      active = false;
      window.clearInterval(retryTimer);
    };
  }, [effectiveBuild?.id, effectiveBuild?.status, workspace.campaign.id]);

  return effectiveBuild;
}

function BrainBuildCountdown({
  build,
}: {
  build: CampaignPilotBrainBuildPresentation;
}) {
  const [now, setNow] = useState(() => Date.now());
  const running = build.status === "PENDING" || build.status === "BUILDING";

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [running]);

  if (!running) return null;

  const startedAt = Date.parse(build.startedAt ?? build.createdAt);
  const elapsedSeconds = Number.isFinite(startedAt)
    ? Math.max(0, Math.floor((now - startedAt) / 1_000))
    : 0;
  const remainingSeconds = Math.max(0, EXPECTED_BUILD_SECONDS - elapsedSeconds);
  const timerLabel = `${String(Math.floor(remainingSeconds / 60)).padStart(2, "0")}:${String(remainingSeconds % 60).padStart(2, "0")}`;

  return (
    <div
      aria-live="polite"
      className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[7px] bg-[var(--bv-surface-2)] px-3 py-2 text-[11px] text-[var(--bv-ink-3)]"
      data-brain-build-tracking="live"
    >
      <span>
        {remainingSeconds > 0
          ? "Estimated time remaining"
          : "Taking longer than usual · still tracking live"}
      </span>
      {remainingSeconds > 0 ? (
        <span className="font-mono font-medium tabular-nums text-[var(--bv-ink)]">
          {timerLabel}
        </span>
      ) : null}
    </div>
  );
}

function documentStatus(document: CampaignPilotDocumentSlotPresentation) {
  if (!document.currentVersion) {
    return {
      label: "In preparation",
      complete: false,
      state: "in-progress" as const,
    };
  }

  if (!document.approvalRequired) {
    return {
      label: "Reference ready",
      complete: true,
      state: "done" as const,
    };
  }

  const labels = {
    NOT_REQUIRED: "Review not required",
    DRAFT: "Draft",
    SUBMITTED_FOR_REVIEW: "Ready for review",
    CHANGES_REQUESTED: "Changes requested",
    APPROVED: "Approved",
  } as const;

  return {
    label: labels[document.currentVersion.reviewStatus],
    complete: document.currentVersion.reviewStatus === "APPROVED",
    state:
      document.currentVersion.reviewStatus === "APPROVED"
        ? ("done" as const)
        : document.currentVersion.reviewStatus === "SUBMITTED_FOR_REVIEW"
          ? ("awaiting-review" as const)
          : document.currentVersion.reviewStatus === "CHANGES_REQUESTED"
            ? ("changes-requested" as const)
            : ("in-progress" as const),
  };
}

const ACTIVE_PROGRESS_GRADIENT =
  "linear-gradient(90deg,#06B6D4 0%,#2DD4BF 52%,#7CFF6B 100%)";

const phaseIconKinds = {
  1: "clipboard",
  2: "spark",
} as const;

const phaseGlyphProps = {
  stroke: "currentColor",
  strokeWidth: 2,
  fill: "none",
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

function PhaseGlyph({ kind }: { kind: "clipboard" | "spark" }) {
  if (kind === "clipboard") {
    return (
      <svg aria-hidden="true" height="16" viewBox="0 0 24 24" width="16">
        <rect height="17" rx="2" width="12" x="6" y="4" {...phaseGlyphProps} />
        <rect height="4" rx="1" width="6" x="9" y="2" {...phaseGlyphProps} />
        <line x1="9" x2="15" y1="11" y2="11" {...phaseGlyphProps} />
        <line x1="9" x2="15" y1="14" y2="14" {...phaseGlyphProps} />
        <line x1="9" x2="13" y1="17" y2="17" {...phaseGlyphProps} />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" height="16" viewBox="0 0 24 24" width="16">
      <path d="M12 3v4" {...phaseGlyphProps} />
      <path d="M12 17v4" {...phaseGlyphProps} />
      <path d="M3 12h4" {...phaseGlyphProps} />
      <path d="M17 12h4" {...phaseGlyphProps} />
      <path
        d="M12 8a4 4 0 0 1 4 4 4 4 0 0 1-4 4 4 4 0 0 1-4-4 4 4 0 0 1 4-4z"
        {...phaseGlyphProps}
      />
    </svg>
  );
}

function RoadmapFeaturedIcon({
  background,
  kind,
}: {
  background: string;
  kind: "clipboard" | "spark";
}) {
  return (
    <span aria-hidden="true" className="relative block size-8 shrink-0">
      <span className="absolute left-[0.4px] top-[-7.6px] flex size-[39.192px] items-center justify-center">
        <span
          className="size-8 flex-none"
          style={{
            background,
            borderRadius: 6,
            transform: "rotate(-15deg)",
          }}
        />
      </span>
      <span
        className="absolute inset-0 grid size-8 place-items-center overflow-hidden text-white"
        style={{
          backdropFilter: "blur(16px)",
          background: "rgba(255, 255, 255, 0.6)",
          border: "0.75px solid rgba(255, 255, 255, 0.6)",
          borderRadius: 6,
          WebkitBackdropFilter: "blur(16px)",
        }}
      >
        <span className="relative">
          <PhaseGlyph kind={kind} />
        </span>
      </span>
    </span>
  );
}

function Chevron({ size = 15 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height={size}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      viewBox="0 0 24 24"
      width={size}
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

function PhaseCard({
  active,
  campaignId,
  documents,
  onToggle,
  open,
  phase,
}: {
  active: boolean;
  campaignId: string;
  documents: CampaignPilotDocumentSlotPresentation[];
  onToggle: () => void;
  open: boolean;
  phase: 1 | 2;
}) {
  const copy = phaseCopy[phase];
  const completeCount = documents.filter(
    (document) => documentStatus(document).complete,
  ).length;
  const percent = Math.round((completeCount / documents.length) * 100);
  const complete = completeCount === documents.length;
  const panelContentRef = useRef<HTMLDivElement>(null);
  const [panelHeight, setPanelHeight] = useState(0);

  useEffect(() => {
    const measurePanel = () => {
      setPanelHeight(panelContentRef.current?.scrollHeight ?? 0);
    };

    measurePanel();

    if (!panelContentRef.current || typeof ResizeObserver === "undefined") {
      return;
    }

    const observer = new ResizeObserver(measurePanel);
    observer.observe(panelContentRef.current);

    return () => observer.disconnect();
  }, []);

  return (
    <div
      className="group/card relative w-full overflow-hidden rounded-[8px] border transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg"
      data-roadmap-phase={phase}
      style={{
        background: "var(--bv-card)",
        borderColor: "var(--bv-line)",
        boxShadow:
          "0px 6px 6px rgba(148,163,184,0.15), 0px 0px 1px rgba(148,163,184,0.7)",
        maxWidth: 600,
      }}
    >
      {active ? (
        <div
          className="absolute inset-x-0 top-0 z-[1] h-0.5 opacity-90"
          style={{
            background:
              "linear-gradient(90deg, transparent, var(--bv-accent), transparent)",
          }}
        />
      ) : null}

      <button
        aria-controls={`campaign-phase-${phase}-panel`}
        aria-expanded={open}
        className="block w-full cursor-pointer border-0 bg-transparent p-0 text-left"
        data-phase-toggle={phase}
        onClick={onToggle}
        type="button"
      >
        <div className="flex flex-col gap-2 px-6 pb-4 pt-6">
          <div className="flex items-center justify-between gap-3">
            <RoadmapFeaturedIcon
              background={
                active || complete
                  ? "var(--bv-brand-mid)"
                  : "var(--bv-ink-4)"
              }
              kind={phaseIconKinds[phase]}
            />
            <span className="flex items-center gap-1.5 text-[12px] font-medium tracking-[-0.006em] text-[var(--bv-ink-3)]">
              {active ? (
                <span
                  aria-hidden="true"
                  className="relative inline-grid size-3 place-items-center"
                >
                  <span
                    className="absolute inset-0 rounded-full"
                    style={{
                      animation:
                        "bv-phase-dot-ping 1.8s var(--bv-ease) infinite",
                      background: "var(--bv-accent-tint)",
                    }}
                  />
                  <span
                    className="relative inline-block size-[5px] rounded-full"
                    style={{
                      background: "var(--bv-accent)",
                      boxShadow: "0 0 0 3px var(--bv-accent-tint)",
                    }}
                  />
                </span>
              ) : null}
              {copy.eyebrow.toUpperCase()}
            </span>
          </div>

          <div className="flex flex-col gap-2">
            <h2 className="text-[14px] font-semibold leading-5 tracking-[-0.006em] text-[var(--bv-ink)]">
              {copy.title}
            </h2>
            <p className="text-[12px] leading-4 text-[var(--bv-ink-3)]">
              {copy.description}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 px-6 pb-5 pt-2">
          <span
            className="h-2 flex-1 overflow-hidden rounded-full"
            style={{ background: "rgba(15,15,20,0.06)" }}
          >
            <span
              className="block h-full rounded-full transition-all duration-700"
              style={{
                width: `${percent}%`,
                background:
                  active || complete
                    ? ACTIVE_PROGRESS_GRADIENT
                    : "var(--bv-ink-4)",
                transitionTimingFunction: "var(--bv-ease)",
              }}
            />
          </span>
          <span className="text-[12px] font-medium text-[var(--bv-ink-3)]">
            {percent}%
          </span>
        </div>

        <div
          className="flex items-center justify-between gap-3 border-t border-dashed px-6 py-4"
          style={{ borderColor: "var(--bv-line-dashed)" }}
        >
          <span className="text-[12px] leading-4">
            <strong className="font-medium text-[var(--bv-ink)]">
              {completeCount} of {documents.length}
            </strong>{" "}
            <span className="text-[var(--bv-ink-3)]">steps complete</span>
          </span>
          <span className="inline-flex items-center gap-2.5 text-[12px] font-medium text-[var(--bv-ink-3)] transition-colors duration-200 group-hover/card:text-[var(--bv-ink)]">
            <span>{open ? "Hide steps" : "View steps"}</span>
            <span
              className="transition-transform duration-300"
              style={{
                transform: open ? "rotate(180deg)" : "rotate(0deg)",
                transitionTimingFunction: "var(--bv-ease)",
              }}
            >
              <Chevron />
            </span>
          </span>
        </div>
      </button>

      <div
        aria-hidden={!open}
        className="overflow-hidden border-t border-transparent transition-all duration-500"
        id={`campaign-phase-${phase}-panel`}
        style={{
          maxHeight: open ? panelHeight : 0,
          borderTopColor: open ? "var(--bv-line)" : "transparent",
          transitionTimingFunction: "var(--bv-ease)",
        }}
      >
        <div className="grid gap-2 p-3 pt-3" ref={panelContentRef}>
          <div className="mx-1 mb-1 flex items-baseline justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--bv-ink-3)]">
            <span>Phase steps</span>
            <span className="text-[var(--bv-ink-4)]">
              {documents.length} total
            </span>
          </div>
          {documents.map((document, index) => {
            const status = documentStatus(document);
            const slug = document.slug;

            return (
              <Link
                className="block w-full cursor-pointer rounded-[14px] border bg-[var(--bv-card-soft)] p-3 text-left transition-all duration-200 hover:border-[var(--bv-line-2)] hover:bg-white"
                data-document-type={document.type}
                href={`/campaign-studio/${campaignId}/documents/${slug}`}
                key={document.id}
                style={{ borderColor: "var(--bv-line)" }}
                tabIndex={open ? 0 : -1}
              >
                <div className="mb-1 flex items-baseline gap-2">
                  <span className="shrink-0 font-mono text-[10.5px] text-[var(--bv-ink-4)]">
                    {phase}.{String(index + 1).padStart(2, "0")}
                  </span>
                  <h3 className="min-w-0 flex-1 text-[13.5px] font-medium tracking-[-0.005em]">
                    {document.title}
                  </h3>
                </div>
                <p className="mb-2.5 text-xs leading-relaxed text-[var(--bv-ink-3)]">
                  {document.description}
                </p>
                <div className="flex items-center justify-between">
                  <span />
                  <RoadmapStatusPill label={status.label} state={status.state} />
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function brainStatusCopy(
  status: CampaignPilotBrainBuildStatus | undefined,
  inputsReady: boolean,
  hasPhaseTwoDraft: boolean,
) {
  if (status === "READY") {
    return {
      label: hasPhaseTwoDraft ? "Campaign Brain active · update in review" : "Campaign Brain is ready",
      description:
        hasPhaseTwoDraft
          ? "The published Campaign Brain remains active while the new strategy version is reviewed."
          : "The approved Campaign knowledge is active. Creative Strategy, Visual Development and Creative Development are available.",
    };
  }
  if (status === "BUILDING" || status === "PENDING") {
    return {
      label: status === "BUILDING" ? "Building Campaign Brain" : "Build queued",
      description:
        "Bextudio is preparing the approved strategy inputs for the Campaign Brain.",
    };
  }
  if (status === "FAILED") {
    return {
      label: "Build needs attention",
      description:
        "The latest Campaign Brain build did not finish. Bextudio operations can safely review and retry it.",
    };
  }
  if (status === "STALE") {
    return {
      label: "Campaign Brain is out of date",
      description:
        "A source document changed after the last build. A refreshed build is required before the agents reactivate.",
    };
  }
  if (inputsReady) {
    return {
      label: "Campaign Brain is being prepared",
      description:
        "The approved source documents are ready. Campaign Brain creation starts automatically after the final Phase 02 approval.",
    };
  }
  return {
    label: "Locked until strategy is approved",
    description:
      "Complete the reference and strategy documents to unlock the Campaign Brain.",
  };
}

function CampaignBrainCard({
  brainBuild,
  workspace,
}: {
  brainBuild: CampaignPilotBrainBuildPresentation | null;
  workspace: CampaignPilotWorkspaceData;
}) {
  const inputReady = workspace.documents.every((document) => {
    if (!document.currentVersion) return false;
    return (
      !document.approvalRequired ||
      document.currentVersion.reviewStatus === "APPROVED"
    );
  });
  const brainReady = brainBuild?.status === "READY";
  const activeAgentCount = brainReady
    ? workspace.proposalBuilderReady
      ? CAMPAIGN_AGENT_COUNT
      : CAMPAIGN_AGENT_COUNT - 2
    : 0;
  const hasPhaseTwoDraft = workspace.documents.some(
    (document) => document.phase === 2 && document.currentVersion?.reviewStatus !== "APPROVED",
  );
  const status = brainStatusCopy(brainBuild?.status, inputReady, hasPhaseTwoDraft);

  return (
    <section
      className="relative w-full max-w-[600px] overflow-hidden rounded-[8px] border bg-[var(--bv-card)] px-6 py-6 shadow-[0_6px_6px_rgba(148,163,184,0.15),0_0_1px_rgba(148,163,184,0.7)]"
      data-roadmap-phase="campaign-brain"
    >
      {brainReady ? (
        <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-[var(--bv-accent)] to-transparent" />
      ) : null}

      <div className="flex items-center justify-between gap-3">
        <span
          className="grid size-9 place-items-center rounded-[8px] text-white"
          style={{
            background: brainReady
              ? "var(--bv-brand-mid)"
              : "var(--bv-ink-4)",
          }}
        >
          <BrainCircuitIcon className="size-[18px]" />
        </span>
        <span className="flex items-center gap-2 text-[12px] font-medium text-[var(--bv-ink-3)]">
          {brainReady ? (
            <CheckCircle2Icon className="size-3.5 text-emerald-600" />
          ) : (
            <LockKeyholeIcon className="size-3.5" />
          )}
          FINAL PHASE
        </span>
      </div>

      <h2 className="mt-4 text-[14px] font-semibold text-[var(--bv-ink)]">
        Campaign Brain
      </h2>
      <p className="mt-2 text-[12px] leading-5 text-[var(--bv-ink-3)]">
        {status.description}
      </p>

      <div
        aria-label="Campaign Brain status"
        className="mt-5 border-y border-[var(--bv-line)] py-3"
        role="status"
      >
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 text-[12px] font-medium text-[var(--bv-ink)]">
            {brainReady ? (
              <CheckCircle2Icon aria-hidden="true" className="size-3.5 text-emerald-600" />
            ) : (
              <LockKeyholeIcon aria-hidden="true" className="size-3.5 text-[var(--bv-ink-4)]" />
            )}
            {status.label}
          </span>
          <span className="shrink-0 text-[11px] text-[var(--bv-ink-3)]">
            {brainReady
              ? `${activeAgentCount} of ${CAMPAIGN_AGENT_COUNT} agents active`
              : `${CAMPAIGN_AGENT_COUNT} agents locked`}
          </span>
        </div>
        {brainBuild ? <BrainBuildCountdown build={brainBuild} /> : null}
      </div>

      <div className="mt-4 grid gap-2">
        {campaignAgents.map((agent) => {
          const Icon = agent.icon;
          const agentReady = brainReady &&
            (agent.href !== "proposal-builder" || workspace.proposalBuilderReady === true);
          const content = (
            <>
              <span className="grid size-8 shrink-0 place-items-center rounded-[7px] bg-[var(--bv-surface-2)] text-[var(--bv-ink-3)]">
                <Icon className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[12px] font-medium text-[var(--bv-ink)]">
                  {agent.title}
                </span>
                <span className="mt-0.5 block text-[11px] leading-4 text-[var(--bv-ink-3)]">
                  {agent.description}
                </span>
                <span className="mt-1 block font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--bv-ink-4)]">
                  {agent.agentLabel}
                </span>
              </span>
              {agentReady ? (
                <span className="size-2 shrink-0 rounded-full bg-emerald-500" />
              ) : (
                <LockKeyholeIcon className="size-3.5 shrink-0 text-[var(--bv-ink-4)]" />
              )}
            </>
          );

          return agentReady ? (
            <Link
              className="flex items-center gap-3 rounded-[8px] border border-[var(--bv-line)] px-3 py-3 transition hover:border-[var(--bv-line-2)] hover:bg-[var(--bv-surface)]"
              data-agent-active="true"
              href={`/campaign-studio/${workspace.campaign.id}/${agent.href}`}
              key={agent.title}
            >
              {content}
            </Link>
          ) : (
            <div
              aria-disabled="true"
              className="flex cursor-not-allowed items-center gap-3 rounded-[8px] border border-[var(--bv-line)] px-3 py-3 opacity-70"
              data-agent-active="false"
              key={agent.title}
            >
              {content}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function CampaignRoadmapWorkspace({
  workspace,
}: {
  workspace: CampaignPilotWorkspaceData;
}) {
  const liveBrainBuild = useCampaignBrainBuildStatus(workspace);
  const phaseOne = workspace.documents.filter(
    (document) => document.phase === 1,
  );
  const phaseTwo = workspace.documents.filter(
    (document) => document.phase === 2,
  );
  const phaseOneCompleted = phaseOne.filter(
    (document) => documentStatus(document).complete,
  ).length;
  const phaseTwoCompleted = phaseTwo.filter(
    (document) => documentStatus(document).complete,
  ).length;
  const phaseOneComplete = phaseOne.every(
    (document) => documentStatus(document).complete,
  );
  const phaseTwoComplete = phaseTwo.every(
    (document) => documentStatus(document).complete,
  );
  const brainComplete = liveBrainBuild?.status === "READY";
  const brainMilestoneState: RoadmapMilestoneState = brainComplete
    ? "complete"
    : phaseTwoComplete
      ? "active"
      : "inactive";
  const activeRoadmapPhase = !phaseOneComplete
    ? {
        title: phaseCopy[1].title,
        percent: phaseOne.length
          ? Math.round((phaseOneCompleted / phaseOne.length) * 100)
          : 0,
      }
    : !phaseTwoComplete
      ? {
          title: phaseCopy[2].title,
          percent: phaseTwo.length
            ? Math.round((phaseTwoCompleted / phaseTwo.length) * 100)
            : 0,
        }
      : !brainComplete
        ? { title: "Campaign Brain", percent: 0 }
        : null;
  // One rule for every phase on every load: the phase still waiting on the
  // user opens, and a phase that is already complete stays collapsed. Two
  // phases in the same state now look the same rather than differing by
  // whichever default each happened to be given.
  const [openPhases, setOpenPhases] = useState<Record<1 | 2, boolean>>({
    1: !phaseOneComplete,
    2: phaseOneComplete && !phaseTwoComplete,
  });

  const togglePhase = (phase: 1 | 2) => {
    setOpenPhases((current) => ({
      ...current,
      [phase]: !current[phase],
    }));
  };

  return (
    <PageShell
      className="relative !space-y-0"
      eyebrow={`Build Campaign Brain · ${workspace.brand.name}`}
      eyebrowClassName="mb-3.5 flex w-fit"
      headerClassName="relative !mb-12 block"
      headerContentClassName="mx-auto w-full max-w-[600px] !space-y-0"
      maxWidth="6xl"
      navigation={
        <Button
          asChild
          className="-ml-3 h-8 px-3 text-[12px] text-[var(--bv-ink-3)] hover:text-[var(--bv-ink)]"
          size="sm"
          variant="ghost"
        >
          <Link data-roadmap-navigation="back" href="/campaign-studio">
            <ArrowLeftIcon aria-hidden="true" className="size-3.5" />
            Back to all campaigns
          </Link>
        </Button>
      }
      navigationClassName="mb-5"
      subtitle="This roadmap turns the approved campaign research, strategy, and media plan into a ready-to-use Campaign Brain. Complete each phase in order to unlock Creative Strategy, Visual Development, and Creative Development."
      subtitleClassName="!text-[15px] !leading-relaxed text-[var(--bv-ink-2)]"
      title={`Building the ${workspace.campaign.name} Campaign Brain`}
      titleClassName="!mb-3 !text-[clamp(20px,2.6vw,26px)] !leading-[1.15] !tracking-[-0.02em] sm:whitespace-nowrap"
    >

      <div className="mx-auto w-full max-w-[656px]">
        <div className="mb-16 pl-14 max-sm:pl-9">
          <div className="flex w-full max-w-[600px] items-center justify-center">
            <div className="flex flex-wrap items-baseline justify-center gap-x-1.5 gap-y-1 text-center text-[14px] font-medium text-[var(--bv-ink)]">
              {activeRoadmapPhase ? (
                <>
                  <span>Current phase:</span>
                  <span className="text-[var(--bv-accent)]">
                    {activeRoadmapPhase.title}
                  </span>
                  <span className="text-[var(--bv-ink-3)]">·</span>
                  <span>{activeRoadmapPhase.percent}% complete</span>
                </>
              ) : (
                <>
                  <span className="text-[var(--bv-accent)]">All phases</span>
                  <span className="text-[var(--bv-ink-3)]">·</span>
                  <span>100% complete</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="relative space-y-16 pl-14 max-sm:pl-9">
          {[phaseOne, phaseTwo].map((documents, index) => {
            const phase = (index + 1) as 1 | 2;
            const phaseComplete =
              phase === 1 ? phaseOneComplete : phaseTwoComplete;
            const phaseActive =
              !phaseComplete && (phase === 1 || phaseOneComplete);
            const milestoneState: RoadmapMilestoneState = phaseComplete
              ? "complete"
              : phaseActive
                ? "active"
                : "inactive";
            const outgoingConnectorState: RoadmapMilestoneState =
              phase === 1
                ? phaseOneComplete
                  ? "active"
                  : "inactive"
                : brainMilestoneState;

            return (
              <div className="relative" key={phase}>
                <span
                  aria-hidden="true"
                  className="absolute -left-[37px] top-[27px] z-0 w-0.5 max-sm:-left-[25px]"
                  data-roadmap-connector={
                    phase === 1 ? "phase-2-incoming" : "campaign-brain-incoming"
                  }
                  data-roadmap-orientation="vertical"
                  data-roadmap-state={outgoingConnectorState}
                  style={roadmapVerticalConnectorStyle(outgoingConnectorState)}
                />
                <span
                  className="absolute -left-[43px] top-5 z-[2] size-3.5 rounded-full border-2 transition-all duration-500 max-sm:-left-[31px]"
                  data-roadmap-node={`phase-${phase}`}
                  data-roadmap-state={milestoneState}
                  style={roadmapMilestoneStyle(milestoneState)}
                />
                <span
                  aria-hidden="true"
                  className="absolute -left-[29px] top-[27px] z-[1] h-0.5 w-[29px] max-sm:hidden"
                  style={roadmapHorizontalConnectorStyle(
                    phaseActive || phaseComplete,
                  )}
                />
                <PhaseCard
                  active={phaseActive}
                  campaignId={workspace.campaign.id}
                  documents={documents}
                  onToggle={() => togglePhase(phase)}
                  open={openPhases[phase]}
                  phase={phase}
                />
              </div>
            );
          })}

          <div className="relative" data-roadmap-terminal="true">
            <span
              aria-hidden="true"
              className="absolute -left-[29px] top-[27px] z-[1] h-0.5 w-[29px] max-sm:hidden"
              data-roadmap-connector="campaign-brain-card"
              data-roadmap-orientation="horizontal"
              data-roadmap-state={brainMilestoneState}
              style={roadmapHorizontalConnectorStyle(
                brainMilestoneState !== "inactive",
              )}
            />
            <span
              className="absolute -left-[43px] top-5 z-[2] size-3.5 rounded-full border-2 transition-all duration-500 max-sm:-left-[31px]"
              data-roadmap-node="campaign-brain"
              data-roadmap-state={brainMilestoneState}
              style={roadmapTerminalMilestoneStyle(brainMilestoneState)}
            />
            <CampaignBrainCard brainBuild={liveBrainBuild} workspace={workspace} />
          </div>
        </div>
      </div>
    </PageShell>
  );
}
