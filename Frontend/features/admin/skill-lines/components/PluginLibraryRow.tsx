"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { RemovePluginButton } from "@/features/admin/skill-lines/components/RemovePluginButton";
import { UpdatePluginForm } from "@/features/admin/skill-lines/components/UpdatePluginForm";

export function PluginLibraryRow({
  brandId,
  pluginKey,
  pluginName,
}: {
  brandId?: string;
  pluginKey: string;
  pluginName: string;
}) {
  const [editing, setEditing] = useState(false);

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium">{pluginName}</p>
        <div className="flex items-center gap-2">
          <Button
            onClick={() => setEditing((open) => !open)}
            size="sm"
            type="button"
            variant="outline"
          >
            Update
          </Button>
          <RemovePluginButton
            brandId={brandId}
            pluginKey={pluginKey}
            pluginName={pluginName}
          />
        </div>
      </div>
      {editing ? (
        <div className="pt-3">
          <UpdatePluginForm
            brandId={brandId}
            pluginKey={pluginKey}
            pluginName={pluginName}
          />
        </div>
      ) : null}
    </div>
  );
}
