"use client";

import Image from "next/image";
import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  DownloadIcon,
  EyeIcon,
  FileCheck2Icon,
  FileOutputIcon,
  GripVerticalIcon,
  ImageIcon,
  LockIcon,
  MonitorUpIcon,
  PanelRightOpenIcon,
  PlusIcon,
  PresentationIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  Share2Icon,
  Trash2Icon,
  UnlockIcon,
  UploadIcon,
} from "lucide-react";
import {
  type CSSProperties,
  type ChangeEvent,
  type ReactNode,
  useMemo,
  useState,
} from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import {
  presentationDeckDepths,
  presentationPurposes,
  presentationTextDirections,
  presentationVisualIntents,
  type CanonicalPresentation,
  type CanonicalPresentationSlide,
  type PresentationAssetPlacement,
  type PresentationSetup,
} from "@/features/campaign-studio/proposal-builder/presentation-contract";
import type { PresentationTemplate } from "@/features/campaign-studio/proposal-builder/presentation-template-contract";
import {
  previewAssetLibraries,
  proposalBuilderStages,
  type LocalLogoPreviews,
  type ProposalBuilderStage,
  type PresentationPreviewAsset,
  type PresentationPreviewChecklistItem,
  type PresentationPreviewReviewIssue,
  type PreviewAssetLibrary,
  type PreviewReviewStatus,
} from "@/features/campaign-studio/proposal-builder/presentation-preview-types";
import { validateCanonicalPresentation } from "@/features/campaign-studio/proposal-builder/presentation-validation";
import { cn } from "@/lib/utils";

type PresentationBuilderWorkspaceProps = {
  brandName?: string;
  developmentPreview?: boolean;
  presentation: CanonicalPresentation;
  templates: PresentationTemplate[];
  selectedTemplate: PresentationTemplate;
  assets: PresentationPreviewAsset[];
  selectedAssetIds: string[];
  reviewIssues: PresentationPreviewReviewIssue[];
  checklist: PresentationPreviewChecklistItem[];
  localLogoPreviews: LocalLogoPreviews;
  onPresentationChange: (presentation: CanonicalPresentation) => void;
  onPublish?: () => void;
  onSave?: () => void;
  persistenceMessage?: string | null;
  persistencePending?: boolean;
  onTemplateSelect: (templateKey: string) => void;
  onAssetToggle: (assetId: string) => void;
  onChecklistToggle: (itemId: string) => void;
  onLogoSelect: (kind: keyof LocalLogoPreviews, file: File | null) => void;
  onResetSlide: (slideId: string) => void;
  onReset: () => void;
};

type SlideInspectorProps = {
  idPrefix: string;
  slide: CanonicalPresentationSlide;
  template: PresentationTemplate;
  selectedAssets: PresentationPreviewAsset[];
  onChange: (slide: CanonicalPresentationSlide) => void;
};

const assetLibraryLabels: Record<PreviewAssetLibrary, string> = {
  FINALIZED_CAMPAIGN_ASSETS: "Finalized Campaign Assets",
  BRAND_ASSETS: "Brand Assets",
  PRESENTATION_UPLOADS: "Proposal Uploads",
};

const reviewStatusLabels: Record<PreviewReviewStatus, string> = {
  NO_ISSUES: "No issues",
  OPPORTUNITY: "Opportunities to develop",
  LIMITED_EVIDENCE: "Evidence is limited",
};

const visualIntentLabels: Record<CanonicalPresentationSlide["visualIntent"], string> = {
  NO_VISUAL: "No visual",
  USE_EXISTING_ASSET: "Use existing asset",
  USE_KEY_VISUAL: "Use Key Visual",
  GENERATE_VISUAL: "Generate visual",
  USE_BRAND_ASSET: "Use brand asset",
};

const setupSelectClass =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

const assetSwatches: Record<string, { background: string; accent: string; ink: string }> = {
  coral: { background: "#f3e8e4", accent: "#e6533c", ink: "#2b1d19" },
  teal: { background: "#e2f1ef", accent: "#187f78", ink: "#153331" },
  indigo: { background: "#e8eaf6", accent: "#4b5db0", ink: "#20274b" },
  ink: { background: "#eff1f2", accent: "#1d2933", ink: "#101820" },
  lime: { background: "#e9f1dd", accent: "#6d8f3a", ink: "#28331c" },
  graphite: { background: "#ececed", accent: "#62626a", ink: "#24242a" },
  gold: { background: "#f4efd9", accent: "#b38b18", ink: "#3d3213" },
  paper: { background: "#f1eee8", accent: "#9d8974", ink: "#3d352d" },
};

function toDirection(direction: PresentationSetup["textDirection"]) {
  if (direction === "RTL") return "rtl" as const;
  if (direction === "LTR") return "ltr" as const;
  return "auto" as const;
}

function templateRatioLabel(template: PresentationTemplate) {
  return template.aspectRatio === "WIDE_16_9" ? "16:9" : "4:3";
}

function normalizeSlides(slides: CanonicalPresentationSlide[]) {
  return slides.map((slide, index) => ({ ...slide, order: index + 1 }));
}

function nextUniqueId(prefix: string, usedIds: Set<string>) {
  let index = usedIds.size + 1;
  let id = `${prefix}-${index}`;
  while (usedIds.has(id)) {
    index += 1;
    id = `${prefix}-${index}`;
  }
  return id;
}

function slideAsset(
  slide: CanonicalPresentationSlide,
  assets: PresentationPreviewAsset[],
) {
  const placement = slide.assetPlacements[0];
  if (!placement) return null;
  return (
    assets.find(
      (asset) => asset.assetBindingId === placement.assetBindingId,
    ) ?? null
  );
}

function AssetArtwork({
  asset,
  compact = false,
}: {
  asset: PresentationPreviewAsset | null;
  compact?: boolean;
}) {
  const swatch = assetSwatches[asset?.swatch ?? "paper"] ?? assetSwatches.paper;
  if (asset?.previewUrl) {
    return (
      <div
        className={cn(
          "relative h-full min-h-20 w-full overflow-hidden rounded-md border bg-muted/20",
          compact && "min-h-10 rounded-sm",
        )}
      >
        <Image
          alt={asset.altText}
          className="object-contain"
          fill
          sizes={compact ? "144px" : "(min-width: 1280px) 28vw, 50vw"}
          src={asset.previewUrl}
          unoptimized
        />
      </div>
    );
  }
  return (
    <div
      aria-label={asset?.altText ?? "Empty visual placeholder"}
      className={cn(
        "relative h-full min-h-20 w-full overflow-hidden rounded-md border",
        compact && "min-h-10 rounded-sm",
      )}
      role="img"
      style={{ backgroundColor: swatch.background, borderColor: swatch.accent }}
    >
      <span
        className="absolute bottom-[12%] left-[10%] h-[52%] w-[18%] rounded-sm"
        style={{ backgroundColor: swatch.accent }}
      />
      <span
        className="absolute bottom-[12%] left-[34%] h-[72%] w-[22%] rounded-sm border"
        style={{ borderColor: swatch.ink }}
      />
      <span
        className="absolute right-[10%] top-[16%] h-[24%] w-[28%] rounded-sm"
        style={{ backgroundColor: swatch.ink }}
      />
      {!compact ? (
        <span
          className="absolute bottom-[10%] right-[8%] max-w-[42%] text-right text-[9px] font-medium leading-3"
          dir="auto"
          style={{ color: swatch.ink }}
        >
          {asset?.title ?? "Visual placeholder"}
        </span>
      ) : null}
    </div>
  );
}

