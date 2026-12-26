"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, setApiTokens, type BackendSession } from "@/lib/api";

type Preview = {
  email: string;
  name: string | null;
  brandName: string;
  agents: Array<{ key: string; name: string }>;
};

export function JoinForm() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token") ?? "";
  const [preview, setPreview] = useState<Preview | null>(null);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!token) return;
    void api<Preview>("team/invites/preview", {
      method: "POST",
      auth: false,
      body: JSON.stringify({ token }),
    }).then((result) => {
      if (!result.ok || !result.data) {
        setMessage(result.message || "This invitation is no longer available.");
        return;
      }
      setPreview(result.data);
      setName(result.data.name ?? "");
    });
  }, [token]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    const result = await api<BackendSession>("team/join", {
      method: "POST",
      auth: false,
      body: JSON.stringify({ token, name, password }),
    });
    setPending(false);
    if (!result.ok || !result.data) {
      setMessage(result.message || "The invitation could not be accepted.");
      return;
    }
    setApiTokens(result.data);
    router.push("/home");
  }

  if (!token) return <p className="text-sm text-muted-foreground">This join link is missing its token.</p>;

  return (
    <form className="space-y-4" onSubmit={submit}>
      <div>
        <h1 className="text-2xl font-semibold">Join {preview?.brandName ?? "the brand"}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This link is your license key. Choose a password to sign in.
          {preview?.agents.length
            ? ` Skills: ${preview.agents.map((agent) => agent.name).join(", ")}.`
            : preview
              ? " This account is the brand owner."
              : ""}
        </p>
      </div>
      <label className="block space-y-2 text-sm">
        <Label htmlFor="join-name">Name</Label>
        <Input id="join-name" onChange={(event) => setName(event.target.value)} required value={name} />
      </label>
      <label className="block space-y-2 text-sm">
        <Label htmlFor="join-password">Password</Label>
        <Input
          autoComplete="new-password"
          id="join-password"
          minLength={12}
          onChange={(event) => setPassword(event.target.value)}
          required
          type="password"
          value={password}
        />
      </label>
      {message ? <p className="text-sm text-destructive">{message}</p> : null}
      <Button disabled={pending || !preview} type="submit">
        {pending ? "Joining…" : "Set password and join"}
      </Button>
    </form>
  );
}
