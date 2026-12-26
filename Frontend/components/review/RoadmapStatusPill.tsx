import type { CSSProperties } from "react";

export type RoadmapStatusPillState =
  | "done"
  | "in-progress"
  | "awaiting-review"
  | "changes-requested";

const stateStyles: Record<RoadmapStatusPillState, CSSProperties> = {
  done: {
    color: "#157a52",
    borderColor: "rgba(43,199,138,0.28)",
    background: "rgba(43,199,138,0.12)",
  },
  "in-progress": {
    color: "#1a5bb5",
    borderColor: "rgba(42,124,255,0.28)",
    background: "rgba(42,124,255,0.12)",
  },
  "awaiting-review": {
    color: "#996100",
    borderColor: "rgba(255,178,35,0.32)",
    background: "rgba(255,178,35,0.14)",
  },
  "changes-requested": {
    color: "#a33a3a",
    borderColor: "rgba(220,68,68,0.28)",
    background: "rgba(220,68,68,0.1)",
  },
};

export function RoadmapStatusPill({
  label,
  state,
}: {
  label: string;
  state: RoadmapStatusPillState;
}) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider whitespace-nowrap"
      style={stateStyles[state]}
    >
      <span
        className="inline-block size-[5px] rounded-full bg-current"
        style={
          state === "in-progress"
            ? { animation: "bv-pulse 1.4s var(--bv-ease) infinite" }
            : undefined
        }
      />
      {label}
    </span>
  );
}
