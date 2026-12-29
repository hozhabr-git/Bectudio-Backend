"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MarkdownContent } from "@/components/markdown/MarkdownContent";
import { VoiceTextarea } from "@/features/questionnaire/components/VoiceTextarea";
import { useI18n } from "@/lib/i18n/locale-provider";
import {
  attachmentKindLabels,
  brainAttachmentKinds,
  type BrainAttachment,
  type BrainAttachmentKind,
} from "./types";
export function BrainAttachments({
  brandId,
  canEdit,
}: {
  brandId: string;
  canEdit: boolean;
}) {
  const { locale } = useI18n(),
    fa = locale === "fa";
  const endpoint = `/api/brain/attachments/${brandId}`;
  const [items, setItems] = useState<BrainAttachment[]>([]),
    [loaded, setLoaded] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [title, setTitle] = useState(""),
    [kind, setKind] = useState<BrainAttachmentKind>("reference"),
    [description, setDescription] = useState("");
  const [editing, setEditing] = useState<BrainAttachment | null>(null),
    [pending, setPending] = useState(false),
    [recording, setRecording] = useState(false),
    [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null),
    editor = useRef<HTMLFormElement>(null);
  useEffect(() => {
    let active = true;
    fetch(endpoint, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Load failed");
        const data = await response.json();
        if (!Array.isArray(data)) throw new Error("Invalid attachment list");
        return data;
      })
      .then((data) => {
        if (active) {
          setItems(data);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (active)
          setError(
            fa
              ? "دریافت پیوست‌ها انجام نشد. صفحه را تازه‌سازی کنید."
              : "Could not load attachments. Refresh this page.",
          );
      });
    return () => {
      active = false;
    };
  }, [endpoint, fa]);
  function reset() {
    setEditing(null);
    setTitle("");
    setKind("reference");
    setDescription("");
    if (file.current) file.current.value = "";
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    setNotice("");
    try {
      let init: RequestInit;
      if (editing)
        init = {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            kind,
            description,
            questionId: null,
            revision: editing.revision,
          }),
        };
      else {
        const chosen = file.current?.files?.[0];
        if (!chosen)
          throw new Error(fa ? "فایل را انتخاب کنید." : "Choose a file.");
        if (chosen.size > 10 * 1024 * 1024)
          throw new Error(
            fa
              ? "حداکثر حجم فایل ۱۰ مگابایت است."
              : "Maximum file size is 10 MB.",
          );
        const form = new FormData();
        form.set("title", title);
        form.set("kind", kind);
        form.set("description", description);
        form.set("file", chosen);
        init = { method: "POST", body: form };
      }
      const response = await fetch(
          editing ? `${endpoint}/${editing.id}` : endpoint,
          init,
        ),
        result = await response.json();
      if (!response.ok) throw new Error(result.message);
      setItems((current) =>
        editing
          ? current.map((item) => (item.id === editing.id ? result : item))
          : [result, ...current],
      );
      reset();
      setNotice(
        fa
          ? "پیوست ذخیره شد؛ گفتگو و استودیوها اکنون به آن دسترسی دارند."
          : "Saved. Brain chat and studios can now use this reference.",
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Save failed");
    } finally {
      setPending(false);
    }
  }
  async function remove(item: BrainAttachment) {
    setPending(true);
    setError("");
    try {
      const response = await fetch(
        `${endpoint}/${item.id}?revision=${item.revision}`,
        { method: "DELETE" },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      setItems((current) => current.filter((row) => row.id !== item.id));
      setConfirmDelete(null);
      if (editing?.id === item.id) reset();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Delete failed");
    } finally {
      setPending(false);
    }
  }
  const label = (value: BrainAttachmentKind) =>
    attachmentKindLabels[value][fa ? "fa" : "en"];
  return (
    <div dir={fa ? "rtl" : "ltr"} className="space-y-6 text-start">
      <div>
        <h2 className="text-2xl font-semibold">
          {fa ? "پیوست‌ها و مراجع مغز برند" : "Brain attachments & references"}
        </h2>
        <p className="mt-2 text-sm leading-8 text-muted-foreground">
          {fa
            ? "کاراکتر، لوگو، عکس محصول، پترن، ابعاد یا سند را با عنوان به مراجع برند اضافه کنید. این اطلاعات در اختیار مغز برند و استودیوها قرار می‌گیرند. برای استفاده از تصویر در استودیو، عنوان آن را در درخواست بنویسید."
            : "Add titled characters, logos, product images, patterns, dimensions or documents as brand references. The Brain and studios use this information. Mention an image’s title in a studio request to select it."}
        </p>
      </div>
      {canEdit && (
        <form
          ref={editor}
          onSubmit={(event) => void submit(event)}
          className="space-y-4 rounded-2xl border bg-background p-5"
        >
          <h3 className="font-semibold">
            {editing
              ? fa
                ? "ویرایش مشخصات پیوست"
                : "Edit reference details"
              : fa
                ? "افزودن مرجع به مغز برند"
                : "Add a Brain reference"}
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-sm">
              <span>{fa ? "عنوان پیوست" : "Reference title"}</span>
              <Input
                required
                maxLength={200}
                disabled={pending || recording}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={
                  fa
                    ? "مثلاً: لوگوی اصلی نظری"
                    : "For example: Nazari primary logo"
                }
              />
            </label>
            <label className="space-y-2 text-sm">
              <span>{fa ? "نوع مرجع" : "Reference type"}</span>
              <select
                className="block h-10 w-full rounded-md border bg-background px-3"
                disabled={pending || recording}
                value={kind}
                onChange={(event) =>
                  setKind(event.target.value as BrainAttachmentKind)
                }
              >
                {brainAttachmentKinds.map((value) => (
                  <option key={value} value={value}>
                    {label(value)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label
            className="block text-sm"
            htmlFor={`reference-description-${brandId}`}
          >
            {fa
              ? "توضیح صاحب برند، کاربرد و ابعاد"
              : "Owner description, use and dimensions"}
          </label>
          <VoiceTextarea
            id={`reference-description-${brandId}`}
            value={description}
            onValueChange={setDescription}
            onRecordingChange={setRecording}
            maxLength={8000}
            rows={4}
            disabled={pending}
          />
          {!editing && (
            <label className="block space-y-2 text-sm">
              <span>{fa ? "فایل مرجع" : "Reference file"}</span>
              <input
                aria-label={fa ? "فایل مرجع" : "Reference file"}
                ref={file}
                required
                type="file"
                disabled={pending || recording}
                className="block max-w-full"
                accept=".pdf,.docx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp,.mp3,.wav,.m4a,.ogg,.webm,.flac"
              />
              <span className="block text-xs text-muted-foreground">
                {fa
                  ? "PDF، Word، متن، تصویر یا صدا · هر فایل تا ۱۰ مگابایت"
                  : "PDF, Word, text, image or audio · up to 10 MB per file"}
              </span>
            </label>
          )}
          <div className="flex justify-center gap-3">
            <Button disabled={pending || recording || !title.trim()}>
              {pending
                ? fa
                  ? "در حال خواندن و ذخیره…"
                  : "Reading and saving…"
                : fa
                  ? "ذخیره در مغز برند"
                  : "Save to Brain"}
            </Button>
            {editing && (
              <Button
                type="button"
                variant="outline"
                disabled={pending || recording}
                onClick={reset}
              >
                {fa ? "انصراف" : "Cancel"}
              </Button>
            )}
          </div>
        </form>
      )}
      {notice && (
        <p role="status" className="rounded-xl bg-muted p-4 text-sm">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {!loaded && !error && (
        <p role="status">
          {fa ? "در حال دریافت پیوست‌ها…" : "Loading references…"}
        </p>
      )}
      {loaded && !items.length && (
        <p className="rounded-xl border p-6 text-sm text-muted-foreground">
          {fa
            ? "هنوز پیوستی به مغز برند اضافه نشده است."
            : "No Brain attachments yet."}
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {items.map((item) => (
          <article
            key={item.id}
            className="min-w-0 space-y-3 rounded-2xl border bg-background p-5"
          >
            {item.file.mimeType.startsWith("image/") && (
              <Image
                unoptimized
                src={`${endpoint}/${item.id}/file`}
                alt={item.title}
                width={480}
                height={260}
                className="h-48 w-full rounded-xl bg-muted object-contain"
              />
            )}
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="font-semibold">{item.title}</h3>
              <span className="rounded-full bg-muted px-3 py-1 text-xs">
                {label(item.kind)}
              </span>
            </div>
            {item.description && (
              <MarkdownContent markdown={item.description} />
            )}
            <a
              className="block text-sm underline underline-offset-4"
              href={`${endpoint}/${item.id}/file`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {item.file.name}
            </a>
            <details className="text-sm">
              <summary className="cursor-pointer text-muted-foreground">
                {fa
                  ? "متن و برداشت استخراج‌شده از فایل"
                  : "Extracted text and image observations"}
              </summary>
              <div className="mt-3 max-h-80 overflow-auto">
                <MarkdownContent markdown={item.extractedText} />
              </div>
            </details>
            {canEdit && (
              <div className="flex flex-wrap justify-center gap-2 border-t pt-3">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={pending || recording}
                  onClick={() => {
                    setEditing(item);
                    setTitle(item.title);
                    setKind(item.kind);
                    setDescription(item.description);
                    setError("");
                    setNotice("");
                    editor.current?.scrollIntoView?.({ behavior: "smooth" });
                  }}
                >
                  {fa ? "ویرایش" : "Edit"}
                </Button>
                {confirmDelete === item.id ? (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={pending || recording}
                      onClick={() => void remove(item)}
                    >
                      {fa ? "تأیید حذف" : "Confirm deletion"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setConfirmDelete(null)}
                    >
                      {fa ? "انصراف" : "Cancel"}
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={pending || recording}
                    onClick={() => setConfirmDelete(item.id)}
                  >
                    {fa ? "حذف" : "Delete"}
                  </Button>
                )}
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
