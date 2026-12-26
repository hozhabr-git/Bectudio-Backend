"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { autosaveCreativeBriefSectionsAction } from "@/features/campaign-studio/creative-ideation/actions";
import type { CreativeBriefSection, CreativeBriefSectionKey } from "@/features/campaign-studio/creative-ideation/types";

type SaveStatus = "idle" | "queued" | "saving" | "saved" | "error";

export function useCreativeAutosaveQueue({
  campaignId,
  initialSections,
}: {
  campaignId: string;
  initialSections: CreativeBriefSection[];
}) {
  const initial = useMemo(
    () => Object.fromEntries(initialSections.map((section) => [section.key, section.content])) as Record<CreativeBriefSectionKey, string>,
    [initialSections],
  );
  const [values, setValues] = useState(initial);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const queued = useRef(new Map<CreativeBriefSectionKey, string>());
  const timer = useRef<number | null>(null);
  const storageKey = `bextudio:creative-brief:${campaignId}`;

  const flush = useCallback(async () => {
    const batch = Array.from(queued.current, ([sectionKey, content]) => ({ sectionKey, content }));
    if (!batch.length) return;
    queued.current.clear();
    setSaveStatus("saving");
    const result = await autosaveCreativeBriefSectionsAction({ campaignId, sections: batch });
    if (!result.ok) {
      batch.forEach((entry) => queued.current.set(entry.sectionKey, entry.content));
      setSaveStatus("error");
      return;
    }
    try { window.localStorage.removeItem(storageKey); } catch {}
    setSaveStatus("saved");
  }, [campaignId, storageKey]);

  const update = useCallback(
    (sectionKey: CreativeBriefSectionKey, content: string) => {
      setValues((current) => ({ ...current, [sectionKey]: content }));
      queued.current.set(sectionKey, content);
      setSaveStatus("queued");
      try {
        const next = { ...values, [sectionKey]: content };
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {}
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), 350);
    },
    [flush, storageKey, values],
  );

  useEffect(() => {
    try {
      const recovered = JSON.parse(window.localStorage.getItem(storageKey) ?? "null") as Record<string, unknown> | null;
      if (recovered) {
        for (const section of initialSections) {
          const content = recovered[section.key];
          if (typeof content === "string" && content !== section.content) {
            queued.current.set(section.key, content);
          }
        }
        if (queued.current.size) {
          window.queueMicrotask(() => {
            setValues((current) => ({ ...current, ...(recovered as Partial<Record<CreativeBriefSectionKey, string>>) }));
            setSaveStatus("queued");
            void flush();
          });
        }
      }
    } catch {}
  }, [flush, initialSections, storageKey]);

  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);

  return { values, update, flush, saveStatus };
}
