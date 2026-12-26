"use client";

import Image from "next/image";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import {
  ChevronDownIcon,
  ImageIcon,
  PackageIcon,
  SparklesIcon,
  Trash2Icon,
  UserRoundIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  createBrandCharacterAssetAction,
  createBrandPatternAssetAction,
  createBrandProductAssetAction,
  deleteBrandCharacterAssetAction,
  deleteBrandPatternAssetAction,
  deleteBrandProductAssetAction,
  setBrandCharacterAssetActiveAction,
  setBrandPatternAssetActiveAction,
  setBrandProductAssetActiveAction,
  updateBrandCharacterAssetAction,
  updateBrandPatternAssetAction,
  updateBrandProductAssetAction,
} from "@/features/admin/brand-assets/actions";
import { initialBrandAssetFormState } from "@/features/admin/brand-assets/form-state";
import { BrandIconRow } from "@/features/admin/brand-icons/components/BrandIconRow";
import type {
  BrandCharacterAsset,
  BrandPatternAsset,
  BrandProductAsset,
} from "@/features/brand-assets/types";

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <Button disabled={pending} size="sm" type="submit">
      {pending ? "Saving…" : label}
    </Button>
  );
}

function ResultMessage({ state }: { state: typeof initialBrandAssetFormState }) {
  if (state.status === "idle") return null;
  return (
    <p
      className={
        state.status === "success"
          ? "text-xs text-emerald-500"
          : "text-xs text-destructive"
      }
      role={state.status === "error" ? "alert" : "status"}
    >
      {state.message}
    </p>
  );
}

function StatusLabel({ ready, text }: { ready: boolean; text: string }) {
  return (
    <span
      className={
        "rounded-md border px-2 py-1 text-[11px] " +
        (ready
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
          : "border-border text-muted-foreground")
      }
    >
      {text}
    </span>
  );
}

export type ProductAssetView = BrandProductAsset & { imageUrl: string | null };
export type CharacterAssetView = BrandCharacterAsset & { imageUrl: string | null };
export type PatternAssetView = BrandPatternAsset & { imageUrl: string | null };

type AssetKind = "character" | "product" | "pattern";

