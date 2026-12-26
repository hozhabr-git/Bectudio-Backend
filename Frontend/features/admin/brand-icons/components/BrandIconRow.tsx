"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import Image from "next/image";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { uploadBrandIconAction } from "@/features/admin/brand-icons/actions";
import { initialBrandIconUploadFormState } from "@/features/admin/brand-icons/form-state";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button disabled={pending} size="sm" type="submit">
      {pending ? "Optimizing…" : "Save logo"}
    </Button>
  );
}

export function BrandIconRow({
  brandId,
  brandName,
  iconUrl,
}: {
  brandId: string;
  brandName: string;
  iconUrl: string | null;
}) {
  const [state, formAction] = useActionState(
    uploadBrandIconAction,
    initialBrandIconUploadFormState,
  );

  return (
    <form
      action={formAction}
      className="space-y-3"
    >
      <input name="brand_id" type="hidden" value={brandId} />
      <div className="flex items-start gap-4">
        <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-muted">
          {iconUrl ? (
            <Image
              alt={`${brandName} logo`}
              className="size-full object-contain p-2"
              height={80}
              src={iconUrl}
              unoptimized
              width={80}
            />
          ) : (
            <span className="font-mono text-[10px] uppercase text-muted-foreground">
              No master
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <label className="text-sm font-medium" htmlFor={`logo-${brandId}`}>
            Master logo
          </label>
          <Input
            accept="image/png"
            id={`logo-${brandId}`}
            name="icon"
            required
            type="file"
          />
          <p className="text-xs leading-5 text-muted-foreground">
            PNG up to 12 MB. The original is kept for AI; a 256 px navigation
            copy is created automatically.
          </p>
          {!iconUrl ? (
            <p className="text-xs leading-5 text-amber-500">
              Upload once to create the AI master and lightweight customer copy.
            </p>
          ) : null}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <SubmitButton />
      {state.status === "error" ? (
          <p className="text-xs text-destructive" role="alert">{state.message}</p>
      ) : null}
      {state.status === "success" ? (
          <p className="text-xs text-emerald-500" role="status">{state.message}</p>
      ) : null}
      </div>
    </form>
  );
}
