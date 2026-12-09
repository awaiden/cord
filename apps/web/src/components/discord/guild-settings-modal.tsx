import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, Bot, GripVertical, Plus, Shield, Trash2, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  hasPermission,
  parsePermissions,
  PERMISSION_CATALOG,
  PermissionFlags,
  serializePermissions,
} from "@cord/shared/permissions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  apiFetch,
  type BotDto,
  type ChannelDto,
  type GuildDto,
  type MemberDto,
  type RoleDto,
} from "@/lib/api";
import { cn } from "@/lib/utils";

type Tab = "overview" | "roles" | "overwrites" | "invites" | "bans" | "bots";

export function GuildSettingsModal({
  guild,
  isOwner,
  myPermissions,
  roles,
  channels,
  members,
  onClose,
}: {
  guild: GuildDto;
  isOwner: boolean;
  myPermissions: string;
  roles: RoleDto[];
  channels: ChannelDto[];
  members: MemberDto[];
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<Tab>("overview");
  const [name, setName] = useState(guild.name);
  const [description, setDescription] = useState(guild.description ?? "");
  const [systemChannelId, setSystemChannelId] = useState(guild.systemChannelId ?? "");

  // Roles editor state
  const [selectedRoleId, setSelectedRoleId] = useState<string>(roles[0]?.id ?? "");
  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleColor, setNewRoleColor] = useState("#5865f2");
  const [draggedRoleId, setDraggedRoleId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    roleId: string;
    position: "before" | "after";
  } | null>(null);

  // Channel overwrites state
  const nonCatChannels = channels.filter((c) => c.type !== "category");
  const [selectedChannelId, setSelectedChannelId] = useState<string>(nonCatChannels[0]?.id ?? "");
  const [owTargetType, setOwTargetType] = useState<"role" | "member">("role");
  const [owTargetId, setOwTargetId] = useState<string>(roles[0]?.id ?? "");

  const canManageGuild = hasPermission(myPermissions, PermissionFlags.MANAGE_GUILD);
  const canManageRoles = hasPermission(myPermissions, PermissionFlags.MANAGE_ROLES);
  const canManageChannels = hasPermission(myPermissions, PermissionFlags.MANAGE_CHANNELS);
  const canCreateInvites = hasPermission(myPermissions, PermissionFlags.CREATE_INVITES);
  const canBanMembers = hasPermission(myPermissions, PermissionFlags.BAN_MEMBERS);
  const canManageBots = hasPermission(myPermissions, PermissionFlags.MANAGE_BOTS);

  const invitesQuery = useQuery({
    queryKey: ["guild", guild.id, "invites"],
    queryFn: () =>
      apiFetch<{
        invites: Array<{
          code: string;
          uses: number;
          maxUses: number | null;
          expiresAt: string | null;
          creator: { name: string };
        }>;
      }>(`/api/guilds/${guild.id}/invites`),
    enabled: tab === "invites" && canCreateInvites,
  });

  const bansQuery = useQuery({
    queryKey: ["guild", guild.id, "bans"],
    queryFn: () =>
      apiFetch<{
        bans: Array<{
          userId: string;
          reason: string | null;
          user: { name: string; username: string | null };
        }>;
      }>(`/api/guilds/${guild.id}/bans`),
    enabled: tab === "bans" && canBanMembers,
  });

  const botDirQuery = useQuery({
    queryKey: ["bots", "directory"],
    queryFn: () => apiFetch<{ bots: BotDto[] }>("/api/bots/directory"),
    enabled: tab === "bots",
  });

  const guildBotsQuery = useQuery({
    queryKey: ["guild", guild.id, "commands"],
    queryFn: () => apiFetch<{ bots: BotDto[] }>(`/api/guilds/${guild.id}/commands`),
    enabled: tab === "bots",
  });

  const updateGuildMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/guilds/${guild.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          systemChannelId: systemChannelId || null,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["guilds"] });
      void queryClient.invalidateQueries({ queryKey: ["guild", guild.id] });
      toast.success("Server settings updated");
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteGuildMutation = useMutation({
    mutationFn: () => apiFetch(`/api/guilds/${guild.id}`, { method: "DELETE" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["guilds"] });
      toast.success("Server deleted");
      onClose();
      void navigate({ to: "/channels/@me" });
    },
    onError: (err) => toast.error(err.message),
  });

  const createRoleMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ role: RoleDto }>(`/api/guilds/${guild.id}/roles`, {
        method: "POST",
        body: JSON.stringify({
          name: newRoleName.trim(),
          color: newRoleColor,
          permissions: "0",
          hoist: true,
          mentionable: true,
        }),
      }),
    onSuccess: (res) => {
      setNewRoleName("");
      setSelectedRoleId(res.role.id);
      void queryClient.invalidateQueries({ queryKey: ["guild", guild.id] });
      toast.success(`Created role ${res.role.name}`);
    },
    onError: (err) => toast.error(err.message),
  });

  const updateRoleMutation = useMutation({
    mutationFn: ({ roleId, patch }: { roleId: string; patch: Record<string, unknown> }) =>
      apiFetch(`/api/guilds/${guild.id}/roles/${roleId}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["guild", guild.id] });
      void queryClient.invalidateQueries({ queryKey: ["guild", guild.id, "channels"] });
    },
    onError: (err) => toast.error(err.message),
  });

  const reorderRolesMutation = useMutation({
    mutationFn: (roleIds: string[]) =>
      apiFetch(`/api/guilds/${guild.id}/roles/reorder`, {
        method: "PATCH",
        body: JSON.stringify({ roleIds }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["guild", guild.id] });
      void queryClient.invalidateQueries({ queryKey: ["guild", guild.id, "members"] });
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteRoleMutation = useMutation({
    mutationFn: (roleId: string) =>
      apiFetch(`/api/guilds/${guild.id}/roles/${roleId}`, { method: "DELETE" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["guild", guild.id] });
      toast.success("Role deleted");
    },
    onError: (err) => toast.error(err.message),
  });

  const upsertOverwriteMutation = useMutation({
    mutationFn: (payload: {
      channelId: string;
      targetType: "role" | "member";
      targetId: string;
      allow: string;
      deny: string;
    }) =>
      apiFetch(`/api/channels/${payload.channelId}/overwrites`, {
        method: "PUT",
        body: JSON.stringify({
          targetType: payload.targetType,
          targetId: payload.targetId,
          allow: payload.allow,
          deny: payload.deny,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["guild", guild.id, "channels"] });
    },
    onError: (err) => toast.error(err.message),
  });

  const createInviteMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/guilds/${guild.id}/invites`, { method: "POST", body: JSON.stringify({}) }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["guild", guild.id, "invites"] });
      toast.success("Created invite");
    },
    onError: (err) => toast.error(err.message),
  });

  const revokeInviteMutation = useMutation({
    mutationFn: (code: string) => apiFetch(`/api/invites/${code}`, { method: "DELETE" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["guild", guild.id, "invites"] });
      toast.success("Revoked invite");
    },
    onError: (err) => toast.error(err.message),
  });

  const unbanMutation = useMutation({
    mutationFn: (userId: string) =>
      apiFetch(`/api/guilds/${guild.id}/bans/${userId}`, { method: "DELETE" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["guild", guild.id, "bans"] });
      toast.success("User unbanned");
    },
    onError: (err) => toast.error(err.message),
  });

  const installBotMutation = useMutation({
    mutationFn: (botId: string) =>
      apiFetch(`/api/bots/${botId}/install`, {
        method: "POST",
        body: JSON.stringify({
          guildId: guild.id,
          permissions: serializePermissions(
            PermissionFlags.VIEW_CHANNEL |
              PermissionFlags.SEND_MESSAGES |
              PermissionFlags.READ_MESSAGE_HISTORY |
              PermissionFlags.ADD_REACTIONS,
          ),
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["guild", guild.id, "commands"] });
      void queryClient.invalidateQueries({ queryKey: ["guild", guild.id, "members"] });
      void queryClient.invalidateQueries({ queryKey: ["guild", guild.id] });
      toast.success("Bot added to server");
    },
    onError: (err) => toast.error(err.message),
  });

  const sortedRoles = [...roles].sort((a, b) => b.position - a.position);
  const editableRoles = roles
    .filter((r) => !r.isEveryone)
    .sort((a, b) => a.position - b.position);
  const selectedRole = roles.find((r) => r.id === selectedRoleId) ?? sortedRoles[0];
  const selectedChannel = channels.find((c) => c.id === selectedChannelId);
  const currentOverwrite = selectedChannel?.overwrites.find(
    (ow) => ow.targetType === owTargetType && ow.targetId === owTargetId,
  );

  function moveRole(roleId: string, dir: "up" | "down") {
    const idx = editableRoles.findIndex((r) => r.id === roleId);
    if (idx === -1) return;
    const swapIdx = dir === "up" ? idx + 1 : idx - 1;
    if (swapIdx < 0 || swapIdx >= editableRoles.length) return;
    const next = [...editableRoles];
    const tmp = next[idx]!;
    next[idx] = next[swapIdx]!;
    next[swapIdx] = tmp;
    reorderRolesMutation.mutate(next.map((r) => r.id));
  }

  function reorderByDrag(fromRoleId: string, toRoleId: string, position: "before" | "after") {
    if (fromRoleId === toRoleId) return;
    const displayEditable = sortedRoles.filter((r) => !r.isEveryone);
    const fromIdx = displayEditable.findIndex((r) => r.id === fromRoleId);
    if (fromIdx === -1) return;

    const [moved] = displayEditable.splice(fromIdx, 1);
    if (!moved) return;

    const toIdx = displayEditable.findIndex((r) => r.id === toRoleId);
    if (toIdx === -1) return;

    const insertIdx = position === "before" ? toIdx : toIdx + 1;
    displayEditable.splice(insertIdx, 0, moved);
    reorderRolesMutation.mutate([...displayEditable].reverse().map((r) => r.id));
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-0 backdrop-blur-xs sm:p-4">
      <div className="flex h-dvh w-full flex-col overflow-hidden rounded-none border-border bg-card shadow-2xl sm:h-[82vh] sm:max-w-4xl sm:flex-row sm:rounded-xl sm:border">
        {/* Left Navigation (horizontal scroll bar on mobile) */}
        <div className="flex shrink-0 flex-row items-center gap-1 overflow-x-auto border-b border-border bg-sidebar px-2 py-2 sm:w-48 sm:flex-col sm:items-stretch sm:space-y-1 sm:border-r sm:border-b-0 sm:p-3">
          <div className="mb-2 hidden truncate px-2 text-xs font-semibold text-muted-foreground uppercase sm:block">
            {guild.name}
          </div>
          {(
            [
              ["overview", "Overview", true],
              ["roles", "Roles", canManageRoles || roles.length > 0],
              ["overwrites", "Channel Perms", canManageRoles || canManageChannels],
              ["invites", "Invites", canCreateInvites],
              ["bans", "Bans", canBanMembers],
              ["bots", "Bots", canManageGuild || canManageBots],
            ] as const
          )
            .filter(([, , visible]) => visible)
            .map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={cn(
                  "flex shrink-0 items-center rounded-md px-2.5 py-1.5 text-left text-xs whitespace-nowrap transition sm:w-full sm:text-sm",
                  tab === id
                    ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                    : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
        </div>

        {/* Content Pane */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex items-center justify-between border-b border-border px-4 py-3 sm:px-6 sm:py-4">
            <h2 className="text-base font-semibold capitalize">{tab} Settings</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className="rounded-md p-1.5 text-muted-foreground hover:bg-muted"
            >
              <X className="size-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6">
            {tab === "overview" && (
              <div className="max-w-lg space-y-5">
                <div className="space-y-1.5">
                  <Label>Server Name</Label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    disabled={!canManageGuild}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Description</Label>
                  <Input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    disabled={!canManageGuild}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>System Welcome Channel</Label>
                  <select
                    value={systemChannelId}
                    onChange={(e) => setSystemChannelId(e.target.value)}
                    disabled={!canManageGuild}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="">None</option>
                    {nonCatChannels
                      .filter((c) => c.type === "text" || c.type === "announcement")
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          #{c.name}
                        </option>
                      ))}
                  </select>
                </div>
                {canManageGuild && (
                  <Button
                    onClick={() => updateGuildMutation.mutate()}
                    disabled={updateGuildMutation.isPending}
                  >
                    Save Overview
                  </Button>
                )}

                {isOwner && (
                  <div className="border-t border-border pt-5">
                    <h3 className="text-sm font-semibold text-destructive">Danger Zone</h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Deleting this server permanently removes all channels, roles, and messages.
                    </p>
                    <Button
                      variant="destructive"
                      size="sm"
                      className="mt-3"
                      onClick={() => deleteGuildMutation.mutate()}
                    >
                      <Trash2 className="size-3.5" /> Delete Server
                    </Button>
                  </div>
                )}
              </div>
            )}

            {tab === "roles" && (
              <div className="grid gap-5 md:grid-cols-[220px_1fr]">
                <div className="space-y-3">
                  {canManageRoles && (
                    <form
                      className="space-y-2 rounded-lg border border-border p-2.5"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!newRoleName.trim()) return;
                        createRoleMutation.mutate();
                      }}
                    >
                      <Input
                        placeholder="New role name"
                        value={newRoleName}
                        onChange={(e) => setNewRoleName(e.target.value)}
                        className="h-8 text-xs"
                      />
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={newRoleColor}
                          onChange={(e) => setNewRoleColor(e.target.value)}
                          className="h-7 w-9 cursor-pointer rounded border border-border bg-transparent"
                        />
                        <Button type="submit" size="xs" className="flex-1">
                          <Plus className="size-3" /> Add Role
                        </Button>
                      </div>
                    </form>
                  )}

                  <div className="space-y-1">
                    {sortedRoles.map((r) => {
                      const canDrag = canManageRoles && !r.isEveryone;
                      const isDragging = draggedRoleId === r.id;
                      const isDropBefore =
                        dropTarget?.roleId === r.id && dropTarget.position === "before";
                      const isDropAfter =
                        dropTarget?.roleId === r.id && dropTarget.position === "after";

                      return (
                        <div
                          key={r.id}
                          draggable={canDrag}
                          onDragStart={(e) => {
                            if (!canDrag) return;
                            setDraggedRoleId(r.id);
                            e.dataTransfer.effectAllowed = "move";
                            e.dataTransfer.setData("text/plain", r.id);
                          }}
                          onDragOver={(e) => {
                            if (!canDrag || !draggedRoleId || draggedRoleId === r.id) return;
                            e.preventDefault();
                            e.dataTransfer.dropEffect = "move";
                            const rect = e.currentTarget.getBoundingClientRect();
                            const position =
                              e.clientY < rect.top + rect.height / 2 ? "before" : "after";
                            setDropTarget({ roleId: r.id, position });
                          }}
                          onDragLeave={() => {
                            setDropTarget((prev) => (prev?.roleId === r.id ? null : prev));
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (!canDrag || !draggedRoleId) return;
                            const pos =
                              dropTarget?.roleId === r.id ? dropTarget.position : "before";
                            reorderByDrag(draggedRoleId, r.id, pos);
                            setDraggedRoleId(null);
                            setDropTarget(null);
                          }}
                          onDragEnd={() => {
                            setDraggedRoleId(null);
                            setDropTarget(null);
                          }}
                          className={cn(
                            "flex items-center justify-between rounded-md px-2 py-1.5 text-xs transition",
                            selectedRole?.id === r.id
                              ? "bg-accent font-medium text-accent-foreground"
                              : "hover:bg-muted",
                            isDragging && "opacity-50",
                            isDropBefore && "border-t-2 border-primary",
                            isDropAfter && "border-b-2 border-primary",
                          )}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-1.5">
                            {canDrag && (
                              <GripVertical className="size-3.5 shrink-0 cursor-grab text-muted-foreground/70 active:cursor-grabbing" />
                            )}
                            <button
                              type="button"
                              onClick={() => setSelectedRoleId(r.id)}
                              className="flex min-w-0 flex-1 items-center gap-2 text-left"
                            >
                              <span
                                className="size-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: r.color }}
                              />
                              <span className="truncate">{r.name}</span>
                            </button>
                          </div>
                          {canDrag && (
                            <div className="flex items-center">
                              <button
                                type="button"
                                onClick={() => moveRole(r.id, "up")}
                                className="p-0.5 text-muted-foreground hover:text-foreground"
                                title="Move up"
                              >
                                <ArrowUp className="size-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveRole(r.id, "down")}
                                className="p-0.5 text-muted-foreground hover:text-foreground"
                                title="Move down"
                              >
                                <ArrowDown className="size-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {selectedRole && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between border-b border-border pb-3">
                      <div className="flex items-center gap-2">
                        <Shield className="size-4" style={{ color: selectedRole.color }} />
                        <span className="font-semibold">{selectedRole.name}</span>
                        <span className="text-xs text-muted-foreground">
                          (pos {selectedRole.position})
                        </span>
                      </div>
                      {canManageRoles && !selectedRole.isEveryone && !selectedRole.managedBotId && (
                        <Button
                          variant="destructive"
                          size="xs"
                          onClick={() => deleteRoleMutation.mutate(selectedRole.id)}
                        >
                          Delete Role
                        </Button>
                      )}
                    </div>

                    {!selectedRole.isEveryone && canManageRoles && (
                      <div className="flex flex-wrap items-center gap-4 text-xs">
                        <label className="flex items-center gap-2">
                          <Checkbox
                            checked={selectedRole.hoist}
                            onCheckedChange={(nextChecked) =>
                              updateRoleMutation.mutate({
                                roleId: selectedRole.id,
                                patch: { hoist: Boolean(nextChecked) },
                              })
                            }
                          />
                          Display separately in Member List (Hoist)
                        </label>
                        <label className="flex items-center gap-2">
                          Color:
                          <input
                            type="color"
                            value={selectedRole.color}
                            onChange={(e) =>
                              updateRoleMutation.mutate({
                                roleId: selectedRole.id,
                                patch: { color: e.target.value },
                              })
                            }
                            className="h-6 w-8 cursor-pointer rounded border border-border bg-transparent"
                          />
                        </label>
                      </div>
                    )}

                    <div className="space-y-2">
                      {PERMISSION_CATALOG.map((perm) => {
                        const mask = parsePermissions(selectedRole.permissions);
                        const enabled = (mask & perm.bit) === perm.bit;
                        return (
                          <label
                            key={perm.key}
                            className="flex cursor-pointer items-start justify-between gap-3 rounded-lg border border-border p-2.5 text-xs hover:bg-muted/40"
                          >
                            <div>
                              <div className="font-medium">{perm.label}</div>
                              <div className="text-muted-foreground">{perm.description}</div>
                            </div>
                            <Checkbox
                              disabled={!canManageRoles}
                              checked={enabled}
                              onCheckedChange={(nextChecked) => {
                                const next = nextChecked ? mask | perm.bit : mask & ~perm.bit;
                                updateRoleMutation.mutate({
                                  roleId: selectedRole.id,
                                  patch: { permissions: serializePermissions(next) },
                                });
                              }}
                              className="mt-1"
                            />
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === "overwrites" && (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <Label className="text-xs">Channel</Label>
                    <select
                      value={selectedChannelId}
                      onChange={(e) => setSelectedChannelId(e.target.value)}
                      className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-base sm:text-xs"
                    >
                      {channels.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.type === "category" ? `[Cat] ${c.name}` : `#${c.name}`}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label className="text-xs">Target Type</Label>
                    <select
                      value={owTargetType}
                      onChange={(e) => {
                        const t = e.target.value as "role" | "member";
                        setOwTargetType(t);
                        setOwTargetId(
                          t === "role" ? (roles[0]?.id ?? "") : (members[0]?.userId ?? ""),
                        );
                      }}
                      className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-base sm:text-xs"
                    >
                      <option value="role">Role</option>
                      <option value="member">Member</option>
                    </select>
                  </div>
                  <div>
                    <Label className="text-xs">Target</Label>
                    <select
                      value={owTargetId}
                      onChange={(e) => setOwTargetId(e.target.value)}
                      className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-base sm:text-xs"
                    >
                      {owTargetType === "role"
                        ? sortedRoles.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))
                        : members.map((m) => (
                            <option key={m.userId} value={m.userId}>
                              {m.user.name} (@{m.user.username})
                            </option>
                          ))}
                    </select>
                  </div>
                </div>

                {selectedChannel && owTargetId && (
                  <div className="space-y-2">
                    {PERMISSION_CATALOG.map((perm) => {
                      const allowMask = parsePermissions(currentOverwrite?.allow);
                      const denyMask = parsePermissions(currentOverwrite?.deny);
                      const state: "allow" | "deny" | "inherit" =
                        (allowMask & perm.bit) === perm.bit
                          ? "allow"
                          : (denyMask & perm.bit) === perm.bit
                            ? "deny"
                            : "inherit";

                      function setState(next: "allow" | "deny" | "inherit") {
                        let nextAllow = allowMask & ~perm.bit;
                        let nextDeny = denyMask & ~perm.bit;
                        if (next === "allow") nextAllow |= perm.bit;
                        if (next === "deny") nextDeny |= perm.bit;
                        upsertOverwriteMutation.mutate({
                          channelId: selectedChannel!.id,
                          targetType: owTargetType,
                          targetId: owTargetId,
                          allow: serializePermissions(nextAllow),
                          deny: serializePermissions(nextDeny),
                        });
                      }

                      return (
                        <div
                          key={perm.key}
                          className="flex flex-col gap-2 rounded-lg border border-border px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                        >
                          <div>
                            <div className="font-medium">{perm.label}</div>
                            <div className="text-muted-foreground">{perm.description}</div>
                          </div>
                          <div className="flex shrink-0 self-start rounded-md border border-border bg-background p-0.5 sm:self-auto">
                            {(["deny", "inherit", "allow"] as const).map((mode) => (
                              <button
                                key={mode}
                                type="button"
                                onClick={() => setState(mode)}
                                className={cn(
                                  "rounded px-2 py-1 text-[11px] font-medium capitalize",
                                  state === mode &&
                                    mode === "deny" &&
                                    "bg-destructive text-white",
                                  state === mode && mode === "inherit" && "bg-muted text-foreground",
                                  state === mode &&
                                    mode === "allow" &&
                                    "bg-emerald-600 text-white",
                                )}
                              >
                                {mode === "inherit" ? "/" : mode}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {tab === "invites" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-muted-foreground">
                    Active invite codes for {guild.name}.
                  </p>
                  <Button size="sm" onClick={() => createInviteMutation.mutate()}>
                    <Plus className="size-3.5" /> New Invite
                  </Button>
                </div>
                <div className="space-y-2">
                  {(invitesQuery.data?.invites ?? []).map((inv) => (
                    <div
                      key={inv.code}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-mono font-semibold text-primary">{inv.code}</span>
                        <span className="ml-2 text-muted-foreground">
                          by {inv.creator.name} • {inv.uses}
                          {inv.maxUses ? `/${inv.maxUses}` : ""} uses
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => {
                            void navigator.clipboard.writeText(
                              `${window.location.origin}/invite/${inv.code}`,
                            );
                            toast.success("Copied link");
                          }}
                        >
                          Copy
                        </Button>
                        <Button
                          size="xs"
                          variant="destructive"
                          onClick={() => revokeInviteMutation.mutate(inv.code)}
                        >
                          Revoke
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === "bans" && (
              <div className="space-y-2">
                {(bansQuery.data?.bans ?? []).length === 0 ? (
                  <p className="text-xs text-muted-foreground">No banned users in this server.</p>
                ) : (
                  (bansQuery.data?.bans ?? []).map((b) => (
                    <div
                      key={b.userId}
                      className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-semibold">{b.user.name}</span>{" "}
                        <span className="text-muted-foreground">@{b.user.username}</span>
                        {b.reason && (
                          <div className="text-muted-foreground">Reason: {b.reason}</div>
                        )}
                      </div>
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => unbanMutation.mutate(b.userId)}
                      >
                        Unban
                      </Button>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === "bots" && (
              <div className="space-y-5">
                <div>
                  <h3 className="mb-2 text-xs font-semibold text-muted-foreground uppercase">
                    Installed Bots
                  </h3>
                  {(guildBotsQuery.data?.bots ?? []).length === 0 ? (
                    <p className="text-xs text-muted-foreground">No bots installed yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {(guildBotsQuery.data?.bots ?? []).map((b) => (
                        <div
                          key={b.id}
                          className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <Bot className="size-4 text-primary" />
                            <div>
                              <div className="font-semibold">{b.name}</div>
                              <div className="text-muted-foreground">@{b.botUser.username}</div>
                            </div>
                          </div>
                          <span className="text-emerald-500">Installed</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="mb-2 text-xs font-semibold text-muted-foreground uppercase">
                    Bot Directory (Add to {guild.name})
                  </h3>
                  <div className="space-y-2">
                    {(botDirQuery.data?.bots ?? []).map((b) => {
                      const alreadyInstalled = (guildBotsQuery.data?.bots ?? []).some(
                        (ib) => ib.id === b.id,
                      );
                      return (
                        <div
                          key={b.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold">{b.name}</div>
                            <div className="truncate text-muted-foreground">
                              {b.description ?? `@${b.botUser.username}`}
                            </div>
                          </div>
                          <Button
                            size="xs"
                            disabled={alreadyInstalled || installBotMutation.isPending}
                            onClick={() => installBotMutation.mutate(b.id)}
                          >
                            {alreadyInstalled ? "Added" : "Add Bot"}
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
