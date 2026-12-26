import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  CITY_MODEL_DISTRICTS,
  cityModelDistrictPath,
  type CityModelDistrict,
} from "@/features/app/city-model";
import { ROADMAP_PHASE_LABELS } from "@/features/app/roadmap-phase-labels";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";

type CityCanvasCard = {
  districtKey: string;
};

type CityCanvasColumn = {
  title: string;
  description: string;
  color: CardColor;
  cards: readonly CityCanvasCard[];
};

type CardColor = "blue" | "green" | "violet";

type CardTheme = {
  ready: string;
  soft: string;
  softBorder: string;
  readyIcon: string;
  inPreparationIcon: string;
};

const CARD_THEMES: Record<CardColor, CardTheme> = {
  blue: {
    ready: "#3b82f6",
    soft: "#eff6ff",
    softBorder: "#dbeafe",
    readyIcon:
      "https://www.figma.com/api/mcp/asset/0473b20f-2af8-49e2-81d4-eea3e253ce82",
    inPreparationIcon:
      "https://www.figma.com/api/mcp/asset/85c52ac3-4d2b-432c-af64-072e86a56a3e",
  },
  green: {
    ready: "#14b8a6",
    soft: "#f0fdfa",
    softBorder: "#ccfbf1",
    readyIcon:
      "https://www.figma.com/api/mcp/asset/00893096-6628-42fa-94b4-febf9e84cdca",
    inPreparationIcon:
      "https://www.figma.com/api/mcp/asset/e753590f-a6e7-40a1-8a0b-519152857bad",
  },
  violet: {
    ready: "#8b5cf6",
    soft: "#f5f3ff",
    softBorder: "#ede9fe",
    readyIcon:
      "https://www.figma.com/api/mcp/asset/5f58dba7-db25-4d9a-901d-665b8cd82585",
    inPreparationIcon:
      "https://www.figma.com/api/mcp/asset/9009a739-c88c-4c3d-8c27-339608b8f9d0",
  },
};

const CARD_ICON = {
  readyStatus:
    "https://www.figma.com/api/mcp/asset/324fe456-e074-47c5-87ca-99d3d8b91ae1",
  inPreparationStatus:
    "https://www.figma.com/api/mcp/asset/4bce642a-9fd4-479f-b0b0-ad6972a973dd",
  readyArrow:
    "https://www.figma.com/api/mcp/asset/97ee5907-be3e-411b-991c-25ee3874617b",
  inPreparationArrow:
    "https://www.figma.com/api/mcp/asset/153128ae-079a-4656-a723-48753906454f",
} as const;

const DISTRICT_BY_KEY = new Map(
  CITY_MODEL_DISTRICTS.map((district) => [district.key, district]),
);

const CITY_CANVAS_COLUMNS: readonly CityCanvasColumn[] = [
  {
    title: "Strategic Engine",
    description: "The purpose, rules, proof of success, resistance, and allies.",
    color: "blue",
    cards: [
      { districtKey: "PURPOSE" },
      { districtKey: "FRAMEWORK" },
      { districtKey: "SUCCESS_DEFINITION" },
      { districtKey: "ENEMIES_BARRIERS" },
      { districtKey: "CITY_HEROES" },
    ],
  },
  {
    title: "Citizen Journey",
    description: "How citizens behave, communicate, arrive, and leave.",
    color: "green",
    cards: [
      { districtKey: "CITIZEN_PERSONA" },
      { districtKey: "PERSONAL_HABITS" },
      { districtKey: "COMMUNICATIONS" },
      { districtKey: "ATTRACTION_TO_THE_CITY" },
      { districtKey: "EXIT_FROM_THE_CITY" },
    ],
  },
  {
    title: "Identity System",
    description: "How the city is named, encountered, resourced, and sustained.",
    color: "violet",
    cards: [
      { districtKey: "CITY_SLOGAN" },
      { districtKey: "SHARED_EXPERIENCE" },
      { districtKey: "RELEVANT_TOUCHPOINTS" },
      { districtKey: "STRATEGIC_RESOURCES" },
      { districtKey: "REVENUE_MODEL" },
    ],
  },
] as const;

function DistrictStatusPill({ isReady }: { isReady: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-[14px] font-medium leading-[20px]",
        isReady ? "text-white" : "text-[#64748b]",
      )}
    >
      {isReady ? (
        <img
          alt=""
          className="size-5 object-contain"
          src={CARD_ICON.readyStatus}
        />
      ) : (
        <span className="relative size-4">
          <span className="absolute inset-[-6.25%]">
            <img
              alt=""
              className="block max-w-none size-full"
              src={CARD_ICON.inPreparationStatus}
            />
          </span>
        </span>
      )}
      {isReady ? "Ready" : "In preparation"}
    </span>
  );
}

