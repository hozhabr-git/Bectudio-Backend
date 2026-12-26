"use client";

import { useRef, useState, type PointerEvent } from "react";
import { XIcon } from "lucide-react";

export type RegionCommentDraft = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  comment: string;
  confirmed: boolean;
};

const MAX_REGION_COMMENTS = 6;
const MIN_DRAW = 0.03;

type DragBox = {
  startX: number;
  startY: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

export function ImageRegionEditor({
  src,
  comments,
  onChange,
}: {
  src: string;
  comments: RegionCommentDraft[];
  onChange: (comments: RegionCommentDraft[]) => void;
}) {
  const [activeId, setActiveId] = useState<string | null>(
    comments.at(-1)?.id ?? null,
  );
  const [drag, setDrag] = useState<DragBox | null>(null);
  const dragRef = useRef<DragBox | null>(null);

  function pointFrom(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: clampUnit((event.clientX - rect.left) / rect.width),
      y: clampUnit((event.clientY - rect.top) / rect.height),
    };
  }

  function startDraw(event: PointerEvent<HTMLDivElement>) {
    if (comments.length >= MAX_REGION_COMMENTS) return;
    if ((event.target as HTMLElement).closest("[data-region-ui]")) return;
    const point = pointFrom(event);
    if (!point) return;
    const next = {
      startX: point.x,
      startY: point.y,
      x: point.x,
      y: point.y,
      width: 0,
      height: 0,
    };
    dragRef.current = next;
    setDrag(next);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* jsdom has no pointer capture */
    }
  }

  function moveDraw(event: PointerEvent<HTMLDivElement>) {
    const current = dragRef.current;
    if (!current) return;
    const point = pointFrom(event);
    if (!point) return;
    const next = {
      ...current,
      x: Math.min(current.startX, point.x),
      y: Math.min(current.startY, point.y),
      width: Math.abs(point.x - current.startX),
      height: Math.abs(point.y - current.startY),
    };
    dragRef.current = next;
    setDrag(next);
  }

  function finishDraw() {
    const current = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (!current || (current.width < MIN_DRAW && current.height < MIN_DRAW)) return;
    const id = crypto.randomUUID();
    onChange([
      ...comments,
      {
        id,
        x: current.x,
        y: current.y,
        width: Math.max(current.width, MIN_DRAW),
        height: Math.max(current.height, MIN_DRAW),
        comment: "",
        confirmed: false,
      },
    ]);
    setActiveId(id);
  }

  function confirmComment(id: string) {
    const current = comments.find((item) => item.id === id);
    if (!current?.comment.trim()) return;
    onChange(
      comments.map((item) =>
        item.id === id ? { ...item, confirmed: true } : item,
      ),
    );
    setActiveId(null);
  }

  function updateComment(id: string, comment: string) {
    onChange(
      comments.map((item) => (item.id === id ? { ...item, comment } : item)),
    );
  }

  function closeComment() {
    setActiveId(null);
  }

  function removeComment(id: string) {
    const next = comments.filter((item) => item.id !== id);
    onChange(next);
    setActiveId((current) => (current === id ? null : current));
  }

  const activeIndex = comments.findIndex((comment) => comment.id === activeId);
  const activeComment = activeIndex >= 0 ? comments[activeIndex] : null;
  const savedComments = comments.filter(
    (comment) => comment.confirmed && comment.comment.trim(),
  );
  const showNoteColumn = savedComments.length > 0 || activeComment !== null;

  return (
    <div className="mb-2 w-full max-w-[920px] rounded-2xl border border-black/10 bg-white p-3">
      <p className="mb-2 text-sm">
        Draw on the picture to comment on an area. The next image keeps
        everything else and changes those spots.
      </p>
      <div className="flex items-start gap-3">
        <div
          className={
            showNoteColumn
              ? "relative inline-block max-w-[calc(100%-14rem)]"
              : "relative inline-block max-w-full"
          }
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            alt="Selected image preview"
            src={src}
            className="pointer-events-none block max-h-72 max-w-full rounded-lg"
          />
          <div
            role="application"
            aria-label="Draw on the picture"
            className="absolute inset-0 cursor-crosshair touch-none"
            onPointerDown={startDraw}
            onPointerMove={moveDraw}
            onPointerUp={finishDraw}
            onPointerCancel={finishDraw}
          />
          {drag && drag.width > 0 && drag.height > 0 ? (
            <div
              className="pointer-events-none absolute rounded-md border border-[#333] bg-white/10"
              style={boxStyle(drag)}
            />
          ) : null}
          {comments.map((comment, index) => {
            const active = comment.id === activeId;
            return (
              <div key={comment.id}>
                <button
                  type="button"
                  data-region-ui=""
                  aria-label={`Region ${index + 1}`}
                  aria-pressed={active}
                  className="absolute z-10 rounded-md border border-[#333] bg-white/10"
                  style={boxStyle(comment)}
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    setActiveId(comment.id);
                  }}
                />
                <span
                  className="pointer-events-none absolute z-10 flex size-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#333] bg-white/90 text-[10px] font-medium text-[#333]"
                  style={{
                    left: `${comment.x * 100}%`,
                    top: `${comment.y * 100}%`,
                  }}
                >
                  {index + 1}
                </span>
              </div>
            );
          })}
        </div>
        {showNoteColumn ? (
          <div data-region-ui="" className="flex w-52 shrink-0 flex-col gap-2">
            {savedComments.length > 0 ? (
              <ul className="flex max-h-40 flex-col gap-1 overflow-y-auto">
                {savedComments.map((comment) => {
                  const index = comments.findIndex((item) => item.id === comment.id);
                  return (
                    <li key={comment.id}>
                      <button
                        type="button"
                        aria-pressed={comment.id === activeId}
                        className="w-full rounded-md border border-[#333]/20 bg-white px-2 py-1.5 text-left text-[11px] text-[#333] hover:bg-black/5 aria-pressed:border-[#333]"
                        onClick={() => setActiveId(comment.id)}
                      >
                        <span className="mb-0.5 block font-medium">Area {index + 1}</span>
                        <span className="line-clamp-3">{comment.comment}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : null}
            {activeComment ? (
              <div className="flex flex-col">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#333]">
                    Area {activeIndex + 1}
                  </span>
                  <button
                    type="button"
                    aria-label={`Close area ${activeIndex + 1}`}
                    className="inline-flex size-5 items-center justify-center rounded-full text-[#333] hover:bg-black/5"
                    onClick={closeComment}
                  >
                    <XIcon className="size-3" />
                  </button>
                </div>
                <textarea
                  aria-label="Comment on this area"
                  autoFocus
                  className="min-h-28 w-full resize-none rounded-md border border-[#333] bg-white px-2 py-1 text-[11px] text-[#333] outline-none placeholder:text-[#333]/50"
                  maxLength={240}
                  rows={6}
                  value={activeComment.comment}
                  placeholder="What should change here?"
                  onChange={(event) =>
                    updateComment(activeComment.id, event.target.value)
                  }
                />
                <div className="mt-1.5 flex gap-1.5">
                  <button
                    type="button"
                    className="rounded-md border border-[#333] bg-white px-2 py-1 text-[11px] font-medium text-[#333] disabled:opacity-40"
                    disabled={!activeComment.comment.trim()}
                    onClick={() => confirmComment(activeComment.id)}
                  >
                    Confirm area
                  </button>
                  <button
                    type="button"
                    className="rounded-md border border-[#333] bg-white px-2 py-1 text-[11px] font-medium text-[#333]"
                    onClick={() => removeComment(activeComment.id)}
                  >
                    Delete area
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      {comments.length >= MAX_REGION_COMMENTS ? (
        <p className="mt-2 text-[11px] text-muted-foreground">
          You can comment on up to {MAX_REGION_COMMENTS} areas.
        </p>
      ) : null}
    </div>
  );
}

function boxStyle(box: { x: number; y: number; width: number; height: number }) {
  return {
    left: `${box.x * 100}%`,
    top: `${box.y * 100}%`,
    width: `${box.width * 100}%`,
    height: `${box.height * 100}%`,
  };
}

function clampUnit(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}
