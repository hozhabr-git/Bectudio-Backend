"use client";

import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BRAIN_CANVAS_PARTS, CUSTOM_CANVAS_PART } from "@/features/admin/brain-canvas/canvas-parts";
import { api } from "@/lib/api";

type BrandOption = { id: string; name: string };
type CanvasFile = { id: string; fileName: string; mimeType: string; byteSize: number; hasText: boolean };
type CanvasPart = { id: string; name: string; files: CanvasFile[] };
type Canvas = { id: string; name: string; brandIds: string[]; parts: CanvasPart[] };

export function BrainCanvasBuilder({ brands }: { brands: BrandOption[] }) {
  const [canvases, setCanvases] = useState<Canvas[]>([]);
  const [canvasId, setCanvasId] = useState("");
  const [canvasName, setCanvasName] = useState("");
  const [partChoice, setPartChoice] = useState<string>(BRAIN_CANVAS_PARTS[0]);
  const [customPart, setCustomPart] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [brandIds, setBrandIds] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  const selected = useMemo(() => canvases.find((canvas) => canvas.id === canvasId) ?? null, [canvases, canvasId]);

  async function load() {
    const result = await api<Canvas[]>("admin/brain-canvases");
    if (result.ok && result.data) {
      setCanvases(result.data);
      setCanvasId((current) => current || result.data?.[0]?.id || "");
    }
  }

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    setBrandIds(selected?.brandIds ?? []);
  }, [selected]);

  async function createCanvas(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    const result = await api<Canvas>("admin/brain-canvases", {
      method: "POST",
      body: JSON.stringify({ name: canvasName }),
    });
    setPending(false);
    if (!result.ok || !result.data) {
      setMessage(result.message || "The canvas could not be created.");
      return;
    }
    setCanvasName("");
    setCanvasId(result.data.id);
    setMessage(`${result.data.name} is ready for files.`);
    await load();
  }

  async function uploadFile(event: React.FormEvent) {
    event.preventDefault();
    if (!canvasId || !file) {
      setMessage("Choose a canvas and a file.");
      return;
    }
    const partName = partChoice === CUSTOM_CANVAS_PART ? customPart.trim() : partChoice;
    if (!partName) {
      setMessage("Choose a canvas part or write a new item.");
      return;
    }
    const body = new FormData();
    body.set("partName", partName);
    body.set("file", file);
    setPending(true);
    const result = await api<Canvas>(`admin/brain-canvases/${canvasId}/files`, { method: "POST", body });
    setPending(false);
    if (!result.ok) {
      setMessage(result.message || "The file could not be uploaded.");
      return;
    }
    setFile(null);
    setMessage(`${file.name} was assigned to ${partName}.`);
    await load();
  }

  async function assignBrands(event: React.FormEvent) {
    event.preventDefault();
    if (!canvasId || brandIds.length === 0) {
      setMessage("Choose a canvas and at least one brand.");
      return;
    }
    setPending(true);
    const result = await api<Canvas>(`admin/brain-canvases/${canvasId}/brands`, {
      method: "POST",
      body: JSON.stringify({ brandIds }),
    });
    setPending(false);
    setMessage(result.ok ? "The canvas was assigned to the selected brands." : result.message || "The assignment failed.");
    if (result.ok) await load();
  }

  function toggleBrand(id: string) {
    setBrandIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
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
          <Label htmlFor="canvas-select">Canvas</Label>
          <select
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
            id="canvas-select"
            onChange={(event) => setCanvasId(event.target.value)}
            value={canvasId}
          >
            <option value="">Choose a canvas</option>
            {canvases.map((canvas) => (
              <option key={canvas.id} value={canvas.id}>
                {canvas.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="canvas-file">File</Label>
          <Input
            id="canvas-file"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            type="file"
          />
        </div>
        <Button disabled={pending || !canvasId} type="submit">
          Assign file to canvas part
        </Button>
      </form>

      <form className="space-y-4 rounded-xl border border-border p-4" onSubmit={assignBrands}>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Assign to brands</legend>
          {brands.length === 0 ? (
            <p className="text-sm text-muted-foreground">Create a brand before assigning this canvas.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {brands.map((brand) => (
                <label className="flex items-center gap-2 text-sm" key={brand.id}>
                  <input
                    checked={brandIds.includes(brand.id)}
                    onChange={() => toggleBrand(brand.id)}
                    type="checkbox"
                  />
                  {brand.name}
                </label>
              ))}
            </div>
          )}
        </fieldset>
        <Button disabled={pending || !canvasId} type="submit">
          Assign canvas to brands
        </Button>
      </form>

      {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}

      {selected ? (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">{selected.name}</h2>
          {selected.parts.length === 0 ? (
            <p className="text-sm text-muted-foreground">No files on this canvas yet.</p>
          ) : (
            <ul className="space-y-3">
              {selected.parts.map((part) => (
                <li className="rounded-xl border border-border p-4" key={part.id}>
                  <p className="font-medium">{part.name}</p>
                  <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                    {part.files.map((item) => (
                      <li key={item.id}>
                        {item.fileName} · {Math.max(1, Math.round(item.byteSize / 1024))} KB
                        {item.hasText ? " · added to assigned brand brains" : ""}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <form className="space-y-4 rounded-xl border border-border p-4" onSubmit={createCanvas}>
        <div className="space-y-2">
          <Label htmlFor="canvas-name">Brain canvas name</Label>
          <Input
            id="canvas-name"
            onChange={(event) => setCanvasName(event.target.value)}
            required
            value={canvasName}
          />
        </div>
        <Button disabled={pending} type="submit">
          Create canvas
        </Button>
      </form>
    </div>
  );
}
