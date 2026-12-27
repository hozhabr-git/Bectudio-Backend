"use client";

import { useState } from "react";

import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n/locale-provider";

type CanvasFile = {
  id: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
  hasText: boolean;
};

type CanvasPart = {
  id: string;
  name: string;
  files: CanvasFile[];
};

type Canvas = {
  id: string;
  name: string;
  parts: CanvasPart[];
};

type PartInfo = {
  id: string;
  name: string;
  canvasName: string;
  files: Array<CanvasFile & { text: string | null }>;
};

export function BrainCanvasInfo({
  brandId,
  canvas,
}: {
  brandId: string;
  canvas: Canvas | null;
}) {
  const { t } = useI18n();
  const [openPartId, setOpenPartId] = useState("");
  const [partInfo, setPartInfo] = useState<PartInfo | null>(null);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function openPart(part: CanvasPart) {
    if (openPartId === part.id) {
      setOpenPartId("");
      setPartInfo(null);
      return;
    }
    setPending(true);
    setOpenPartId(part.id);
    const result = await api<PartInfo>(`brands/${brandId}/brain/canvas/parts/${part.id}`, {
      headers: { "X-Brand-Id": brandId },
    });
    setPending(false);
    if (!result.ok || !result.data) {
      setPartInfo(null);
      setMessage(result.message || t("brain.partFailed"));
      return;
    }
    setMessage("");
    setPartInfo(result.data);
  }

  if (!canvas) {
    return <p className="text-sm text-muted-foreground">{t("brain.noCanvas")}</p>;
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{canvas.name}</p>
      {canvas.parts.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("brain.noParts")}</p>
      ) : (
        <ul className="space-y-3">
          {canvas.parts.map((part) => (
            <li className="rounded-xl border border-border p-4" key={part.id}>
              <button
                className="flex w-full items-center justify-between gap-3 text-start"
                onClick={() => void openPart(part)}
                type="button"
              >
                <span className="font-medium">{part.name}</span>
                <span className="text-sm text-muted-foreground">
                  {part.files.length} {part.files.length === 1 ? t("brain.file") : t("brain.files")}
                </span>
              </button>
              {openPartId === part.id ? (
                <div className="mt-4 space-y-3">
                  {pending && !partInfo ? (
                    <p className="text-sm text-muted-foreground">{t("brain.loadingPart")}</p>
                  ) : null}
                  {partInfo?.id === part.id
                    ? partInfo.files.map((file) => (
                        <article className="rounded-lg border border-border p-3" key={file.id}>
                          <p className="font-medium">{file.fileName}</p>
                          <p className="mt-1 text-sm text-muted-foreground">
                            {file.mimeType} · {Math.max(1, Math.round(file.byteSize / 1024))} KB
                          </p>
                          {file.text ? (
                            <pre className="mt-3 whitespace-pre-wrap text-sm leading-6">{file.text}</pre>
                          ) : (
                            <p className="mt-3 text-sm text-muted-foreground">
                              {t("brain.noExtractedText")}
                            </p>
                          )}
                        </article>
                      ))
                    : null}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
    </div>
  );
}
