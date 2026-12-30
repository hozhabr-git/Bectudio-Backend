"use client";

import { useEffect, useState } from "react";
import { PencilIcon, Trash2Icon, UsersIcon } from "lucide-react";
import { DSCard } from "@/components/ds/Card";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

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
  const { t, dir } = useI18n();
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
    let active = true;
    if (brandId) {
      void api<TeamPayload>(`brands/${brandId}/team`, { headers: { "X-Brand-Id": brandId } }).then((result) => {
        if (active && result.ok && result.data) setTeam(result.data);
      });
    }
    return () => { active = false; };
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
    <div className="space-y-6" data-team-workspace>
      <DSCard className="p-5 sm:p-6">
      <form className="space-y-6" onSubmit={submit}>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2 text-sm">
            <Label htmlFor="team-brand">{t("team.brand")}</Label>
            <Select dir={dir} onValueChange={setBrandId} value={brandId}>
              <SelectTrigger id="team-brand" className="h-11 rounded-xl bg-background"><SelectValue /></SelectTrigger>
              <SelectContent>
              {brands.map((brand) => (
                <SelectItem key={brand.id} value={brand.id}>
                  {brand.name}
                </SelectItem>
              ))}
              </SelectContent>
            </Select>
          </div>
          {allowOwnerRole ? (
            <div className="space-y-2 text-sm">
              <Label htmlFor="team-role">{t("team.role")}</Label>
              <Select dir={dir} onValueChange={(value) => setRole(value as MemberRole)} value={role}>
                <SelectTrigger id="team-role" className="h-11 rounded-xl bg-background"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="brand_owner">{t("team.owner")}</SelectItem>
                  <SelectItem value="brand_member">{t("team.subUser")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : null}
          <div className="space-y-2 text-sm">
            <Label htmlFor="team-name">{t("team.name")}</Label>
            <Input className="min-h-11 rounded-xl bg-background" id="team-name" onChange={(event) => setName(event.target.value)} required value={name} />
          </div>
          <div className="space-y-2 text-sm">
            <Label htmlFor="team-email">{t("team.username")}</Label>
            <Input
              id="team-email"
              className="min-h-11 rounded-xl bg-background"
              onChange={(event) => setEmail(event.target.value)}
              required
              type="email"
              dir="ltr"
              value={email}
            />
          </div>
          {sendEmail ? null : (
            <div className="space-y-2 text-sm sm:col-span-2">
              <Label htmlFor="team-password">{t("team.password")}</Label>
              <Input
                autoComplete="new-password"
                id="team-password"
                className="min-h-11 rounded-xl bg-background"
                minLength={6}
                onChange={(event) => setPassword(event.target.value)}
                required
                type="password"
                dir="ltr"
                value={password}
              />
            </div>
          )}
          <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-border bg-muted/30 px-4 py-3 text-sm sm:col-span-2">
            <Checkbox
              checked={sendEmail}
              onCheckedChange={(checked) => setSendEmail(checked === true)}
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
          <fieldset className="space-y-3 border-t border-border pt-5">
            <legend className="px-1 text-sm font-medium">{t("team.skills")}</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {agents.map((agent) => (
                <label className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition-colors ${selected.includes(agent.key) ? "border-primary/30 bg-primary/5" : "border-border bg-background hover:bg-muted/40"}`} key={agent.key}>
                  <Checkbox
                    checked={selected.includes(agent.key)}
                    onCheckedChange={() => toggle(agent.key, selected, setSelected)}
                  />
                  {agent.name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {message ? <p role="status" className="rounded-xl bg-muted/40 p-3 text-sm text-muted-foreground">{message}</p> : null}
        {inviteUrl ? (
          <p className="break-all text-sm">
            {t("team.licenseLink")} <a href={inviteUrl}>{inviteUrl}</a>
          </p>
        ) : null}
        <Button className="min-h-11 w-full rounded-xl px-6 sm:w-auto" disabled={pending} type="submit">
          {pending ? t("common.saving") : sendEmail ? t("team.sendLicense") : t("team.createUser")}
        </Button>
      </form>
      </DSCard>

      <DSCard className="space-y-4 p-5 sm:p-6">
        <h2 className="ds-h2 flex items-center gap-3"><UsersIcon className="size-5 text-primary" />{t("team.members")}<span className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">{team.members.length}</span></h2>
        {team.members.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{t("team.empty")}</p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border">
            {team.members.map((member) => (
              <li className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-sm" key={member.userId}>
                <div className="min-w-0 flex-1 break-words">
                  <p className="font-medium">{member.name}</p>
                  <p className="break-all text-muted-foreground" dir="ltr">{member.email}</p>
                  <p className="mt-2 inline-flex rounded-full bg-primary/5 px-2.5 py-1 text-xs text-primary">{roleLabel(member.role, t("team.owner"), t("team.subUser"))}</p>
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
      </DSCard>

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
                <Checkbox
                  checked={editAgents.includes(agent.key)}
                  onCheckedChange={() => toggle(agent.key, editAgents, setEditAgents)}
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
