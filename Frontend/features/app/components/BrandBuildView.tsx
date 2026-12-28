"use client";

import { useState, useEffect, useMemo, useCallback, useRef, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { Button } from "@/components/ui/button";
import { ROUTES } from "@/lib/routes";
import type {
  BrandBuildProgress,
  PhaseProgress,
  PhaseStatus,
  SubstepProgress,
  SubstepState,
} from "@/features/app/build-progress";
import {
  phaseLead,
  phaseTitle,
  stateCopy,
  substepLead,
  substepTitle,
} from "@/features/app/roadmap-copy";
import { FinalSubmitReadiness } from "@/features/questionnaire/components/FinalSubmitReadiness";
import type { IntakeCompletion } from "@/features/questionnaire/types";
import { useI18n } from "@/lib/i18n/locale-provider";
import type { MessageKey } from "@/lib/i18n/messages";



/* ── SVG Glyphs ── */

function Chevron({ size = 18 }: { size?: number }) {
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

function BackArrow() {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="14"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      viewBox="0 0 24 24"
      width="14"
      className="rtl-flip"
    >
      <line x1="19" x2="5" y1="12" y2="12" />
      <polyline points="12 19 5 12 12 5" />
    </svg>
  );
}

function LockIcon({ size = 14 }: { size?: number }) {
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
      <rect height="9" rx="2" width="16" x="4" y="11" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

const sProps = {
  stroke: "currentColor",
  strokeWidth: 2,
  fill: "none",
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

function PhaseGlyph({ kind }: { kind: string }) {
  if (kind === "clipboard")
    return (
      <svg aria-hidden="true" height="16" viewBox="0 0 24 24" width="16">
        <rect height="17" rx="2" width="12" x="6" y="4" {...sProps} />
        <rect height="4" rx="1" width="6" x="9" y="2" {...sProps} />
        <line x1="9" x2="15" y1="11" y2="11" {...sProps} />
        <line x1="9" x2="15" y1="14" y2="14" {...sProps} />
        <line x1="9" x2="13" y1="17" y2="17" {...sProps} />
      </svg>
    );
  if (kind === "spark")
    return (
      <svg aria-hidden="true" height="16" viewBox="0 0 24 24" width="16">
        <path d="M12 3v4" {...sProps} />
        <path d="M12 17v4" {...sProps} />
        <path d="M3 12h4" {...sProps} />
        <path d="M17 12h4" {...sProps} />
        <path
          d="M12 8a4 4 0 0 1 4 4 4 4 0 0 1-4 4 4 4 0 0 1-4-4 4 4 0 0 1 4-4z"
          {...sProps}
        />
      </svg>
    );
  if (kind === "chip")
    return (
      <svg aria-hidden="true" height="16" viewBox="0 0 24 24" width="16">
        <rect height="10" rx="2" width="10" x="7" y="7" {...sProps} />
        <path
          d="M10 7V4M14 7V4M10 20v-3M14 20v-3M7 10H4M7 14H4M20 10h-3M20 14h-3"
          {...sProps}
        />
      </svg>
    );
  if (kind === "palette")
    return (
      <svg aria-hidden="true" height="16" viewBox="0 0 24 24" width="16">
        <path
          d="M12 3a9 9 0 0 0 0 18c1.1 0 2-.9 2-2 0-.52-.2-1-.54-1.36-.33-.36-.53-.83-.53-1.34 0-1.1.9-2 2-2h1.6A4.97 4.97 0 0 0 21 9.5C21 5.9 16.97 3 12 3z"
          {...sProps}
        />
        <circle cx="7.5" cy="10.5" fill="currentColor" r="1" stroke="none" />
        <circle cx="10.5" cy="7.5" fill="currentColor" r="1" stroke="none" />
        <circle cx="14.5" cy="7.5" fill="currentColor" r="1" stroke="none" />
        <circle cx="16.5" cy="10.5" fill="currentColor" r="1" stroke="none" />
      </svg>
    );
  return null;
}

function RoadmapFeaturedIcon({
  background,
  kind,
}: {
  background: string;
  kind: string;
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

function StatePill({
  progress,
  state,
}: {
  progress?: number;
  state: SubstepState;
}) {
  const { t } = useI18n();
  const isReadyToStart = state === "in-progress" && progress === 0;
  const stateStyles: Record<SubstepState, React.CSSProperties> = {
    done: { color: "#157a52", borderColor: "rgba(43,199,138,0.28)", background: "rgba(43,199,138,0.12)" },
    "in-progress": { color: "#1a5bb5", borderColor: "rgba(42,124,255,0.28)", background: "rgba(42,124,255,0.12)" },
    "awaiting-review": { color: "#996100", borderColor: "rgba(255,178,35,0.32)", background: "rgba(255,178,35,0.14)" },
    locked: { color: "var(--bv-ink-3)", borderStyle: "dashed", background: "#fff" },
  };

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider whitespace-nowrap"
      style={stateStyles[state]}
    >
      <span
        className="inline-block size-[5px] rounded-full bg-current"
        style={
          state === "in-progress" && !isReadyToStart
            ? { animation: "bv-pulse 1.4s var(--bv-ease) infinite" }
            : undefined
        }
      />
      {stateCopy(t, state, progress)}
    </span>
  );
}

/* ── Phase Card ── */

// Per-phase accent colour, used by the phase icon frame.
const PHASE_GRADIENTS: Record<number, string> = {
  1: "var(--bv-c1-b)",
  2: "var(--bv-c2-b)",
  3: "var(--bv-c3-b)",
  4: "var(--bv-c4-b)",
};

const ACTIVE_PROGRESS_GRADIENT =
  "linear-gradient(90deg,#06B6D4 0%,#2DD4BF 52%,#7CFF6B 100%)";
const STEPPER_FILL_GRADIENT =
  "linear-gradient(90deg,rgba(6,182,212,0.16) 0%,rgba(45,212,191,0.18) 52%,rgba(124,255,107,0.24) 100%)";
const STEPPER_IDLE_FILL = "linear-gradient(180deg,#fff 0%,#fbfcfe 100%)";

const BRAIN_BUILD_STEPPER_STEPS: MessageKey[] = [
  "roadmap.sync",
  "roadmap.training",
  "roadmap.qa",
  "roadmap.ready",
];

function clampPercent(value: number) {
  return Math.max(0, Math.min(100, value));
}

function stepperClipPath(index: number, total: number, rtl: boolean) {
  const notch = "14px";
  if (rtl) {
    if (index === 0) {
      return `polygon(${notch} 0, 100% 0, 100% 100%, ${notch} 100%, 0 50%)`;
    }
    if (index === total - 1) {
      return `polygon(0 0, 100% 0, calc(100% - ${notch}) 50%, 100% 100%, 0 100%)`;
    }
    return `polygon(${notch} 0, 100% 0, calc(100% - ${notch}) 50%, 100% 100%, ${notch} 100%, 0 50%)`;
  }
  if (index === 0) {
    return `polygon(0 0, calc(100% - ${notch}) 0, 100% 50%, calc(100% - ${notch}) 100%, 0 100%)`;
  }
  if (index === total - 1) {
    return `polygon(0 0, 100% 0, 100% 100%, 0 100%, ${notch} 50%)`;
  }
  return `polygon(0 0, calc(100% - ${notch}) 0, 100% 50%, calc(100% - ${notch}) 100%, 0 100%, ${notch} 50%)`;
}

function BrainBuildStepper({
  isLocked,
  percent,
  ready,
  scheduled,
}: {
  isLocked: boolean;
  percent: number;
  ready: boolean;
  scheduled: boolean;
}) {
  const { dir, t } = useI18n();
  const rtl = dir === "rtl";
  const safePercent = isLocked || !scheduled ? 0 : clampPercent(percent);
  const stepSize = 100 / BRAIN_BUILD_STEPPER_STEPS.length;

  return (
    <div
      aria-label={`${t("roadmap.brainBuild")}: ${safePercent}%`}
      className="-mx-1 px-1 pb-1"
      role="list"
    >
      <div className="grid w-full grid-cols-4 gap-2">
        {BRAIN_BUILD_STEPPER_STEPS.map((step, index) => {
          const start = index * stepSize;
          const fill = ready
            ? 100
            : clampPercent(((safePercent - start) / stepSize) * 100);
          const active = !isLocked && (fill > 0 || (!scheduled && index === 0));
          const clipPath = stepperClipPath(
            index,
            BRAIN_BUILD_STEPPER_STEPS.length,
            rtl,
          );

          return (
            <div
              className="relative h-10 shrink-0 overflow-hidden"
              key={step}
              role="listitem"
              style={{
                background: active
                  ? ACTIVE_PROGRESS_GRADIENT
                  : "rgba(193, 201, 214, 0.72)",
                clipPath,
                filter:
                  "drop-shadow(0px 1px 2px rgba(55,65,81,0.08))",
              }}
            >
              <div
                className="absolute inset-px overflow-hidden"
                style={{
                  background: isLocked
                    ? "rgba(248,250,252,0.96)"
                    : STEPPER_IDLE_FILL,
                  clipPath,
                }}
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 start-0 block transition-all duration-700"
                  style={{
                    background: STEPPER_FILL_GRADIENT,
                    transitionTimingFunction: "var(--bv-ease)",
                    width: `${fill}%`,
                  }}
                />
              </div>
              <div
                className="relative z-[1] flex h-full min-w-0 items-center py-2 pe-3"
                style={{
                  paddingInlineStart: index === 0 ? 16 : 22,
                }}
              >
                <span
                  className="truncate text-[11.5px] font-medium leading-4 tracking-[-0.006em]"
                  style={{
                    color: active
                      ? "#1f3f9c"
                      : isLocked
                        ? "var(--bv-ink-4)"
                        : "var(--bv-ink-2)",
                  }}
                >
                  {t(step)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function getLockedStepCopy({
  phase,
  substep,
  phaseLocked,
  t,
}: {
  phase: PhaseProgress;
  substep: SubstepProgress;
  phaseLocked: boolean;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
}) {
  if (phaseLocked) {
    if (phase.phase === 2) return t("roadmap.unlockResearch");
    if (phase.phase === 3) return t("roadmap.unlockStrategies");
    if (phase.phase === 4) return t("roadmap.unlockAesthetics");
    return t("roadmap.unlockPreviousPhase");
  }

  if (phase.key === "questionnaires") {
    if (substep.id === "stakeholder-interviews") {
      return t("roadmap.unlockQuestionnaires");
    }
    if (substep.id === "futures-research") {
      return t("roadmap.unlockStakeholders");
    }
  }

  if (phase.key === "brain_build") {
    if (substep.id === "sync") return t("roadmap.unlockKnowledge");
    if (substep.id === "brain") return t("roadmap.unlockSync");
    if (substep.id === "agents") return t("roadmap.unlockBrain");
  }

  return t("roadmap.unlockPreviousStep");
}

function PhaseCard({
  phase,
  open,
  onToggle,
  onOpenSub,
  phaseState,
  submitSlot,
  justUnlocked,
  brainBuild,
}: {
  phase: PhaseProgress;
  open: boolean;
  onToggle: () => void;
  onOpenSub: (phase: PhaseProgress, substep: SubstepProgress, state: SubstepState) => void;
  phaseState: PhaseStatus;
  submitSlot?: React.ReactNode;
  justUnlocked?: boolean;
  brainBuild?: BrandBuildProgress["brainBuild"];
}) {
  const { t } = useI18n();
  const isLocked = phaseState === "locked";
  const isReadyToSubmit = phase.phase === 1 && submitSlot !== undefined;
  const iconFrameBackground =
    phaseState === "active" || phaseState === "complete"
      ? "var(--bv-brand-mid)"
      : "var(--bv-ink-4)";
  const cardAnimation = justUnlocked
    ? "ds-unlock 800ms var(--bv-ease)"
    : undefined;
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

  if (phase.key === "brain_build") {
    const brainStep = phase.substeps[0];
    const brainReady = phaseState === "complete";
    const statusCopy = isLocked
      ? t("roadmap.lockedUntilAesthetics")
      : brainReady
        ? t("roadmap.brainReady")
        : brainBuild
          ? t("roadmap.buildScheduled")
          : t("roadmap.waitingSchedule");
    const bodyCopy = brainReady
      ? t("roadmap.brainReadyBody")
      : isLocked
        ? t("roadmap.lockedBody")
        : brainBuild
          ? t("roadmap.syncingBody")
          : t("roadmap.scheduleBody");

    return (
      <div
        className="group/card relative w-full overflow-hidden rounded-[8px] border transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg"
        style={{
          background: "var(--bv-card)",
          borderColor: "var(--bv-line)",
          animation: cardAnimation,
          boxShadow:
            "0px 6px 6px rgba(148,163,184,0.15), 0px 0px 1px rgba(148,163,184,0.7)",
          maxWidth: 600,
        }}
      >
        {phaseState === "active" && (
          <div
            className="absolute inset-x-0 top-0 z-[1] h-0.5 opacity-90"
            style={{
              background: `linear-gradient(90deg, transparent, var(--bv-accent), transparent)`,
            }}
          />
        )}

        <div className="flex flex-col gap-2 px-6 pb-4 pt-6">
          <div className="flex items-center justify-between gap-3">
            <RoadmapFeaturedIcon
              background={iconFrameBackground}
              kind={phase.iconKind}
            />
            <span className="flex items-center gap-1.5 text-[12px] font-medium tracking-[-0.006em] text-[var(--bv-ink-3)]">
              {phaseState === "active" ? (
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
              {t("roadmap.phase", { phase: String(phase.phase).padStart(2, "0") })}
            </span>
          </div>

          <div className="flex flex-col gap-2">
            <h2 className="text-[14px] font-semibold leading-5 tracking-[-0.006em] text-[var(--bv-ink)]">
              {phaseTitle(t, phase)}
            </h2>
            <p className="text-[12px] leading-4 text-[var(--bv-ink-3)]">
              {phaseLead(t, phase)}
            </p>
          </div>
        </div>

        <div className="px-6 pb-5 pt-2">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <p className="text-[12px] font-medium leading-4 text-[var(--bv-ink)]">
                {brainStep ? substepTitle(t, brainStep) : t("roadmap.brainBuild")}
              </p>
              <p className="mt-1 text-[11px] leading-4 text-[var(--bv-ink-3)]">
                {statusCopy}
              </p>
            </div>
          </div>

          <BrainBuildStepper
            isLocked={isLocked}
            percent={phase.percent}
            ready={brainReady}
            scheduled={Boolean(brainBuild)}
          />

          <p className="mt-3 text-[12px] leading-4 text-[var(--bv-ink-3)]">
            {bodyCopy}
          </p>
        </div>

        <div
          className="flex items-center justify-center border-t border-dashed px-6 py-4"
          style={{ borderColor: "var(--bv-line-dashed)" }}
        >
          {brainReady ? (
            <Button asChild size="sm">
              <Link href={ROUTES.brainBrand}>{t("roadmap.openBrain")}</Link>
            </Button>
          ) : (
            <Button disabled size="sm" type="button" variant="outline">
              {t("roadmap.openBrain")}
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className="group/card relative w-full overflow-hidden rounded-[8px] border transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg"
      style={{
        background: "var(--bv-card)",
        borderColor: isReadyToSubmit ? "var(--bv-brand-mid)" : "var(--bv-line)",
        animation: cardAnimation,
        boxShadow:
          "0px 6px 6px rgba(148,163,184,0.15), 0px 0px 1px rgba(148,163,184,0.7)",
        maxWidth: 600,
      }}
    >
      {phaseState === "active" && (
        <div
          className="absolute inset-x-0 top-0 z-[1] h-0.5 opacity-90"
          style={{
            background: `linear-gradient(90deg, transparent, var(--bv-accent), transparent)`,
          }}
        />
      )}

      <button
        aria-controls={`${phase.key}-panel`}
        aria-expanded={open}
        className="block w-full cursor-pointer border-0 bg-transparent p-0 text-start"
        onClick={onToggle}
        type="button"
      >
        {/* card header */}
        <div className="flex flex-col gap-2 px-6 pb-4 pt-6">
          <div className="flex items-center justify-between gap-3">
            <RoadmapFeaturedIcon
              background={iconFrameBackground}
              kind={phase.iconKind}
            />
            <span className="flex items-center gap-1.5 text-[12px] font-medium tracking-[-0.006em] text-[var(--bv-ink-3)]">
              {phaseState === "active" ? (
                <span
                  className="relative inline-grid size-3 place-items-center"
                  aria-hidden="true"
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
              {t("roadmap.phase", { phase: String(phase.phase).padStart(2, "0") })}
            </span>
          </div>

          <div className="flex flex-col gap-2">
            <h2 className="text-[14px] font-semibold leading-5 tracking-[-0.006em] text-[var(--bv-ink)]">
              {isReadyToSubmit ? t("roadmap.readyToSubmit") : phaseTitle(t, phase)}
            </h2>
            <p className="text-[12px] leading-4 text-[var(--bv-ink-3)]">
              {isReadyToSubmit
                ? t("roadmap.readyToSubmitLead")
                : phaseLead(t, phase)}
            </p>
          </div>
        </div>

        {/* card content — progress */}
        <div className="flex items-center justify-between gap-4 px-6 pb-5 pt-2">
          <span
            className="h-2 flex-1 overflow-hidden rounded-full"
            style={{ background: "rgba(15,15,20,0.06)" }}
          >
            <span
              className="block h-full rounded-full transition-all duration-700"
              style={{
                width: `${phase.percent}%`,
                background: isLocked
                  ? "var(--bv-ink-4)"
                  : ACTIVE_PROGRESS_GRADIENT,
                transitionTimingFunction: "var(--bv-ease)",
              }}
            />
          </span>
          <span className="text-[12px] font-medium text-[var(--bv-ink-3)]">
            {phase.percent}%
          </span>
        </div>

        {/* card footer */}
        <div
          className="flex items-center justify-between gap-3 border-t border-dashed px-6 py-4"
          style={{ borderColor: "var(--bv-line-dashed)" }}
        >
          <span className="text-[12px] leading-4">
            <span className="text-[var(--bv-ink-3)]">
              {t("roadmap.stepsComplete", {
                done: phase.stepsDone,
                total: phase.stepsTotal,
              })}
            </span>
          </span>
          <span className="inline-flex items-center gap-2.5 text-[12px] font-medium text-[var(--bv-ink-3)] transition-colors duration-200 group-hover/card:text-[var(--bv-ink)]">
            <span>{open ? t("roadmap.hideSteps") : t("roadmap.viewSteps")}</span>
            <span
              className="transition-transform duration-300"
              style={{
                transform: open ? "rotate(180deg)" : "rotate(0deg)",
                transitionTimingFunction: "var(--bv-ease)",
              }}
            >
              <Chevron size={15} />
            </span>
          </span>
        </div>
      </button>

      {isReadyToSubmit && submitSlot ? (
        <div
          className="border-t bg-[var(--bv-card-soft)] px-4 py-3.5"
          style={{
            borderColor: "var(--bv-line)",
            animation: "ds-fade-in 500ms var(--bv-ease) 200ms backwards",
          }}
        >
          {submitSlot}
        </div>
      ) : null}

      <div
        aria-hidden={!open}
        className="overflow-hidden border-t border-transparent transition-all duration-500"
        id={`${phase.key}-panel`}
        style={{
          maxHeight: open ? panelHeight : 0,
          borderTopColor: open ? "var(--bv-line)" : "transparent",
          transitionTimingFunction: "var(--bv-ease)",
        }}
      >
        <div className="grid gap-2 p-3 pt-3" ref={panelContentRef}>
          <div className="mx-1 mb-1 flex items-baseline justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--bv-ink-3)]">
            <span>{t("roadmap.phaseSteps")}</span>
            <span className="text-[var(--bv-ink-4)]">
              {t("roadmap.total", { count: phase.substeps.length })}
            </span>
          </div>
          {phase.substeps.map((s, i) => {
            // href substeps (the City Model view) carry their own availability,
            // decided in build-progress (it can unlock ahead of the phase). All
            // other substeps are gated by the phase lock.
            const effectiveState: SubstepState = s.href
              ? s.state
              : isLocked
                ? "locked"
                : s.state;
            const cardClassName =
              "block w-full cursor-pointer rounded-[14px] border bg-[var(--bv-card-soft)] p-3 text-start transition-all duration-200 hover:border-[var(--bv-line-2)] hover:bg-white disabled:cursor-not-allowed disabled:opacity-40";
            const cardInner = (
              <>
                <div className="mb-1 flex items-baseline gap-2">
                  <span className="shrink-0 font-mono text-[10.5px] text-[var(--bv-ink-4)]">
                    {phase.phase}.{String(i + 1).padStart(2, "0")}
                  </span>
                  <h3 className="min-w-0 flex-1 text-[13.5px] font-medium tracking-[-0.005em]">
                    {substepTitle(t, s)}
                  </h3>
                </div>
                <p className="mb-2.5 text-xs leading-relaxed text-[var(--bv-ink-3)]">
                  {substepLead(t, s)}
                </p>
                <div className="flex items-center justify-between">
                  {effectiveState === "locked" ? (
                    <span className="text-[10px] text-[var(--bv-ink-4)]">
                      {getLockedStepCopy({
                        phase,
                        substep: s,
                        phaseLocked: isLocked,
                        t,
                      })}
                    </span>
                  ) : <span />}
                  <StatePill progress={s.progress} state={effectiveState} />
                </div>
              </>
            );

            // Substeps with an href navigate to their own page; the rest open
            // the in-app detail overlay. Locked substeps stay inert.
            if (s.href && effectiveState !== "locked") {
              return (
                <Link
                  className={cardClassName}
                  href={s.href}
                  key={s.id}
                  style={{ borderColor: "var(--bv-line)" }}
                  tabIndex={open ? 0 : -1}
                >
                  {cardInner}
                </Link>
              );
            }

            return (
              <button
                className={cardClassName}
                disabled={effectiveState === "locked"}
                key={s.id}
                onClick={() => onOpenSub(phase, s, effectiveState)}
                style={{ borderColor: "var(--bv-line)" }}
                tabIndex={open ? 0 : -1}
                type="button"
              >
                {cardInner}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ── Detail Page (overlay) ── */

function DetailPage({
  phase,
  substep,
  state,
  onBack,
}: {
  phase: PhaseProgress;
  substep: SubstepProgress;
  state: SubstepState;
  onBack: () => void;
}) {
  const { t } = useI18n();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onBack();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onBack]);

  const isLocked = state === "locked";
  const progress = isLocked ? 0 : substep.progress;
  const idxInPhase =
    phase.substeps.findIndex((x) => x.id === substep.id) + 1;

  return (
    <div
      aria-modal="true"
      className="fixed inset-0 z-50 overflow-y-auto"
      role="dialog"
      style={{
        background: "var(--bv-bg)",
        animation: "bv-slide-up 420ms var(--bv-ease)",
      }}
    >
      <div
        className="pointer-events-none fixed inset-0"
        style={{ background: "var(--bv-bg)" }}
      />

      <div className="relative z-10 mx-auto max-w-[980px] px-7 pb-24 pt-9">
        <div className="mb-9 flex items-center justify-between">
          <Button onClick={onBack} size="sm" type="button" variant="outline">
            <BackArrow /> {t("roadmap.back")}
          </Button>
          <span className="font-mono text-[11px] tracking-wider text-[var(--bv-ink-3)]">
            <kbd className="rounded border border-[var(--bv-line-2)] bg-white px-1.5 py-0.5 font-mono text-[10px] text-[var(--bv-ink-2)]">
              Esc
            </kbd>{" "}
            {t("roadmap.escClose")}
          </span>
        </div>

        <div className="mb-3.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[var(--bv-ink-3)]">
          <span>{t("roadmap.brandBrain")}</span>
          <span className="mx-2 text-[var(--bv-ink-4)]">/</span>
          <span>
            {t("roadmap.phase", { phase: String(phase.phase).padStart(2, "0") })} · {phaseTitle(t, phase)}
          </span>
          <span className="mx-2 text-[var(--bv-ink-4)]">/</span>
          <span className="text-[var(--bv-ink)]">{substepTitle(t, substep)}</span>
        </div>

        <h2 className="mb-3.5 text-[clamp(30px,4vw,40px)] font-semibold leading-[1.07] tracking-[-0.025em] text-[var(--bv-ink)]">
          {substepTitle(t, substep)}
        </h2>
        <p className="mb-7 max-w-[600px] text-[16.5px] leading-relaxed text-[var(--bv-ink-2)]">
          {substepLead(t, substep)}
        </p>

        <div className="mb-8 flex flex-wrap gap-2">
          <StatePill progress={progress} state={state} />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--bv-line)] bg-white px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[var(--bv-ink-2)]">
            <span className="inline-block size-[5px] rounded-full bg-current" />
            {t("roadmap.step", {
              step: `${phase.phase}.${String(idxInPhase).padStart(2, "0")}`,
            })}
          </span>
        </div>

        {isLocked && (
          <div
            className="mb-6 flex gap-3.5 rounded-[14px] border border-dashed bg-white p-4 text-sm leading-relaxed text-[var(--bv-ink-2)]"
            style={{ borderColor: "var(--bv-line-2)" }}
          >
            <LockIcon size={18} />
            <div>
              {t("roadmap.lockedDetail", {
                phase: String(phase.phase - 1).padStart(2, "0"),
              })}
            </div>
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-[1.3fr_1fr]">
          <div
            className="rounded-[20px] border p-5"
            style={{
              background: "var(--bv-card)",
              borderColor: "var(--bv-line)",
              boxShadow: "var(--bv-shadow-card)",
            }}
          >
            <h3 className="mb-3.5 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--bv-ink-3)]">
              {t("roadmap.progress")}
            </h3>
            <div className="mb-4 flex items-baseline gap-2.5">
              <span className="font-mono text-[54px] font-medium leading-none tracking-[-0.025em] text-[var(--bv-ink)]">
                {progress}
              </span>
              <span className="font-mono text-lg text-[var(--bv-ink-3)]">
                %
              </span>
            </div>
            <div
              className="h-2 overflow-hidden rounded-full"
              style={{ background: "rgba(15,15,20,0.06)" }}
            >
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{
                  width: `${progress}%`,
                  background: PHASE_GRADIENTS[phase.phase],
                  transitionTimingFunction: "var(--bv-ease)",
                }}
              />
            </div>
            <div className="mt-5 space-y-0">
              <div className="flex items-center justify-between border-t border-dashed py-3 text-[13px]" style={{ borderColor: "var(--bv-line)" }}>
                <span className="text-[var(--bv-ink-3)]">{t("roadmap.status")}</span>
                <span className="font-mono text-[var(--bv-ink)]">
                  {stateCopy(t, state, progress)}
                </span>
              </div>
            </div>
          </div>

          <div
            className="rounded-[20px] border p-5"
            style={{
              background: "var(--bv-card)",
              borderColor: "var(--bv-line)",
              boxShadow: "var(--bv-shadow-card)",
            }}
          >
            <h3 className="mb-3.5 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--bv-ink-3)]">
              {t("roadmap.info")}
            </h3>
            <p className="text-sm leading-relaxed text-[var(--bv-ink-2)]">
              {substepLead(t, substep)}
            </p>
            <div className="mt-4 flex items-center justify-between border-t border-dashed py-3 text-[13px]" style={{ borderColor: "var(--bv-line)" }}>
              <span className="text-[var(--bv-ink-3)]">{t("roadmap.phaseLabel")}</span>
              <span className="font-mono text-[var(--bv-ink)]">
                {phaseTitle(t, phase)}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-dashed py-3 text-[13px]" style={{ borderColor: "var(--bv-line)" }}>
              <span className="text-[var(--bv-ink-3)]">{t("roadmap.stepLabel")}</span>
              <span className="font-mono text-[var(--bv-ink)]">
                {phase.phase}.{String(idxInPhase).padStart(2, "0")}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Main Build View ── */

function resolveOpenPhaseKey(
  value: string | null,
  activePhase: PhaseProgress | null,
): PhaseProgress["key"] | null {
  switch (value) {
    case "active":
      return activePhase?.key ?? null;
    case "brand-research":
    case "questionnaires":
      return "questionnaires";
    case "strategies":
      return "strategies";
    case "aesthetics":
      return "aesthetics";
    case "brain-build":
    case "brain_build":
      return "brain_build";
    default:
      return null;
  }
}

export function BrandBuildView({
  progress,
  intakeCompletion,
  intakeSessionId,
  intakeCanApprove = false,
  ownerNoteSlot,
}: {
  ownerNoteSlot?: ReactNode;
  progress: BrandBuildProgress;
  intakeCompletion?: IntakeCompletion | null;
  intakeSessionId?: string | null;
  intakeCanApprove?: boolean;
}) {
  const { t } = useI18n();
  const searchParams = useSearchParams();
  const requestedOpenPhaseKey = resolveOpenPhaseKey(
    searchParams.get("open"),
    progress.activePhase,
  );
  const [openPhases, setOpenPhases] = useState<Record<string, boolean>>(() =>
    requestedOpenPhaseKey ? { [requestedOpenPhaseKey]: true } : {},
  );
  const [dismissedOpenPhaseKey, setDismissedOpenPhaseKey] = useState<
    PhaseProgress["key"] | null
  >(null);
  const [detail, setDetail] = useState<{
    phase: PhaseProgress;
    substep: SubstepProgress;
    state: SubstepState;
  } | null>(null);

  const visibleOpenPhases = useMemo(
    () =>
      requestedOpenPhaseKey && requestedOpenPhaseKey !== dismissedOpenPhaseKey
        ? { ...openPhases, [requestedOpenPhaseKey]: true }
        : openPhases,
    [dismissedOpenPhaseKey, openPhases, requestedOpenPhaseKey],
  );

  const phaseInfo = useMemo(() => {
    const info: Record<
      string,
      {
        phaseState: PhaseStatus;
        isLocked: boolean;
        overall: number;
        nextUp: boolean;
      }
    > = {};
    let prevComplete = true;
    let prevReadyToHandoff = false;
    for (const p of progress.phases) {
      const isLocked = !prevComplete;
      info[p.key] = {
        phaseState: isLocked ? "locked" : p.status,
        isLocked,
        overall: p.percent,
        nextUp: isLocked && prevReadyToHandoff,
      };
      prevReadyToHandoff = !isLocked && p.percent === 100 && p.status !== "complete";
      prevComplete = prevComplete && p.status === "complete";
    }
    return info;
  }, [progress.phases]);

  const spineFillPct = useMemo(() => {
    let filled = 0;
    for (let i = 0; i < progress.phases.length; i += 1) {
      const p = progress.phases[i];
      const inf = phaseInfo[p.key];
      if (inf.phaseState === "complete") {
        filled += 1;
      } else if (inf.phaseState === "active") {
        const slice = p.percent / 100;
        const next = progress.phases[i + 1];
        const reachNext = slice === 1 && next ? 0.5 : 0;
        filled += slice + reachNext;
      }
    }
    return Math.min(100, Math.round((filled / progress.phases.length) * 100));
  }, [progress.phases, phaseInfo]);

  // Progress expressed in node-index space: every completed phase advances one
  // full segment between nodes, and the active phase advances by its percent.
  // So a phase at 100% lands the value exactly on the *next* node.
  const spineProgressIndex = useMemo(() => {
    let completed = 0;
    let activeFraction = 0;
    for (const p of progress.phases) {
      const inf = phaseInfo[p.key];
      if (inf.phaseState === "complete") {
        completed += 1;
      } else if (inf.phaseState === "active") {
        activeFraction = p.percent / 100;
        break;
      } else {
        break; // locked — nothing further is filled
      }
    }
    return completed + activeFraction;
  }, [progress.phases, phaseInfo]);

  // Measure real node positions so the fill reaches the actual next node (the
  // heuristic % above can't, since phase cards have varying heights). Falls back
  // to the % until measured.
  const spineRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [spineFillPx, setSpineFillPx] = useState<number | null>(null);

  useEffect(() => {
    const TRACK_TOP = 27; // matches the spine track's `top-[27px]` (first node center)
    const measure = () => {
      const container = spineRef.current;
      const nodes = nodeRefs.current.filter(Boolean) as HTMLDivElement[];
      if (!container || nodes.length === 0) return;
      const cTop = container.getBoundingClientRect().top;
      const centers = nodes.map((n) => {
        const r = n.getBoundingClientRect();
        return r.top - cTop + r.height / 2;
      });
      const maxIdx = centers.length - 1;
      const t = Math.max(0, Math.min(maxIdx, spineProgressIndex));
      const lo = Math.floor(t);
      const hi = Math.min(maxIdx, Math.ceil(t));
      const y = centers[lo] + (centers[hi] - centers[lo]) * (t - lo);
      setSpineFillPx(Math.max(0, y - TRACK_TOP));
    };
    measure();
    window.addEventListener("resize", measure);
    // A ResizeObserver re-measures as the spine's height settles — e.g. while a
    // phase card's expand/collapse transition animates — so the fill tracks the
    // node positions instead of freezing at the pre-animation layout.
    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => measure())
        : null;
    if (observer && spineRef.current) observer.observe(spineRef.current);
    return () => {
      window.removeEventListener("resize", measure);
      observer?.disconnect();
    };
  }, [spineProgressIndex, visibleOpenPhases, progress.phases]);

  const router = useRouter();
  const pathname = usePathname();
  const activePhase = progress.activePhase;
  const toggle = useCallback(
    (key: string) => {
      const isForcedOpen =
        requestedOpenPhaseKey === key && dismissedOpenPhaseKey !== key;

      if (isForcedOpen) {
        setDismissedOpenPhaseKey(key as PhaseProgress["key"]);
        const params = new URLSearchParams(searchParams.toString());
        params.delete("open");
        const query = params.toString();
        router.replace(query ? `${pathname}?${query}` : pathname, {
          scroll: false,
        });
      }

      setOpenPhases((o) => ({
        ...o,
        [key]: !(isForcedOpen || o[key]),
      }));
    },
    [dismissedOpenPhaseKey, pathname, requestedOpenPhaseKey, router, searchParams],
  );
  const openSub = useCallback(
    (phase: PhaseProgress, substep: SubstepProgress, state: SubstepState) => {
      if (state === "locked") return;
      if (phase.key === "questionnaires") {
        if (substep.id === "stakeholder-interviews") {
          router.push(ROUTES.brainRoadmapStakeholderInterviews);
          return;
        }
        if (substep.id === "futures-research") {
          router.push(ROUTES.brainRoadmapFuturesResearch);
          return;
        }
        router.push(ROUTES.questionnaire);
        return;
      }
      if (phase.key === "strategies") {
        router.push(ROUTES.modules);
        return;
      }
      if (phase.key === "brain_build") {
        router.push(ROUTES.brainBrand);
        return;
      }
      setDetail({ phase, substep, state });
    },
    [router],
  );
  const closeDetail = useCallback(() => setDetail(null), []);

  return (
    <div
      className="ds-page-gutter w-full pb-16 pt-6 sm:pb-24"
      style={{ color: "var(--bv-ink)" }}
    >
      {/* ── Roadmap intro ── */}
      <section className="mx-auto mb-12 w-full max-w-[600px] text-start">
        <span className="mb-3.5 inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.16em] text-[var(--bv-ink-3)]">
          <span
            className="inline-block h-px w-[18px]"
            style={{ background: "var(--bv-line-2)" }}
          />
          {t("roadmap.eyebrow")}
        </span>
        <h2 className="mb-3 text-[clamp(20px,2.6vw,26px)] font-semibold leading-[1.15] tracking-[-0.02em] text-[var(--bv-ink)]">
          {t("roadmap.title")}
        </h2>
        <p className="text-[15px] leading-relaxed text-[var(--bv-ink-2)]">
          {t("roadmap.body")}
        </p>
      </section>

      {/* ── Build content ── */}
      <div
        className="mx-auto w-full max-w-[656px]"
        style={{ animation: "bv-fade-in 600ms var(--bv-ease)" }}
      >
        {/* Hub */}
          <div className="mb-16 ps-14 max-sm:ps-9">
            <div className="flex w-full max-w-[600px] items-center justify-center">
            <div className="flex flex-wrap items-baseline justify-center gap-x-1.5 gap-y-1 text-center text-[14px] font-medium text-[var(--bv-ink)]">
              {activePhase ? (
                <>
                  <span>{t("roadmap.currentPhase")}</span>
                  <span className="text-[var(--bv-accent)]">
                    {phaseTitle(t, activePhase)}
                  </span>
                  <span className="text-[var(--bv-ink-3)]">·</span>
                  <span>{t("roadmap.complete", { percent: activePhase.percent })}</span>
                </>
              ) : (
                <>
                  <span className="text-[var(--bv-accent)]">{t("roadmap.allPhases")}</span>
                  <span className="text-[var(--bv-ink-3)]">·</span>
                  <span>{t("roadmap.complete", { percent: 100 })}</span>
                </>
              )}
            </div>
            </div>
          </div>

          {/* Spine Track */}
          <div className="relative ps-14 max-sm:ps-9" ref={spineRef}>
            <div
              className="absolute start-[19px] bottom-[18px] top-[27px] w-0.5 rounded-sm max-sm:start-[11px]"
              style={{
                background:
                  "linear-gradient(180deg, rgba(6, 182, 212, 0.22) 0%, rgba(156, 163, 175, 0.42) 38%, rgba(156, 163, 175, 0.28) 72%, rgba(156, 163, 175, 0.06) 100%)",
              }}
            >
              <div
                className="absolute inset-x-0 top-0 rounded-sm transition-all duration-700"
                style={{
                  height:
                    spineFillPx !== null
                      ? `${spineFillPx}px`
                      : `${spineFillPct}%`,
                  background:
                    "linear-gradient(180deg, transparent, var(--bv-accent), transparent)",
                  boxShadow: "0 0 16px var(--bv-accent-tint)",
                  transitionTimingFunction: "var(--bv-ease)",
                }}
              />
            </div>

            {progress.phases.map((p, idx) => {
              if (p.key === "brain_build" && ownerNoteSlot) {
                return <section key={p.key} className="relative mb-16 rounded-2xl border border-border bg-background p-5" aria-label={t("note.title")}>
                  <h2 className="mb-4 text-xl font-semibold">{t("note.title")}</h2>
                  {ownerNoteSlot}
                </section>;
              }
              const info = phaseInfo[p.key];
              const isPhase1ReadyToSubmit =
                p.key === "questionnaires" &&
                intakeCompletion !== null &&
                intakeCompletion !== undefined &&
                intakeSessionId !== null &&
                intakeSessionId !== undefined &&
                intakeCompletion.totalQuestions > 0 &&
                intakeCompletion.completionPercent === 100 &&
                // Approve & Lock only once every sub-step of the phase is done,
                // not just the questionnaire.
                p.substeps.every((s) => s.state === "done");
              // Unlock animation when phase becomes "active" or "complete" right after previous phase finished
              const justUnlocked = idx > 0 && info.phaseState !== "locked" && progress.phases[idx - 1].status === "complete";

              return (
                <div
                  className="relative mb-16 last:mb-0"
                  key={p.key}
                >
                  <div
                    ref={(el) => {
                      nodeRefs.current[idx] = el;
                    }}
                    className="absolute -start-[43px] top-5 z-[2] size-3.5 rounded-full border-2 transition-all duration-500 max-sm:-start-[31px]"
                    style={{
                      background:
                        info.phaseState === "complete"
                          ? `linear-gradient(140deg, var(--bv-brand), var(--bv-brand-mid))`
                          : info.phaseState === "active"
                            ? "#fff"
                            : info.nextUp
                              ? "#fff"
                              : "var(--bv-bg)",
                      borderColor:
                        info.phaseState === "complete"
                          ? "transparent"
                          : info.phaseState === "active"
                            ? "var(--bv-brand-deep)"
                            : info.nextUp
                              ? "var(--bv-brand-mid)"
                              : "var(--bv-line-2)",
                      boxShadow:
                        info.phaseState === "complete"
                          ? "0 0 0 4px var(--bv-brand-tint-16), 0 0 12px var(--bv-brand-tint-32)"
                          : info.phaseState === "active"
                            ? "0 0 0 4px var(--bv-brand-tint-16)"
                            : info.nextUp
                              ? "0 0 0 4px var(--bv-brand-tint-8)"
                              : undefined,
                      animation: info.nextUp
                        ? "ds-glow-pulse 2.4s var(--bv-ease) infinite"
                        : undefined,
                      transitionTimingFunction: "var(--bv-ease)",
                    }}
                  />
                  <div
                    className="absolute -start-[29px] top-[27px] z-[1] h-0.5 w-[29px] max-sm:hidden"
                    style={{
                      backgroundImage:
                        info.phaseState === "active" || info.phaseState === "complete"
                          ? "linear-gradient(90deg, transparent, var(--bv-accent), transparent)"
                          : info.nextUp
                            ? "linear-gradient(90deg, transparent, var(--bv-accent), transparent)"
                            : `linear-gradient(to right, var(--bv-line-dashed) 0 4px, transparent 4px 8px)`,
                      backgroundSize:
                        info.phaseState === "active" ||
                        info.phaseState === "complete" ||
                        info.nextUp
                          ? "100% 2px"
                          : "8px 2px",
                    }}
                  />
                  <PhaseCard
                    brainBuild={p.key === "brain_build" ? progress.brainBuild : null}
                    justUnlocked={justUnlocked}
                    onOpenSub={openSub}
                    onToggle={() => toggle(p.key)}
                    open={Boolean(visibleOpenPhases[p.key])}
                    phase={p}
                    phaseState={info.phaseState}
                    submitSlot={
                      isPhase1ReadyToSubmit && intakeCompletion && intakeSessionId ? (
                        <FinalSubmitReadiness
                          canApprove={intakeCanApprove}
                          completion={intakeCompletion}
                          sessionId={intakeSessionId}
                        />
                      ) : undefined
                    }
                  />
                </div>
              );
            })}
          </div>
        </div>
      {/* ── Detail overlay ── */}
      {detail && (
        <DetailPage
          onBack={closeDetail}
          phase={detail.phase}
          state={detail.state}
          substep={detail.substep}
        />
      )}
    </div>
  );
}