function PresentationSlideCanvas({
  presentation,
  slide,
  template,
  assets,
  compact = false,
}: {
  presentation: CanonicalPresentation;
  slide: CanonicalPresentationSlide;
  template: PresentationTemplate;
  assets: PresentationPreviewAsset[];
  compact?: boolean;
}) {
  const asset = slideAsset(slide, assets);
  const accent = template.theme.accentColors[0] ?? "#0891b2";
  const secondaryAccent = template.theme.accentColors[1] ?? "#ef8354";
  const ratio = template.aspectRatio === "WIDE_16_9" ? "16 / 9" : "4 / 3";
  const isCover = slide.layout.layoutKey === "cover";
  const isVisual = slide.layout.layoutKey === "visual";
  const isSplit = slide.layout.layoutKey === "split";
  const isClosing = slide.layout.layoutKey === "closing";
  const style = {
    aspectRatio: ratio,
    backgroundColor: template.theme.backgroundColor,
    color: template.theme.primaryTextColor,
    fontFamily: template.theme.bodyFontFamily,
    "--preview-accent": accent,
    "--preview-secondary-accent": secondaryAccent,
  } as CSSProperties;

  return (
    <article
      className={cn(
        "relative isolate w-full overflow-hidden border bg-white shadow-sm",
        compact ? "rounded-sm" : "rounded-md shadow-[0_20px_55px_-30px_rgba(15,23,42,0.45)]",
        template.templateKey === "creative-showcase" && "border-[#2f7d5d]",
      )}
      data-aspect-ratio={templateRatioLabel(template)}
      data-selected-template={template.templateKey}
      data-slide-title={slide.title}
      dir={toDirection(presentation.setup.textDirection)}
      style={style}
    >
      <div
        className={cn(
          "absolute inset-y-0 left-0 w-[1.2%]",
          template.templateKey === "executive-minimal" && "inset-x-0 top-0 h-[2.5%] w-full",
          template.templateKey === "creative-showcase" && "bottom-0 left-0 top-auto h-[4%] w-[34%]",
        )}
        style={{ backgroundColor: accent }}
      />
      {template.templateKey === "creative-showcase" ? (
        <div
          className="absolute right-[4%] top-[5%] size-[6%] rounded-sm"
          style={{ backgroundColor: secondaryAccent }}
        />
      ) : null}

      <div
        className={cn(
          "absolute inset-[7%] flex min-h-0",
          compact ? "gap-[3%]" : "gap-[5%]",
          isClosing && "items-center justify-center text-center",
          isVisual && "flex-col",
          (isCover || isSplit) && "items-stretch",
          !isCover && !isSplit && !isVisual && !isClosing && "flex-col justify-center",
        )}
      >
        <div
          className={cn(
            "min-w-0",
            (isCover || isSplit) && "flex w-[55%] flex-col justify-center",
            isVisual && "flex h-[22%] items-start justify-between gap-4",
            isClosing && "max-w-[75%]",
          )}
        >
          <p
            className={cn(
              "mb-[3%] font-semibold uppercase",
              compact ? "text-[3px]" : "text-[9px]",
            )}
            style={{ color: accent }}
          >
            {slide.narrativeRole}
          </p>
          <h2
            className={cn(
              "line-clamp-3 font-semibold",
              compact
                ? "text-[6px] leading-[1.12]"
                : template.templateKey === "creative-showcase"
                  ? "text-2xl leading-[1.05] sm:text-4xl"
                  : "text-xl leading-[1.08] sm:text-3xl",
            )}
            data-testid={compact ? undefined : "slide-canvas-title"}
            dir="auto"
            style={{ fontFamily: template.theme.headingFontFamily }}
          >
            {slide.title}
          </h2>
          {slide.subtitle ? (
            <p
              className={cn(
                "mt-[4%] line-clamp-2",
                compact ? "text-[3px]" : "text-xs sm:text-sm",
              )}
              dir="auto"
              style={{ color: template.theme.secondaryTextColor }}
            >
              {slide.subtitle}
            </p>
          ) : null}
          {slide.body ? (
            <p
              className={cn(
                "mt-[4%] line-clamp-4 max-w-[95%] leading-relaxed",
                compact ? "text-[3px]" : "text-xs sm:text-sm",
              )}
              dir="auto"
              style={{ color: template.theme.secondaryTextColor }}
            >
              {slide.body}
            </p>
          ) : null}
          {slide.bullets?.length ? (
            <ul
              className={cn(
                "mt-[4%] space-y-[2%]",
                compact ? "text-[3px]" : "text-xs sm:text-sm",
              )}
            >
              {slide.bullets.slice(0, compact ? 2 : 5).map((bullet) => (
                <li className="flex gap-2" dir="auto" key={bullet}>
                  <span aria-hidden="true" style={{ color: accent }}>
                    •
                  </span>
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {isCover || isSplit ? (
          <div className="h-full min-h-0 w-[45%] py-[2%]">
            <AssetArtwork asset={asset} compact={compact} />
          </div>
        ) : null}

        {isVisual ? (
          <div className="min-h-0 flex-1">
            <AssetArtwork asset={asset} compact={compact} />
          </div>
        ) : null}
      </div>

      {template.footer.mode !== "NONE" && (!isCover || template.footer.showOnFirstSlide) ? (
        <span
          className={cn(
            "absolute bottom-[2.5%] left-[7%] max-w-[60%] truncate",
            compact ? "text-[2px]" : "text-[8px]",
          )}
          style={{ color: template.theme.secondaryTextColor }}
        >
          {template.footer.mode === "PRESENTATION_TITLE"
            ? presentation.setup.title
            : "Bextudio Campaign Proposal"}
        </span>
      ) : null}
      {template.pageNumbers.enabled && (!isCover || template.pageNumbers.showOnFirstSlide) ? (
        <span
          className={cn(
            "absolute bottom-[2.5%] right-[7%]",
            compact ? "text-[2px]" : "text-[8px]",
          )}
          style={{ color: template.theme.secondaryTextColor }}
        >
          {template.pageNumbers.format === "NUMBER_OF_TOTAL"
            ? `${slide.order} / ${presentation.slides.length}`
            : slide.order}
        </span>
      ) : null}
    </article>
  );
}

function SectionHeading({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <p className="font-mono text-[10px] uppercase text-muted-foreground">{eyebrow}</p>
        <h1 className="mt-1 text-xl font-semibold">{title}</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{description}</p>
      </div>
      {actions ? (
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:shrink-0">
          {actions}
        </div>
      ) : null}
    </header>
  );
}

function Field({
  label,
  htmlFor,
  children,
  hint,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function LogoPreviewField({
  id,
  label,
  preview,
  onSelect,
}: {
  id: string;
  label: string;
  preview: LocalLogoPreviews["brand"];
  onSelect: (file: File | null) => void;
}) {
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onSelect(event.target.files?.[0] ?? null);
  };
  return (
    <div className="space-y-2 rounded-md border bg-muted/20 p-3">
      <div className="flex min-h-12 items-center gap-3">
        <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-background">
          {preview ? (
            <Image
              alt={`${label} local preview`}
              className="h-full w-full object-contain p-1"
              height={48}
              src={preview.objectUrl}
              unoptimized
              width={48}
            />
          ) : (
            <ImageIcon aria-hidden="true" className="size-5 text-muted-foreground" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{label}</p>
          <p className="truncate text-xs text-muted-foreground">
            {preview?.name ?? "No local preview selected"}
          </p>
        </div>
      </div>
      <Input
        accept="image/png,image/jpeg,image/webp"
        aria-label={`Choose ${label}`}
        className="h-9 text-xs"
        id={id}
        onChange={handleChange}
        type="file"
      />
      <p className="text-xs font-medium text-amber-700">Preview only — not saved</p>
    </div>
  );
}

function SetupStage({
  presentation,
  templates,
  selectedTemplate,
  assets,
  localLogoPreviews,
  onPresentationChange,
  onTemplateSelect,
  onLogoSelect,
}: Pick<
  PresentationBuilderWorkspaceProps,
  | "presentation"
  | "templates"
  | "selectedTemplate"
  | "assets"
  | "localLogoPreviews"
  | "onPresentationChange"
  | "onTemplateSelect"
  | "onLogoSelect"
>) {
  const updateSetup = <Key extends keyof PresentationSetup>(
    key: Key,
    value: PresentationSetup[Key],
  ) => {
    onPresentationChange({
      ...presentation,
      setup: { ...presentation.setup, [key]: value },
    });
  };

  return (
    <div className="space-y-5">
      <SectionHeading
        description="Set the client context, language system and Proposal template."
        eyebrow="Stage 01"
        title="Proposal setup"
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(420px,0.9fr)]">
        <section aria-label="Proposal details" className="min-w-0 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field htmlFor="setup-title" label="Title">
              <Input
                dir="auto"
                id="setup-title"
                onChange={(event) => updateSetup("title", event.target.value)}
                value={presentation.setup.title}
              />
            </Field>
            <Field htmlFor="setup-subtitle" label="Subtitle (optional)">
              <Input
                dir="auto"
                id="setup-subtitle"
                onChange={(event) => updateSetup("subtitle", event.target.value)}
                value={presentation.setup.subtitle ?? ""}
              />
            </Field>
            <Field htmlFor="setup-purpose" label="Proposal purpose">
              <select
                className={setupSelectClass}
                id="setup-purpose"
                onChange={(event) =>
                  updateSetup(
                    "purpose",
                    event.target.value as PresentationSetup["purpose"],
                  )
                }
                value={presentation.setup.purpose}
              >
                {presentationPurposes.map((purpose) => (
                  <option key={purpose} value={purpose}>
                    {purpose
                      .toLowerCase()
                      .split("_")
                      .map((part) => part[0].toUpperCase() + part.slice(1))
                      .join(" ")}
                  </option>
                ))}
              </select>
            </Field>
            <Field htmlFor="setup-audience" label="Audience">
              <Input
                dir="auto"
                id="setup-audience"
                onChange={(event) => updateSetup("audience", event.target.value)}
                value={presentation.setup.audience}
              />
            </Field>
            <Field htmlFor="setup-language" label="Language">
              <Input
                id="setup-language"
                onChange={(event) => updateSetup("language", event.target.value)}
                value={presentation.setup.language}
              />
            </Field>
            <Field htmlFor="setup-direction" label="Text direction">
              <select
                className={setupSelectClass}
                id="setup-direction"
                onChange={(event) =>
                  updateSetup(
                    "textDirection",
                    event.target.value as PresentationSetup["textDirection"],
                  )
                }
                value={presentation.setup.textDirection}
              >
                {presentationTextDirections.map((direction) => (
                  <option key={direction} value={direction}>
                    {direction}
                  </option>
                ))}
              </select>
            </Field>
            <Field htmlFor="setup-depth" label="Deck depth">
              <select
                className={setupSelectClass}
                id="setup-depth"
                onChange={(event) =>
                  updateSetup(
                    "deckDepth",
                    event.target.value as PresentationSetup["deckDepth"],
                  )
                }
                value={presentation.setup.deckDepth}
              >
                {presentationDeckDepths.map((depth) => (
                  <option key={depth} value={depth}>
                    {depth[0] + depth.slice(1).toLowerCase()}
                  </option>
                ))}
              </select>
            </Field>
            <Field htmlFor="setup-tone" label="Tone">
              <Input
                dir="auto"
                id="setup-tone"
                onChange={(event) => updateSetup("tone", event.target.value)}
                value={presentation.setup.tone}
              />
            </Field>
          </div>

          <Field htmlFor="setup-notes" label="User notes (optional)">
            <Textarea
              className="min-h-24"
              dir="auto"
              id="setup-notes"
              onChange={(event) => updateSetup("userNotes", event.target.value)}
              value={presentation.setup.userNotes ?? ""}
            />
          </Field>

          <div>
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold">Proposal logos</h2>
                <p className="text-xs text-muted-foreground">Local image previews remain outside the canonical model.</p>
              </div>
              <UploadIcon aria-hidden="true" className="size-4 text-muted-foreground" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <LogoPreviewField
                id="brand-logo-preview"
                label="Brand logo"
                onSelect={(file) => onLogoSelect("brand", file)}
                preview={localLogoPreviews.brand}
              />
              <LogoPreviewField
                id="agency-logo-preview"
                label="Agency / Partner logo"
                onSelect={(file) => onLogoSelect("agency", file)}
                preview={localLogoPreviews.agency}
              />
            </div>
          </div>
        </section>

        <section aria-label="Template selection" className="min-w-0 space-y-4 xl:border-l xl:pl-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold">Template</h2>
              <p className="text-xs text-muted-foreground">The preview updates immediately.</p>
            </div>
            <Badge variant="outline">{templateRatioLabel(selectedTemplate)}</Badge>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-1">
            {templates.map((template) => {
              const selected = template.templateId === selectedTemplate.templateId;
              const coverLayout = template.layouts.find((candidate) => candidate.layoutKey === "cover");
              const coverSlide = {
                ...presentation.slides[0],
                slideKind: coverLayout?.slideKind ?? presentation.slides[0].slideKind,
                layout: {
                  layoutId: coverLayout?.layoutId ?? presentation.slides[0].layout.layoutId,
                  layoutKey: coverLayout?.layoutKey ?? presentation.slides[0].layout.layoutKey,
                },
                assetPlacements: [],
              };
              return (
                <button
                  aria-pressed={selected}
                  className={cn(
                    "grid min-w-0 gap-3 rounded-md border bg-background p-3 text-left transition-colors xl:grid-cols-[132px_minmax(0,1fr)]",
                    selected
                      ? "border-primary bg-cyan-50/60 ring-2 ring-primary/15"
                      : "hover:border-foreground/25 hover:bg-muted/20",
                  )}
                  data-template-option={template.templateKey}
                  key={template.templateId}
                  onClick={() => onTemplateSelect(template.templateKey)}
                  type="button"
                >
                  <div className="self-center">
                    <PresentationSlideCanvas
                      assets={assets}
                      compact
                      presentation={presentation}
                      slide={coverSlide}
                      template={template}
                    />
                  </div>
                  <span className="min-w-0 self-center">
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      {template.name}
                      {selected ? <CheckIcon aria-hidden="true" className="size-4 text-primary" /> : null}
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                      {template.description}
                    </span>
                    <span className="mt-2 block font-mono text-[10px] uppercase text-muted-foreground">
                      {templateRatioLabel(template)}
                      {template.version > 1 ? ` · Revision ${template.version}` : ""}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <div className="rounded-md border bg-[#eef3f3] p-4">
            <PresentationSlideCanvas
              assets={assets}
              presentation={presentation}
              slide={presentation.slides[0]}
              template={selectedTemplate}
            />
          </div>
        </section>
      </div>
    </div>
  );
}

function AssetCard({
  asset,
  selected,
  onToggle,
}: {
  asset: PresentationPreviewAsset;
  selected: boolean;
  onToggle: () => void;
}) {
  return (
    <article
      className={cn(
        "grid min-w-0 grid-rows-[150px_auto] overflow-hidden rounded-md border bg-background",
        selected && "border-primary ring-2 ring-primary/15",
      )}
      data-asset-library={asset.library}
    >
      <div className="p-2">
        <AssetArtwork asset={asset} />
      </div>
      <div className="border-t p-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold" dir="auto">{asset.title}</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">{asset.assetType} · {asset.aspectRatio}</p>
          </div>
          <Checkbox
            aria-label={`${selected ? "Deselect" : "Select"} ${asset.title}`}
            checked={selected}
            onCheckedChange={onToggle}
          />
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-[11px]">
          <div>
            <dt className="text-muted-foreground">Touchpoint</dt>
            <dd className="mt-0.5 truncate font-medium">{asset.touchpoint}</dd>
          </div>
          {asset.version > 1 ? (
            <div>
              <dt className="text-muted-foreground">Revision</dt>
              <dd className="mt-0.5 font-medium">{asset.version}</dd>
            </div>
          ) : null}
          <div>
            <dt className="text-muted-foreground">Origin</dt>
            <dd className="mt-0.5 truncate font-medium">{asset.origin}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Campaign Brain</dt>
            <dd className="mt-0.5 truncate font-medium">{asset.evaluationState}</dd>
          </div>
        </dl>
        <div className="mt-3 border-t pt-2 text-[11px] font-medium text-muted-foreground">
          {asset.finalizedState}
        </div>
      </div>
    </article>
  );
}

function AssetsStage({
  assets,
  selectedAssetIds,
  onAssetToggle,
}: Pick<
  PresentationBuilderWorkspaceProps,
  "assets" | "selectedAssetIds" | "onAssetToggle"
>) {
  const [library, setLibrary] = useState<PreviewAssetLibrary>(
    "FINALIZED_CAMPAIGN_ASSETS",
  );
  const selectedAssets = assets.filter((asset) => selectedAssetIds.includes(asset.id));
  const visibleAssets = assets.filter((asset) => asset.library === library);

  return (
    <div className="space-y-5">
      <SectionHeading
        description="Choose finalized campaign work, approved brand materials and Proposal-only uploads."
        eyebrow="Stage 02"
        title="Asset libraries"
        actions={<Badge variant="outline">{selectedAssets.length} selected</Badge>}
      />
      <div className="flex gap-1 overflow-x-auto border-b" role="tablist" aria-label="Asset libraries">
        {previewAssetLibraries.map((item) => (
          <button
            aria-selected={library === item}
            className={cn(
              "relative min-h-10 shrink-0 px-3 text-sm text-muted-foreground",
              library === item && "font-medium text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-primary",
            )}
            key={item}
            onClick={() => setLibrary(item)}
            role="tab"
            type="button"
          >
            {assetLibraryLabels[item]}
            <span className="ml-2 font-mono text-[10px]">
              {assets.filter((asset) => asset.library === item).length}
            </span>
          </button>
        ))}
      </div>
      <div className="grid min-h-0 gap-6 xl:grid-cols-[minmax(0,1fr)_260px]">
        <section aria-label={assetLibraryLabels[library]} className="grid content-start gap-4 sm:grid-cols-2 2xl:grid-cols-3">
          {visibleAssets.length ? (
            visibleAssets.map((asset) => (
              <AssetCard
                asset={asset}
                key={asset.id}
                onToggle={() => onAssetToggle(asset.id)}
                selected={selectedAssetIds.includes(asset.id)}
              />
            ))
          ) : (
            <div className="col-span-full grid min-h-48 place-items-center border border-dashed bg-background px-6 text-center">
              <div>
                <ImageIcon className="mx-auto size-5 text-muted-foreground" />
                <p className="mt-2 text-sm font-medium">No Assets in this library</p>
                <p className="mt-1 max-w-sm text-xs leading-5 text-muted-foreground">
                  Finalize an Asset in Creative Development, then send it to Proposal.
                </p>
              </div>
            </div>
          )}
        </section>
        <aside className="h-fit border-t pt-4 xl:border-l xl:border-t-0 xl:pl-5 xl:pt-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Selected assets</h2>
            <Badge variant="secondary">{selectedAssets.length}</Badge>
          </div>
          <div className="mt-3 space-y-2">
            {selectedAssets.map((asset) => (
              <button
                className="flex w-full items-center gap-2 rounded-md border bg-background p-2 text-left hover:bg-muted/30"
                key={asset.id}
                onClick={() => onAssetToggle(asset.id)}
                type="button"
              >
                <span className="size-9 shrink-0">
                  <AssetArtwork asset={asset} compact />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium">{asset.title}</span>
                  <span className="block truncate text-[10px] text-muted-foreground">
                    {assetLibraryLabels[asset.library]}
                  </span>
                </span>
                <CheckIcon aria-hidden="true" className="size-3.5 text-primary" />
              </button>
            ))}
          </div>
          <p className="mt-4 rounded-md bg-amber-50 p-3 text-xs leading-5 text-amber-900">
            Proposal Uploads are Proposal materials, not approved Campaign Assets.
          </p>
        </aside>
      </div>
    </div>
  );
}

function StructureStage({
  presentation,
  selectedTemplate,
  onPresentationChange,
  onSelectSlide,
  onOpenBuild,
}: Pick<
  PresentationBuilderWorkspaceProps,
  "presentation" | "selectedTemplate" | "onPresentationChange"
> & {
  onSelectSlide: (slideId: string) => void;
  onOpenBuild: () => void;
}) {
  const updateSlides = (slides: CanonicalPresentationSlide[]) => {
    onPresentationChange({ ...presentation, slides: normalizeSlides(slides) });
  };

  const moveSlide = (slideId: string, offset: number) => {
    const index = presentation.slides.findIndex((slide) => slide.slideId === slideId);
    const target = index + offset;
    if (index < 0 || target < 0 || target >= presentation.slides.length) return;
    const slides = [...presentation.slides];
    [slides[index], slides[target]] = [slides[target], slides[index]];
    updateSlides(slides);
  };

  const addSlide = (afterIndex = presentation.slides.length - 1) => {
    const ids = new Set(presentation.slides.map((slide) => slide.slideId));
    const slideId = nextUniqueId("preview-slide", ids);
    const layout = selectedTemplate.layouts.find((candidate) => candidate.layoutKey === "narrative") ?? selectedTemplate.layouts[0];
    const newSlide: CanonicalPresentationSlide = {
      slideId,
      order: afterIndex + 2,
      slideKind: layout.slideKind,
      layout: { layoutId: layout.layoutId, layoutKey: layout.layoutKey },
      narrativeRole: "New section",
      title: "Untitled slide",
      visualIntent: "NO_VISUAL",
      assetPlacements: [],
      evidenceReferenceIds: [],
      lock: { state: "UNLOCKED", fields: [] },
      contentHash: `preview-content-${slideId}`,
    };
    const slides = [...presentation.slides];
    slides.splice(afterIndex + 1, 0, newSlide);
    updateSlides(slides);
    onSelectSlide(slideId);
  };

  const duplicateSlide = (slideId: string) => {
    const index = presentation.slides.findIndex((slide) => slide.slideId === slideId);
    if (index < 0) return;
    const ids = new Set(presentation.slides.map((slide) => slide.slideId));
    const duplicateId = nextUniqueId(`${slideId}-copy`, ids);
    const duplicate = structuredClone(presentation.slides[index]);
    duplicate.slideId = duplicateId;
    duplicate.title = `${duplicate.title} — Copy`;
    duplicate.contentHash = `preview-content-${duplicateId}`;
    duplicate.assetPlacements = duplicate.assetPlacements.map((placement, placementIndex) => ({
      ...placement,
      assetPlacementId: `${duplicateId}-placement-${placementIndex + 1}`,
    }));
    const slides = [...presentation.slides];
    slides.splice(index + 1, 0, duplicate);
    updateSlides(slides);
    onSelectSlide(duplicateId);
  };

  const removeSlide = (slideId: string) => {
    if (presentation.slides.length <= 1) return;
    updateSlides(presentation.slides.filter((slide) => slide.slideId !== slideId));
  };

  const updateSlide = (slideId: string, changes: Partial<CanonicalPresentationSlide>) => {
    updateSlides(
      presentation.slides.map((slide) =>
        slide.slideId === slideId ? { ...slide, ...changes } : slide,
      ),
    );
  };

  return (
    <div className="space-y-5">
      <SectionHeading
        description="Shape the narrative sequence before refining individual slides."
        eyebrow="Stage 03"
        title="Deck structure"
        actions={
          <Button onClick={() => addSlide()} size="sm" type="button">
            <PlusIcon /> Add slide
          </Button>
        }
      />
      <div className="overflow-hidden rounded-md border bg-background">
        <div className="hidden grid-cols-[48px_minmax(220px,1fr)_150px_130px_160px_100px_164px] gap-3 border-b bg-muted/35 px-3 py-2 text-[10px] font-medium uppercase text-muted-foreground xl:grid">
          <span>Order</span><span>Slide title</span><span>Narrative role</span><span>Kind</span><span>Layout</span><span>Lock</span><span className="text-right">Actions</span>
        </div>
        <ol className="divide-y" aria-label="Proposal outline">
          {presentation.slides.map((slide, index) => (
            <li
              className="grid min-w-0 gap-3 px-3 py-3 xl:grid-cols-[48px_minmax(220px,1fr)_150px_130px_160px_100px_164px] xl:items-center"
              data-slide-order={slide.order}
              key={slide.slideId}
            >
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <GripVerticalIcon aria-hidden="true" className="size-4" />
                <span className="font-mono">{String(slide.order).padStart(2, "0")}</span>
              </div>
              <Input
                aria-label={`Rename slide ${slide.order}`}
                dir="auto"
                onChange={(event) => updateSlide(slide.slideId, { title: event.target.value })}
                value={slide.title}
              />
              <Input
                aria-label={`Narrative role for slide ${slide.order}`}
                dir="auto"
                onChange={(event) => updateSlide(slide.slideId, { narrativeRole: event.target.value })}
                value={slide.narrativeRole}
              />
              <Badge className="h-7" variant="outline">{slide.slideKind}</Badge>
              <span className="truncate text-xs text-muted-foreground">
                {selectedTemplate.layouts.find((layout) => layout.layoutId === slide.layout.layoutId)?.name ?? slide.layout.layoutKey}
              </span>
              <button
                aria-label={`${slide.lock.state === "LOCKED" ? "Unlock" : "Lock"} slide ${slide.order}`}
                className="flex h-8 items-center gap-1.5 rounded-md px-2 text-xs hover:bg-muted"
                onClick={() =>
                  updateSlide(slide.slideId, {
                    lock:
                      slide.lock.state === "LOCKED"
                        ? { state: "UNLOCKED", fields: [] }
                        : {
                            state: "LOCKED",
                            fields: ["TITLE", "SUBTITLE", "BODY", "BULLETS", "SPEAKER_NOTES", "LAYOUT", "ASSETS", "EVIDENCE"],
                          },
                  })
                }
                type="button"
              >
                {slide.lock.state === "LOCKED" ? <LockIcon className="size-3.5" /> : <UnlockIcon className="size-3.5" />}
                {slide.lock.state === "LOCKED" ? "Locked" : "Open"}
              </button>
              <div className="flex justify-end gap-1">
                <Button aria-label={`Move slide ${slide.order} up`} disabled={index === 0} onClick={() => moveSlide(slide.slideId, -1)} size="icon-xs" title="Move up" type="button" variant="ghost"><ArrowUpIcon /></Button>
                <Button aria-label={`Move slide ${slide.order} down`} disabled={index === presentation.slides.length - 1} onClick={() => moveSlide(slide.slideId, 1)} size="icon-xs" title="Move down" type="button" variant="ghost"><ArrowDownIcon /></Button>
                <Button aria-label={`Duplicate slide ${slide.order}`} onClick={() => duplicateSlide(slide.slideId)} size="icon-xs" title="Duplicate" type="button" variant="ghost"><CopyIcon /></Button>
                <Button aria-label={`Insert slide after ${slide.order}`} onClick={() => addSlide(index)} size="icon-xs" title="Insert after" type="button" variant="ghost"><PlusIcon /></Button>
                <Button aria-label={`Delete slide ${slide.order}`} disabled={presentation.slides.length <= 1} onClick={() => removeSlide(slide.slideId)} size="icon-xs" title="Delete" type="button" variant="ghost"><Trash2Icon /></Button>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div className="flex justify-end">
        <Button onClick={onOpenBuild} type="button">
          Open slide editor <ArrowRightIcon />
        </Button>
      </div>
    </div>
  );
}

function SlideInspector({
  idPrefix,
  slide,
  template,
  selectedAssets,
  onChange,
}: SlideInspectorProps) {
  const selectedLayout = template.layouts.find((layout) => layout.layoutId === slide.layout.layoutId);
  const compatibleLayouts = template.layouts.filter((layout) => layout.slideKind === slide.slideKind);
  const visualPlaceholder = selectedLayout?.placeholders.find((placeholder) =>
    ["IMAGE", "LOGO", "CHART"].includes(placeholder.type),
  );
  const selectedVisualAssets = selectedAssets.filter((asset) => !asset.contentText);
  const assignedAsset = slideAsset(slide, selectedVisualAssets);
  const selectedTextAssets = selectedAssets.filter((asset) => asset.contentText);

  const setLayout = (layoutId: string) => {
    const layout = template.layouts.find((candidate) => candidate.layoutId === layoutId);
    if (!layout) return;
    const targetVisual = layout.placeholders.find((placeholder) =>
      ["IMAGE", "LOGO", "CHART"].includes(placeholder.type),
    );
    onChange({
      ...slide,
      slideKind: layout.slideKind,
      layout: { layoutId: layout.layoutId, layoutKey: layout.layoutKey },
      assetPlacements: targetVisual
        ? slide.assetPlacements.map((placement) => ({
            ...placement,
            placeholderId: targetVisual.placeholderId,
          }))
        : [],
      visualIntent: targetVisual ? slide.visualIntent : "NO_VISUAL",
    });
  };

  const setAsset = (assetId: string) => {
    const evidenceWithoutAssignedAsset = assignedAsset?.evidenceReferenceId
      ? slide.evidenceReferenceIds.filter(
          (reference) => reference !== assignedAsset.evidenceReferenceId,
        )
      : slide.evidenceReferenceIds;
    if (!assetId) {
      onChange({
        ...slide,
        assetPlacements: [],
        evidenceReferenceIds: evidenceWithoutAssignedAsset,
        visualIntent: "NO_VISUAL",
      });
      return;
    }
    const asset = selectedVisualAssets.find((candidate) => candidate.id === assetId);
    if (!asset || !visualPlaceholder) return;
    const placement: PresentationAssetPlacement = {
      assetPlacementId: `${slide.slideId}-preview-placement`,
      placeholderId: visualPlaceholder.placeholderId,
      assetBindingId: asset.assetBindingId,
      assetSourceType: asset.assetSourceType,
      assetVersionId: asset.assetVersionId,
      assetHash: asset.assetHash,
      altText: asset.altText,
      fitMode: "COVER",
    };
    onChange({
      ...slide,
      assetPlacements: [placement],
      evidenceReferenceIds: asset.evidenceReferenceId
        ? Array.from(
            new Set([
              ...evidenceWithoutAssignedAsset,
              asset.evidenceReferenceId,
            ]),
          )
        : evidenceWithoutAssignedAsset,
      visualIntent:
        asset.assetSourceType === "BRAND_ASSET"
          ? "USE_BRAND_ASSET"
          : asset.id === "asset-key-visual"
            ? "USE_KEY_VISUAL"
            : "USE_EXISTING_ASSET",
    });
  };

  const insertTextAsset = (assetId: string) => {
    const asset = selectedTextAssets.find((candidate) => candidate.id === assetId);
    if (!asset?.contentText) return;
    onChange({
      ...slide,
      body: [slide.body?.trim(), asset.contentText.trim()].filter(Boolean).join("\n\n"),
      evidenceReferenceIds: asset.evidenceReferenceId
        ? Array.from(
            new Set([...slide.evidenceReferenceIds, asset.evidenceReferenceId]),
          )
        : slide.evidenceReferenceIds,
    });
  };

  const setValue = <Key extends keyof CanonicalPresentationSlide>(
    key: Key,
    value: CanonicalPresentationSlide[Key],
  ) => onChange({ ...slide, [key]: value });

  return (
    <div className="space-y-4 pb-8">
      <div className="grid grid-cols-2 gap-3">
        <Field htmlFor={`${idPrefix}-role`} label="Narrative role">
          <Input id={`${idPrefix}-role`} dir="auto" onChange={(event) => setValue("narrativeRole", event.target.value)} value={slide.narrativeRole} />
        </Field>
        <Field htmlFor={`${idPrefix}-layout`} label="Layout">
          <select className={setupSelectClass} id={`${idPrefix}-layout`} onChange={(event) => setLayout(event.target.value)} value={slide.layout.layoutId}>
            {compatibleLayouts.map((layout) => <option key={layout.layoutId} value={layout.layoutId}>{layout.name}</option>)}
          </select>
        </Field>
      </div>
      <Field htmlFor={`${idPrefix}-title`} label="Slide title">
        <Input dir="auto" id={`${idPrefix}-title`} onChange={(event) => setValue("title", event.target.value)} value={slide.title} />
      </Field>
      <Field htmlFor={`${idPrefix}-subtitle`} label="Subtitle">
        <Input dir="auto" id={`${idPrefix}-subtitle`} onChange={(event) => setValue("subtitle", event.target.value)} value={slide.subtitle ?? ""} />
      </Field>
      <Field htmlFor={`${idPrefix}-body`} label="Body">
        <Textarea className="min-h-24" dir="auto" id={`${idPrefix}-body`} onChange={(event) => setValue("body", event.target.value)} value={slide.body ?? ""} />
      </Field>
      {selectedTextAssets.length ? (
        <Field
          htmlFor={`${idPrefix}-text-asset`}
          label="Insert written asset"
          hint="Adds the finalized copy to this slide body."
        >
          <select
            className={setupSelectClass}
            id={`${idPrefix}-text-asset`}
            onChange={(event) => {
              insertTextAsset(event.target.value);
              event.currentTarget.value = "";
            }}
            value=""
          >
            <option value="">Choose finalized copy</option>
            {selectedTextAssets.map((asset) => (
              <option key={asset.id} value={asset.id}>{asset.title}</option>
            ))}
          </select>
        </Field>
      ) : null}
      <Field htmlFor={`${idPrefix}-bullets`} label="Bullets" hint="One item per line">
        <Textarea
          className="min-h-20"
          dir="auto"
          id={`${idPrefix}-bullets`}
          onChange={(event) =>
            setValue(
              "bullets",
              event.target.value
                .split("\n")
                .map((item) => item.trim())
                .filter(Boolean),
            )
          }
          value={slide.bullets?.join("\n") ?? ""}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field htmlFor={`${idPrefix}-visual-intent`} label="Visual intent">
          <select
            className={setupSelectClass}
            id={`${idPrefix}-visual-intent`}
            onChange={(event) => setValue("visualIntent", event.target.value as CanonicalPresentationSlide["visualIntent"])}
            value={slide.visualIntent}
          >
            {presentationVisualIntents.map((intent) => <option key={intent} value={intent}>{visualIntentLabels[intent]}</option>)}
          </select>
        </Field>
        <Field htmlFor={`${idPrefix}-asset`} label="Assigned asset" hint={!visualPlaceholder ? "This layout has no visual placeholder." : undefined}>
          <select
            className={setupSelectClass}
            disabled={!visualPlaceholder}
            id={`${idPrefix}-asset`}
            onChange={(event) => setAsset(event.target.value)}
            value={assignedAsset?.id ?? ""}
          >
            <option value="">No assigned asset</option>
            {selectedVisualAssets.map((asset) => <option key={asset.id} value={asset.id}>{asset.title}</option>)}
          </select>
        </Field>
      </div>
      <Field htmlFor={`${idPrefix}-notes`} label="Speaker notes">
        <Textarea className="min-h-24" dir="auto" id={`${idPrefix}-notes`} onChange={(event) => setValue("speakerNotes", event.target.value)} value={slide.speakerNotes ?? ""} />
      </Field>
      <label className="flex min-h-10 items-center gap-3 rounded-md border px-3 text-sm">
        <Checkbox
          checked={slide.lock.state === "LOCKED"}
          onCheckedChange={(checked) =>
            setValue(
              "lock",
              checked
                ? { state: "LOCKED", fields: ["TITLE", "SUBTITLE", "BODY", "BULLETS", "SPEAKER_NOTES", "LAYOUT", "ASSETS", "EVIDENCE"] }
                : { state: "UNLOCKED", fields: [] },
            )
          }
        />
        <span>Lock this slide</span>
      </label>
    </div>
  );
}

function BuildStage({
  presentation,
  selectedTemplate,
  assets,
  selectedAssetIds,
  selectedSlideId,
  onSelectedSlideChange,
  onPresentationChange,
  onResetSlide,
}: Pick<
  PresentationBuilderWorkspaceProps,
  | "presentation"
  | "selectedTemplate"
  | "assets"
  | "selectedAssetIds"
  | "onPresentationChange"
  | "onResetSlide"
> & {
  selectedSlideId: string;
  onSelectedSlideChange: (slideId: string) => void;
}) {
  const selectedIndex = Math.max(
    0,
    presentation.slides.findIndex((slide) => slide.slideId === selectedSlideId),
  );
  const selectedSlide = presentation.slides[selectedIndex] ?? presentation.slides[0];
  const selectedAssets = assets.filter((asset) => selectedAssetIds.includes(asset.id));

  const updateSlides = (slides: CanonicalPresentationSlide[]) => {
    onPresentationChange({ ...presentation, slides: normalizeSlides(slides) });
  };

  const updateSelectedSlide = (slide: CanonicalPresentationSlide) => {
    updateSlides(
      presentation.slides.map((candidate) =>
        candidate.slideId === slide.slideId ? slide : candidate,
      ),
    );
  };

  const duplicateSelected = () => {
    const ids = new Set(presentation.slides.map((slide) => slide.slideId));
    const duplicateId = nextUniqueId(`${selectedSlide.slideId}-copy`, ids);
    const duplicate = structuredClone(selectedSlide);
    duplicate.slideId = duplicateId;
    duplicate.title = `${duplicate.title} — Copy`;
    duplicate.contentHash = `preview-content-${duplicateId}`;
    duplicate.assetPlacements = duplicate.assetPlacements.map((placement, index) => ({
      ...placement,
      assetPlacementId: `${duplicateId}-placement-${index + 1}`,
    }));
    const slides = [...presentation.slides];
    slides.splice(selectedIndex + 1, 0, duplicate);
    updateSlides(slides);
    onSelectedSlideChange(duplicateId);
  };

  const deleteSelected = () => {
    if (presentation.slides.length <= 1) return;
    const nextSlides = presentation.slides.filter((slide) => slide.slideId !== selectedSlide.slideId);
    const nextSelected = nextSlides[Math.min(selectedIndex, nextSlides.length - 1)];
    updateSlides(nextSlides);
    onSelectedSlideChange(nextSelected.slideId);
  };

  const moveSelection = (offset: number) => {
    const next = presentation.slides[selectedIndex + offset];
    if (next) onSelectedSlideChange(next.slideId);
  };

  return (
    <div className="flex min-h-0 min-w-0 w-full flex-1 flex-col">
      <SectionHeading
        description="Refine the narrative, slide content, layout and selected assets in one workspace."
        eyebrow="Stage 04"
        title="Build Proposal"
        actions={
          <>
            <Button aria-label="Previous slide" disabled={selectedIndex === 0} onClick={() => moveSelection(-1)} size="icon-sm" title="Previous slide" type="button" variant="outline"><ChevronLeftIcon /></Button>
            <span className="min-w-14 text-center font-mono text-xs">{selectedIndex + 1} / {presentation.slides.length}</span>
            <Button aria-label="Next slide" disabled={selectedIndex === presentation.slides.length - 1} onClick={() => moveSelection(1)} size="icon-sm" title="Next slide" type="button" variant="outline"><ChevronRightIcon /></Button>
            <Button onClick={duplicateSelected} size="sm" type="button" variant="outline"><CopyIcon /> Duplicate</Button>
            <Button disabled={presentation.slides.length <= 1} onClick={deleteSelected} size="sm" type="button" variant="outline"><Trash2Icon /> Delete</Button>
          </>
        }
      />
      <div className="mt-4 grid min-h-0 min-w-0 w-full flex-1 gap-4 xl:grid-cols-[220px_minmax(0,1fr)_340px]">
        <aside className="min-h-0 min-w-0 w-full border-b pb-3 xl:border-b-0 xl:border-r xl:pb-0 xl:pr-3" aria-label="Slide thumbnails">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-semibold">Slides</p>
            <span className="font-mono text-[10px] text-muted-foreground">{presentation.slides.length}</span>
          </div>
          <div className="flex max-w-full gap-2 overflow-x-auto pb-2 xl:block xl:h-[calc(100%-28px)] xl:space-y-2 xl:overflow-y-auto xl:overflow-x-hidden xl:pr-1">
            {presentation.slides.map((slide) => {
              const active = slide.slideId === selectedSlide.slideId;
              return (
                <button
                  aria-current={active}
                  className={cn(
                    "w-36 shrink-0 rounded-md border bg-background p-2 text-left xl:w-full",
                    active ? "border-primary ring-2 ring-primary/15" : "hover:border-foreground/25",
                  )}
                  key={slide.slideId}
                  onClick={() => onSelectedSlideChange(slide.slideId)}
                  type="button"
                >
                  <PresentationSlideCanvas assets={assets} compact presentation={presentation} slide={slide} template={selectedTemplate} />
                  <span className="mt-2 flex items-center gap-2 text-[10px]">
                    <span className="font-mono text-muted-foreground">{String(slide.order).padStart(2, "0")}</span>
                    <span className="min-w-0 flex-1 truncate font-medium" dir="auto">{slide.title}</span>
                    {slide.assetPlacements.length ? <ImageIcon aria-label="Has visual asset" className="size-3 text-primary" /> : null}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        <main className="flex min-h-[380px] min-w-0 w-full flex-col items-center justify-center rounded-md border bg-[#e9edec] p-4 sm:p-7 xl:min-h-0">
          <div className="w-full max-w-5xl">
            <PresentationSlideCanvas assets={assets} presentation={presentation} slide={selectedSlide} template={selectedTemplate} />
          </div>
          <div className="mt-3 flex w-full max-w-5xl items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium" dir="auto">{selectedSlide.title}</p>
              <p className="text-[10px] text-muted-foreground">{selectedTemplate.name} · {templateRatioLabel(selectedTemplate)}</p>
            </div>
            <div className="flex items-center gap-1 xl:hidden">
              <Sheet>
                <SheetTrigger asChild>
                  <Button size="sm" type="button" variant="outline"><PanelRightOpenIcon /> Edit slide</Button>
                </SheetTrigger>
                <SheetContent className="w-[92vw] overflow-y-auto sm:max-w-lg" side="right">
                  <SheetHeader>
                    <SheetTitle>Slide inspector</SheetTitle>
                    <SheetDescription>Slide {selectedSlide.order}: {selectedSlide.narrativeRole}</SheetDescription>
                  </SheetHeader>
                  <div className="px-4">
                    <SlideInspector idPrefix="mobile-inspector" onChange={updateSelectedSlide} selectedAssets={selectedAssets} slide={selectedSlide} template={selectedTemplate} />
                  </div>
                </SheetContent>
              </Sheet>
            </div>
          </div>
        </main>

        <aside className="hidden min-h-0 border-l pl-4 xl:flex xl:flex-col" aria-label="Slide inspector">
          <div className="flex items-center justify-between gap-3 border-b pb-3">
            <div>
              <p className="text-sm font-semibold">Slide inspector</p>
              <p className="text-[10px] text-muted-foreground">Slide {selectedSlide.order} · {selectedSlide.slideKind}</p>
            </div>
            <Button aria-label="Reset fixture slide" onClick={() => onResetSlide(selectedSlide.slideId)} size="icon-xs" title="Reset fixture slide" type="button" variant="ghost"><RotateCcwIcon /></Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto pt-4 pr-1">
            <SlideInspector idPrefix="desktop-inspector" onChange={updateSelectedSlide} selectedAssets={selectedAssets} slide={selectedSlide} template={selectedTemplate} />
          </div>
        </aside>
      </div>
    </div>
  );
}

function ReviewStatusBadge({ status }: { status: PreviewReviewStatus }) {
  return (
    <Badge
      className={cn(
        status === "NO_ISSUES" && "border-emerald-200 bg-emerald-50 text-emerald-800",
        status === "OPPORTUNITY" && "border-amber-200 bg-amber-50 text-amber-800",
        status === "LIMITED_EVIDENCE" && "border-slate-300 bg-slate-100 text-slate-700",
      )}
      variant="outline"
    >
      {reviewStatusLabels[status]}
    </Badge>
  );
}

function ReviewStage({
  presentation,
  selectedTemplate,
  assets,
  selectedAssetIds,
  reviewIssues,
  checklist,
  selectedSlideId,
  onSelectedSlideChange,
  onChecklistToggle,
}: Pick<
  PresentationBuilderWorkspaceProps,
  | "presentation"
  | "selectedTemplate"
  | "assets"
  | "selectedAssetIds"
  | "reviewIssues"
  | "checklist"
  | "onChecklistToggle"
> & {
  selectedSlideId: string;
  onSelectedSlideChange: (slideId: string) => void;
}) {
  const [filter, setFilter] = useState<"ALL" | PreviewReviewStatus>("ALL");
  const visibleIssues = reviewIssues.filter((issue) => filter === "ALL" || issue.status === filter);
  const selectedSlide = presentation.slides.find((slide) => slide.slideId === selectedSlideId) ?? presentation.slides[0];
  const validation = validateCanonicalPresentation(presentation, selectedTemplate);
  const missingPlaceholders = validation.valid
    ? 0
    : validation.errors.filter((issue) => issue.code === "REQUIRED_PLACEHOLDER_EMPTY").length;
  const lockedSlides = presentation.slides.filter((slide) => slide.lock.state !== "UNLOCKED").length;

  return (
    <div className="space-y-5">
      <SectionHeading
        description="Review the story together, resolve open questions and confirm the Proposal is ready for human approval."
        eyebrow="Stage 05"
        title="Proposal review"
        actions={<Badge variant="outline">Campaign Brain unavailable</Badge>}
      />
      <div className="rounded-md border border-cyan-200 bg-cyan-50 px-4 py-3 text-sm text-cyan-950">
        The Campaign Brain is not connected in this development preview.
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(340px,0.72fr)]">
        <section aria-label="Review issues" className="min-w-0">
          <div className="flex flex-wrap gap-1 border-b" role="tablist" aria-label="Review filters">
            {(
              [
                "ALL",
                "NO_ISSUES",
                "OPPORTUNITY",
                "LIMITED_EVIDENCE",
              ] as const
            ).map((status) => (
              <button
                aria-selected={filter === status}
                className={cn(
                  "relative min-h-10 px-3 text-xs text-muted-foreground",
                  filter === status && "font-medium text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-primary",
                )}
                key={status}
                onClick={() => setFilter(status)}
                role="tab"
                type="button"
              >
                {status === "ALL" ? "All" : reviewStatusLabels[status]}
              </button>
            ))}
          </div>
          <div className="mt-3 space-y-2">
            {visibleIssues.map((issue) => {
              const slide = presentation.slides.find((candidate) => candidate.slideId === issue.slideId);
              return (
                <button
                  aria-pressed={issue.slideId === selectedSlide.slideId}
                  className={cn(
                    "w-full rounded-md border bg-background p-4 text-left hover:border-foreground/25",
                    issue.slideId === selectedSlide.slideId && "border-primary bg-cyan-50/40",
                  )}
                  key={issue.id}
                  onClick={() => onSelectedSlideChange(issue.slideId)}
                  type="button"
                >
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase text-muted-foreground">Slide {slide?.order ?? "—"} · {slide?.narrativeRole ?? "Unknown"}</span>
                    <ReviewStatusBadge status={issue.status} />
                  </span>
                  <span className="mt-3 block text-sm font-semibold" dir="auto">{issue.title}</span>
                  <span className="mt-1 block text-xs leading-5 text-muted-foreground" dir="auto">{issue.detail}</span>
                </button>
              );
            })}
          </div>
        </section>

        <aside className="space-y-5 xl:border-l xl:pl-6">
          <div data-focused-slide={selectedSlide.slideId}>
            <div className="mb-2 flex items-center justify-between gap-3">
              <p className="text-sm font-semibold">Focused slide</p>
              <span className="font-mono text-[10px] text-muted-foreground">{String(selectedSlide.order).padStart(2, "0")}</span>
            </div>
            <PresentationSlideCanvas assets={assets} presentation={presentation} slide={selectedSlide} template={selectedTemplate} />
          </div>

          <div>
            <h2 className="text-sm font-semibold">Human checklist</h2>
            <div className="mt-2 divide-y rounded-md border bg-background">
              {checklist.map((item) => (
                <label className="flex min-h-11 items-center gap-3 px-3 text-xs" key={item.id}>
                  <Checkbox checked={item.checked} onCheckedChange={() => onChecklistToggle(item.id)} />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <h2 className="text-sm font-semibold">Proposal summary</h2>
            <dl className="mt-2 grid grid-cols-2 gap-px overflow-hidden rounded-md border bg-border text-xs">
              {[
                ["Slides", presentation.slides.length],
                ["Selected assets", selectedAssetIds.length],
                ["Missing placeholders", missingPlaceholders],
                ["Locked slides", lockedSlides],
                ["Language / direction", `${presentation.setup.language} · ${presentation.setup.textDirection}`],
                [
                  "Template",
                  selectedTemplate.version > 1
                    ? `${selectedTemplate.name} · Revision ${selectedTemplate.version}`
                    : selectedTemplate.name,
                ],
              ].map(([label, value]) => (
                <div className="min-h-16 bg-background p-3" key={label}>
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="mt-1 break-words font-semibold" dir="auto">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
}

function PublishStage({
  presentation,
  selectedTemplate,
  assets,
}: Pick<PresentationBuilderWorkspaceProps, "presentation" | "selectedTemplate" | "assets">) {
  const firstSlide = presentation.slides[0];
  return (
    <div className="space-y-5">
      <SectionHeading
        description="Inspect the final delivery options without creating files, public content or share links."
        eyebrow="Stage 06"
        title="Publish and export"
      />
      <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950">
        Preview only — publishing and export are not connected.
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <article className="flex min-h-[340px] flex-col rounded-md border bg-background p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] uppercase text-muted-foreground">HTML</p>
              <h2 className="mt-1 text-base font-semibold">HTML Proposal</h2>
            </div>
            <MonitorUpIcon className="size-5 text-primary" />
          </div>
          <div className="mt-4 rounded-md border bg-[#e9edec] p-3">
            <PresentationSlideCanvas assets={assets} compact presentation={presentation} slide={firstSlide} template={selectedTemplate} />
          </div>
          <p className="mt-4 text-xs leading-5 text-muted-foreground">
            Responsive browser Proposal with a full-screen viewing mode.
          </p>
          <div className="mt-auto flex gap-2 pt-5">
            <Dialog>
              <DialogTrigger asChild>
                <Button size="sm" type="button" variant="outline"><EyeIcon /> Local preview</Button>
              </DialogTrigger>
              <DialogContent className="max-w-5xl">
                <DialogHeader>
                  <DialogTitle>Local Proposal preview</DialogTitle>
                  <DialogDescription>This preview is not the production HTML renderer.</DialogDescription>
                </DialogHeader>
                <PresentationSlideCanvas assets={assets} presentation={presentation} slide={firstSlide} template={selectedTemplate} />
              </DialogContent>
            </Dialog>
            <Button disabled size="sm" type="button"><MonitorUpIcon /> Publish HTML</Button>
          </div>
        </article>

        <article className="flex min-h-[340px] flex-col rounded-md border bg-background p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] uppercase text-muted-foreground">PPTX</p>
              <h2 className="mt-1 text-base font-semibold">PowerPoint export</h2>
            </div>
            <FileOutputIcon className="size-5 text-[#e6533c]" />
          </div>
          <dl className="mt-5 divide-y rounded-md border text-sm">
            <div className="flex items-center justify-between gap-4 p-3"><dt className="text-muted-foreground">Template</dt><dd className="font-medium">{selectedTemplate.name}</dd></div>
            <div className="flex items-center justify-between gap-4 p-3"><dt className="text-muted-foreground">Aspect ratio</dt><dd className="font-medium">{templateRatioLabel(selectedTemplate)}</dd></div>
            <div className="flex items-center justify-between gap-4 p-3"><dt className="text-muted-foreground">Slide count</dt><dd className="font-medium">{presentation.slides.length}</dd></div>
          </dl>
          <p className="mt-4 text-xs leading-5 text-muted-foreground">No placeholder file is generated in this preview.</p>
          <div className="mt-auto pt-5">
            <Button className="w-full" disabled type="button"><DownloadIcon /> Export PPTX</Button>
          </div>
        </article>

        <article className="flex min-h-[340px] flex-col rounded-md border bg-background p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] uppercase text-muted-foreground">SHARE</p>
              <h2 className="mt-1 text-base font-semibold">External Share Link</h2>
            </div>
            <Share2Icon className="size-5 text-[#2f7d5d]" />
          </div>
          <div className="mt-5 rounded-md border border-dashed p-4">
            <p className="text-xs text-muted-foreground">Share-link status</p>
            <p className="mt-1 text-sm font-semibold">Not created</p>
            <p className="mt-4 text-xs text-muted-foreground">Optional expiry</p>
            <select aria-label="Share-link expiry" className={cn(setupSelectClass, "mt-1")} disabled value="7-days">
              <option value="7-days">7 days</option>
            </select>
          </div>
          <p className="mt-4 text-xs leading-5 text-muted-foreground">No public or signed URL exists in this development preview.</p>
          <div className="mt-auto flex gap-2 pt-5">
            <Button disabled size="sm" type="button" variant="outline"><CopyIcon /> Copy link</Button>
            <Button disabled size="sm" type="button" variant="outline"><RefreshCwIcon /> Revoke</Button>
            <Button disabled size="sm" type="button"><Share2Icon /> Create link</Button>
          </div>
        </article>
      </div>
    </div>
  );
}

export function PresentationBuilderWorkspace({
  brandName = "Northstar",
  developmentPreview = false,
  presentation,
  templates,
  selectedTemplate,
  assets,
  selectedAssetIds,
  reviewIssues,
  checklist,
  localLogoPreviews,
  onPresentationChange,
  onTemplateSelect,
  onAssetToggle,
  onChecklistToggle,
  onLogoSelect,
  onResetSlide,
  onReset,
  onPublish,
  onSave,
  persistenceMessage,
  persistencePending = false,
}: PresentationBuilderWorkspaceProps) {
  const [stage, setStage] = useState<ProposalBuilderStage>("SETUP");
  const [selectedSlideId, setSelectedSlideId] = useState(
    presentation.slides[0]?.slideId ?? "",
  );

  const stageIndex = proposalBuilderStages.findIndex((item) => item.key === stage);
  const selectedSlide = useMemo(
    () =>
      presentation.slides.find((slide) => slide.slideId === selectedSlideId) ??
      presentation.slides[0],
    [presentation.slides, selectedSlideId],
  );

  const handleReset = () => {
    onReset();
    setSelectedSlideId(presentation.slides[0]?.slideId ?? "");
    setStage("SETUP");
  };

  return (
    <div className="flex h-dvh min-h-[620px] w-full flex-col overflow-hidden bg-[#f5f7f6] text-foreground" data-preview-workspace>
      <header className="flex min-h-16 shrink-0 items-center justify-between gap-4 border-b bg-background px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-[#101820] text-white">
            <PresentationIcon className="size-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold">Bextudio</span>
              {developmentPreview ? (
                <Badge className="hidden sm:inline-flex" variant="secondary">Development preview</Badge>
              ) : null}
            </div>
            <p className="truncate text-xs text-muted-foreground" dir="auto">{brandName} · {presentation.setup.title}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {developmentPreview ? (
            <span className="hidden text-xs text-muted-foreground md:inline">Local fixture · no persistence</span>
          ) : null}
          <Button onClick={handleReset} size="sm" type="button" variant="outline">
            <RotateCcwIcon />
            {developmentPreview ? "Reset fixture" : "Reset draft"}
          </Button>
        </div>
      </header>

      <nav aria-label="Creative Development workflow" className="shrink-0 overflow-x-auto border-b bg-background px-3 sm:px-6">
        <div className="flex min-w-max items-stretch" role="tablist">
          {proposalBuilderStages.map((item, index) => {
            const current = stage === item.key;
            const completed = index < stageIndex;
            return (
              <button
                aria-current={current ? "step" : undefined}
                aria-selected={current}
                className={cn(
                  "relative flex min-h-14 items-center gap-2 px-3 text-sm text-muted-foreground sm:px-4",
                  current && "font-medium text-foreground after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:bg-primary",
                  completed && "text-foreground",
                )}
                data-stage={item.key}
                key={item.key}
                onClick={() => setStage(item.key)}
                role="tab"
                type="button"
              >
                <span
                  className={cn(
                    "flex size-5 items-center justify-center rounded-full border font-mono text-[9px]",
                    current && "border-primary bg-primary text-primary-foreground",
                    completed && !current && "border-emerald-600 bg-emerald-600 text-white",
                  )}
                >
                  {completed && !current ? <CheckIcon className="size-3" /> : item.number}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <div
        className={cn(
          "min-h-0 flex-1 px-4 py-5 sm:px-6",
          stage === "BUILD" ? "flex overflow-hidden" : "overflow-y-auto",
        )}
        role="tabpanel"
      >
        {stage === "SETUP" ? (
          <SetupStage
            assets={assets}
            localLogoPreviews={localLogoPreviews}
            onLogoSelect={onLogoSelect}
            onPresentationChange={onPresentationChange}
            onTemplateSelect={onTemplateSelect}
            presentation={presentation}
            selectedTemplate={selectedTemplate}
            templates={templates}
          />
        ) : null}
        {stage === "ASSETS" ? (
          <AssetsStage assets={assets} onAssetToggle={onAssetToggle} selectedAssetIds={selectedAssetIds} />
        ) : null}
        {stage === "STRUCTURE" ? (
          <StructureStage
            onOpenBuild={() => setStage("BUILD")}
            onPresentationChange={onPresentationChange}
            onSelectSlide={setSelectedSlideId}
            presentation={presentation}
            selectedTemplate={selectedTemplate}
          />
        ) : null}
        {stage === "BUILD" && selectedSlide ? (
          <BuildStage
            assets={assets}
            onPresentationChange={onPresentationChange}
            onResetSlide={onResetSlide}
            onSelectedSlideChange={setSelectedSlideId}
            presentation={presentation}
            selectedAssetIds={selectedAssetIds}
            selectedSlideId={selectedSlide.slideId}
            selectedTemplate={selectedTemplate}
          />
        ) : null}
        {stage === "REVIEW" && selectedSlide ? (
          <ReviewStage
            assets={assets}
            checklist={checklist}
            onChecklistToggle={onChecklistToggle}
            onSelectedSlideChange={setSelectedSlideId}
            presentation={presentation}
            reviewIssues={reviewIssues}
            selectedAssetIds={selectedAssetIds}
            selectedSlideId={selectedSlide.slideId}
            selectedTemplate={selectedTemplate}
          />
        ) : null}
        {stage === "PUBLISH" ? (
          <PublishStage assets={assets} presentation={presentation} selectedTemplate={selectedTemplate} />
        ) : null}
      </div>

      <footer className="flex min-h-12 shrink-0 items-center justify-between gap-3 border-t bg-background px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
          <FileCheck2Icon className="size-3.5 shrink-0 text-emerald-700" />
          <span className="truncate">
            Canonical Proposal
            {presentation.version > 1 ? ` · Revision ${presentation.version}` : ""}
            {` · ${presentation.slides.length} slides`}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {onSave ? <Button disabled={persistencePending} onClick={onSave} size="sm" type="button" variant="outline">{persistencePending ? "Saving..." : "Save"}</Button> : null}
          {onPublish ? <Button disabled={persistencePending} onClick={onPublish} size="sm" type="button">{persistencePending ? "Publishing..." : "Publish"}</Button> : null}
          <Button
            disabled={stageIndex === 0}
            onClick={() => setStage(proposalBuilderStages[Math.max(0, stageIndex - 1)].key)}
            size="sm"
            type="button"
            variant="outline"
          >
            <ArrowLeftIcon /> Previous
          </Button>
          <Button
            disabled={stageIndex === proposalBuilderStages.length - 1}
            onClick={() => setStage(proposalBuilderStages[Math.min(proposalBuilderStages.length - 1, stageIndex + 1)].key)}
            size="sm"
            type="button"
          >
            Next <ArrowRightIcon />
          </Button>
        </div>
      </footer>
      {persistenceMessage ? <p aria-live="polite" className="border-t bg-muted/20 px-4 py-2 text-xs text-muted-foreground sm:px-6">{persistenceMessage}</p> : null}
    </div>
  );
}
