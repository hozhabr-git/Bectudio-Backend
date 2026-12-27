"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowRightIcon,
  BookOpenIcon,
  BoxIcon,
  BrainCircuitIcon,
  ImageIcon,
  MegaphoneIcon,
  MessageSquareIcon,
  SparklesIcon,
  SquareUserIcon,
  VideoIcon,
  ZapIcon,
  type LucideIcon,
} from "lucide-react";

import { Eyebrow } from "@/components/ds/Eyebrow";
import { Button } from "@/components/ui/button";
import type {
  AgentCatalogItem,
  AgentCatalogWorkspace,
} from "@/features/agents/catalog/types";
import { ROUTES, agentPath, studioPath } from "@/lib/routes";
import {
  localizeAgentDescription,
  localizeAgentName,
} from "@/features/agents/catalog/agent-copy";
import { isCustomerAgentVisible } from "@/features/agents/catalog/visibility";
import { useI18n } from "@/lib/i18n/locale-provider";

const AGENT_ICONS: Record<string, LucideIcon> = {
  IMAGE_GENERATOR: ImageIcon,
  VIDEO_GENERATOR: VideoIcon,
  CAMPAIGN_MAKER: MegaphoneIcon,
  BRAND_DIGITAL_ACTIVATION: ZapIcon,
  STORY_TELLER: BookOpenIcon,
  AVATAR: SquareUserIcon,
  SECURE_CHAT: MessageSquareIcon,
  BEXLOGIX: BoxIcon,
};

const BANNER_PATTERN_HIGHLIGHTS = new Set([
  "5:1",
  "14:1",
  "7:2",
  "11:2",
  "2:3",
  "14:3",
  "8:4",
  "18:4",
  "5:5",
  "11:5",
  "3:6",
  "16:6",
  "8:7",
  "14:7",
  "5:8",
  "11:8",
  "1:9",
  "17:9",
  "6:10",
  "10:10",
  "2:11",
  "14:11",
  "8:12",
  "18:12",
  "5:13",
  "11:13",
  "3:14",
  "16:14",
]);

const BANNER_PATTERN_CELLS = Array.from({ length: 300 }, (_, index) => {
  const col = index % 20;
  const row = Math.floor(index / 20);

  return {
    col,
    highlighted: BANNER_PATTERN_HIGHLIGHTS.has(`${col}:${row}`),
    row,
  };
});


