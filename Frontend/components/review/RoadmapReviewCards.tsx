import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { FileTextIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

export const roadmapReviewContentCardStyle: CSSProperties = {
  background:
    "linear-gradient(180deg, rgba(226,232,240,0.78) 0%, rgba(248,250,252,0.98) 100%)",
  borderColor: "rgba(15,15,20,0.08)",
};

export const roadmapReviewContentCardClassName = "shadow-none";

export const roadmapReviewContentFrameClassName =
  "border-white/80 bg-white/95 shadow-none";

export function RoadmapStatusGlassBadge({ label }: { label: string }) {
  return (
    <span
      className="relative inline-flex h-8 items-center justify-center overflow-hidden rounded-full border px-3 backdrop-blur-md"
      style={{
        background:
          "linear-gradient(180deg, rgba(255,255,255,0.72) 0%, rgba(226,232,240,0.58) 100%)",
        borderColor: "rgba(255,255,255,0.7)",
        color: "rgb(100,116,139)",
      }}
    >
      <span className="absolute inset-0 bg-white/30" />
      <span className="relative inline-flex items-center justify-center gap-2">
        <FileTextIcon className="block size-4 shrink-0" />
        <span className="whitespace-nowrap font-mono text-[9px] uppercase leading-none tracking-[0.12em] text-[rgb(100,116,139)]">
          {label}
        </span>
      </span>
    </span>
  );
}

export function RoadmapReviewAction({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Button asChild size="sm" variant="outline">
      <Link href={href}>{children}</Link>
    </Button>
  );
}

export function RoadmapReviewPendingState({
  eyebrow,
  title,
  description,
  headline,
  body,
  actions,
  statusLabel = "In preparation",
}: {
  eyebrow: ReactNode;
  title: ReactNode;
  description: ReactNode;
  headline: ReactNode;
  body: ReactNode;
  actions?: ReactNode;
  statusLabel?: string;
}) {
  return (
    <div className="pt-[15px]">
      <div className="mx-auto w-full max-w-[1057px]">
        <div className="flex flex-col">
          <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-[var(--bv-ink-3)]">
            {eyebrow}
          </span>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-[var(--bv-ink)]">
            {title}
          </h1>
          <p className="mt-2 max-w-[640px] text-sm leading-relaxed text-[var(--bv-ink-3)]">
            {description}
          </p>

          <div
            className="mt-8 rounded-[12px] border px-6 py-6"
            style={roadmapReviewContentCardStyle}
          >
            <div className="flex flex-col gap-5">
              <div className="flex flex-wrap items-center gap-3">
                <RoadmapStatusGlassBadge label={statusLabel} />
              </div>

              <div>
                <h2 className="text-[18px] font-semibold tracking-[-0.01em] text-[var(--bv-ink)]">
                  {headline}
                </h2>
                <p className="mt-2 max-w-[700px] text-sm leading-relaxed text-[var(--bv-ink-3)]">
                  {body}
                </p>
              </div>

              {actions ? (
                <div
                  className="border-t pt-4"
                  style={{ borderColor: "rgba(15,15,20,0.08)" }}
                >
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {actions}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RoadmapReviewReadyCard({
  headline,
}: {
  headline: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <RoadmapStatusGlassBadge label="Ready for review" />
      </div>

      <div>
        <h2 className="text-[18px] font-semibold tracking-[-0.01em] text-[var(--bv-ink)]">
          {headline}
        </h2>
      </div>

      <div
        className="border-t"
        style={{ borderColor: "rgba(15,15,20,0.08)" }}
      />
    </div>
  );
}

export function RoadmapReviewEmptyCommentsHint() {
  return (
    <div className="rounded-[10px] border border-border bg-card px-3 py-6 text-center shadow-xs">
      <p className="text-[12px] font-medium leading-4 text-muted-foreground">
        Select text in the report to attach a comment, or write a general
        comment in the panel.
      </p>
    </div>
  );
}
