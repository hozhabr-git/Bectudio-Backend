"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Tabs } from "radix-ui";
import { Plus, FileText, Music2, X, Upload } from "lucide-react";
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
  categoryTabs = false,
}: {
  brandId: string;
  canEdit: boolean;
  categoryTabs?: boolean;
}) {
  const { locale } = useI18n(),
    fa = locale === "fa";
  const [category, setCategory] = useState<BrainAttachmentKind | "all">("all");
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
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);
  function clearFile() {
    setSelectedFile(null);
    setPreviewUrl("");
    if (file.current) file.current.value = "";
  }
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
    clearFile();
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
            questionId: editing.questionId,
            revision: editing.revision,
          }),
        };
      else {
        const chosen = selectedFile;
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
        result = await response.json().catch(() => null);
      if (!response.ok || !result?.id)
        throw new Error(result?.message || (fa ? "ذخیرهٔ پیوست انجام نشد. دوباره تلاش کنید." : "Could not save the attachment. Please try again."));
      setItems((current) =>
        editing
          ? current.map((item) => (item.id === editing.id ? result : item))
          : [result, ...current],
      );
      if (categoryTabs && category !== "all") setCategory(result.kind);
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
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.message || (fa ? "حذف پیوست انجام نشد. دوباره تلاش کنید." : "Could not delete the attachment. Please try again."));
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
  const visibleItems = categoryTabs && category !== "all" ? items.filter(item => item.kind === category) : items;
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
          {!editing && (
            <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
              <div className="space-y-1">
                <p className="text-sm font-medium">{fa ? "فایل مرجع" : "Reference file"}</p>
                <p id={`reference-file-help-${brandId}`} className="text-xs leading-6 text-muted-foreground">
                  {fa ? "PDF، Word، متن، تصویر یا صدا · هر فایل تا ۱۰ مگابایت" : "PDF, Word, text, image or audio · up to 10 MB per file"}
                </p>
              </div>
              <input
                aria-label={fa ? "فایل مرجع" : "Reference file"}
                aria-describedby={`reference-file-help-${brandId}`}
                ref={file}
                type="file"
                disabled={pending || recording}
                className="sr-only"
                tabIndex={-1}
                accept=".pdf,.docx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp,.mp3,.wav,.m4a,.ogg,.webm,.flac"
                onChange={(event) => {
                  const chosen = event.target.files?.[0];
                  if (!chosen) return;
                  setError("");
                  setNotice("");
                  clearFile();
                  if (chosen.size > 10 * 1024 * 1024) {
                    setError(fa ? "حداکثر حجم فایل ۱۰ مگابایت است." : "Maximum file size is 10 MB.");
                    return;
                  }
                  setSelectedFile(chosen);
                  if (chosen.type.startsWith("image/")) setPreviewUrl(URL.createObjectURL(chosen));
                }}
              />
              <div className="flex items-stretch gap-3">
                <button
                  type="button"
                  disabled={pending || recording}
                  onClick={() => file.current?.click()}
                  className="flex size-24 shrink-0 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-primary/40 bg-primary/5 px-2 py-4 text-primary transition-colors hover:border-primary hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                >
                  <Plus className="size-7" aria-hidden="true" />
                  <span className="text-xs font-medium">{selectedFile ? (fa ? "تغییر فایل" : "Change file") : (fa ? "افزودن فایل" : "Add file")}</span>
                </button>
                <div aria-live="polite" className="relative size-24 shrink-0 rounded-xl border border-border bg-background p-2">
                  {selectedFile ? (
                    <div className="flex h-full items-center justify-center">
                      {selectedFile.type.startsWith("image/") && previewUrl ? (
                        <Image unoptimized src={previewUrl} alt={fa ? "پیش‌نمایش فایل انتخاب‌شده" : "Selected file preview"} width={80} height={80} className="size-full rounded-lg object-contain" />
                      ) : (
                        <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                          {selectedFile.type.startsWith("audio/") ? <Music2 aria-hidden="true" /> : <FileText aria-hidden="true" />}
                        </div>
                      )}
                      <button type="button" disabled={pending || recording} onClick={clearFile} aria-label={fa ? "حذف فایل انتخاب‌شده" : "Remove selected file"} className="absolute -end-2 -top-2 rounded-full border border-border bg-background p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50">
                        <X className="size-4" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-muted-foreground">
                      <Upload className="size-5" aria-hidden="true" />
                      <p className="text-xs leading-5">{fa ? "پیش‌نمایش فایل" : "File preview"}</p>
                    </div>
                  )}
                </div>
              </div>
              {selectedFile && (
                <div className="min-w-0 space-y-1">
                  <p dir="auto" className="break-all text-sm font-medium text-foreground">{selectedFile.name}</p>
                  <p className="text-xs text-muted-foreground"><span dir="ltr" className="inline-block">{selectedFile.size < 1024 * 1024 ? `${Math.max(1, Math.ceil(selectedFile.size / 1024))} KB` : `${(selectedFile.size / (1024 * 1024)).toFixed(1)} MB`}</span></p>
                </div>
              )}
            </div>
          )}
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
      <Tabs.Root value={category} onValueChange={value => setCategory(value as BrainAttachmentKind | "all")} dir={fa ? "rtl" : "ltr"}>
        {categoryTabs && <Tabs.List aria-label={fa ? "نوع پیوست" : "Attachment category"} className="mb-5 flex flex-wrap gap-2 rounded-2xl bg-muted/50 p-2">
          {(["all", ...brainAttachmentKinds] as const).map(value => <Tabs.Trigger key={value} value={value} className="min-h-10 rounded-xl px-3 py-2 text-sm data-[state=active]:bg-background data-[state=active]:font-semibold data-[state=active]:shadow-sm">
            {value === "all" ? (fa ? "همه پیوست‌ها" : "All attachments") : value === "logo" ? (fa ? "لوگو و آیکون" : "Logos & icons") : label(value)} <span className="ms-1 text-xs text-muted-foreground">({value === "all" ? items.length : items.filter(item => item.kind === value).length})</span>
          </Tabs.Trigger>)}
        </Tabs.List>}
        <Tabs.Content value={category}>
        {loaded && items.length > 0 && !visibleItems.length && <p className="rounded-xl border p-6 text-sm text-muted-foreground">{fa ? "در این دسته پیوستی ثبت نشده است." : "No attachments in this category."}</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        {visibleItems.map((item) => (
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
                    clearFile();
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
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}