function BannerGridBackground({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={className}
      data-home-banner-grid
    >
      <div
        className="absolute left-1/2 top-1/2 aspect-[4/3] w-full min-h-full -translate-x-1/2 -translate-y-1/2"
        style={{
          maskImage:
            "radial-gradient(ellipse 37.5% 50% at 50% 50%, #000 0%, transparent 95.3125%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 37.5% 50% at 50% 50%, #000 0%, transparent 95.3125%)",
        }}
      >
        <div
          className="grid h-full w-full overflow-hidden border border-[#e4e7ec]"
          style={{
            gridTemplateColumns: "repeat(20, minmax(0, 1fr))",
            gridTemplateRows: "repeat(15, minmax(0, 1fr))",
          }}
        >
          {BANNER_PATTERN_CELLS.map(({ col, highlighted, row }) => (
            <span
              className="border-b border-r border-[#e4e7ec]"
              key={`${col}:${row}`}
              style={{
                backgroundColor: highlighted ? "#e6e9ee" : "transparent",
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function MaskedCubesArt({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={className}
      data-home-banner-cubes
      style={{
        maskImage:
          "linear-gradient(to left, #000 0%, #000 72%, transparent 100%)",
        WebkitMaskImage:
          "linear-gradient(to left, #000 0%, #000 72%, transparent 100%)",
      }}
    >
      <Image
        alt=""
        aria-hidden
        className="object-cover object-right"
        fill
        priority
        sizes="(min-width: 768px) 42vw, 0px"
        src="/home-banner-cubes.png"
      />
    </div>
  );
}

function AgentCard({
  agent,
  vip = false,
}: {
  agent: AgentCatalogItem;
  vip?: boolean;
}) {
  const { locale, t } = useI18n();
  const Icon = AGENT_ICONS[agent.key] ?? SparklesIcon;

  return (
    <Link
      className="group relative flex aspect-square flex-col justify-between overflow-hidden rounded-2xl border border-[#e4e7ec] bg-[linear-gradient(180deg,#fbfcfd_0%,#e6e9ee_100%)] px-6 pb-5 pt-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#d0d5dd] hover:shadow-[0_18px_36px_rgba(16,24,40,0.10)]"
      href={agentPath(agent.slug)}
    >
      <span
        className="relative flex size-12 shrink-0 items-center justify-center text-[#344054]"
      >
        <span className="absolute inset-0 translate-x-2 translate-y-2 rounded-xl bg-[#cbd3dc] opacity-30 blur-[14px]" />
        <span className="absolute inset-0 translate-x-1 translate-y-1 rounded-xl bg-[#cbd3dc] opacity-35 blur-[5px]" />
        <span className="absolute inset-0 rounded-xl bg-white shadow-[inset_1px_1px_1px_rgba(255,255,255,0.95),inset_-0.5px_-1px_1px_rgba(16,24,40,0.08),0_4px_12px_rgba(16,24,40,0.10)]" />
        <Icon className="relative z-[1] size-5" />
      </span>
      <div className="space-y-[3px]">
        <h3 className="line-clamp-1 text-[16px] font-semibold leading-normal text-[#344054]">
          {localizeAgentName(agent.key, agent.name, locale)}
        </h3>
        <p className="line-clamp-2 text-[12px] leading-4 text-[#667085]">
          {vip
            ? t("home.vipAgent")
            : localizeAgentDescription(agent.key, agent.description, locale)}
        </p>
      </div>
    </Link>
  );
}

export function AppLanding({
  workspace,
  ownerNote,
  canEditOwnerNote = false,
}: {
  workspace: AgentCatalogWorkspace;
  ownerNote?: string | null;
  canEditOwnerNote?: boolean;
}) {
  const { locale, t } = useI18n();
  const brandName = workspace.access.brandName;
  const vipSkills = workspace.vipSkills ?? [];
  const visibleVipSkills = vipSkills.filter((skill) =>
    isCustomerAgentVisible(
      skill.key,
      skill.name,
      skill.slug,
      skill.service,
      skill.runtimeAgentKey,
    ),
  );
  const brandVip = vipSkills.length > 0;
  const featured = workspace.agents
    .filter((agent) =>
      isCustomerAgentVisible(agent.key, agent.name, agent.slug),
    )
    .slice(0, 4);
  const noteText = ownerNote?.trim() ?? "";
  const ctaLabel = t("home.cta");
  const ctaChars = locale === "en" ? Array.from(ctaLabel) : null;

  return (
    <main
      className="ds-page-gutter min-h-svh py-6 sm:py-10"
      style={{ background: "#ffffff", color: "var(--bv-ink)" }}
    >
      <div
        className="mx-auto w-full max-w-6xl space-y-10"
        style={{ animation: "ds-fade-in 600ms var(--bv-ease)" }}
      >
        <section
          className="relative overflow-hidden rounded-2xl border"
          style={{
            borderColor: "#e4e7ec",
            background: "#f3f5f7",
            boxShadow: "var(--bv-shadow-hub)",
          }}
        >
          <BannerGridBackground className="pointer-events-none absolute inset-0 overflow-hidden" />
          <MaskedCubesArt className="pointer-events-none absolute inset-y-0 end-0 z-[1] hidden w-[42%] overflow-hidden md:block" />
          <div className="relative z-[2] grid gap-8 p-8 sm:p-10 md:grid-cols-[1.35fr_1fr] md:items-center">
            <div className="space-y-5">
              <Eyebrow>{t("home.eyebrow")}</Eyebrow>
              <h1
                className="ds-h1 max-w-xl"
                style={{ fontSize: "clamp(26px, 3vw, 34px)" }}
              >
                {t("home.title")}
              </h1>
              <p className="ds-body max-w-lg">
                {t("home.body", { brand: brandName ?? "" })}
              </p>
              <div className="flex flex-wrap gap-3 pt-4">
                <Button
                  asChild
                  className="orbit-cta h-12 rounded-xl bg-[#101828] px-5 text-[14px] font-semibold text-white shadow-[0_16px_38px_rgba(16,24,40,0.22)] transition-[transform,box-shadow,background-color] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.012] hover:bg-[#101828] hover:text-white hover:shadow-[0_18px_46px_rgba(16,24,40,0.27)] active:scale-[0.99] focus-visible:ring-cyan-300/70"
                  size="lg"
                >
                  <Link aria-label={ctaLabel} href={ROUTES.brain}>
                    <span className="relative z-[2] inline-flex items-center gap-2">
                      <BrainCircuitIcon data-icon="inline-start" />
                      {ctaChars ? (
                        <span className="inline-flex overflow-hidden">
                          {ctaChars.map((char, index) => (
                            <span
                              aria-hidden
                              className="orbit-cta-letter"
                              key={`${char}-${index}`}
                              style={{ transitionDelay: `${index * 10}ms` }}
                            >
                              {char === " " ? "\u00A0" : char}
                            </span>
                          ))}
                        </span>
                      ) : (
                        <span>{ctaLabel}</span>
                      )}
                      <ArrowRightIcon
                        className="rtl-flip size-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/button:translate-x-1"
                        data-icon="inline-end"
                      />
                    </span>
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-[#e4e7ec] bg-white px-6 py-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-2">
              <Eyebrow>{t("home.ownerNote")}</Eyebrow>
              {noteText ? (
                <p className="max-w-3xl whitespace-pre-wrap text-sm leading-6 text-[#344054]">{noteText}</p>
              ) : (
                <p className="text-sm text-[#667085]">
                  {canEditOwnerNote ? t("home.addNote") : t("home.noNote")}
                </p>
              )}
            </div>
            <Button asChild size="sm" variant="outline">
              <Link href={ROUTES.brandOwnerNote}>{canEditOwnerNote ? t("home.editNote") : t("home.viewNote")}</Link>
            </Button>
          </div>
        </section>

        <section className="space-y-5">
          <div className="space-y-2">
            <Eyebrow>{brandVip ? t("home.agents") : t("home.poweredByBrain")}</Eyebrow>
            <h2 className="ds-h2">
              {brandVip
                ? t("home.agentsFor", { brand: brandName ?? "" })
                : t("home.agentsKnow", { brand: brandName ?? "" })}
            </h2>
            <p className="ds-body max-w-xl">
              {brandVip ? t("home.vipHint") : t("home.agentsHint")}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {brandVip
              ? visibleVipSkills.map((skill) => (
                  <Link
                    className="group relative flex aspect-square flex-col justify-between overflow-hidden rounded-2xl border border-[#e4e7ec] bg-[linear-gradient(180deg,#fbfcfd_0%,#e6e9ee_100%)] px-6 pb-5 pt-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#d0d5dd] hover:shadow-[0_18px_36px_rgba(16,24,40,0.10)]"
                    href={skill.studio ? studioPath(skill.slug) : agentPath(skill.slug)}
                    key={skill.key}
                  >
                    <span className="relative flex size-12 shrink-0 items-center justify-center text-[#344054]">
                      <span className="absolute inset-0 rounded-xl bg-white shadow-[inset_1px_1px_1px_rgba(255,255,255,0.95),inset_-0.5px_-1px_1px_rgba(16,24,40,0.08),0_4px_12px_rgba(16,24,40,0.10)]" />
                      <SparklesIcon className="relative z-[1] size-5" />
                    </span>
                    <div className="space-y-[3px]">
                      <h3 className="line-clamp-1 text-[16px] font-semibold leading-normal text-[#344054]">
                        {skill.name}
                      </h3>
                      <p className="line-clamp-2 text-[12px] leading-4 text-[#667085]">
                        {t("home.agent")}
                      </p>
                    </div>
                  </Link>
                ))
              : featured.map((agent) => (
                  <AgentCard agent={agent} key={agent.key} />
                ))}
          </div>
        </section>
      </div>
    </main>
  );
}
