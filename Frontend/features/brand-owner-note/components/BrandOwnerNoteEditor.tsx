"use client";

import { useEffect, useId, useRef, useState } from "react";
import { FileText, Upload, X } from "lucide-react";
import { MarkdownContent } from "@/components/markdown/MarkdownContent";
import { formatBrainAnswer } from "@/features/brand-world/answer-format";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { QuestionVoiceControl } from "@/features/questionnaire/components/QuestionVoiceControl";
import { useI18n } from "@/lib/i18n/locale-provider";
import type {
  OwnerNoteAttachment,
  OwnerNoteHistory,
  OwnerNoteRecord,
} from "../history-types";

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: "no-store" });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body)
    throw new Error(body?.message || "ذخیره انجام نشد؛ دوباره تلاش کنید.");
  return body as T;
}
export function BrandOwnerNoteEditor({
  brandId,
  initialNote,
  canEdit,
  initialHistory,
  compact = false,
  answerQuestion,
  onApplied,
}: {
  brandId: string;
  initialNote: string;
  canEdit: boolean;
  initialHistory?: OwnerNoteHistory;
  compact?: boolean;
  answerQuestion?: { id: string; questionText: string; orderIndex: number };
  onApplied?: (record: Pick<OwnerNoteRecord, "brandId" | "status" | "matches">) => void;
}) {
  const { locale } = useI18n();
  const fa = locale === "fa";
  const router = useRouter();
  const editorId = useId();
  const endpoint = `/api/owner-notes/${brandId}`;
  const [history, setHistory] = useState<OwnerNoteHistory>(
    initialHistory ?? { items: [], total: 0 },
  );
  const [note, setNote] = useState(initialNote);
  const [files, setFiles] = useState<File[]>([]);
  const [retained, setRetained] = useState<OwnerNoteAttachment[]>([]);
  const [editing, setEditing] = useState<OwnerNoteRecord | null>(null);
  const [source, setSource] = useState<OwnerNoteRecord["source"]>("text");
  const [pending, setPending] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const voiceBaseNoteRef = useRef(initialNote);
  const draftId = useRef<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (initialHistory || compact) return;
    let active = true;
    requestJson<OwnerNoteHistory>(endpoint)
      .then((result) => {
        if (active) setHistory(result);
      })
      .catch(() => {
        if (active)
          setError(
            fa
              ? "دریافت تاریخچه انجام نشد؛ صفحه را تازه‌سازی کنید."
              : "Could not load history. Refresh this page.",
          );
      });
    return () => {
      active = false;
    };
  }, [endpoint, initialHistory, fa, compact]);
  function voice(transcript: string) {
    const base = voiceBaseNoteRef.current.trimEnd();
    setNote(
      (transcript.trim()
        ? [base, transcript.trim()].filter(Boolean).join(" ")
        : base
      ).slice(0, 8000),
    );
    setSource(base ? "mixed" : "voice");
  }
  function clearEditor() {
    setNote(compact ? initialNote : "");
    setFiles([]);
    setRetained([]);
    setEditing(null);
    setSource("text");
    draftId.current = null;
    if (fileInput.current) fileInput.current.value = "";
  }
  async function extractFiles(uploads: File[]) {
    if (!uploads.length) return;
    setExtracting(true);
    setError("");
    setMessage("");
    try {
      const form = new FormData();
      for (const file of uploads) form.append("files", file);
      const result = await requestJson<{ text: string }>(`${endpoint}/extract`, { method: "POST", body: form });
      const next = [note.trimEnd(), result.text].filter(Boolean).join("\n\n");
      if (next.length > 8000) throw new Error(fa ? "مجموع نوشته و متن فایل بیش از ۸۰۰۰ نویسه است؛ فایل کوچک‌تری انتخاب کنید." : "The draft and file text exceed 8,000 characters. Choose a smaller file.");
      setNote(next);
      setSource("text");
      setMessage(fa ? "متن فایل به کادر نوشته اضافه شد؛ پیش از ارسال آن را بررسی و ویرایش کنید." : "File text added to your draft. Review and edit it before sending.");
    } catch (error) {
      setError(error instanceof Error ? error.message : (fa ? "خواندن فایل انجام نشد." : "Could not read the file."));
    } finally { setExtracting(false); }
  }
  function clearQuestionDraft() {
    clearEditor();
    setNote("");
    voiceBaseNoteRef.current = "";
    setError("");
    setMessage("");
  }
  function remember(record: OwnerNoteRecord) {
    setHistory((current) => {
      const exists = current.items.some((item) => item.id === record.id);
      return {
        total: current.total + (exists ? 0 : 1),
        items: exists
          ? current.items.map((item) => (item.id === record.id ? record : item))
          : [record, ...current.items],
      };
    });
    router.refresh();
  }
  async function save() {
    setPending(true);
    setError("");
    setMessage("");
    try {
      if (answerQuestion && !note.trim() && !files.length && !retained.length) {
        await requestJson<{ saved: boolean }>("/api/brain/answers", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ brandId, questionId: answerQuestion.id, value: "", expectedText: initialNote }),
        });
        clearQuestionDraft();
        setMessage(fa ? "پاسخ خالی ذخیره شد." : "Empty answer saved.");
        onApplied?.({ brandId, status: "APPLIED", matches: [{ questionId: answerQuestion.id, questionText: answerQuestion.questionText, text: "", before: initialNote, after: "", operation: "clear" }] });
        router.refresh();
        return;
      }
      draftId.current ??= crypto.randomUUID();
      const form = new FormData();
      form.set("id", editing?.id ?? draftId.current);
      form.set("revision", String(editing?.revision ?? 0));
      const submittedText = answerQuestion
        ? note.trim()
          ? `${fa ? `پاسخ سؤال ${answerQuestion.orderIndex} (${answerQuestion.questionText}) را با متن زیر جایگزین کن:` : `Replace answer ${answerQuestion.orderIndex} (${answerQuestion.questionText}) with the following answer:`}\n${note}`
          : `${fa ? `در پاسخ سؤال ${answerQuestion.orderIndex} (${answerQuestion.questionText}) از فایل پیوست استفاده کن.` : `Use the attached file to answer question ${answerQuestion.orderIndex} (${answerQuestion.questionText}).`}`
        : note;
      form.set("text", submittedText);
      form.set(
        "source",
        files.length || retained.length
          ? note.trim()
            ? "mixed"
            : "attachment"
          : source,
      );
      form.set(
        "keepAttachments",
        JSON.stringify(retained.map((item) => item.id)),
      );
      for (const file of files) form.append("files", file);
      const result = await requestJson<OwnerNoteRecord>(endpoint, {
        method: "POST",
        body: form,
      });
      remember(result);
      if (!answerQuestion) clearEditor();
      else if (result.status === "APPLIED" && result.brandId === brandId) {
        const savedAnswer = result.matches.find(match => match.questionId === answerQuestion.id);
        if (savedAnswer) {
          clearEditor();
          setNote(savedAnswer.after);
        }
        onApplied?.(result);
      }
      setMessage(
        result.reply ||
          (result.status === "APPLIED"
            ? fa
              ? `ملاحظه ذخیره شد و پاسخ ${result.matches.length.toLocaleString("fa-IR")} سؤال مرتبط به‌روز شد.`
              : `Saved and updated ${result.matches.length} related answers.`
            : result.status === "UNMATCHED"
              ? fa
                ? "ملاحظه ذخیره شد؛ سؤال مرتبطی با اطمینان کافی پیدا نشد و هیچ پاسخی تغییر نکرد."
                : "Saved. No confident question match was found; answers were unchanged."
              : fa
                ? "ملاحظه ذخیره شد. وضعیت پردازش را در تاریخچه ببینید."
                : "Saved. See the processing status in history."),
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Save failed");
    } finally {
      setPending(false);
    }
  }
  async function retry(record: OwnerNoteRecord) {
    setPending(true);
    setError("");
    try {
      remember(
        await requestJson<OwnerNoteRecord>(`${endpoint}/${record.id}`, {
          method: "POST",
        }),
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Processing failed");
    } finally {
      setPending(false);
    }
  }
  async function remove(record: OwnerNoteRecord) {
    setPending(true);
    setError("");
    try {
      await requestJson(
        `${endpoint}/${record.id}?revision=${record.revision}`,
        { method: "DELETE" },
      );
      setHistory((current) => ({
        total: current.total - 1,
        items: current.items.filter((item) => item.id !== record.id),
      }));
      if (editing?.id === record.id) clearEditor();
      setConfirmDelete(null);
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Delete failed");
    } finally {
      setPending(false);
    }
  }
  async function loadMore() {
    setPending(true);
    try {
      const more = await requestJson<OwnerNoteHistory>(
        `${endpoint}?offset=${history.items.length}`,
      );
      setHistory((current) => ({
        total: more.total,
        items: [
          ...current.items,
          ...more.items.filter(
            (item) => !current.items.some((old) => old.id === item.id),
          ),
        ],
      }));
    } catch {
      setError(fa ? "دریافت تاریخچه انجام نشد." : "Could not load history.");
    } finally {
      setPending(false);
    }
  }
  const statusText = (status: OwnerNoteRecord["status"]) =>
    ({
      APPLIED: fa ? "پاسخ‌ها به‌روز شد" : "Answers updated",
      UNMATCHED: fa ? "پاسخ داده شد؛ بدون تغییر" : "Replied · no changes",
      PENDING: fa ? "در انتظار پردازش" : "Pending",
      FAILED: fa ? "ذخیره شد؛ پردازش ناموفق" : "Saved · processing failed",
    })[status];
  return (
    <div className="space-y-8" dir={fa ? "rtl" : "ltr"}>
      {canEdit && (
        <div
          ref={editor}
          className={
            compact
              ? "space-y-4"
              : "space-y-4 rounded-2xl border bg-background p-4 sm:p-6"
          }
        >
          <div>
            <h3 className="text-lg font-semibold">
              {answerQuestion ? answerQuestion.questionText : editing
                ? fa
                  ? "ویرایش ملاحظه"
                  : "Edit consideration"
                : fa
                  ? "دستور تازه برای مغز برند"
                  : "New Brain command"}
            </h3>
            {!answerQuestion && <p className="mt-1 text-sm leading-7 text-muted-foreground">
              {fa
                ? "دستور بدهید، صحبت کنید یا فایل پیوست کنید؛ مثلاً «پاسخ سؤال ۷۳ را جایگزین کن»، «رنگ اصلی را آبی کن» یا «پاسخ سؤال ۱۰ را پاک کن». تغییرات در مغز برند اعمال و در تاریخچه ثبت می‌شوند."
                : "Type or dictate a command, or attach a file: replace an answer, change a brand decision, or clear a question. Changes apply to the Brain canvas and are recorded below."}
            </p>}
          </div>
          <Label htmlFor={`owner-note-${editorId}`}>
            {answerQuestion ? (fa ? "پاسخ شما" : "Your answer") : (fa ? "ملاحظات صاحب برند" : "Brand owner considerations")}
          </Label>
          <Textarea
            id={`owner-note-${editorId}`}
            dir={fa ? "rtl" : "ltr"}
            className="text-start"
            rows={7}
            maxLength={8000}
            value={note}
            readOnly={pending || extracting || recording}
            onChange={(event) => setNote(event.target.value)}
            placeholder={
              answerQuestion ? (fa ? "پاسخ خود را بنویسید…" : "Write your answer…") : fa
                ? "دستور خود را بنویسید یا پایین همین کادر فایل آپلود کنید؛ مثلاً: اطلاعات این فایل را به پاسخ‌های مرتبط اضافه کن…"
                : "Write a command or upload a file below; for example: Add the information in this file to the relevant answers…"
            }
          />
          <div
            className={
              compact
                ? "flex flex-wrap items-center justify-center gap-2"
                : "flex flex-wrap items-center justify-center gap-2"
            }
            role="group"
            aria-label={
              fa ? "ارسال دستور و ضبط صدا" : "Send command and record voice"
            }
          >
            <QuestionVoiceControl
              disabled={pending || extracting}
              onPartialTranscript={voice}
              onTranscript={voice}
              onStart={() => {
                voiceBaseNoteRef.current = note;
                setError("");
              }}
              onActiveChange={setRecording}
              preferLiveBrowser
            />
            <Button
              type="button"
              className={
                compact
                  ? "h-auto min-w-0 shrink whitespace-normal py-2"
                  : undefined
              }
              disabled={
                pending || extracting ||
                recording ||
                (!answerQuestion && !note.trim() && !files.length && !retained.length)
              }
              onClick={() => void save()}
            >
              {pending
                ? fa
                  ? "در حال بررسی و اجرای دستور…"
                  : "Applying command…"
                : !note.trim() && (files.length > 0 || retained.length > 0)
                  ? fa
                    ? "ارسال فایل و افزودن اطلاعات"
                    : "Send files and add information"
                  : fa
                    ? "ارسال و اجرای دستور"
                    : "Send and apply command"}
            </Button>
            {answerQuestion && (
              <Button type="button" variant="outline" disabled={pending || extracting || recording || (!note && !error && !message)} onClick={clearQuestionDraft}>
                <X aria-hidden="true" />
                {fa ? "پاک کردن پیش‌نویس" : "Clear draft"}
              </Button>
            )}
            {editing && (
              <Button
                type="button"
                variant="outline"
                disabled={pending || extracting || recording}
                onClick={clearEditor}
              >
                {fa ? "انصراف از ویرایش" : "Cancel editing"}
              </Button>
            )}
          </div>
          <div className="space-y-3 rounded-xl border border-dashed bg-muted/20 p-4">
            <div className="flex justify-center">
              <Button
                type="button"
                variant="outline"
                className="h-auto min-w-0 max-w-full shrink whitespace-normal py-3"
                disabled={
                  pending || extracting || recording || files.length + retained.length >= 3
                }
                onClick={() => fileInput.current?.click()}
                aria-describedby={`owner-files-help-${editorId}`}
              >
                <Upload aria-hidden="true" />
                {fa
                  ? "آپلود فایل و افزودن اطلاعات"
                  : "Upload files to add information"}
              </Button>
            </div>
            <input
              ref={fileInput}
              id={`owner-files-${editorId}`}
              aria-label={fa ? "افزودن پیوست" : "Add attachments"}
              className="hidden"
              type="file"
              multiple
              disabled={
                pending || extracting || recording || files.length + retained.length >= 3
              }
              accept=".pdf,.docx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp,.mp3,.wav,.m4a,.ogg,.webm,.flac"
              onChange={(event) => {
                const added = Array.from(event.target.files ?? []);
                event.target.value = "";
                if (!added.length) return;
                if (added.some((file) => !file.size)) {
                  setError(
                    fa
                      ? "فایل خالی قابل ارسال نیست."
                      : "Empty files cannot be uploaded.",
                  );
                  return;
                }
                const unique = added.filter(
                  (file, index) =>
                    ![...files, ...added.slice(0, index)].some(
                      (existing) =>
                        existing.name === file.name &&
                        existing.size === file.size &&
                        existing.lastModified === file.lastModified &&
                        existing.type === file.type,
                    ),
                );
                if (
                  files.length + unique.length + retained.length > 3 ||
                  unique.some((file) => file.size > 10 * 1024 * 1024)
                ) {
                  setError(
                    fa
                      ? "حداکثر ۳ فایل، هر فایل تا ۱۰ مگابایت."
                      : "Up to 3 files, 10 MB each.",
                  );
                  return;
                }
                void extractFiles(unique);
              }}
            />
            <p
              id={`owner-files-help-${editorId}`}
              className="text-sm leading-7 text-muted-foreground"
            >
              {extracting
                  ? (fa ? "در حال استخراج متن فایل…" : "Extracting file text…")
                  : (fa ? "متن فایل در کادر نوشته قرار می‌گیرد؛ آن را بررسی و ویرایش کنید و سپس ارسال کنید." : "File text appears in your draft. Review and edit it, then send.")}
            </p>
            <p className="text-xs leading-6 text-muted-foreground">
              {fa
                ? "PDF، Word، متن، تصویر یا صدا · حداکثر ۳ فایل، هر فایل ۱۰ مگابایت"
                : "PDF, Word, text, image or audio · 3 files, 10 MB each"}
            </p>
            {(files.length > 0 || retained.length > 0) && (
              <ul
                className="space-y-2"
                aria-label={fa ? "فایل‌های آماده ارسال" : "Files ready to send"}
              >
                {retained.map((item) => (
                  <li
                    className="flex items-center gap-2 rounded-lg border bg-background p-2 text-sm"
                    key={item.id}
                  >
                    <FileText className="size-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 flex-1 break-all" dir="auto">
                      {item.name}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`${fa ? "حذف پیوست" : "Remove attachment"}: ${item.name}`}
                      disabled={pending || extracting || recording}
                      onClick={() =>
                        setRetained((items) =>
                          items.filter((file) => file.id !== item.id),
                        )
                      }
                    >
                      <X aria-hidden="true" />
                    </Button>
                  </li>
                ))}
                {files.map((item, index) => (
                  <li
                    className="flex items-center gap-2 rounded-lg border bg-background p-2 text-sm"
                    key={`${item.name}-${index}`}
                  >
                    <FileText className="size-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 flex-1 break-all" dir="auto">
                      {item.name}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {(item.size / 1024 / 1024).toLocaleString(
                        fa ? "fa-IR" : "en-US",
                        { maximumFractionDigits: 2 },
                      )}{" "}
                      MB
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`${fa ? "حذف فایل" : "Remove file"}: ${item.name}`}
                      disabled={pending || extracting || recording}
                      onClick={() =>
                        setFiles((items) =>
                          items.filter((_, position) => position !== index),
                        )
                      }
                    >
                      <X aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
      {message && (
        <div
          role="status"
          className="rounded-xl border bg-muted/40 p-4 text-sm"
        >
          <MarkdownContent markdown={formatBrainAnswer(message)} />
        </div>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-destructive/40 p-4 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {!compact && (
        <section
          className="space-y-4"
          aria-label={fa ? "تاریخچه ملاحظات" : "Consideration history"}
        >
          <div>
            <h3 className="text-lg font-semibold">
              {fa ? "تاریخچه ملاحظات صاحب برند" : "Owner consideration history"}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                ({history.total.toLocaleString(fa ? "fa-IR" : "en-US")})
              </span>
            </h3>
            <p className="mt-1 text-xs leading-6 text-muted-foreground">
              {fa
                ? "ویرایش یا حذف ملاحظه، افزوده‌های همان ملاحظه را اصلاح می‌کند. پاسخ‌هایی که بعداً دستی بازنویسی شده‌اند حفظ می‌شوند."
                : "Editing or deleting a note updates its answer contributions. Answers manually rewritten afterward are preserved."}
            </p>
          </div>
          {!history.items.length && (
            <p className="rounded-xl border p-6 text-sm text-muted-foreground">
              {fa
                ? "هنوز ملاحظه‌ای ثبت نشده است."
                : "No considerations saved yet."}
            </p>
          )}
          {history.items.map((record) => (
            <article
              key={record.id}
              className="space-y-3 rounded-2xl border bg-background p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="rounded-full bg-muted px-3 py-1">
                  {statusText(record.status)}
                </span>
                <time
                  dateTime={record.createdAt}
                  className="text-muted-foreground"
                >
                  {new Date(record.createdAt).toLocaleString(
                    fa ? "fa-IR" : "en-US",
                    { timeZone: "Asia/Tehran" },
                  )}
                  {record.revision > 1
                    ? ` · ${fa ? "ویرایش" : "Revision"} ${record.revision}`
                    : ""}
                </time>
              </div>
              {record.text && (
                <p className="whitespace-pre-wrap break-words text-sm leading-7">
                  {record.text}
                </p>
              )}
              {!!record.attachments.length && (
                <ul className="space-y-1">
                  {record.attachments.map((item) => (
                    <li key={item.id}>
                      <a
                        className="text-sm underline underline-offset-4"
                        href={`${endpoint}/${record.id}/attachments/${item.id}`}
                        download
                      >
                        {item.name}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
              {record.reply && (
                <div className="rounded-xl bg-muted/40 p-3 text-sm">
                  <MarkdownContent markdown={formatBrainAnswer(record.reply)} />
                </div>
              )}
              {record.error && (
                <p className="text-sm text-destructive">{record.error}</p>
              )}
              {!!record.matches.length && (
                <div className="space-y-2 border-t pt-3">
                  <h4 className="text-sm font-medium">
                    {fa ? "سؤال‌های به‌روزشده" : "Updated questions"}
                  </h4>
                  {record.matches.map((match) => (
                    <details
                      key={match.questionId}
                      className="rounded-lg bg-muted/40 px-3 py-2"
                    >
                      <summary className="cursor-pointer text-sm">
                        {match.questionText}
                        {match.operation
                          ? ` · ${{ append: fa ? "افزودن" : "Append", replace: fa ? "جایگزینی" : "Replace", clear: fa ? "پاک کردن" : "Clear" }[match.operation]}`
                          : ""}
                      </summary>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-7">
                        {match.operation === "clear"
                          ? fa
                            ? "پاسخ این سؤال پاک شد."
                            : "This answer was cleared."
                          : match.text}
                      </p>
                    </details>
                  ))}
                </div>
              )}
              {record.attachments.length > 0 && record.sourceText && (
                <details className="text-sm">
                  <summary className="cursor-pointer text-muted-foreground">
                    {fa ? "متن استخراج‌شده" : "Extracted text"}
                  </summary>
                  <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap font-sans text-xs leading-6">
                    {record.sourceText}
                  </pre>
                </details>
              )}
              {canEdit && (
                <div className="flex flex-wrap gap-2 border-t pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pending || extracting || recording}
                    onClick={() => {
                      setEditing(record);
                      setNote(record.text);
                      setRetained(record.attachments);
                      setFiles([]);
                      setSource(record.source);
                      setError("");
                      setMessage("");
                      if (fileInput.current) fileInput.current.value = "";
                      editor.current?.scrollIntoView?.({
                        behavior: "smooth",
                        block: "start",
                      });
                    }}
                  >
                    {fa ? "ویرایش" : "Edit"}
                  </Button>
                  {["FAILED", "PENDING"].includes(record.status) && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={pending || extracting || recording}
                      onClick={() => void retry(record)}
                    >
                      {fa ? "تلاش مجدد برای تطبیق" : "Retry matching"}
                    </Button>
                  )}
                  {confirmDelete === record.id ? (
                    <>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={pending || extracting || recording}
                        onClick={() => void remove(record)}
                      >
                        {fa
                          ? "تأیید حذف ملاحظه و افزوده‌های آن"
                          : "Confirm deletion and remove contributions"}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmDelete(null)}
                      >
                        {fa ? "انصراف" : "Cancel"}
                      </Button>
                    </>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={pending || extracting || recording}
                      onClick={() => setConfirmDelete(record.id)}
                    >
                      {fa ? "حذف" : "Delete"}
                    </Button>
                  )}
                </div>
              )}
            </article>
          ))}
          {history.items.length < history.total && (
            <Button
              variant="outline"
              disabled={pending || extracting}
              onClick={() => void loadMore()}
            >
              {fa ? "نمایش ملاحظات بیشتر" : "Load more considerations"}
            </Button>
          )}
        </section>
      )}
    </div>
  );
}
