"use client";

import { Fragment } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { useBreadcrumbLabels } from "@/components/app/breadcrumb-labels";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { APP_ROOT_SEGMENTS, ROUTES } from "@/lib/routes";
import { localizeAgentSlug } from "@/features/agents/catalog/agent-copy";
import { localizeSectionTitle } from "@/features/questionnaire/question-copy";
import { useI18n } from "@/lib/i18n/locale-provider";
import type { MessageKey } from "@/lib/i18n/messages";

const SEGMENT_KEYS: Record<string, MessageKey> = {
  "integrated-brand-brain": "nav.brain",
  "brand-brain": "nav.brandBrain",
  "brain-info": "nav.brainInfo",
  roadmap: "nav.roadmap",
  "city-model": "nav.cityModel",
  agents: "nav.studios",
  services: "nav.studios",
  metaverse: "nav.metaverse",
  architecture: "nav.architecture",
  "social-networks": "nav.socialNetworks",
  "content-calendar": "nav.contentCalendar",
  "campaign-studio": "nav.campaignStudio",
  documents: "nav.documents",
  usage: "nav.usage",
  questionnaire: "nav.questionnaires",
  settings: "nav.settings",
  modules: "nav.modules",
  invitations: "nav.invitations",
  "brand-owner-note": "nav.brandOwnerNote",
  "change-requests": "nav.changeRequests",
  "create-brand": "nav.createBrand",
  "plugin-maker": "nav.pluginMaker",
  "presentation-maker": "nav.presentationMaker",
};

export function AppBreadcrumb() {
  const pathname = usePathname();
  const { locale, t } = useI18n();

  function humanizeSegment(segment: string) {
    const decoded = decodeURIComponent(segment);
    const key = SEGMENT_KEYS[decoded];
    const agentName = localizeAgentSlug(decoded, locale);
    const sectionTitle = localizeSectionTitle(
      decoded.replace(/-/g, "_").toUpperCase(),
      "",
      locale,
    );
    return (
      (key ? t(key) : null) ??
      agentName ??
      (sectionTitle || null) ??
      decoded.replace(/[-_]/g, " ").replace(/\b\w/g, (char) => char.toUpperCase())
    );
  }
  // Server-resolved overrides for dynamic segments (section title, agent name…).
  const labelOverrides = useBreadcrumbLabels();
  const segments = pathname.split("/").filter(Boolean);

  // App pages live under the `(app)` route group (no shared URL prefix),
  // so recognize them by their known first segment.
  if (!APP_ROOT_SEGMENTS.has(segments[0])) return null;

  // Home is the root of the app shell — it has no breadcrumb trail of its own.
  if (segments[0] === "home" && segments.length === 1) return null;

  const crumbs = [
    ...segments.map((segment, index) => {
      const href = `/${segments.slice(0, index + 1).join("/")}`;
      return {
        key: `${segment}-${index}`,
        // Override (real label) wins, then the known-segment map, then humanize.
        label: labelOverrides[href] ?? humanizeSegment(segment),
        href,
        isLast: index === segments.length - 1,
      };
    }),
  ].filter(
    (crumb) =>
      !(
        segments[0] === "campaign-studio" &&
        crumb.href === `${ROUTES.campaignStudio}/${segments[1]}/documents`
      ),
  );

  const isDisabledParentCrumb = (href: string) => href === ROUTES.agents || href === "/services";

  return (
    <div className="hidden items-center gap-2 md:flex">
      <span aria-hidden className="h-4 w-px shrink-0 bg-border" />
      <Breadcrumb>
        <BreadcrumbList>
          {crumbs.map((crumb) => (
            <Fragment key={crumb.key}>
              <BreadcrumbItem>
                {crumb.isLast ? (
                  <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                ) : isDisabledParentCrumb(crumb.href) ? (
                  <span className="font-normal text-muted-foreground">
                    {crumb.label}
                  </span>
                ) : (
                  <BreadcrumbLink asChild>
                    <Link href={crumb.href}>{crumb.label}</Link>
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
              {!crumb.isLast && <BreadcrumbSeparator />}
            </Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>
    </div>
  );
}
