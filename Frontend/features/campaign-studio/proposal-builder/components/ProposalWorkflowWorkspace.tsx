"use client";
/* eslint-disable @next/next/no-img-element */

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpenTextIcon,
  CheckCircle2Icon,
  FileTextIcon,
  ImageIcon,
  LayoutPanelTopIcon,
  SparklesIcon,
  UploadIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { InlineLoader } from "@/components/ui/inline-loader";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  brainstormProposalTrackAction,
  buildProposalArchitectureAction,
  evaluateProposalTrackAction,
  freezeProposalArchitectureAction,
  generateProposalSlideVisualAction,
  saveProposalSlidesAction,
  publishProposalWorkflowAction,
  reviewProposalBriefAction,
  saveProposalTrackAction,
} from "@/features/campaign-studio/proposal-builder/proposal-workflow-actions";
import type { ProposalWorkflowActionResult } from "@/features/campaign-studio/proposal-builder/proposal-workflow-actions";
import type {
  ProposalSlide,
  ProposalWorkflowData,
} from "@/features/campaign-studio/proposal-builder/proposal-workflow";
import { cn } from "@/lib/utils";

type Stage = "TRACKS" | "ARCHITECTURE" | "VISUALS" | "PUBLISH";
type RunAction = (
  action: () => Promise<ProposalWorkflowActionResult>,
  next?: Stage,
  onSuccess?: (
    result: Extract<ProposalWorkflowActionResult, { ok: true }>,
  ) => void,
) => void;
const stages: Array<{ key: Stage; label: string }> = [
  { key: "TRACKS", label: "Execution Tracks" },
  { key: "ARCHITECTURE", label: "Proposal Architecture" },
  { key: "VISUALS", label: "Slide Visual Build" },
  { key: "PUBLISH", label: "Review & Publish" },
];

function statusLabel(
  status: ProposalWorkflowData["tracks"][number]["evaluationStatus"],
) {
  return status === "ALIGNED"
    ? "Aligned"
    : status === "NEEDS_ATTENTION"
      ? "Needs attention"
      : status === "INSUFFICIENT_EVIDENCE"
        ? "Evidence is limited"
        : "Not evaluated";
}

function Message({ message }: { message: string | null }) {
  return message ? (
    <p
      aria-live="polite"
      className="rounded-md border bg-muted/30 px-3 py-2 text-sm"
    >
      {message}
    </p>
  ) : null;
}

export function ProposalWorkflowWorkspace({
  data,
}: {
  data: ProposalWorkflowData;
}) {
  const [stage, setStage] = useState<Stage>("TRACKS");
  const [message, setMessage] = useState<string | null>(null);
  const [publishedPath, setPublishedPath] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const run: RunAction = (action, next, onSuccess) =>
    startTransition(async () => {
      const result = await action();
      setMessage(result.message);
      if (result.ok) {
        onSuccess?.(result);
        if (result.publicPath) setPublishedPath(result.publicPath);
        if (next) setStage(next);
        router.refresh();
      }
    });
  return (
    <section
      className="space-y-5"
      data-proposal-workflow
      dir={data.textDirection}
      lang={data.outputLocale}
    >
      <nav
        className="flex overflow-x-auto border-b"
        role="tablist"
        aria-label="Proposal workflow"
      >
        {stages.map((item, index) => (
          <button
            key={item.key}
            role="tab"
            type="button"
            onClick={() => setStage(item.key)}
            aria-selected={stage === item.key}
            className={cn(
              "relative flex min-h-12 items-center gap-2 px-4 text-sm text-muted-foreground",
              stage === item.key &&
                "font-medium text-foreground after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:bg-primary",
            )}
          >
            <span className="font-mono text-[10px]">0{index + 1}</span>
            {item.label}
          </button>
        ))}
      </nav>
      <Message message={message} />
      {pending ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <InlineLoader label="The Campaign Brain is thinking" size={16} /> Working safely…
        </div>
      ) : null}
      {stage === "TRACKS" ? <TracksStage data={data} onAction={run} /> : null}
      {stage === "ARCHITECTURE" ? (
        <ArchitectureStage
          data={data}
          key={data.architectureVersion}
          onAction={run}
        />
      ) : null}
      {stage === "VISUALS" ? <VisualsStage data={data} onAction={run} /> : null}
      {stage === "PUBLISH" ? (
        <PublishStage
          data={data}
          onAction={run}
          publishedPath={publishedPath}
        />
      ) : null}
    </section>
  );
}

