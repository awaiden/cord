import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Hash,
  HeadphoneOff,
  LogOut,
  Megaphone,
  MicOff,
  Plus,
  Settings,
  UserPlus,
  Volume2,
  X,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { hasPermission, PermissionFlags } from "@cord/shared/permissions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  apiFetch,
  type ChannelDto,
  type GuildDto,
  type GuildEventDto,
} from "@/lib/api";
import { useGateway } from "@/lib/gateway-client";
import { useVoice } from "@/lib/voice-context";
import { useMobileNav } from "./mobile-nav-context";
import { UserAvatar } from "./user-avatar";
import { UserBar } from "./user-bar";

export function ChannelSidebar({
  guild,
  isOwner,
  myPermissions,
  channels,
  events,
  onOpenSettings,
  onOpenEvents,
}: {
  guild: GuildDto;
  isOwner: boolean;
  myPermissions: string;
  channels: ChannelDto[];
  events: GuildEventDto[];
  onOpenSettings: () => void;
  onOpenEvents: () => void;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { navOpen, closeNav } = useMobileNav();

  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsedCats, setCollapsedCats] = useState<Record<string, boolean>>({});
  const [createChannelOpen, setCreateChannelOpen] = useState(false);
  const [channelName, setChannelName] = useState("");
  const [channelType, setChannelType] = useState<"text" | "voice" | "announcement" | "category">(
    "text",
  );
  const [channelParentId, setChannelParentId] = useState<string>("");
  const [channelTopic, setChannelTopic] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [createdInviteCode, setCreatedInviteCode] = useState<string | null>(null);

  const { getVoiceParticipants } = useGateway();
  const { activeChannel, joinVoice, speakingUsers } = useVoice();

  const canManageChannels = hasPermission(myPermissions, PermissionFlags.MANAGE_CHANNELS);
  const canCreateInvites = hasPermission(myPermissions, PermissionFlags.CREATE_INVITES);

  const createChannelMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ channel: ChannelDto }>(`/api/guilds/${guild.id}/channels`, {
        method: "POST",
        body: JSON.stringify({
          name: channelName.trim(),
          type: channelType,
          parentId: channelType === "category" ? null : channelParentId || null,
          topic: channelTopic.trim() || null,
        }),
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ["guild", guild.id, "channels"] });
      setChannelName("");
      setChannelTopic("");
      setCreateChannelOpen(false);
      toast.success(`Created #${res.channel.name}`);
      if (res.channel.type !== "category") {
        void navigate({
          to: "/channels/$guildId/$channelId",
          params: { guildId: guild.id, channelId: res.channel.id },
        });
      }
    },
    onError: (err) => toast.error(err.message),
  });

  const createInviteMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ invite: { code: string } }>(`/api/guilds/${guild.id}/invites`, {
        method: "POST",
        body: JSON.stringify({}),
      }),
    onSuccess: (res) => {
      setCreatedInviteCode(res.invite.code);
      setInviteOpen(true);
      void queryClient.invalidateQueries({ queryKey: ["guild", guild.id, "invites"] });
    },
    onError: (err) => toast.error(err.message),
  });

  const leaveGuildMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/guilds/${guild.id}/leave`, {
        method: "POST",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["guilds"] });
      toast.success(`Left ${guild.name}`);
      void navigate({ to: "/channels/@me" });
    },
    onError: (err) => toast.error(err.message),
  });

  const categories = channels.filter((c) => c.type === "category");
  const uncategorized = channels.filter((c) => c.type !== "category" && !c.parentId);
  const upcomingEventsCount = events.filter(
    (e) => e.status === "scheduled" || e.status === "active",
  ).length;

  function renderChannelRow(ch: ChannelDto) {
    const active = pathname === `/channels/${guild.id}/${ch.id}`;
    const isVoice = ch.type === "voice";
    const Icon = ch.type === "announcement" ? Megaphone : isVoice ? Volume2 : Hash;
    const voiceParticipants = isVoice ? getVoiceParticipants(ch.id) : [];
    const isConnectedHere = activeChannel?.channelId === ch.id;
    const canConnect = hasPermission(ch.permissions, PermissionFlags.CONNECT);

    return (
      <div key={ch.id} className="space-y-0.5">
        <Link
          to="/channels/$guildId/$channelId"
          params={{ guildId: guild.id, channelId: ch.id }}
          onClick={() => {
            closeNav();
            if (isVoice && !isConnectedHere && canConnect) {
              void joinVoice({
                guildId: guild.id,
                channelId: ch.id,
                channelName: ch.name,
                guildName: guild.name,
              });
            }
          }}
          className={cn(
            "group flex items-center justify-between rounded-md px-2 py-1.5 text-sm transition",
            active
              ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
              : ch.unread
                ? "font-medium text-foreground hover:bg-sidebar-accent/60"
                : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            <Icon className={cn("size-4 shrink-0 opacity-75", isConnectedHere && "text-emerald-500")} />
            <span className="truncate">{ch.name}</span>
          </span>
          {ch.unread && !active && !isVoice && (
            <span className="size-2 shrink-0 rounded-full bg-primary" />
          )}
        </Link>

        {isVoice && voiceParticipants.length > 0 && (
          <div className="space-y-0.5 pl-6">
            {voiceParticipants.map((p) => {
              const isSpeaking = Boolean(speakingUsers[p.userId]);
              return (
                <div
                  key={p.userId}
                  className="flex items-center justify-between gap-2 rounded-md px-2 py-1 text-xs text-muted-foreground"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <div
                      className={cn(
                        "rounded-full transition-shadow",
                        isSpeaking && "ring-2 ring-emerald-500",
                      )}
                    >
                      <UserAvatar name={p.user.name} image={p.user.image} isBot={p.user.isBot} size="sm" />
                    </div>
                    <span className="truncate text-foreground/90">{p.user.name}</span>
                    {p.user.isBot && (
                      <span className="rounded bg-primary/15 px-1 py-0.5 text-[9px] font-semibold text-primary uppercase">
                        Bot
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {p.selfMute && <MicOff className="size-3 text-rose-500" />}
                    {p.selfDeaf && <HeadphoneOff className="size-3 text-rose-500" />}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <aside
        className={cn(
          "fixed inset-y-0 left-[72px] z-40 flex w-[min(calc(100vw-116px),260px)] shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-transform duration-200 md:static md:z-auto md:w-60 md:translate-x-0",
          navOpen
            ? "translate-x-0"
            : "-translate-x-[calc(100%+72px)] pointer-events-none md:pointer-events-auto",
        )}
      >
        {/* Guild Header */}
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          className="flex h-12 items-center justify-between border-b border-sidebar-border px-3 text-left transition hover:bg-sidebar-accent"
        >
          <span className="truncate text-sm font-semibold text-sidebar-foreground">
            {guild.name}
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
        </button>

        {menuOpen && (
          <div className="absolute top-13 right-2 left-2 z-40 space-y-0.5 rounded-lg border border-border bg-popover p-1.5 shadow-xl">
            {canCreateInvites && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  createInviteMutation.mutate();
                }}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium text-primary hover:bg-accent"
              >
                <UserPlus className="size-3.5" /> Invite People
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                closeNav();
                onOpenSettings();
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs hover:bg-accent"
            >
              <Settings className="size-3.5" /> Server Settings
            </button>
            {canManageChannels && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  closeNav();
                  setCreateChannelOpen(true);
                }}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs hover:bg-accent"
              >
                <Plus className="size-3.5" /> Create Channel
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                closeNav();
                onOpenEvents();
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs hover:bg-accent"
            >
              <CalendarDays className="size-3.5" /> Scheduled Events
            </button>
            {!isOwner && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  leaveGuildMutation.mutate();
                }}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-destructive hover:bg-destructive/15"
              >
                <LogOut className="size-3.5" /> Leave Server
              </button>
            )}
          </div>
        )}

        {/* Events Quick Pill */}
        <div className="border-b border-sidebar-border px-2 py-2">
          <button
            type="button"
            onClick={() => {
              closeNav();
              onOpenEvents();
            }}
            className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-xs font-medium text-muted-foreground transition hover:bg-sidebar-accent hover:text-foreground"
          >
            <span className="flex items-center gap-2">
              <CalendarDays className="size-3.5 text-primary" />
              Events
            </span>
            {upcomingEventsCount > 0 && (
              <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                {upcomingEventsCount}
              </span>
            )}
          </button>
        </div>

        {/* Channels Tree */}
        <div className="flex-1 space-y-3 overflow-y-auto p-2">
          {uncategorized.length > 0 && (
            <div className="space-y-0.5">{uncategorized.map(renderChannelRow)}</div>
          )}

          {categories.map((cat) => {
            const isCollapsed = collapsedCats[cat.id] ?? false;
            const childChannels = channels.filter(
              (c) => c.type !== "category" && c.parentId === cat.id,
            );

            return (
              <div key={cat.id} className="space-y-0.5">
                <div className="flex items-center justify-between px-1 py-1">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedCats((prev) => ({ ...prev, [cat.id]: !isCollapsed }))
                    }
                    className="flex items-center gap-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase hover:text-foreground"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="size-3" />
                    ) : (
                      <ChevronDown className="size-3" />
                    )}
                    <span className="truncate">{cat.name}</span>
                  </button>
                  {canManageChannels && (
                    <button
                      type="button"
                      onClick={() => {
                        setChannelParentId(cat.id);
                        setChannelType("text");
                        setCreateChannelOpen(true);
                      }}
                      title={`Create channel in ${cat.name}`}
                      className="rounded p-0.5 text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
                    >
                      <Plus className="size-3.5" />
                    </button>
                  )}
                </div>
                {!isCollapsed && (
                  <div className="space-y-0.5">{childChannels.map(renderChannelRow)}</div>
                )}
              </div>
            );
          })}
        </div>

        <UserBar />
      </aside>

      {/* Create Channel Modal */}
      {createChannelOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-xl border border-border bg-card p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Create Channel</h2>
              <button
                type="button"
                onClick={() => setCreateChannelOpen(false)}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="size-4" />
              </button>
            </div>
            <form
              className="mt-4 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                createChannelMutation.mutate();
              }}
            >
              <div className="space-y-1.5">
                <Label>Channel Type</Label>
                <div className="grid grid-cols-2 gap-2">
                  {(["text", "voice", "announcement", "category"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setChannelType(t)}
                      className={cn(
                        "rounded-md border px-2 py-1.5 text-xs font-medium capitalize",
                        channelType === t
                          ? "border-primary bg-primary/15 text-primary"
                          : "border-border text-muted-foreground hover:bg-muted",
                      )}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ch-name">Channel Name</Label>
                <Input
                  id="ch-name"
                  placeholder={channelType === "category" ? "New Category" : "new-channel"}
                  value={channelName}
                  onChange={(e) => setChannelName(e.target.value)}
                  required
                />
              </div>
              {channelType !== "category" && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="ch-cat">Category</Label>
                    <select
                      id="ch-cat"
                      value={channelParentId}
                      onChange={(e) => setChannelParentId(e.target.value)}
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    >
                      <option value="">No category</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ch-topic">Topic (optional)</Label>
                    <Input
                      id="ch-topic"
                      placeholder="Channel topic..."
                      value={channelTopic}
                      onChange={(e) => setChannelTopic(e.target.value)}
                    />
                  </div>
                </>
              )}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setCreateChannelOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={createChannelMutation.isPending}>
                  Create
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Invite Modal */}
      {inviteOpen && createdInviteCode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Invite Friends to {guild.name}</h2>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="size-4" />
              </button>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              Share this invite link or code so anyone can join this server:
            </p>
            <div className="mt-4 flex gap-2">
              <Input
                readOnly
                value={`${window.location.origin}/invite/${createdInviteCode}`}
                className="font-mono text-xs"
              />
              <Button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(
                    `${window.location.origin}/invite/${createdInviteCode}`,
                  );
                  toast.success("Copied invite link");
                }}
              >
                Copy
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
