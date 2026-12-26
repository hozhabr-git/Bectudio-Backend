import { cn } from "@/lib/utils";
import { Eyebrow } from "@/components/ds/Eyebrow";

export function PageShell({
  eyebrow,
  eyebrowClassName,
  navigation,
  navigationClassName,
  title,
  subtitle,
  actions,
  actionsAlignment = "bottom",
  children,
  maxWidth = "5xl",
  className,
  headerClassName,
  headerContentClassName,
  actionsClassName,
  titleClassName,
  subtitleClassName,
}: {
  eyebrow?: React.ReactNode;
  eyebrowClassName?: string;
  navigation?: React.ReactNode;
  navigationClassName?: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  actionsAlignment?: "title" | "bottom";
  children: React.ReactNode;
  maxWidth?: "3xl" | "4xl" | "5xl" | "6xl" | "7xl";
  className?: string;
  headerClassName?: string;
  headerContentClassName?: string;
  actionsClassName?: string;
  titleClassName?: string;
  subtitleClassName?: string;
}) {
  const maxWidthClass = {
    "3xl": "max-w-3xl",
    "4xl": "max-w-4xl",
    "5xl": "max-w-5xl",
    "6xl": "max-w-6xl",
    "7xl": "max-w-7xl",
  }[maxWidth];

  return (
    <main
      className="ds-page-gutter min-h-svh py-6 sm:py-10"
      style={{ background: "#ffffff", color: "var(--bv-ink)" }}
    >
      <section
        className={cn("mx-auto w-full space-y-6", maxWidthClass, className)}
        style={{ animation: "ds-fade-in 600ms var(--bv-ease)" }}
      >
        <header
          className={cn(
            "flex flex-col gap-4 sm:flex-row sm:justify-between",
            actionsAlignment === "title" ? "sm:items-start" : "sm:items-end",
            headerClassName,
          )}
        >
          <div className={cn("space-y-2", headerContentClassName)}>
            {navigation ? (
              <div className={navigationClassName}>{navigation}</div>
            ) : null}
            {eyebrow ? (
              <Eyebrow className={eyebrowClassName}>{eyebrow}</Eyebrow>
            ) : null}
            <h1 className={cn("ds-h1", titleClassName)}>{title}</h1>
            {subtitle ? (
              <p className={cn("ds-body max-w-xl", subtitleClassName)}>
                {subtitle}
              </p>
            ) : null}
          </div>
          {actions ? (
            <div className={cn("flex items-center gap-2", actionsClassName)}>
              {actions}
            </div>
          ) : null}
        </header>
        {children}
      </section>
    </main>
  );
}