function TracksStage({
  data,
  onAction,
}: {
  data: ProposalWorkflowData;
  onAction: RunAction;
}) {
  const [selectedKey, setSelectedKey] = useState(data.tracks[0]?.key ?? "");
  const selected =
    data.tracks.find((track) => track.key === selectedKey) ?? data.tracks[0];
  const [content, setContent] = useState(selected?.content ?? "");
  const [instruction, setInstruction] = useState("");
  const [brief, setBrief] = useState<string | null>(null);
  if (!selected) return null;
  const form = (extras: Record<string, string> = {}) => {
    const fd = new FormData();
    fd.set("campaignId", data.campaignId);
    fd.set("trackKey", selected.key);
    fd.set("content", content);
    fd.set("instruction", instruction);
    Object.entries(extras).forEach(([key, value]) => fd.set(key, value));
    return fd;
  };
  return (
    <div className="grid gap-5 xl:grid-cols-[18rem_minmax(0,1fr)]">
      <aside className="rounded-lg border bg-card p-3">
        <h2 className="px-2 pb-2 text-sm font-semibold">
          Execution departments
        </h2>
        <div className="space-y-1">
          {data.tracks.map((track) => (
            <button
              key={track.key}
              type="button"
              onClick={() => {
                setSelectedKey(track.key);
                setContent(track.content);
                setInstruction("");
                setBrief(null);
              }}
              className={cn(
                "w-full rounded-md px-3 py-2 text-left text-sm",
                selected.key === track.key
                  ? "bg-muted font-medium"
                  : "hover:bg-muted/60",
              )}
            >
              <span className="block">{track.label}</span>
              <span className="mt-1 block text-xs text-muted-foreground">
                {track.approved
                  ? "Approved proposal"
                  : track.content
                    ? statusLabel(track.evaluationStatus)
                    : "No proposal yet"}
              </span>
            </button>
          ))}
        </div>
      </aside>
      <main className="rounded-lg border bg-card">
        <div className="border-b px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">
                {selected.label} proposal
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                What will this department propose for this campaign? Keep it
                concrete, deliverable-focused and grounded in the approved
                campaign.
              </p>
            </div>
            <Badge variant={selected.approved ? "default" : "outline"}>
              {selected.approved ? "Approved" : "Draft"}
            </Badge>
          </div>
        </div>
        <div className="space-y-4 p-5">
          <div>
            <Label htmlFor="proposal-content">Department proposal</Label>
            <Textarea
              dir="auto"
              id="proposal-content"
              value={content}
              onChange={(event) => setContent(event.target.value)}
              className="mt-2 min-h-64"
              placeholder="Describe the proposed scope, approach, deliverables, dependencies and assumptions."
            />
          </div>
          <div>
            <Label htmlFor="proposal-instruction">
              Brainstorm direction (optional)
            </Label>
            <Input
              dir="auto"
              id="proposal-instruction"
              value={instruction}
              onChange={(event) => setInstruction(event.target.value)}
              className="mt-2"
              placeholder="e.g. A launch-film approach with a modular cut-down plan"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                onAction(
                  () => brainstormProposalTrackAction(form()),
                  undefined,
                  (result) => {
                    if (result.draft) setContent(result.draft);
                  },
                )
              }
            >
              <SparklesIcon /> Brainstorm a draft
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                onAction(
                  () => reviewProposalBriefAction(form()),
                  undefined,
                  (result) => {
                    if (result.brief) setBrief(result.brief);
                  },
                )
              }
            >
              <BookOpenTextIcon /> Review a brief
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!content.trim()}
              onClick={() =>
                onAction(() =>
                  saveProposalTrackAction(form({ source: "MANUAL" })),
                )
              }
            >
              <FileTextIcon /> Save draft
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!content.trim()}
              onClick={() =>
                onAction(() => evaluateProposalTrackAction(form()))
              }
            >
              Evaluate proposal
            </Button>
            <Button
              type="button"
              disabled={!content.trim()}
              onClick={() =>
                onAction(() =>
                  saveProposalTrackAction(
                    form({ source: "MANUAL", approve: "true" }),
                  ),
                )
              }
            >
              <CheckCircle2Icon /> Approve for architecture
            </Button>
          </div>
          {brief ? (
            <section
              aria-live="polite"
              className="rounded-md border bg-muted/20 p-4"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">
                    {selected.label} working brief
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Approved context selected for this development specialty.
                  </p>
                </div>
                <CopyButton
                  ariaLabel={`Copy ${selected.label} working brief`}
                  value={brief}
                />
              </div>
              <p
                className="mt-3 whitespace-pre-wrap text-sm leading-6"
                dir="auto"
              >
                {brief}
              </p>
            </section>
          ) : null}
          {selected.evaluationSummary ? (
            <div className="rounded-md border bg-muted/20 p-3 text-sm" dir="auto">
              <span className="font-medium">
                {statusLabel(selected.evaluationStatus)}.{" "}
              </span>
              {selected.evaluationSummary}
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}

function ArchitectureStage({
  data,
  onAction,
}: {
  data: ProposalWorkflowData;
  onAction: RunAction;
}) {
  const [slides, setSlides] = useState<ProposalSlide[]>(data.slides);
  const approved = data.tracks.filter((track) => track.approved).length;
  const reorder = (index: number, direction: -1 | 1) => {
    const copy = [...slides];
    const target = index + direction;
    if (target < 0 || target >= copy.length) return;
    [copy[index], copy[target]] = [copy[target], copy[index]];
    setSlides(copy.map((slide, idx) => ({ ...slide, position: idx + 1 })));
  };
  const save = () =>
    onAction(() =>
      saveProposalSlidesAction({ campaignId: data.campaignId, slides }),
    );
  if (!data.architectureVersion)
    return (
      <div className="rounded-lg border bg-card p-6">
        <h2 className="text-lg font-semibold">
          Create the Proposal Architecture
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          The agent will turn approved department proposals into an ordered
          slide plan, with exact client-facing copy and a visual brief for each
          slide. It cannot introduce unsupported claims.
        </p>
        <p className="mt-4 text-sm">
          {approved} approved department proposal{approved === 1 ? "" : "s"}{" "}
          available.
        </p>
        <Button
          className="mt-5"
          disabled={!approved}
          onClick={() =>
            onAction(() => buildProposalArchitectureAction(data.campaignId))
          }
        >
          <SparklesIcon /> Build proposed architecture
        </Button>
      </div>
    );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Proposal Architecture</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Edit exact slide copy, remove a department from the deck, and set
            its narrative order before confirmation.
          </p>
        </div>
        {data.architectureFrozen ? (
          <Badge>Architecture frozen</Badge>
        ) : (
          <div className="flex gap-2">
            <Button variant="outline" onClick={save}>
              Save changes
            </Button>
            <Button
              onClick={() =>
                onAction(
                  () => freezeProposalArchitectureAction(data.campaignId),
                  "VISUALS",
                )
              }
            >
              Confirm architecture
            </Button>
          </div>
        )}
      </div>
      <div className="space-y-3">
        {slides.map((slide, index) => (
          <article className="rounded-lg border bg-card p-4" key={slide.id}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Badge variant="outline">
                  {String(slide.position).padStart(2, "0")}
                </Badge>
                <span className="text-sm text-muted-foreground">
                  {slide.narrativeRole}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-2 text-xs">
                  <input
                    checked={slide.included}
                    disabled={data.architectureFrozen}
                    onChange={(event) =>
                      setSlides((current) =>
                        current.map((item) =>
                          item.id === slide.id
                            ? { ...item, included: event.target.checked }
                            : item,
                        ),
                      )
                    }
                    type="checkbox"
                  />{" "}
                  Include
                </label>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={data.architectureFrozen || index === 0}
                  onClick={() => reorder(index, -1)}
                >
                  ↑
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={
                    data.architectureFrozen || index === slides.length - 1
                  }
                  onClick={() => reorder(index, 1)}
                >
                  ↓
                </Button>
              </div>
            </div>
            <div className="mt-4 grid gap-3">
              <Input
                dir="auto"
                aria-label={`Slide ${slide.position} title`}
                disabled={data.architectureFrozen}
                value={slide.title}
                onChange={(event) =>
                  setSlides((current) =>
                    current.map((item) =>
                      item.id === slide.id
                        ? { ...item, title: event.target.value }
                        : item,
                    ),
                  )
                }
              />
              <Textarea
                dir="auto"
                aria-label={`Slide ${slide.position} body`}
                disabled={data.architectureFrozen}
                value={slide.body}
                onChange={(event) =>
                  setSlides((current) =>
                    current.map((item) =>
                      item.id === slide.id
                        ? { ...item, body: event.target.value }
                        : item,
                    ),
                  )
                }
              />
              <Textarea
                dir="auto"
                aria-label={`Slide ${slide.position} visual brief`}
                disabled={data.architectureFrozen}
                value={slide.visualBrief}
                onChange={(event) =>
                  setSlides((current) =>
                    current.map((item) =>
                      item.id === slide.id
                        ? { ...item, visualBrief: event.target.value }
                        : item,
                    ),
                  )
                }
              />
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

function BrandLogoUpload({
  campaignId,
  onAction,
  url,
}: {
  campaignId: string;
  onAction: RunAction;
  url: string | null;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const save = async (file: File) => {
    const body = new FormData();
    body.set("kind", "brand");
    body.set("file", file);
    const response = await fetch(
      `/api/campaign-studio/${campaignId}/proposal/logo`,
      { method: "POST", body },
    );
    const result = await response.json().catch(() => ({
      ok: false,
      message: "Logo upload could not be completed.",
    }));
    return {
      ok: Boolean(result.ok),
      message:
        typeof result.message === "string"
          ? result.message
          : "Logo upload could not be completed.",
    };
  };
  return (
    <section
      className="flex min-h-20 items-center justify-between gap-4 rounded-lg border bg-card px-4 py-3"
      aria-label="Brand logo upload"
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className="grid size-12 shrink-0 place-items-center rounded-md border bg-muted/30">
          {url ? (
            <img
              alt="Brand logo"
              className="h-8 w-9 object-contain"
              src={url}
            />
          ) : (
            <ImageIcon className="size-4 text-muted-foreground" />
          )}
        </div>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">Brand logo</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            PNG for the final proposal
          </p>
        </div>
      </div>
      <input
        accept="image/png"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onAction(() => save(file));
          event.currentTarget.value = "";
        }}
        ref={inputRef}
        type="file"
      />
      <Button
        onClick={() => inputRef.current?.click()}
        size="sm"
        type="button"
        variant="outline"
      >
        <UploadIcon /> {url ? "Replace brand logo" : "Upload brand logo"}
      </Button>
    </section>
  );
}

function VisualsStage({
  data,
  onAction,
}: {
  data: ProposalWorkflowData;
  onAction: RunAction;
}) {
  const included = data.slides.filter((slide) => slide.included);
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold">Slide Visual Build</h2>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          The image model turns each approved slide meaning into a visual story
          using the approved visual system. It never creates text, logos or
          watermarks; final rendering adds the exact slide copy and approved
          logos.
        </p>
      </div>
      <BrandLogoUpload
        campaignId={data.campaignId}
        onAction={onAction}
        url={data.brandLogoUrl}
      />
      {!data.architectureFrozen ? (
        <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          Confirm Proposal Architecture before generating slide visuals.
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {included.map((slide) => (
            <article
              className="overflow-hidden rounded-lg border bg-card"
              key={slide.id}
            >
              {slide.visualUrl ? (
                <img
                  alt={`Visual background for ${slide.title}`}
                  className="aspect-video w-full object-cover"
                  src={slide.visualUrl}
                />
              ) : (
                <div className="grid aspect-video place-items-center bg-muted text-sm text-muted-foreground">
                  Visual not generated
                </div>
              )}
              <div className="p-4">
                <p className="font-mono text-[10px] text-muted-foreground">
                  SLIDE {String(slide.position).padStart(2, "0")}
                </p>
                <h3 className="mt-1 font-semibold" dir="auto">{slide.title}</h3>
                <p className="mt-2 line-clamp-3 text-sm text-muted-foreground" dir="auto">
                  {slide.body}
                </p>
                <Button
                  className="mt-4"
                  onClick={() =>
                    onAction(() =>
                      generateProposalSlideVisualAction({
                        campaignId: data.campaignId,
                        slideId: slide.id,
                      }),
                    )
                  }
                  size="sm"
                >
                  <SparklesIcon />{" "}
                  {slide.visualUrl ? "Regenerate visual" : "Generate visual"}
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function PublishStage({
  data,
  onAction,
  publishedPath,
}: {
  data: ProposalWorkflowData;
  onAction: RunAction;
  publishedPath: string | null;
}) {
  const complete =
    data.architectureFrozen &&
    data.visualReady &&
    data.slides
      .filter((slide) => slide.included)
      .every((slide) => Boolean(slide.visualUrl));
  return (
    <div className="rounded-lg border bg-card p-6">
      <LayoutPanelTopIcon className="size-6" />
      <h2 className="mt-3 text-lg font-semibold">Review & Publish</h2>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        The final renderer composes the exact frozen slide copy, approved visual
        background and brand system into the client-facing proposal.
      </p>
      <div className="mt-5 rounded-md border bg-muted/20 p-4 text-sm">
        {complete
          ? "All content is ready for final rendering."
          : "Confirm the architecture, save the brand logo and generate one selected visual for every included slide before publishing."}
      </div>
      <Button
        className="mt-5"
        disabled={!complete}
        onClick={() =>
          onAction(() => publishProposalWorkflowAction(data.campaignId))
        }
      >
        Publish secure proposal link
      </Button>
      {publishedPath ? (
        <a
          className="ml-3 inline-flex text-sm font-medium text-primary underline underline-offset-4"
          href={publishedPath}
          rel="noreferrer"
          target="_blank"
        >
          Open public proposal
        </a>
      ) : null}
      <p className="mt-4 text-xs text-muted-foreground">
        The public link contains only the final deck. PDF export is
        intentionally kept separate until the production PDF renderer is
        connected.
      </p>
    </div>
  );
}
