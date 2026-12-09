import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Ban, Crown, MessageSquare, Shield, UserX, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { canModerateTargetMember, hasPermission, PermissionFlags } from "@cord/shared/permissions";
import { BotBadge, UserAvatar } from "@/components/discord/user-avatar";
import { Button } from "@/components/ui/button";
import { apiFetch, type DmChannelDto, type MemberDto, type RoleDto } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { useGateway } from "@/lib/gateway-client";

export function MemberList({
  guildId,
  ownerId,
  myPermissions,
  myHighestPosition,
  isOwner,
  members,
  roles,
  onClose,
}: {
  guildId: string;
  ownerId: string;
  myPermissions: string;
  myHighestPosition: number;
  isOwner: boolean;
  members: MemberDto[];
  roles: RoleDto[];
  onClose?: () => void;
}) {
  const { data: session } = useSession();
  const { getStatus } = useGateway();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [selectedMember, setSelectedMember] = useState<MemberDto | null>(null);

  const myId = session?.user?.id ?? "";
  const canManageRoles = hasPermission(myPermissions, PermissionFlags.MANAGE_ROLES);
  const canKick = hasPermission(myPermissions, PermissionFlags.KICK_MEMBERS);
  const canBan = hasPermission(myPermissions, PermissionFlags.BAN_MEMBERS);

  const roleMap = useMemo(() => new Map(roles.map((r) => [r.id, r])), [roles]);

  const grouped = useMemo(() => {
    const hoistedRoles = roles
      .filter((r) => r.hoist && !r.isEveryone)
      .sort((a, b) => b.position - a.position);

    const groups: Array<{ id: string; label: string; color?: string; members: MemberDto[] }> = [];
    const assigned = new Set<string>();

    for (const role of hoistedRoles) {
      const matching = members.filter((m) => {
        if (assigned.has(m.userId)) return false;
        const live = getStatus(m.userId, m.liveStatus);
        const onlineOrBot = m.user.isBot || live !== "offline";
        return onlineOrBot && m.roleIds.includes(role.id);
      });
      if (matching.length > 0) {
        for (const m of matching) assigned.add(m.userId);
        groups.push({ id: role.id, label: role.name, color: role.color, members: matching });
      }
    }

    const online = members.filter((m) => {
      if (assigned.has(m.userId)) return false;
      const live = getStatus(m.userId, m.liveStatus);
      return m.user.isBot || live !== "offline";
    });
    if (online.length > 0) {
      groups.push({ id: "online", label: "Online", members: online });
    }

    const offline = members.filter((m) => {
      if (assigned.has(m.userId)) return false;
      const live = getStatus(m.userId, m.liveStatus);
      return !m.user.isBot && live === "offline";
    });
    if (offline.length > 0) {
      groups.push({ id: "offline", label: "Offline", members: offline });
    }

    return groups;
  }, [members, roles, getStatus]);

  const updateRolesMutation = useMutation({
    mutationFn: ({ userId, roleIds }: { userId: string; roleIds: string[] }) =>
      apiFetch(`/api/guilds/${guildId}/members/${userId}/roles`, {
        method: "PATCH",
        body: JSON.stringify({ roleIds }),
      }),
    onSuccess: (_res, vars) => {
      void queryClient.invalidateQueries({ queryKey: ["guild", guildId, "members"] });
      setSelectedMember((prev) =>
        prev && prev.userId === vars.userId ? { ...prev, roleIds: vars.roleIds } : prev,
      );
      toast.success("Updated member roles");
    },
    onError: (err) => toast.error(err.message),
  });

  const kickMutation = useMutation({
    mutationFn: (userId: string) =>
      apiFetch(`/api/guilds/${guildId}/members/${userId}/kick`, { method: "POST" }),
    onSuccess: () => {
      setSelectedMember(null);
      void queryClient.invalidateQueries({ queryKey: ["guild", guildId, "members"] });
      toast.success("Member kicked");
    },
    onError: (err) => toast.error(err.message),
  });

  const banMutation = useMutation({
    mutationFn: (userId: string) =>
      apiFetch(`/api/guilds/${guildId}/bans/${userId}`, {
        method: "POST",
        body: JSON.stringify({ reason: "Banned by moderator" }),
      }),
    onSuccess: () => {
      setSelectedMember(null);
      void queryClient.invalidateQueries({ queryKey: ["guild", guildId, "members"] });
      void queryClient.invalidateQueries({ queryKey: ["guild", guildId, "bans"] });
      toast.success("Member banned");
    },
    onError: (err) => toast.error(err.message),
  });

  const openDmMutation = useMutation({
    mutationFn: (recipientId: string) =>
      apiFetch<{ channel: DmChannelDto }>("/api/dms", {
        method: "POST",
        body: JSON.stringify({ recipientId }),
      }),
    onSuccess: (res) => {
      setSelectedMember(null);
      void queryClient.invalidateQueries({ queryKey: ["dms"] });
      void navigate({
        to: "/channels/@me/$channelId",
        params: { channelId: res.channel.id },
      });
    },
    onError: (err) => toast.error(err.message),
  });

  function getHighestRole(m: MemberDto): RoleDto | undefined {
    return m.roleIds
      .map((id) => roleMap.get(id))
      .filter((r): r is RoleDto => Boolean(r))
      .sort((a, b) => b.position - a.position)[0];
  }

  return (
    <>
      {onClose && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside className="fixed inset-y-0 right-0 z-40 flex w-[min(82vw,280px)] shrink-0 flex-col border-l border-border bg-sidebar p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-2xl lg:static lg:z-auto lg:w-60 lg:shadow-none">
        {onClose && (
          <div className="mb-2 flex items-center justify-between border-b border-sidebar-border pb-2 lg:hidden">
            <span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              Members ({members.length})
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close member list"
              className="rounded-md p-1 text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          </div>
        )}
        <div className="flex-1 space-y-4 overflow-y-auto">
          {grouped.map((group) => (
            <div key={group.id}>
              <div className="mb-1.5 px-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                {group.label} — {group.members.length}
              </div>
              <div className="space-y-0.5">
                {group.members.map((m) => {
                  const topRole = getHighestRole(m);
                  const liveStatus = m.user.isBot
                    ? "online"
                    : getStatus(m.userId, m.liveStatus ?? "offline");

                  return (
                    <button
                      key={m.userId}
                      type="button"
                      onClick={() => setSelectedMember(m)}
                      className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition hover:bg-sidebar-accent"
                    >
                      <UserAvatar
                        name={m.user.name}
                        image={m.user.image}
                        status={liveStatus}
                        showStatus
                        isBot={m.user.isBot}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <span
                            className="truncate text-sm font-medium"
                            style={{ color: topRole?.color }}
                          >
                            {m.user.name}
                          </span>
                          {m.userId === ownerId && (
                            <Crown className="size-3 shrink-0 text-amber-500" />
                          )}
                          {m.user.isBot && <BotBadge />}
                        </div>
                        {m.user.customStatus && (
                          <div className="truncate text-[11px] text-muted-foreground">
                            {m.user.customStatus}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </aside>

      {/* Member Actions Modal */}
      {selectedMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-xl border border-border bg-card p-5 shadow-2xl">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <UserAvatar
                  name={selectedMember.user.name}
                  image={selectedMember.user.image}
                  status={
                    selectedMember.user.isBot
                      ? "online"
                      : getStatus(selectedMember.userId, selectedMember.liveStatus)
                  }
                  showStatus
                  isBot={selectedMember.user.isBot}
                  size="lg"
                />
                <div>
                  <div className="flex items-center gap-1.5 font-semibold">
                    <span>{selectedMember.user.name}</span>
                    {selectedMember.user.isBot && <BotBadge />}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    @{selectedMember.user.username}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMember(null)}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="size-4" />
              </button>
            </div>

            {selectedMember.user.bio && (
              <p className="mt-3 text-xs text-muted-foreground">{selectedMember.user.bio}</p>
            )}

            {/* Assigned Roles */}
            <div className="mt-4">
              <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-muted-foreground uppercase">
                <Shield className="size-3" /> Roles
              </div>
              <div className="flex flex-wrap gap-1.5">
                {roles
                  .filter((r) => !r.isEveryone && !r.managedBotId)
                  .sort((a, b) => b.position - a.position)
                  .map((r) => {
                    const has = selectedMember.roleIds.includes(r.id);
                    const canToggle =
                      canManageRoles && (isOwner || r.position < myHighestPosition);
                    return (
                      <button
                        key={r.id}
                        type="button"
                        disabled={!canToggle || updateRolesMutation.isPending}
                        onClick={() => {
                          const nextIds = has
                            ? selectedMember.roleIds.filter((id) => id !== r.id)
                            : [...selectedMember.roleIds, r.id];
                          updateRolesMutation.mutate({
                            userId: selectedMember.userId,
                            roleIds: nextIds,
                          });
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs transition disabled:opacity-60"
                        style={{
                          borderColor: has ? r.color : undefined,
                          backgroundColor: has ? `${r.color}22` : undefined,
                        }}
                      >
                        <span
                          className="size-2 rounded-full"
                          style={{ backgroundColor: r.color }}
                        />
                        <span>{r.name}</span>
                        {has && <span className="text-[10px]">✓</span>}
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Actions */}
            <div className="mt-5 flex flex-wrap gap-2 border-t border-border pt-3">
              {selectedMember.userId !== myId && !selectedMember.user.isBot && (
                <Button
                  size="sm"
                  onClick={() => openDmMutation.mutate(selectedMember.userId)}
                  disabled={openDmMutation.isPending}
                >
                  <MessageSquare className="size-3.5" /> Message
                </Button>
              )}

              {selectedMember.userId !== myId &&
                canModerateTargetMember(
                  myHighestPosition,
                  getHighestRole(selectedMember)?.position ?? 0,
                  isOwner,
                  selectedMember.userId === ownerId,
                ) && (
                  <>
                    {canKick && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => kickMutation.mutate(selectedMember.userId)}
                      >
                        <UserX className="size-3.5" /> Kick
                      </Button>
                    )}
                    {canBan && (
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => banMutation.mutate(selectedMember.userId)}
                      >
                        <Ban className="size-3.5" /> Ban
                      </Button>
                    )}
                  </>
                )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
