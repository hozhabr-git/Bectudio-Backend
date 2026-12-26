"use client";

import {
  AlertCircleIcon,
  CheckCircle2Icon,
  CircleIcon,
  TriangleAlertIcon,
} from "lucide-react";
import {
  useEffect,
  useState,
  type ReactNode,
} from "react";

import { cn } from "@/lib/utils";

type CampaignStudioMessageKind = "success" | "error" | "blocked" | "status";

type CampaignStudioMessageProps = {
  children: ReactNode;
  className?: string;
  icon?: ReactNode;
  kind: CampaignStudioMessageKind;
  recovery?: ReactNode;
};

export function CampaignStudioMessage({
  children,
  className,
  icon,
  kind,
  recovery,
}: CampaignStudioMessageProps) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (kind !== "success") return;

    const clear = () => setVisible(false);
    const timeout = window.setTimeout(clear, 5_000);
    document.addEventListener("pointerdown", clear, { once: true });
    document.addEventListener("keydown", clear, { once: true });

    return () => {
      window.clearTimeout(timeout);
      document.removeEventListener("pointerdown", clear);
      document.removeEventListener("keydown", clear);
    };
  }, [kind]);

  if (!visible) return null;

  if (kind === "success") {
    return (
      <span
        aria-live="polite"
        className={cn(
          "inline-flex w-fit items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800",
          className,
        )}
        role="status"
      >
        {icon ?? <CheckCircle2Icon aria-hidden="true" className="size-3" />}
        {children}
      </span>
    );
  }

  if (kind === "status") {
    return (
      <span
        aria-live="polite"
        className={cn(
          "inline-flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground",
          className,
        )}
        role="status"
      >
        {icon ?? (
          <CircleIcon
            aria-hidden="true"
            className="size-2.5 shrink-0 fill-current"
          />
        )}
        <span className="min-w-0">{children}</span>
      </span>
    );
  }

  const Icon = kind === "error" ? AlertCircleIcon : TriangleAlertIcon;

  return (
    <div
      className={cn(
        "flex flex-wrap items-start gap-2 rounded-lg border p-3 text-xs leading-5",
        kind === "error"
          ? "border-red-200 bg-red-50 text-red-800 dark:border-red-900/70 dark:bg-red-950/30 dark:text-red-300"
          : "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-200",
        className,
      )}
      role="alert"
    >
      {icon ?? <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />}
      <div className="min-w-0 flex-1">{children}</div>
      {recovery ? (
        <div className="flex shrink-0 items-center gap-2">{recovery}</div>
      ) : null}
    </div>
  );
}
