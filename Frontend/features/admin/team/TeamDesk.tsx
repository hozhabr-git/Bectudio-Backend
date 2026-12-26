"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";

type BrandOption = { id: string; name: string };
type AgentOption = { key: string; name: string };
type TeamMember = { userId: string; email: string; name: string; role: string; agentKeys: string[] };
type TeamInvite = { id: string; email: string; name: string | null; role?: string; agentKeys: string[]; expiresAt: string };
type TeamPayload = { members: TeamMember[]; invites: TeamInvite[] };
type MemberRole = "brand_owner" | "brand_member";

function roleLabel(role: string) {
  return role === "brand_owner" || role === "OWNER" ? "Brand owner" : "Sub user";
}

export function TeamDesk({
  brands,
  agents,
  allowOwnerRole = false,
}: {
  brands: BrandOption[];
  agents: AgentOption[];
  allowOwnerRole?: boolean;
}) {
  const [brandId, setBrandId] = useState(brands[0]?.id ?? "");
  const [role, setRole] = useState<MemberRole>("brand_member");
  const [sendEmail, setSendEmail] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [team, setTeam] = useState<TeamPayload>({ members: [], invites: [] });
  const [message, setMessage] = useState("");
  const [inviteUrl, setInviteUrl] = useState("");
  const [pending, setPending] = useState(false);
  const ownerRole = allowOwnerRole && role === "brand_owner";

  useEffect(() => {
    if (!brandId) return;
    let cancelled = false;
    void api<TeamPayload>(`brands/${brandId}/team`, { headers: { "X-Brand-Id": brandId } }).then((result) => {
      if (!cancelled && result.ok && result.data) setTeam(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, [brandId, message]);

  function toggle(key: string) {
    setSelected((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!brandId) {
      setMessage("Choose a brand.");
      return;
    }
    if (!ownerRole && selected.length === 0) {
      setMessage("Choose at least one skill for a sub user.");
      return;
    }
    setPending(true);
    setInviteUrl("");
    const path = sendEmail ? `brands/${brandId}/team/invites` : `brands/${brandId}/team`;
    const body = sendEmail
      ? { name, email, role: ownerRole ? "brand_owner" : "brand_member", agentKeys: ownerRole ? [] : selected }
      : {
          name,
          email,
          password,
          role: ownerRole ? "brand_owner" : "brand_member",
          agentKeys: ownerRole ? [] : selected,
        };
    const result = await api<{ message?: string; inviteUrl?: string }>(path, {
      method: "POST",
      headers: { "X-Brand-Id": brandId },
      body: JSON.stringify(body),
    });
    setPending(false);
    setMessage(result.ok ? result.data?.message || "Saved." : result.message || "The team update failed.");
    if (result.ok && result.data?.inviteUrl) setInviteUrl(result.data.inviteUrl);
    if (result.ok && !sendEmail) {
      setName("");
      setEmail("");
      setPassword("");
    }
  }

  return (
    <div className="space-y-8">
      <form className="space-y-4 rounded-xl border border-border p-4" onSubmit={submit}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-2 text-sm">
            <Label htmlFor="team-brand">Brand</Label>
            <select
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
              id="team-brand"
              onChange={(event) => setBrandId(event.target.value)}
              value={brandId}
            >
              {brands.map((brand) => (
                <option key={brand.id} value={brand.id}>
                  {brand.name}
                </option>
              ))}
            </select>
          </label>
          {allowOwnerRole ? (
            <label className="space-y-2 text-sm">
              <Label htmlFor="team-role">Role</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                id="team-role"
                onChange={(event) => setRole(event.target.value as MemberRole)}
                value={role}
              >
                <option value="brand_owner">Brand owner</option>
                <option value="brand_member">Sub user</option>
              </select>
            </label>
          ) : null}
          <label className="space-y-2 text-sm">
            <Label htmlFor="team-name">Name</Label>
            <Input id="team-name" onChange={(event) => setName(event.target.value)} required value={name} />
          </label>
          <label className="space-y-2 text-sm">
            <Label htmlFor="team-email">Username</Label>
            <Input
              id="team-email"
              onChange={(event) => setEmail(event.target.value)}
              required
              type="email"
              value={email}
            />
          </label>
          {sendEmail ? null : (
            <label className="space-y-2 text-sm sm:col-span-2">
              <Label htmlFor="team-password">Password</Label>
              <Input
                autoComplete="new-password"
                id="team-password"
                minLength={12}
                onChange={(event) => setPassword(event.target.value)}
                required
                type="password"
                value={password}
              />
            </label>
          )}
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              checked={sendEmail}
              onChange={(event) => setSendEmail(event.target.checked)}
              type="checkbox"
            />
            Send email
          </label>
          <p className="text-sm text-muted-foreground sm:col-span-2">
            A username and password signs them in directly. No license key is required. Turn on Send email to mail a
            license-key link. They open that link, choose a password, and sign in.
          </p>
        </div>
        {ownerRole ? (
          <p className="text-sm text-muted-foreground">A brand owner can use every skill on that brand.</p>
        ) : (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Skills</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {agents.map((agent) => (
                <label className="flex items-center gap-2 text-sm" key={agent.key}>
                  <input
                    checked={selected.includes(agent.key)}
                    onChange={() => toggle(agent.key)}
                    type="checkbox"
                  />
                  {agent.name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
        {inviteUrl ? (
          <p className="break-all text-sm">
            License link: <a href={inviteUrl}>{inviteUrl}</a>
          </p>
        ) : null}
        <Button disabled={pending} type="submit">
          {pending ? "Saving…" : sendEmail ? "Send license link" : "Create user"}
        </Button>
      </form>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Members</h2>
        {team.members.length === 0 ? (
          <p className="text-sm text-muted-foreground">No accounts on this brand yet.</p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border">
            {team.members.map((member) => (
              <li className="px-4 py-3 text-sm" key={member.userId}>
                <p className="font-medium">{member.name}</p>
                <p className="text-muted-foreground">{member.email}</p>
                <p className="mt-1">{roleLabel(member.role)}</p>
                {member.role === "brand_owner" || member.role === "OWNER" ? null : (
                  <p className="mt-1">{member.agentKeys.join(", ") || "No skills"}</p>
                )}
              </li>
            ))}
          </ul>
        )}
        {team.invites.length > 0 ? (
          <ul className="space-y-2 text-sm text-muted-foreground">
            {team.invites.map((invite) => (
              <li key={invite.id}>
                Pending link for {invite.email} · {roleLabel(invite.role ?? "brand_member")}
                {invite.agentKeys.length ? ` · ${invite.agentKeys.join(", ")}` : ""}
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}