function DistrictCard({
  district,
  isReady,
  theme,
}: {
  district: CityModelDistrict;
  isReady: boolean;
  theme: CardTheme;
}) {
  const cardStyle = {
    "--district-ready": theme.ready,
    "--district-soft": theme.soft,
    "--district-soft-border": theme.softBorder,
  } as React.CSSProperties;

  return (
    <Link
      aria-label={`Open ${district.name}`}
      className="group/card block w-[277.333px] rounded-[12px] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      href={cityModelDistrictPath(district.slug)}
      style={cardStyle}
    >
      <article
        className={cn(
          "flex h-[252px] w-[277.333px] flex-col gap-[24px] rounded-[12px] border p-[16px] shadow-[0_1px_1px_rgba(16,24,40,0.05)]",
          isReady
            ? "border-[var(--district-ready)] bg-[var(--district-ready)] text-white"
            : "border-[var(--district-soft-border)] bg-[var(--district-soft)] text-slate-500",
        )}
      >
        <div className="flex h-[56px] shrink-0 items-center gap-[10px]">
          <span
            className={cn(
              "flex size-[40px] shrink-0 items-center justify-center rounded-[8px] bg-white",
              isReady
                ? "shadow-[0_4px_3px_rgba(0,0,0,0.1),0_2px_2px_rgba(0,0,0,0.1)]"
                : "",
            )}
          >
            <img
              alt=""
              className="size-5 object-contain"
              src={isReady ? theme.readyIcon : theme.inPreparationIcon}
            />
          </span>
          <h3
            className={cn(
              "line-clamp-2 w-[130px] shrink-0 break-words text-[18px] font-semibold leading-6",
              isReady ? "text-white" : "text-[#64748b]",
            )}
          >
            {district.name}
          </h3>
        </div>

        <div className="flex h-[60px] w-full shrink-0 flex-col items-start">
          <p
            className={cn(
              "line-clamp-3 w-full break-words text-[14px] font-medium leading-[20px]",
              isReady ? "text-white" : "text-[#64748b]",
            )}
          >
            {district.description}
          </p>
        </div>

        <div
          className={cn(
            "mt-auto flex h-[56px] shrink-0 items-center justify-between gap-[16px] rounded-[8px] border p-[16px] backdrop-blur-[12px]",
            isReady
              ? "border-white/60 bg-white/30"
              : "border-white bg-white/60",
          )}
        >
          <DistrictStatusPill isReady={isReady} />
          <span
            className={cn(
              "inline-flex shrink-0 items-center text-[14px] font-medium leading-[20px]",
              isReady ? "gap-[2px]" : "",
              isReady ? "text-white" : "text-[#64748b]",
            )}
          >
            Open
            <img
              alt=""
              className="size-5 object-contain"
              src={isReady ? CARD_ICON.readyArrow : CARD_ICON.inPreparationArrow}
            />
          </span>
        </div>
      </article>
    </Link>
  );
}

export function CityModelGrid({
  availableKeys = [],
}: {
  availableKeys?: string[];
}) {
  const available = new Set(availableKeys);
  const allDistrictsReady =
    CITY_MODEL_DISTRICTS.length > 0 &&
    CITY_MODEL_DISTRICTS.every((district) => available.has(district.key));

  return (
    <main
      className="ds-page-gutter min-h-svh py-6 sm:py-10"
      style={{ background: "#ffffff", color: "var(--bv-ink)" }}
    >
      <section
        className="mx-auto flex w-full max-w-[960px] flex-col gap-8"
        style={{ animation: "ds-fade-in 600ms var(--bv-ease)" }}
      >
        <header className="max-w-2xl space-y-3">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.16em] text-[var(--bv-ink-3)]">
              <span
                className="inline-block h-px w-[18px]"
                style={{ background: "var(--bv-line-2)" }}
              />
              {ROADMAP_PHASE_LABELS.cityModel}
            </span>
            <div className="space-y-2">
              <h1 className="ds-h1">Brand Strategy Canvas</h1>
              <p className="ds-body max-w-2xl">
                Review the 15 strategic districts that define how the brand
                behaves as a living system. Open each ready district to inspect
                the deliverable and leave comments where needed.
              </p>
            </div>
          </div>
        </header>

        <div
          className="grid gap-8 md:grid-cols-[277.333px_277.333px_277.333px]"
          id="city-model-districts"
        >
          {CITY_CANVAS_COLUMNS.map((column) => (
            <section
              className="flex min-w-0 flex-col gap-6"
              key={column.title}
            >
              <div className="px-1">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold leading-tight">
                    {column.title}
                  </h2>
                  <p className="mt-1 text-[12px] leading-5 text-muted-foreground">
                    {column.description}
                  </p>
                </div>
              </div>

              <div className="grid gap-6">
                {column.cards.map((card) => {
                  const district = DISTRICT_BY_KEY.get(card.districtKey);
                  if (!district) return null;

                  return (
                    <DistrictCard
                      district={district}
                      isReady={available.has(district.key)}
                      key={district.key}
                      theme={CARD_THEMES[column.color]}
                    />
                  );
                })}
              </div>
            </section>
          ))}
        </div>

        {allDistrictsReady ? (
          <div
            className="flex justify-center border-t pt-6"
            style={{ borderColor: "var(--bv-line-2)" }}
          >
            <Button asChild size="lg">
              <Link href={`${ROUTES.brainRoadmap}?open=aesthetics`}>
                Continue to Aesthetics
                <ArrowRightIcon className="size-4" />
              </Link>
            </Button>
          </div>
        ) : null}
      </section>
    </main>
  );
}
