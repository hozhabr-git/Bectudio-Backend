"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";

export function NestCreateBrandForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("");
  const [website, setWebsite] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    setMessage("");
    const body: Record<string, string> = { name };
    if (industry.trim()) body.industry = industry.trim();
    if (website.trim()) body.website = website.trim();
    if (ownerEmail.trim()) body.ownerEmail = ownerEmail.trim();
    const result = await api<{ id: string; name: string }>("admin/brands", {
      method: "POST",
      body: JSON.stringify(body),
    });
    setPending(false);
    if (!result.ok) {
      setError(result.message || "The brand could not be created.");
      return;
    }
    setName("");
    setIndustry("");
    setWebsite("");
    setOwnerEmail("");
    setMessage(`${result.data?.name ?? "Brand"} was created.`);
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Add brand</CardTitle>
        <CardDescription>
          Create a brand workspace. Optionally assign an existing account as the brand owner by email.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form className="grid gap-4" onSubmit={submit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="brand_name">Brand name</Label>
              <Input id="brand_name" onChange={(event) => setName(event.target.value)} required value={name} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="industry">Industry</Label>
              <Input id="industry" onChange={(event) => setIndustry(event.target.value)} value={industry} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="website">Website</Label>
              <Input
                id="website"
                onChange={(event) => setWebsite(event.target.value)}
                placeholder="https://example.com"
                type="url"
                value={website}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="owner_email">Owner email</Label>
              <Input
                id="owner_email"
                onChange={(event) => setOwnerEmail(event.target.value)}
                placeholder="owner@example.com"
                type="email"
                value={ownerEmail}
              />
            </div>
          </div>
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          {message ? (
            <Alert>
              <AlertDescription>{message}</AlertDescription>
            </Alert>
          ) : null}
          <div className="flex justify-end">
            <Button disabled={pending} type="submit">
              {pending ? "Creating…" : "Create brand"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