function ReferenceRow({
  asset,
  kind,
}: {
  asset: ProductAssetView | CharacterAssetView | PatternAssetView;
  kind: AssetKind;
}) {
  const isProduct = kind === "product";
  const product = isProduct ? (asset as ProductAssetView) : null;
  const toggleAction =
    kind === "product"
      ? setBrandProductAssetActiveAction
      : kind === "character"
        ? setBrandCharacterAssetActiveAction
        : setBrandPatternAssetActiveAction;
  const deleteAction =
    kind === "product"
      ? deleteBrandProductAssetAction
      : kind === "character"
        ? deleteBrandCharacterAssetAction
        : deleteBrandPatternAssetAction;
  const updateAction =
    kind === "product"
      ? updateBrandProductAssetAction
      : kind === "character"
        ? updateBrandCharacterAssetAction
        : updateBrandPatternAssetAction;
  const [editState, editAction] = useActionState(
    updateAction,
    initialBrandAssetFormState,
  );
  const FallbackIcon =
    kind === "product"
      ? PackageIcon
      : kind === "character"
        ? UserRoundIcon
        : SparklesIcon;

  return (
    <div className="border-t border-border py-3 first:border-t-0">
      <div className="grid gap-3 sm:grid-cols-[56px_1fr_auto] sm:items-center">
        <div className="relative size-14 overflow-hidden rounded-lg bg-muted">
          {asset.imageUrl ? (
            <Image alt={asset.name} className="object-contain p-1" fill sizes="56px" src={asset.imageUrl} unoptimized />
          ) : (
            <FallbackIcon className="absolute inset-0 m-auto size-5 text-muted-foreground" />
          )}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-medium">{asset.name}</p>
            {product?.sku ? <span className="font-mono text-[10px] text-muted-foreground">{product.sku}</span> : null}
            <span className={asset.is_active ? "text-[10px] text-emerald-500" : "text-[10px] text-muted-foreground"}>
              {asset.is_active ? "ACTIVE" : "PAUSED"}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {asset.trigger_terms.length ? asset.trigger_terms.join(" · ") : "No trigger keywords"}
          </p>
          {asset.prompt_hint ? <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{asset.prompt_hint}</p> : null}
        </div>
        <div className="flex gap-2">
          <form action={toggleAction}>
            <input name="asset_id" type="hidden" value={asset.id} />
            <input name="is_active" type="hidden" value={String(!asset.is_active)} />
            <Button size="sm" type="submit" variant="outline">{asset.is_active ? "Pause" : "Activate"}</Button>
          </form>
          <form
            action={deleteAction}
            onSubmit={(event) => {
              if (!window.confirm(`Delete ${asset.name}? This cannot be undone.`)) {
                event.preventDefault();
              }
            }}
          >
            <input name="asset_id" type="hidden" value={asset.id} />
            <Button aria-label={`Delete ${asset.name}`} size="icon" type="submit" variant="outline">
              <Trash2Icon className="size-4" />
            </Button>
          </form>
        </div>
      </div>

      <details className="mt-3">
        <summary className="w-fit cursor-pointer list-none text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
          Edit {kind}
        </summary>
        <form action={editAction} className="mt-3 grid gap-3 sm:grid-cols-2">
          <input name="asset_id" type="hidden" value={asset.id} />
          <div className="space-y-2">
            <Label htmlFor={`${kind}-edit-name-${asset.id}`}>Name</Label>
            <Input
              defaultValue={asset.name}
              id={`${kind}-edit-name-${asset.id}`}
              maxLength={120}
              name="name"
              required
            />
          </div>
          {isProduct ? (
            <div className="space-y-2">
              <Label htmlFor={`product-edit-sku-${asset.id}`}>SKU · optional</Label>
              <Input
                defaultValue={product?.sku ?? ""}
                id={`product-edit-sku-${asset.id}`}
                maxLength={80}
                name="sku"
              />
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor={`${kind}-edit-image-${asset.id}`}>Replace PNG · optional, up to 10 MB</Label>
              <Input accept="image/png" id={`${kind}-edit-image-${asset.id}`} name="image" type="file" />
            </div>
          )}
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor={`${kind}-edit-triggers-${asset.id}`}>Trigger keywords</Label>
            <Input
              defaultValue={asset.trigger_terms.join(", ")}
              id={`${kind}-edit-triggers-${asset.id}`}
              name="trigger_terms"
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor={`${kind}-edit-hint-${asset.id}`}>Identity notes · optional</Label>
            <Textarea
              defaultValue={asset.prompt_hint ?? ""}
              id={`${kind}-edit-hint-${asset.id}`}
              maxLength={500}
              name="prompt_hint"
            />
          </div>
          {isProduct ? (
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor={`product-edit-image-${asset.id}`}>Replace PNG · optional, up to 10 MB</Label>
              <Input accept="image/png" id={`product-edit-image-${asset.id}`} name="image" type="file" />
            </div>
          ) : null}
          <div className="flex items-center gap-3 sm:col-span-2">
            <SubmitButton label={`Save ${kind}`} />
            <ResultMessage state={editState} />
          </div>
        </form>
      </details>
    </div>
  );
}

