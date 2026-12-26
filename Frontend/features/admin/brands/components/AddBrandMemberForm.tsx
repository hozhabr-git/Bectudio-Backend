"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { UserPlusIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { addBrandMemberAction } from "@/features/admin/brands/actions";
import { initialBrandAdminActionState } from "@/features/admin/brands/types";

const selectTriggerClassName =
  "bg-background text-foreground dark:bg-background";
const selectMenuClassName =
  "dark border-border bg-popover text-popover-foreground";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button className="gap-2" disabled={pending} type="submit">
      <UserPlusIcon className="size-4" />
      {pending ? "Adding…" : "Add member"}
    </Button>
  );
}

export function AddBrandMemberForm({
  brains,
  defaultBrainId,
}: {
  brains: Array<{ id: string; name: string }>;
  defaultBrainId: string;
}) {
  const [state, formAction] = useActionState(
    addBrandMemberAction,
    initialBrandAdminActionState,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const [brainId, setBrainId] = useState(defaultBrainId);
  const selectedBrain = brains.find((brain) => brain.id === brainId);

  useEffect(() => {
    if (state.status === "success") {
      formRef.current?.reset();
      setBrainId(defaultBrainId);
    }
  }, [defaultBrainId, state]);

  return (
    <form action={formAction} className="grid gap-3" ref={formRef}>
      <input name="brand_id" type="hidden" value={brainId} />
      <input name="assignment" type="hidden" value="brain" />
      <input name="role" type="hidden" value="OWNER" />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`member-name-${defaultBrainId}`}>Display name</Label>
          <Input
            id={`member-name-${defaultBrainId}`}
            name="full_name"
            placeholder="Ada Lovelace"
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`member-email-${defaultBrainId}`}>Email</Label>
          <Input
            id={`member-email-${defaultBrainId}`}
            name="email"
            placeholder="member@example.com"
            required
            type="email"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`member-password-${defaultBrainId}`}>Password</Label>
          <Input
            autoComplete="new-password"
            id={`member-password-${defaultBrainId}`}
            minLength={8}
            name="password"
            required
            type="password"
          />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor={`member-assignment-${defaultBrainId}`}>Assignment</Label>
          <Select onValueChange={setBrainId} value={brainId || undefined}>
            <SelectTrigger
              className={selectTriggerClassName}
              id={`member-assignment-${defaultBrainId || "new"}`}
            >
              <SelectValue placeholder="Choose a brain" />
            </SelectTrigger>
            <SelectContent className={selectMenuClassName}>
              {brains.map((brain) => (
                <SelectItem key={brain.id} value={brain.id}>
                  {brain.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {selectedBrain ? (
            <p className="text-xs text-muted-foreground">
              Brain: {selectedBrain.name}
            </p>
          ) : null}
        </div>
      </div>

      {state.status === "error" ? (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
      {state.status === "success" ? (
        <Alert>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      <div className="flex justify-end">
        <SubmitButton />
      </div>
    </form>
  );
}
