"use client";

import { useEffect, useMemo, useState } from "react";
import { PencilIcon, Trash2Icon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ALL_CANVAS_PARTS,
  BRAIN_CANVAS_PARTS,
  CUSTOM_CANVAS_PART,
} from "@/features/admin/brain-canvas/canvas-parts";
import { api } from "@/lib/api";

type BrandOption = { id: string; name: string };
type CanvasFile = { id: string; fileName: string; mimeType: string; byteSize: number; hasText: boolean };
type CanvasPart = { id: string; name: string; files: CanvasFile[] };
type Canvas = { id: string; name: string; brandIds: string[]; parts: CanvasPart[] };
type ExtractedFile = { path: string; fileName: string; partName: string };

type EditTarget =
  | { kind: "canvas"; canvas: Canvas; name: string }
  | { kind: "part"; canvas: Canvas; part: CanvasPart; name: string }
  | { kind: "file"; canvas: Canvas; part: CanvasPart; file: CanvasFile; fileName: string; partName: string };

type DeleteTarget =
  | { kind: "canvas"; canvas: Canvas; label: string }
  | { kind: "part"; canvas: Canvas; part: CanvasPart; label: string }
  | { kind: "file"; canvas: Canvas; file: CanvasFile; label: string };

export function BrainCanvasBuilder({ brands }: { brands: BrandOption[] }) {
  const [canvases, setCanvases] = useState<Canvas[]>([]);
  const [brandId, setBrandId] = useState(brands[0]?.id ?? "");
  const [openCanvasId, setOpenCanvasId] = useState("");
  const [partChoice, setPartChoice] = useState<string>(BRAIN_CANVAS_PARTS[0]);
  const [customPart, setCustomPart] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [extracted, setExtracted] = useState<ExtractedFile[]>([]);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

  const selectedBrand = useMemo(() => brands.find((brand) => brand.id === brandId) ?? null, [brands, brandId]);
  const openCanvas = useMemo(
    () => canvases.find((canvas) => canvas.id === openCanvasId) ?? null,
    [canvases, openCanvasId],
  );
  const allParts = partChoice === ALL_CANVAS_PARTS;

  async function load() {
    const result = await api<Canvas[]>("admin/brain-canvases");
    if (result.ok && result.data) {
      setCanvases(result.data);
      setOpenCanvasId((current) => (result.data?.some((canvas) => canvas.id === current) ? current : ""));
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function ensureCanvas() {
    if (!selectedBrand) {
      setMessage("Choose a brand to assign to the canvas.");
      return null;
    }
    const ensured = await api<Canvas>("admin/brain-canvases/ensure", {
      method: "POST",
      body: JSON.stringify({ name: selectedBrand.name }),
    });
    if (!ensured.ok || !ensured.data) {
      setMessage(ensured.message || "The canvas could not be saved.");
      return null;
    }
    const assigned = await api<Canvas>(`admin/brain-canvases/${ensured.data.id}/brands`, {
      method: "POST",
      body: JSON.stringify({ brandIds: [selectedBrand.id] }),
    });
    if (!assigned.ok || !assigned.data) {
      setMessage(assigned.message || "The canvas could not be assigned to the brand.");
      return null;
    }
    setOpenCanvasId(assigned.data.id);
    await load();
    return assigned.data;
  }

  async function uploadFile(event: React.FormEvent) {
    event.preventDefault();
    if (allParts) {
      setMessage("Choose All to upload a zip of the canvas files.");
      return;
    }
    if (!file) {
      setMessage("Choose a file.");
      return;
    }
    const partName = partChoice === CUSTOM_CANVAS_PART ? customPart.trim() : partChoice;
    if (!partName) {
      setMessage("Choose a canvas part or write a new item.");
      return;
    }
    setPending(true);
    const canvas = await ensureCanvas();
    if (!canvas) {
      setPending(false);
      return;
    }
    const body = new FormData();
    body.set("partName", partName);
    body.set("file", file);
    const result = await api<Canvas>(`admin/brain-canvases/${canvas.id}/files`, { method: "POST", body });
    setPending(false);
    if (!result.ok) {
      setMessage(result.message || "The file could not be uploaded.");
      return;
    }
    setFile(null);
    setMessage(`${file.name} was assigned to ${partName}.`);
    await load();
  }

  async function previewZip(nextFile: File | null) {
    setZipFile(nextFile);
    setExtracted([]);
    if (!nextFile) return;
    const body = new FormData();
    body.set("file", nextFile);
    setPending(true);
    const result = await api<{
      files?: Array<{ path: string; fileName: string; partName: string | null }>;
    }>("admin/brain-canvases/zip/preview", { method: "POST", body });
    setPending(false);
    if (!result.ok || !result.data) {
      setMessage(result.message || "The zip file could not be read.");
      return;
    }
    setExtracted(
      (result.data.files ?? []).map((item) => ({
        path: item.path,
        fileName: item.fileName,
        partName: item.partName ?? "",
      })),
    );
    setMessage("Review the extracted files, edit or delete them, match each canvas part, then confirm.");
  }

  async function confirmZip() {
    if (!zipFile) {
      setMessage("Upload a zip file first.");
      return;
    }
    const matches = extracted.filter((item) => item.fileName.trim() && item.partName.trim());
    if (matches.length === 0) {
      setMessage("Match at least one extracted file to a canvas part.");
      return;
    }
    setPending(true);
    const canvas = await ensureCanvas();
    if (!canvas) {
      setPending(false);
      return;
    }
    const body = new FormData();
    body.set("file", zipFile);
    body.set("matches", JSON.stringify(matches));
    const result = await api<Canvas & { accepted?: ExtractedFile[] }>(`admin/brain-canvases/${canvas.id}/zip`, {
      method: "POST",
      body,
    });
    setPending(false);
    if (!result.ok) {
      setMessage(result.message || "The zip files could not be accepted.");
      return;
    }
    setZipFile(null);
    setExtracted([]);
    setMessage(`${result.data?.accepted?.length ?? matches.length} zip files were accepted.`);
    await load();
  }

  function updateExtracted(path: string, patch: Partial<ExtractedFile>) {
    setExtracted((current) => current.map((item) => (item.path === path ? { ...item, ...patch } : item)));
  }

  async function saveEdit() {
    if (!editTarget) return;
    setPending(true);
    if (editTarget.kind === "canvas") {
      const name = editTarget.name.trim();
      if (!name) {
        setPending(false);
        setMessage("Enter a brain name.");
        return;
      }
      const result = await api<Canvas>(`admin/brain-canvases/${editTarget.canvas.id}`, {
        method: "PATCH",
        body: JSON.stringify({ name }),
      });
      setPending(false);
      setMessage(result.ok ? "The brain name was updated." : result.message || "The brain could not be updated.");
      if (result.ok) {
        setEditTarget(null);
        await load();
      }
      return;
    }
    if (editTarget.kind === "part") {
      const name = editTarget.name.trim();
      if (!name) {
        setPending(false);
        setMessage("Enter a canvas part name.");
        return;
      }
      const result = await api<Canvas>(`admin/brain-canvases/${editTarget.canvas.id}/parts/${editTarget.part.id}`, {
        method: "PATCH",
        body: JSON.stringify({ name }),
      });
      setPending(false);
      setMessage(result.ok ? "The canvas part was updated." : result.message || "The canvas part could not be updated.");
      if (result.ok) {
        setEditTarget(null);
        await load();
      }
      return;
    }
    const fileName = editTarget.fileName.trim();
    const partName = editTarget.partName.trim();
    if (!fileName || !partName) {
      setPending(false);
      setMessage("Enter a file name and canvas part.");
      return;
    }
    const result = await api<Canvas>(`admin/brain-canvases/${editTarget.canvas.id}/files/${editTarget.file.id}`, {
      method: "PATCH",
      body: JSON.stringify({ fileName, partName }),
    });
    setPending(false);
    setMessage(result.ok ? "The canvas file was updated." : result.message || "The canvas file could not be updated.");
    if (result.ok) {
      setEditTarget(null);
      await load();
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setPending(true);
    if (deleteTarget.kind === "canvas") {
      const result = await api<{ id: string }>(`admin/brain-canvases/${deleteTarget.canvas.id}`, { method: "DELETE" });
      setPending(false);
      setMessage(result.ok ? "The brain was deleted." : result.message || "The brain could not be deleted.");
      if (result.ok) {
        setDeleteTarget(null);
        setOpenCanvasId("");
        await load();
      }
      return;
    }
    if (deleteTarget.kind === "part") {
      const result = await api<Canvas>(
        `admin/brain-canvases/${deleteTarget.canvas.id}/parts/${deleteTarget.part.id}`,
        { method: "DELETE" },
      );
      setPending(false);
      setMessage(result.ok ? "The canvas part was deleted." : result.message || "The canvas part could not be deleted.");
      if (result.ok) {
        setDeleteTarget(null);
        await load();
      }
      return;
    }
    const result = await api<Canvas>(
      `admin/brain-canvases/${deleteTarget.canvas.id}/files/${deleteTarget.file.id}`,
      { method: "DELETE" },
    );
    setPending(false);
    setMessage(result.ok ? "The canvas file was deleted." : result.message || "The canvas file could not be deleted.");
    if (result.ok) {
      setDeleteTarget(null);
      await load();
    }
  }

  function brandLabel(canvas: Canvas) {
    const names = canvas.brandIds
      .map((id) => brands.find((brand) => brand.id === id)?.name)
      .filter((name): name is string => Boolean(name));
    return names.join(", ") || canvas.name;
  }

  function partOptions(current?: string) {
    const names = current && !BRAIN_CANVAS_PARTS.includes(current as (typeof BRAIN_CANVAS_PARTS)[number])
      ? [current, ...BRAIN_CANVAS_PARTS]
      : [...BRAIN_CANVAS_PARTS];
    return names;
  }

  return (
    <div className="space-y-8">
      <form className="space-y-4 rounded-xl border border-border p-4" onSubmit={uploadFile}>
        <div className="space-y-2">
          <Label htmlFor="canvas-part">Canvas part</Label>
          <select
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
            id="canvas-part"
            onChange={(event) => setPartChoice(event.target.value)}
            value={partChoice}
          >
            <option value={ALL_CANVAS_PARTS}>All</option>
            {BRAIN_CANVAS_PARTS.map((part) => (
              <option key={part} value={part}>
                {part}
              </option>
            ))}
            <option value={CUSTOM_CANVAS_PART}>Write a new item</option>
          </select>
        </div>
        {partChoice === CUSTOM_CANVAS_PART ? (
          <div className="space-y-2">
            <Label htmlFor="custom-part">New item</Label>
            <Input id="custom-part" onChange={(event) => setCustomPart(event.target.value)} value={customPart} />
          </div>
        ) : null}
        <div className="space-y-2">
          <Label htmlFor="canvas-brand">Brand name</Label>
          <select
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
            id="canvas-brand"
            onChange={(event) => setBrandId(event.target.value)}
            value={brandId}
          >
            <option value="">Choose a brand to assign to the canvas</option>
            {brands.map((brand) => (
              <option key={brand.id} value={brand.id}>
                {brand.name}
              </option>
            ))}
          </select>
        </div>
        {allParts ? (
          <div className="space-y-2">
            <Label htmlFor="canvas-zip">Zip file</Label>
            <Input
              accept=".zip,application/zip"
              id="canvas-zip"
              onChange={(event) => void previewZip(event.target.files?.[0] ?? null)}
              type="file"
            />
            <p className="text-sm text-muted-foreground">
              Upload a zip of the canvas. Extracted files are listed below so you can edit the name, match a canvas part, or delete a file before confirmation.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <Label htmlFor="canvas-file">File</Label>
            <Input
              id="canvas-file"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              type="file"
            />
          </div>
        )}
        {allParts ? null : (
          <Button disabled={pending || !brandId} type="submit">
            Assign file to canvas part
          </Button>
        )}
      </form>

      {extracted.length > 0 ? (
        <section className="space-y-3 rounded-xl border border-border p-4">
          <h2 className="text-lg font-semibold">Extracted files</h2>
          <ul className="space-y-3">
            {extracted.map((item) => (
              <li className="grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-[1fr_1fr_auto]" key={item.path}>
                <Input
                  aria-label={`File name for ${item.path}`}
                  onChange={(event) => updateExtracted(item.path, { fileName: event.target.value })}
                  value={item.fileName}
                />
                <select
                  aria-label={`Canvas part for ${item.fileName}`}
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                  onChange={(event) => updateExtracted(item.path, { partName: event.target.value })}
                  value={item.partName}
                >
                  <option value="">Match canvas part</option>
                  {BRAIN_CANVAS_PARTS.map((part) => (
                    <option key={part} value={part}>
                      {part}
                    </option>
                  ))}
                </select>
                <Button
                  aria-label={`Delete ${item.fileName}`}
                  onClick={() => setExtracted((current) => current.filter((row) => row.path !== item.path))}
                  size="icon"
                  title="Delete"
                  type="button"
                  variant="outline"
                >
                  <Trash2Icon />
                </Button>
              </li>
            ))}
          </ul>
          <Button disabled={pending || !brandId} onClick={() => void confirmZip()} type="button">
            Confirm match
          </Button>
        </section>
      ) : null}

      {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Brain list</h2>
        {canvases.length === 0 ? (
          <p className="text-sm text-muted-foreground">No brains yet.</p>
        ) : (
          <ul className="space-y-3">
            {canvases.map((canvas) => (
              <li className="rounded-xl border border-border p-4" key={canvas.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    className="text-left font-medium"
                    onClick={() => setOpenCanvasId((current) => (current === canvas.id ? "" : canvas.id))}
                    type="button"
                  >
                    {canvas.name}
                    <span className="mt-1 block text-sm font-normal text-muted-foreground">{brandLabel(canvas)}</span>
                  </button>
                  <div className="flex gap-2">
                    <Button
                      onClick={() => setOpenCanvasId((current) => (current === canvas.id ? "" : canvas.id))}
                      type="button"
                      variant="outline"
                    >
                      {openCanvasId === canvas.id ? "Hide" : "View"}
                    </Button>
                    <Button
                      aria-label={`Edit ${canvas.name}`}
                      onClick={() => setEditTarget({ kind: "canvas", canvas, name: canvas.name })}
                      size="icon"
                      title="Edit"
                      type="button"
                      variant="outline"
                    >
                      <PencilIcon />
                    </Button>
                    <Button
                      aria-label={`Delete ${canvas.name}`}
                      onClick={() => setDeleteTarget({ kind: "canvas", canvas, label: canvas.name })}
                      size="icon"
                      title="Delete"
                      type="button"
                      variant="outline"
                    >
                      <Trash2Icon />
                    </Button>
                  </div>
                </div>
                {openCanvas?.id === canvas.id ? (
                  <div className="mt-4 space-y-3">
                    {canvas.parts.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No canvas items yet.</p>
                    ) : (
                      canvas.parts.map((part) => (
                        <div className="rounded-lg border border-border p-3" key={part.id}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-medium">{part.name}</p>
                            <div className="flex gap-2">
                              <Button
                                aria-label={`Edit ${part.name}`}
                                onClick={() => setEditTarget({ kind: "part", canvas, part, name: part.name })}
                                size="icon"
                                title="Edit"
                                type="button"
                                variant="outline"
                              >
                                <PencilIcon />
                              </Button>
                              <Button
                                aria-label={`Delete ${part.name}`}
                                onClick={() => setDeleteTarget({ kind: "part", canvas, part, label: part.name })}
                                size="icon"
                                title="Delete"
                                type="button"
                                variant="outline"
                              >
                                <Trash2Icon />
                              </Button>
                            </div>
                          </div>
                          <ul className="mt-2 space-y-2 text-sm">
                            {part.files.map((item) => (
                              <li className="flex flex-wrap items-center justify-between gap-2" key={item.id}>
                                <span>
                                  {item.fileName} · {Math.max(1, Math.round(item.byteSize / 1024))} KB
                                </span>
                                <span className="flex gap-2">
                                  <Button
                                    aria-label={`Edit ${item.fileName}`}
                                    onClick={() =>
                                      setEditTarget({
                                        kind: "file",
                                        canvas,
                                        part,
                                        file: item,
                                        fileName: item.fileName,
                                        partName: part.name,
                                      })
                                    }
                                    size="icon"
                                    title="Edit"
                                    type="button"
                                    variant="outline"
                                  >
                                    <PencilIcon />
                                  </Button>
                                  <Button
                                    aria-label={`Delete ${item.fileName}`}
                                    onClick={() => setDeleteTarget({ kind: "file", canvas, file: item, label: item.fileName })}
                                    size="icon"
                                    title="Delete"
                                    type="button"
                                    variant="outline"
                                  >
                                    <Trash2Icon />
                                  </Button>
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))
                    )}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <Dialog onOpenChange={(open) => !open && setEditTarget(null)} open={Boolean(editTarget)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editTarget?.kind === "canvas"
                ? "Edit brain"
                : editTarget?.kind === "part"
                  ? "Edit canvas part"
                  : "Edit canvas file"}
            </DialogTitle>
            <DialogDescription>Update the selected canvas item, then save.</DialogDescription>
          </DialogHeader>
          {editTarget?.kind === "canvas" || editTarget?.kind === "part" ? (
            <div className="space-y-2">
              <Label htmlFor="edit-canvas-name">{editTarget.kind === "canvas" ? "Brain name" : "Canvas part"}</Label>
              <Input
                id="edit-canvas-name"
                onChange={(event) => setEditTarget({ ...editTarget, name: event.target.value })}
                value={editTarget.name}
              />
            </div>
          ) : null}
          {editTarget?.kind === "file" ? (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="edit-file-name">File name</Label>
                <Input
                  id="edit-file-name"
                  onChange={(event) => setEditTarget({ ...editTarget, fileName: event.target.value })}
                  value={editTarget.fileName}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-file-part">Canvas part</Label>
                <select
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                  id="edit-file-part"
                  onChange={(event) => setEditTarget({ ...editTarget, partName: event.target.value })}
                  value={editTarget.partName}
                >
                  {partOptions(editTarget.partName).map((part) => (
                    <option key={part} value={part}>
                      {part}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : null}
          <DialogFooter>
            <Button onClick={() => setEditTarget(null)} type="button" variant="outline">
              Cancel
            </Button>
            <Button disabled={pending} onClick={() => void saveEdit()} type="button">
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog onOpenChange={(open) => !open && setDeleteTarget(null)} open={Boolean(deleteTarget)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {deleteTarget?.label}</DialogTitle>
            <DialogDescription>This removes the selected canvas item.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setDeleteTarget(null)} type="button" variant="outline">
              Cancel
            </Button>
            <Button disabled={pending} onClick={() => void confirmDelete()} type="button" variant="destructive">
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
