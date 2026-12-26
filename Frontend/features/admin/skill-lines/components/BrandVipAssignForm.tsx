"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

const selectClassName =
  "h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm text-foreground";

function skillLineHref(brandId: string, pluginKey?: string) {
  const params = new URLSearchParams();
  if (brandId) params.set("brandId", brandId);
  if (pluginKey) params.set("pluginKey", pluginKey);
  const query = params.toString();
  return query ? `/admin/skill-lines?${query}` : "/admin/skill-lines";
}

export function BrandVipAssignForm({
  brands,
  plugins = [],
  selectedBrandId,
  selectedPluginKey,
}: {
  brands: Array<{ id: string; name: string }>;
  plugins: Array<{ key: string; name: string }>;
  selectedBrandId: string | null;
  selectedPluginKey: string | null;
}) {
  const router = useRouter();
  const [pluginKey, setPluginKey] = useState(
    selectedPluginKey ?? plugins[0]?.key ?? "",
  );
  const committed =
    Boolean(selectedBrandId) &&
    Boolean(pluginKey) &&
    pluginKey === selectedPluginKey;

  return (
    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
      <div className="space-y-2">
        <Label htmlFor="skill-line-brand">Brand name</Label>
        <select
          className={selectClassName}
          id="skill-line-brand"
          onChange={(event) => {
            router.push(skillLineHref(event.target.value));
          }}
          value={selectedBrandId ?? ""}
        >
          <option value="">Select a brand</option>
          {brands.map((brand) => (
            <option key={brand.id} value={brand.id}>
              {brand.name}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="skill-line-plugin">Plugin name</Label>
        <select
          className={selectClassName}
          disabled={!selectedBrandId || plugins.length === 0}
          id="skill-line-plugin"
          onChange={(event) => setPluginKey(event.target.value)}
          value={pluginKey}
        >
          {plugins.length === 0 ? (
            <option value="">No plugins in the library</option>
          ) : (
            plugins.map((plugin) => (
              <option key={plugin.key} value={plugin.key}>
                {plugin.name}
              </option>
            ))
          )}
        </select>
      </div>
      <Button
        disabled={!selectedBrandId || !pluginKey || committed}
        onClick={() => {
          if (!selectedBrandId || !pluginKey) return;
          router.push(skillLineHref(selectedBrandId, pluginKey));
        }}
        type="button"
      >
        Assign
      </Button>
    </div>
  );
}
