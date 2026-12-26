"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { Loader2Icon, SparklesIcon, UploadIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { InlineLoader } from "@/components/ui/inline-loader";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CampaignStudioMessage } from "@/features/campaign-studio/components/CampaignStudioMessage";
import {
  initialCreativeAssetActionState,
  type CreativeAssetActionState,
} from "@/features/campaign-studio/proposal-builder/creative-assets-action-state";
import type { CreativeAssetType } from "@/features/campaign-studio/proposal-builder/creative-asset-catalog";
import {
  draftCreativeAssetAction,
  generateCreativeAssetAction,
  saveCreativeAssetAction,
} from "@/features/campaign-studio/proposal-builder/creative-assets-actions";

/**
 * Build surface. A person picks the Asset type and produces the content —
 * everything the Campaign already knows (brief, touchpoint, rights,
 * provenance) is filled in server-side rather than asked for again.
 */
export function CreativeAssetComposer({
  campaignId,
  assetTypes = [],
  enabledAssetTypeKeys,
  onAssetSaved,
}: {
  campaignId: string;
  assetTypes: CreativeAssetType[];
  enabledAssetTypeKeys: string[];
  onAssetSaved?: (
    executionAssetId: string,
    actionState: CreativeAssetActionState,
  ) => void;
}) {
  const [assetTypeKey, setAssetTypeKey] = useState(
    assetTypes.find((type) => enabledAssetTypeKeys.includes(type.key))?.key ?? "",
  );
  const [content, setContent] = useState("");

  const [draftState, draftAction, draftPending] = useActionState(
    draftCreativeAssetAction,
    initialCreativeAssetActionState,
  );
  const [saveState, saveAction, savePending] = useActionState(
    saveCreativeAssetAction,
    initialCreativeAssetActionState,
  );
  const [generateState, generateAction, generatePending] = useActionState(
    generateCreativeAssetAction,
    initialCreativeAssetActionState,
  );

  const assetType = useMemo(
    () => assetTypes.find((type) => type.key === assetTypeKey) ?? null,
    [assetTypes, assetTypeKey],
  );
  const isText = assetType?.kind === "TEXT";
  const isEnabled = Boolean(assetType && enabledAssetTypeKeys.includes(assetType.key));

  useEffect(() => {
    if (saveState.executionAssetId) {
      onAssetSaved?.(saveState.executionAssetId, saveState);
    }
  }, [onAssetSaved, saveState]);

  useEffect(() => {
    if (generateState.executionAssetId) {
      onAssetSaved?.(generateState.executionAssetId, generateState);
    }
  }, [generateState, onAssetSaved]);

  if (!assetTypes.length) {
    return (
      <CampaignStudioMessage
        kind="blocked"
        recovery={
          <Button
            onClick={() => window.location.reload()}
            size="sm"
            type="button"
            variant="outline"
          >
            Try again
          </Button>
        }
      >
        <p className="font-medium">Creative Asset catalog is unavailable</p>
        <p>
          Refresh after the Creative Development database setup is complete.
        </p>
      </CampaignStudioMessage>
    );
  }

  return (
    <div className="space-y-4" data-creative-asset-composer>
      <div className="space-y-2">
        <Label htmlFor="creative-asset-type">What are you making?</Label>
        <select
          className="h-10 w-full max-w-sm rounded-md border bg-background px-3 text-sm outline-none focus:border-primary"
          id="creative-asset-type"
          onChange={(event) => {
            setAssetTypeKey(event.target.value);
            setContent("");
          }}
          value={assetTypeKey}
        >
          {assetTypes.map((type) => (
            <option
              disabled={!enabledAssetTypeKeys.includes(type.key)}
              key={type.key}
              value={type.key}
            >
              {type.label}
              {!enabledAssetTypeKeys.includes(type.key)
                ? " — not selected in Media Plan"
                : ""}
            </option>
          ))}
        </select>
        {assetType ? (
          <p className="text-sm text-muted-foreground">{assetType.guidance}</p>
        ) : null}
      </div>

      {!isEnabled ? (
        <CampaignStudioMessage
          kind="blocked"
          recovery={
            <Button asChild size="sm" variant="outline">
              <a href={`/campaign-studio/${campaignId}`}>Go to Strategy</a>
            </Button>
          }
        >
          <p className="font-medium">Execution Track is disabled</p>
          <p>
            Select this department in the Media Plan before it is approved.
          </p>
        </CampaignStudioMessage>
      ) : isText ? (
        <>
          <form
            action={draftAction}
            className="flex flex-wrap items-center gap-2"
            id="draft-creative-asset"
          >
            <input name="campaignId" type="hidden" value={campaignId} />
            <input name="assetType" type="hidden" value={assetTypeKey} />
            <input name="instruction" type="hidden" value="" />
            <Button disabled={draftPending} size="sm" type="submit" variant="outline">
              {draftPending ? (
                <InlineLoader
                  label="The Campaign Brain is drafting your asset"
                  size={16}
                />
              ) : (
                <SparklesIcon className="size-4" />
              )}
              Draft it for me
            </Button>
            <span className="text-xs text-muted-foreground">
              Written from the approved campaign. You stay the editor.
            </span>
          </form>

          {draftState.status === "success" && draftState.draft ? (
            <div className="rounded-lg border bg-muted/30 p-3">
              <p className="whitespace-pre-wrap text-sm leading-6" dir="auto">
                {draftState.draft}
              </p>
              <Button
                className="mt-2"
                onClick={() => setContent(draftState.draft ?? "")}
                size="sm"
                type="button"
                variant="outline"
              >
                Use this draft
              </Button>
            </div>
          ) : null}
          {draftState.status === "error" || draftState.status === "blocked" ? (
            <CampaignStudioMessage
              kind="error"
              recovery={
                <Button
                  form="draft-creative-asset"
                  size="sm"
                  type="submit"
                  variant="outline"
                >
                  Try again
                </Button>
              }
            >
              {draftState.message}
            </CampaignStudioMessage>
          ) : null}

          <form
            action={saveAction}
            className="space-y-2"
            id="save-creative-asset"
          >
            <input name="campaignId" type="hidden" value={campaignId} />
            <input name="assetType" type="hidden" value={assetTypeKey} />
            <Label className="sr-only" htmlFor="creative-asset-content">
              {assetType?.label}
            </Label>
            <Textarea
              className="min-h-56 text-sm"
              dir="auto"
              id="creative-asset-content"
              name="content"
              onChange={(event) => setContent(event.target.value)}
              placeholder={`Write the ${assetType?.label ?? "Asset"}, or let the campaign draft it for you.`}
              value={content}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button
                disabled={savePending || !content.trim()}
                name="intent"
                size="sm"
                type="submit"
                value="save"
                variant="outline"
              >
                {savePending ? <Loader2Icon className="size-4 animate-spin" /> : null}
                Save Asset
              </Button>
              <Button
                disabled={savePending || !content.trim()}
                name="intent"
                size="sm"
                type="submit"
                value="evaluate"
              >
                {savePending ? (
                  <InlineLoader
                    label="The Campaign Brain is evaluating your asset"
                    size={16}
                  />
                ) : (
                  <SparklesIcon className="size-4" />
                )}
                Evaluate with Brain
              </Button>
            </div>
          </form>
        </>
      ) : (
        <div className="space-y-3">
          <form
            action={generateAction}
            className="flex flex-wrap items-center gap-2"
            id="generate-creative-asset"
          >
            <input name="campaignId" type="hidden" value={campaignId} />
            <input name="assetType" type="hidden" value={assetTypeKey} />
            <input name="instruction" type="hidden" value="" />
            <Button
              disabled={generatePending}
              name="intent"
              size="sm"
              type="submit"
              value="evaluate"
            >
              {generatePending ? (
                <InlineLoader
                  label="The Campaign Brain is generating and evaluating your asset"
                  size={16}
                />
              ) : (
                <SparklesIcon className="size-4" />
              )}
              Generate & evaluate
            </Button>
            <span className="text-xs text-muted-foreground">
              Built from the Key Visual approved in the previous phase.
            </span>
          </form>
          {generateState.status !== "idle" && !generateState.executionAssetId ? (
            <CampaignStudioMessage
              kind={generateState.status === "success" ? "success" : "error"}
              recovery={
                generateState.status !== "success" ? (
                  <Button
                    form="generate-creative-asset"
                    size="sm"
                    type="submit"
                    variant="outline"
                  >
                    Try again
                  </Button>
                ) : undefined
              }
            >
              {generateState.message}
            </CampaignStudioMessage>
          ) : null}

        <form
          action={saveAction}
          className="flex flex-wrap items-center gap-2"
          id="upload-creative-asset"
        >
          <input name="campaignId" type="hidden" value={campaignId} />
          <input name="assetType" type="hidden" value={assetTypeKey} />
          <input
            accept="image/png,image/jpeg,image/webp"
            className="text-sm file:me-3 file:rounded-md file:border file:bg-muted file:px-3 file:py-1.5 file:text-sm"
            name="file"
            type="file"
          />
          <Button
            disabled={savePending}
            name="intent"
            size="sm"
            type="submit"
            value="evaluate"
          >
            {savePending ? (
              <InlineLoader
                label="The Campaign Brain is evaluating your uploaded asset"
                size={16}
              />
            ) : (
              <UploadIcon className="size-4" />
            )}
            Upload & evaluate
          </Button>
        </form>
        </div>
      )}

      {saveState.status !== "idle" && !saveState.executionAssetId ? (
        <CampaignStudioMessage
          kind={saveState.status === "success" ? "success" : "error"}
          recovery={
            saveState.status !== "success" ? (
              <Button
                form={isText ? "save-creative-asset" : "upload-creative-asset"}
                size="sm"
                type="submit"
                variant="outline"
              >
                Try again
              </Button>
            ) : undefined
          }
        >
          {saveState.message}
        </CampaignStudioMessage>
      ) : null}
    </div>
  );
}
