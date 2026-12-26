import type { Metadata } from "next";

import {
  BrandAssetPanel,
  type CharacterAssetView,
  type PatternAssetView,
  type ProductAssetView,
} from "@/features/admin/brand-assets/components/BrandAssetPanel";
import { brandIconPublicUrl } from "@/features/admin/brand-icons/storage";
import { createBrandImageAssetSignedUrl } from "@/features/brand-assets/storage";
import type {
  BrandCharacterAsset,
  BrandPatternAsset,
  BrandProductAsset,
} from "@/features/brand-assets/types";
import { requirePlatformOwner } from "@/features/auth/queries";
import { wrapSupabaseError } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isMissingRelationInSchemaCacheError,
  isMissingTableError,
} from "@/lib/supabase/errors";

export const metadata: Metadata = { title: "Brand image assets" };
export const dynamic = "force-dynamic";

type BrandRow = {
  id: string;
  name: string;
  icon_path: string | null;
  logo_source_path: string | null;
  pattern_path: string | null;
};

export default async function AdminBrandIconsPage() {
  await requirePlatformOwner("/admin/brand-icons");
  const admin = createAdminClient();
  const [brandsResult, charactersResult, productsResult, patternsResult] =
    await Promise.all([
    admin
      .from("brands")
      .select("id, name, icon_path, logo_source_path, pattern_path")
      .order("name", { ascending: true }),
    admin
      .from("brand_character_assets")
      .select(
        "id, brand_id, name, image_path, prompt_hint, trigger_terms, is_active",
      )
      .order("created_at", { ascending: false }),
    admin
      .from("brand_product_assets")
      .select(
        "id, brand_id, name, sku, image_path, prompt_hint, trigger_terms, is_active",
      )
      .order("created_at", { ascending: false }),
    admin
      .from("brand_pattern_assets")
      .select(
        "id, brand_id, name, image_path, prompt_hint, trigger_terms, is_active",
      )
      .order("created_at", { ascending: false }),
  ]);

  if (brandsResult.error) {
    throw wrapSupabaseError(brandsResult.error, "admin brand assets list failed");
  }
  if (productsResult.error) {
    throw wrapSupabaseError(productsResult.error, "admin product assets list failed");
  }
  if (charactersResult.error) {
    throw wrapSupabaseError(
      charactersResult.error,
      "admin character assets list failed",
    );
  }
  if (
    patternsResult.error &&
    !isMissingTableError(patternsResult.error) &&
    !isMissingRelationInSchemaCacheError(patternsResult.error)
  ) {
    throw wrapSupabaseError(patternsResult.error, "admin pattern assets list failed");
  }

  const brands = (brandsResult.data ?? []) as BrandRow[];
  const products = (productsResult.data ?? []) as BrandProductAsset[];
  const characters = (charactersResult.data ?? []) as BrandCharacterAsset[];
  const patterns = (patternsResult.error
    ? brands.flatMap((brand) =>
        brand.pattern_path
          ? [
              {
                id: `${brand.id}-legacy-pattern`,
                brand_id: brand.id,
                name: "pattern",
                image_path: brand.pattern_path,
                prompt_hint: null,
                trigger_terms: [],
                is_active: true,
              } satisfies BrandPatternAsset,
            ]
          : [],
      )
    : ((patternsResult.data ?? []) as BrandPatternAsset[]));
  const logoSourceUrlByBrand = new Map<string, string | null>();
  const characterViewsByBrand = new Map<string, CharacterAssetView[]>();
  const productViewsByBrand = new Map<string, ProductAssetView[]>();
  const patternViewsByBrand = new Map<string, PatternAssetView[]>();

  await Promise.all([
    ...brands.map(async (brand) => {
      logoSourceUrlByBrand.set(
        brand.id,
        await createBrandImageAssetSignedUrl(brand.logo_source_path),
      );
    }),
    ...products.map(async (product) => {
      const view: ProductAssetView = {
        ...product,
        imageUrl: await createBrandImageAssetSignedUrl(product.image_path),
      };
      productViewsByBrand.set(product.brand_id, [
        ...(productViewsByBrand.get(product.brand_id) ?? []),
        view,
      ]);
    }),
    ...characters.map(async (character) => {
      const view: CharacterAssetView = {
        ...character,
        imageUrl: await createBrandImageAssetSignedUrl(character.image_path),
      };
      characterViewsByBrand.set(character.brand_id, [
        ...(characterViewsByBrand.get(character.brand_id) ?? []),
        view,
      ]);
    }),
    ...patterns.map(async (pattern) => {
      const view: PatternAssetView = {
        ...pattern,
        imageUrl: await createBrandImageAssetSignedUrl(pattern.image_path),
      };
      patternViewsByBrand.set(pattern.brand_id, [
        ...(patternViewsByBrand.get(pattern.brand_id) ?? []),
        view,
      ]);
    }),
  ]);

  return (
    <main className="ds-page-gutter py-10">
      <section className="mx-auto w-full max-w-5xl space-y-5">
        <div>
          <h1 className="text-3xl font-semibold tracking-normal">
            Brand image assets
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
            Open a brand to manage its logo, pattern files, characters, and
            products in one place. Edit saved characters and products in place.
            Only relevant files are attached to image requests.
          </p>
        </div>

        <div className="rounded-lg border border-border bg-muted/20 px-4 py-3 text-xs leading-5 text-muted-foreground">
          The AI receives a logo plus prompt-matched pattern, character, and
          product files. Official patterns are a library: publishing more files
          keeps the existing ones.
        </div>

        <div className="space-y-3">
          {brands.length === 0 ? (
            <p className="text-sm text-muted-foreground">No brands found.</p>
          ) : (
            brands.map((brand) => (
              <BrandAssetPanel
                brandId={brand.id}
                brandName={brand.name}
                characters={characterViewsByBrand.get(brand.id) ?? []}
                key={brand.id}
                logoUrl={brandIconPublicUrl(brand.icon_path)}
                masterLogoUrl={logoSourceUrlByBrand.get(brand.id) ?? null}
                patterns={patternViewsByBrand.get(brand.id) ?? []}
                products={productViewsByBrand.get(brand.id) ?? []}
              />
            ))
          )}
        </div>
      </section>
    </main>
  );
}
