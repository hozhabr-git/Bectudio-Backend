"use client";

import { useActionState, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { PlusIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { initialCampaignPilotFormState } from "@/features/admin/campaign-studio/form-state";
import type { CampaignPilotBrandOption } from "@/features/admin/campaign-studio/types";
import { createCampaignPilotAction } from "@/features/campaign-studio/actions";

function SubmitButton() {
  const { pending } = useFormStatus();

  return (
    <Button disabled={pending} type="submit">
      {pending ? "Creating…" : "Create Campaign"}
    </Button>
  );
}

export function CreateCampaignDialog({
  brands,
}: {
  brands: CampaignPilotBrandOption[];
}) {
  const [open, setOpen] = useState(false);
  const openedWithPointerRef = useRef(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [state, formAction] = useActionState(
    createCampaignPilotAction,
    initialCampaignPilotFormState,
  );
  const hasBrands = brands.length > 0;

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger asChild>
        <Button
          className="gap-2"
          disabled={!hasBrands}
          onKeyDown={() => {
            openedWithPointerRef.current = false;
          }}
          onPointerDown={() => {
            openedWithPointerRef.current = true;
          }}
          ref={triggerRef}
          type="button"
        >
          <PlusIcon className="size-4" />
          New Campaign
        </Button>
      </DialogTrigger>
      <DialogContent
        onCloseAutoFocus={(event) => {
          if (openedWithPointerRef.current) {
            event.preventDefault();
            triggerRef.current?.blur();
          }

          openedWithPointerRef.current = false;
        }}
      >
        <DialogHeader>
          <DialogTitle>Create Campaign</DialogTitle>
          <DialogDescription>
            Create a campaign workspace, then add the strategy documents your
            team will use to build the Campaign Brain.
          </DialogDescription>
        </DialogHeader>

        <form action={formAction} className="grid gap-5">
          <div className="space-y-2">
            <Label htmlFor="campaign-brand">Client Brand</Label>
            <Select name="brand_id" required>
              <SelectTrigger id="campaign-brand">
                <SelectValue placeholder="Select a client brand" />
              </SelectTrigger>
              <SelectContent>
                {brands.map((brand) => (
                  <SelectItem key={brand.id} value={brand.id}>
                    {brand.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="campaign-name">Campaign Name</Label>
            <Input
              autoComplete="off"
              id="campaign-name"
              name="campaign_name"
              placeholder="e.g. Summer Product Launch"
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="campaign-description">
              Description <span className="text-muted-foreground">(optional)</span>
            </Label>
            <Textarea
              id="campaign-description"
              name="description"
              placeholder="Add a short summary of the campaign objective or context."
              rows={4}
            />
          </div>

          {state.status === "error" ? (
            <Alert variant="destructive">
              <AlertDescription>{state.message}</AlertDescription>
            </Alert>
          ) : null}

          <DialogFooter>
            <Button
              onClick={() => setOpen(false)}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <SubmitButton />
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