export function BrandAssetPanel({
  brandId,
  brandName,
  logoUrl,
  masterLogoUrl,
  characters = [],
  patterns = [],
  products = [],
}: {
  brandId: string;
  brandName: string;
  logoUrl: string | null;
  masterLogoUrl: string | null;
  characters?: CharacterAssetView[];
  patterns?: PatternAssetView[];
  products?: ProductAssetView[];
}) {
  const [patternState, patternAction] = useActionState(createBrandPatternAssetAction, initialBrandAssetFormState);
  const [characterState, characterAction] = useActionState(createBrandCharacterAssetAction, initialBrandAssetFormState);
  const [productState, productAction] = useActionState(createBrandProductAssetAction, initialBrandAssetFormState);
  const activeCharacterCount = (characters ?? []).filter((asset) => asset.is_active).length;
  const activePatternCount = (patterns ?? []).filter((asset) => asset.is_active).length;
  const activeProductCount = (products ?? []).filter((asset) => asset.is_active).length;
  const configuredCount =
    Number(Boolean(masterLogoUrl)) +
    Number(activePatternCount > 0) +
    Number(activeCharacterCount > 0) +
    Number(activeProductCount > 0);

  return (
    <details className="group overflow-hidden rounded-xl border border-border bg-card" name="brand-asset-editor">
      <summary className="flex cursor-pointer list-none items-center gap-4 p-4 outline-none transition-colors hover:bg-muted/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
        <div className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
          {logoUrl ? (
            <Image alt={`${brandName} logo`} className="object-contain p-1.5" fill sizes="48px" src={logoUrl} unoptimized />
          ) : (
            <ImageIcon className="size-5 text-muted-foreground" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-sm font-semibold">{brandName}</h2>
            <span className="text-xs text-muted-foreground">{configuredCount}/4 asset groups ready</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5 md:hidden">
            <StatusLabel ready={Boolean(masterLogoUrl)} text="Logo" />
            <StatusLabel ready={activePatternCount > 0} text={`Patterns ${activePatternCount}`} />
            <StatusLabel ready={activeCharacterCount > 0} text={`Characters ${activeCharacterCount}`} />
            <StatusLabel ready={activeProductCount > 0} text={`Products ${activeProductCount}`} />
          </div>
        </div>
        <div className="hidden flex-wrap justify-end gap-1.5 md:flex">
          <StatusLabel ready={Boolean(masterLogoUrl)} text="Logo" />
          <StatusLabel ready={activePatternCount > 0} text={`Patterns ${activePatternCount}`} />
          <StatusLabel ready={activeCharacterCount > 0} text={`Characters ${activeCharacterCount}`} />
          <StatusLabel ready={activeProductCount > 0} text={`Products ${activeProductCount}`} />
        </div>
        <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>

      <div className="border-t border-border">
        <section className="p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold">Brand identity</h3>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">Logo is always attached to image requests. Publish as many official pattern files as the brand needs.</p>
          </div>
          <BrandIconRow brandId={brandId} brandName={brandName} iconUrl={masterLogoUrl} />
        </section>

        <section className="border-t border-border p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold">Official patterns</h3>
              <p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground">Each PNG stays published. Adding files does not replace the others. Selected when the prompt names the pattern or matches a trigger.</p>
            </div>
            <span className="text-xs tabular-nums text-muted-foreground">{activePatternCount} active · {patterns.length} saved</span>
          </div>
          <div className="mt-3">
            {patterns.length ? patterns.map((pattern) => <ReferenceRow asset={pattern} key={pattern.id} kind="pattern" />) : <p className="border-t border-border py-4 text-sm text-muted-foreground">No pattern files yet.</p>}
          </div>
          <details className="mt-2 border-t border-dashed border-border pt-3">
            <summary className="w-fit cursor-pointer list-none text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">+ Add pattern files</summary>
            <form action={patternAction} className="mt-4 grid gap-3 sm:grid-cols-2">
              <input name="brand_id" type="hidden" value={brandId} />
              <div className="space-y-2"><Label htmlFor={`pattern-name-${brandId}`}>Name · optional for one file</Label><Input id={`pattern-name-${brandId}`} maxLength={120} name="name" placeholder="pattern" /></div>
              <div className="space-y-2"><Label htmlFor={`pattern-image-${brandId}`}>Pattern PNGs · up to 10 MB each</Label><Input accept="image/png" id={`pattern-image-${brandId}`} multiple name="image" required type="file" /></div>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor={`pattern-triggers-${brandId}`}>Trigger keywords</Label><Input id={`pattern-triggers-${brandId}`} name="trigger_terms" placeholder="pattern, motif, print name" /></div>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor={`pattern-hint-${brandId}`}>Surface notes · optional</Label><Textarea id={`pattern-hint-${brandId}`} maxLength={500} name="prompt_hint" placeholder="Keep the motif on walls and fabric, never as a sticker…" /></div>
              <div className="flex items-center gap-3 sm:col-span-2"><SubmitButton label="Publish patterns" /><ResultMessage state={patternState} /></div>
            </form>
          </details>
        </section>

        <section className="border-t border-border p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold">Characters &amp; mascots</h3>
              <p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground">Selected only when the prompt names the character or matches a trigger. Open Edit to change name, image, or notes.</p>
            </div>
            <span className="text-xs tabular-nums text-muted-foreground">{activeCharacterCount} active · {characters.length} saved</span>
          </div>
          <div className="mt-3">
            {characters.length ? characters.map((character) => <ReferenceRow asset={character} key={character.id} kind="character" />) : <p className="border-t border-border py-4 text-sm text-muted-foreground">No character references yet.</p>}
          </div>
          <details className="mt-2 border-t border-dashed border-border pt-3">
            <summary className="w-fit cursor-pointer list-none text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">+ Add character</summary>
            <form action={characterAction} className="mt-4 grid gap-3 sm:grid-cols-2">
              <input name="brand_id" type="hidden" value={brandId} />
              <div className="space-y-2"><Label htmlFor={`character-name-${brandId}`}>Character name</Label><Input id={`character-name-${brandId}`} maxLength={120} name="name" required /></div>
              <div className="space-y-2"><Label htmlFor={`character-image-${brandId}`}>Character PNG · up to 10 MB</Label><Input accept="image/png" id={`character-image-${brandId}`} name="image" required type="file" /></div>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor={`character-triggers-${brandId}`}>Trigger keywords</Label><Input id={`character-triggers-${brandId}`} name="trigger_terms" placeholder="نام فارسی، English name, mascot nickname" /></div>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor={`character-hint-${brandId}`}>Identity notes · optional</Label><Textarea id={`character-hint-${brandId}`} maxLength={500} name="prompt_hint" placeholder="Keep the scarf, eye shape, and exact costume colors…" /></div>
              <div className="flex items-center gap-3 sm:col-span-2"><SubmitButton label="Add character" /><ResultMessage state={characterState} /></div>
            </form>
          </details>
        </section>

        <section className="border-t border-border p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold">Products</h3>
              <p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground">Selected by product name, SKU, or trigger. Open Edit to change the packshot, name, SKU, or notes.</p>
            </div>
            <span className="text-xs tabular-nums text-muted-foreground">{activeProductCount} active · {products.length} saved</span>
          </div>
          <div className="mt-3">
            {products.length ? products.map((product) => <ReferenceRow asset={product} key={product.id} kind="product" />) : <p className="border-t border-border py-4 text-sm text-muted-foreground">No product references yet.</p>}
          </div>
          <details className="mt-2 border-t border-dashed border-border pt-3">
            <summary className="w-fit cursor-pointer list-none text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">+ Add product</summary>
            <form action={productAction} className="mt-4 grid gap-3 sm:grid-cols-2">
              <input name="brand_id" type="hidden" value={brandId} />
              <div className="space-y-2"><Label htmlFor={`product-name-${brandId}`}>Product name</Label><Input id={`product-name-${brandId}`} maxLength={120} name="name" required /></div>
              <div className="space-y-2"><Label htmlFor={`product-sku-${brandId}`}>SKU · optional</Label><Input id={`product-sku-${brandId}`} maxLength={80} name="sku" /></div>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor={`product-triggers-${brandId}`}>Trigger keywords</Label><Input id={`product-triggers-${brandId}`} name="trigger_terms" placeholder="نام فارسی، English name, campaign nickname" /></div>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor={`product-hint-${brandId}`}>Product identity notes · optional</Label><Textarea id={`product-hint-${brandId}`} maxLength={500} name="prompt_hint" placeholder="Keep the cap closed; label must face camera…" /></div>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor={`product-image-${brandId}`}>Clean product PNG · up to 10 MB</Label><Input accept="image/png" id={`product-image-${brandId}`} name="image" required type="file" /></div>
              <div className="flex items-center gap-3 sm:col-span-2"><SubmitButton label="Add product" /><ResultMessage state={productState} /></div>
            </form>
          </details>
        </section>
      </div>
    </details>
  );
}
