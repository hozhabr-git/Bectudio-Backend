"use client";

import { useEffect, useState } from "react";
import { PencilIcon, Trash2Icon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n/locale-provider";

type BrandOption = { id: string; name: string };
type AgentOption = { key: string; name: string };
type TeamMember = { userId: string; email: string; name: string; role: string; agentKeys: string[] };
type TeamInvite = { id: string; email: string; name: string | null; role?: string; agentKeys: string[]; expiresAt: string };
type TeamPayload = { members: TeamMember[]; invites: TeamInvite[] };
type MemberRole = "brand_owner" | "brand_member";

function roleLabel(role: string, owner: string, subUser: string) {
  return role === "brand_owner" || role === "OWNER" ? owner : subUser;
}

function isOwnerRole(role: string) {
  return role === "brand_owner" || role === "OWNER";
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
  const { t } = useI18n();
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
  const [editMember, setEditMember] = useState<TeamMember | null>(null);
  const [editAgents, setEditAgents] = useState<string[]>([]);
  const [removeMember, setRemoveMember] = useState<TeamMember | null>(null);
  const [removeInvite, setRemoveInvite] = useState<TeamInvite | null>(null);
  const ownerRole = allowOwnerRole && role === "brand_owner";
  const agentName = (key: string) => agents.find((agent) => agent.key === key)?.name ?? key;

  async function loadTeam(nextBrandId = brandId) {
    if (!nextBrandId) return;
    const result = await api<TeamPayload>(`brands/${nextBrandId}/team`, { headers: { "X-Brand-Id": nextBrandId } });
    if (result.ok && result.data) setTeam(result.data);
  }

  useEffect(() => {
    void loadTeam(brandId);
  }, [brandId]);

  function toggle(key: string, current: string[], setCurrent: (next: string[]) => void) {
    setCurrent(current.includes(key) ? current.filter((item) => item !== key) : [...current, key]);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!brandId) {
      setMessage(t("team.chooseBrand"));
      return;
    }
    if (!ownerRole && selected.length === 0) {
      setMessage(t("team.chooseSkill"));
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
    setMessage(result.ok ? result.data?.message || t("team.saved") : result.message || t("team.updateFailed"));
    if (result.ok && result.data?.inviteUrl) setInviteUrl(result.data.inviteUrl);
    if (result.ok && !sendEmail) {
      setName("");
      setEmail("");
      setPassword("");
      setSelected([]);
    }
    if (result.ok) await loadTeam();
  }

  async function saveAgents() {
    if (!editMember || !brandId) return;
    if (editAgents.length === 0) {
      setMessage(t("team.chooseSkill"));
      return;
    }
    setPending(true);
    const result = await api<TeamPayload>(`brands/${brandId}/team/${editMember.userId}`, {
      method: "PATCH",
      headers: { "X-Brand-Id": brandId },
      body: JSON.stringify({ agentKeys: editAgents }),
    });
    setPending(false);
    setMessage(result.ok ? t("team.agentsUpdated") : result.message || t("team.agentsUpdateFailed"));
    if (result.ok && result.data) {
      setTeam(result.data);
      setEditMember(null);
    }
  }

  async function confirmRemoveMember() {
    if (!removeMember || !brandId) return;
    setPending(true);
    const result = await api<TeamPayload>(`brands/${brandId}/team/${removeMember.userId}`, {
      method: "DELETE",
      headers: { "X-Brand-Id": brandId },
    });
    setPending(false);
    setMessage(result.ok ? t("team.memberRemoved") : result.message || t("team.memberRemoveFailed"));
    if (result.ok && result.data) {
      setTeam(result.data);
      setRemoveMember(null);
    }
  }

  async function confirmRemoveInvite() {
    if (!removeInvite || !brandId) return;
    setPending(true);
    const result = await api<TeamPayload>(`brands/${brandId}/team/invites/${removeInvite.id}`, {
      method: "DELETE",
      headers: { "X-Brand-Id": brandId },
    });
    setPending(false);
    setMessage(result.ok ? t("team.inviteRemoved") : result.message || t("team.inviteRemoveFailed"));
    if (result.ok && result.data) {
      setTeam(result.data);
      setRemoveInvite(null);
    }
  }

  return (
    <div className="space-y-8">
      <form className="space-y-4 rounded-xl border border-border p-4" onSubmit={submit}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-2 text-sm">
            <Label htmlFor="team-brand">{t("team.brand")}</Label>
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
              <Label htmlFor="team-role">{t("team.role")}</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                id="team-role"
                onChange={(event) => setRole(event.target.value as MemberRole)}
                value={role}
              >
                <option value="brand_owner">{t("team.owner")}</option>
                <option value="brand_member">{t("team.subUser")}</option>
              </select>
            </label>
          ) : null}
          <label className="space-y-2 text-sm">
            <Label htmlFor="team-name">{t("team.name")}</Label>
            <Input id="team-name" onChange={(event) => setName(event.target.value)} required value={name} />
          </label>
          <label className="space-y-2 text-sm">
            <Label htmlFor="team-email">{t("team.username")}</Label>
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
              <Label htmlFor="team-password">{t("team.password")}</Label>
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
            {t("team.sendEmail")}
          </label>
          <p className="text-sm text-muted-foreground sm:col-span-2">
            {t("team.hint")}
          </p>
        </div>
        {ownerRole ? (
          <p className="text-sm text-muted-foreground">{t("team.ownerHint")}</p>
        ) : (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{t("team.skills")}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {agents.map((agent) => (
                <label className="flex items-center gap-2 text-sm" key={agent.key}>
                  <input
                    checked={selected.includes(agent.key)}
                    onChange={() => toggle(agent.key, selected, setSelected)}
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
            {t("team.licenseLink")} <a href={inviteUrl}>{inviteUrl}</a>
          </p>
        ) : null}
        <Button disabled={pending} type="submit">
          {pending ? t("common.saving") : sendEmail ? t("team.sendLicense") : t("team.createUser")}
        </Button>
      </form>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("team.members")}</h2>
        {team.members.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("team.empty")}</p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border">
            {team.members.map((member) => (
              <li className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-sm" key={member.userId}>
                <div>
                  <p className="font-medium">{member.name}</p>
                  <p className="text-muted-foreground">{member.email}</p>
                  <p className="mt-1">{roleLabel(member.role, t("team.owner"), t("team.subUser"))}</p>
                  {isOwnerRole(member.role) ? null : (
                    <p className="mt-1">{member.agentKeys.map(agentName).join(", ") || t("team.noSkills")}</p>
                  )}
                </div>
                {isOwnerRole(member.role) ? null : (
                  <div className="flex gap-2">
                    <Button
                      aria-label={`${t("team.editAgents")} ${member.email}`}
                      onClick={() => {
                        setEditMember(member);
                        setEditAgents(member.agentKeys);
                      }}
                      size="icon"
                      title={t("team.editAgents")}
                      type="button"
                      variant="outline"
                    >
                      <PencilIcon />
                    </Button>
                    <Button
                      aria-label={`${t("common.remove")} ${member.email}`}
                      onClick={() => setRemoveMember(member)}
                      size="icon"
                      title={t("common.remove")}
                      type="button"
                      variant="outline"
                    >
                      <Trash2Icon />
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {team.invites.length > 0 ? (
          <ul className="space-y-2 text-sm">
            {team.invites.map((invite) => (
              <li className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground" key={invite.id}>
                <span>
                  {t("team.pendingLink", { email: invite.email })} · {roleLabel(invite.role ?? "brand_member", t("team.owner"), t("team.subUser"))}
                  {invite.agentKeys.length ? ` · ${invite.agentKeys.map(agentName).join(", ")}` : ""}
                </span>
                <Button
                  aria-label={`${t("common.remove")} ${invite.email}`}
                  onClick={() => setRemoveInvite(invite)}
                  size="icon"
                  title={t("common.remove")}
                  type="button"
                  variant="outline"
                >
                  <Trash2Icon />
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <Dialog onOpenChange={(open) => !open && setEditMember(null)} open={Boolean(editMember)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("team.assignAgents")}</DialogTitle>
            <DialogDescription>
              {t("team.assignLead", { email: editMember?.email ?? "" })}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 sm:grid-cols-2">
            {agents.map((agent) => (
              <label className="flex items-center gap-2 text-sm" key={agent.key}>
                <input
                  checked={editAgents.includes(agent.key)}
                  onChange={() => toggle(agent.key, editAgents, setEditAgents)}
                  type="checkbox"
                />
                {agent.name}
              </label>
            ))}
          </div>
          <DialogFooter>
            <Button onClick={() => setEditMember(null)} type="button" variant="outline">
              {t("common.cancel")}
            </Button>
            <Button disabled={pending} onClick={() => void saveAgents()} type="button">
              {t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog onOpenChange={(open) => !open && setRemoveMember(null)} open={Boolean(removeMember)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("team.removeMember", { email: removeMember?.email ?? "" })}</DialogTitle>
            <DialogDescription>{t("team.removeMemberLead")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setRemoveMember(null)} type="button" variant="outline">
              {t("common.cancel")}
            </Button>
            <Button disabled={pending} onClick={() => void confirmRemoveMember()} type="button" variant="destructive">
              {t("common.remove")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog onOpenChange={(open) => !open && setRemoveInvite(null)} open={Boolean(removeInvite)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("team.removeInvite", { email: removeInvite?.email ?? "" })}</DialogTitle>
            <DialogDescription>{t("team.removeInviteLead")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setRemoveInvite(null)} type="button" variant="outline">
              {t("common.cancel")}
            </Button>
            <Button disabled={pending} onClick={() => void confirmRemoveInvite()} type="button" variant="destructive">
              {t("common.remove")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
