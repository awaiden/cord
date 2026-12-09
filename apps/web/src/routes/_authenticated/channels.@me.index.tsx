import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Ban, Check, Menu, MessageSquare, UserPlus, Users, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useMobileNav } from "@/components/discord/mobile-nav-context";
import { UserAvatar } from "@/components/discord/user-avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch, type DmChannelDto, type FriendListDto, type UserSummaryDto } from "@/lib/api";
import { useGateway } from "@/lib/gateway-client";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/channels/@me/")({
  component: FriendsPage,
});

type FriendTab = "online" | "all" | "pending" | "blocked" | "add";

function FriendsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { getStatus } = useGateway();
  const { openNav } = useMobileNav();

  const [tab, setTab] = useState<FriendTab>("online");
  const [usernameInput, setUsernameInput] = useState("");

  const friendsQuery = useQuery({
    queryKey: ["friends"],
    queryFn: () => apiFetch<FriendListDto>("/api/friends"),
  });

  const searchQuery = useQuery({
    queryKey: ["user-search", usernameInput],
    queryFn: () =>
      apiFetch<{ users: UserSummaryDto[] }>(
        `/api/users/search?q=${encodeURIComponent(usernameInput.trim())}`,
      ),
    enabled: tab === "add" && usernameInput.trim().length >= 2,
  });

  const sendRequestMutation = useMutation({
    mutationFn: (username: string) =>
      apiFetch("/api/friends/request", {
        method: "POST",
        body: JSON.stringify({ username }),
      }),
    onSuccess: () => {
      setUsernameInput("");
      void queryClient.invalidateQueries({ queryKey: ["friends"] });
      toast.success("Friend request sent");
    },
    onError: (err) => toast.error(err.message),
  });

  const acceptMutation = useMutation({
    mutationFn: (friendshipId: string) =>
      apiFetch(`/api/friends/${friendshipId}/accept`, { method: "POST" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["friends"] });
      toast.success("Friend request accepted");
    },
    onError: (err) => toast.error(err.message),
  });

  const removeMutation = useMutation({
    mutationFn: (friendshipId: string) =>
      apiFetch(`/api/friends/${friendshipId}`, { method: "DELETE" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["friends"] });
    },
    onError: (err) => toast.error(err.message),
  });

  const blockMutation = useMutation({
    mutationFn: (userId: string) =>
      apiFetch(`/api/friends/block/${userId}`, { method: "POST" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["friends"] });
      toast.success("User blocked");
    },
    onError: (err) => toast.error(err.message),
  });

  const unblockMutation = useMutation({
    mutationFn: (userId: string) =>
      apiFetch(`/api/friends/block/${userId}`, { method: "DELETE" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["friends"] });
      toast.success("User unblocked");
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
      void queryClient.invalidateQueries({ queryKey: ["dms"] });
      void navigate({
        to: "/channels/@me/$channelId",
        params: { channelId: res.channel.id },
      });
    },
    onError: (err) => toast.error(err.message),
  });

  const data = friendsQuery.data;
  const friends = data?.friends ?? [];
  const onlineFriends = friends.filter(
    (f) => getStatus(f.user.id, f.user.liveStatus) !== "offline",
  );
  const incoming = data?.incoming ?? [];
  const outgoing = data?.outgoing ?? [];
  const blocked = data?.blocked ?? [];

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-background">
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={openNav}
            className="size-9 shrink-0 md:hidden"
            aria-label="Open navigation"
            title="Open navigation"
          >
            <Menu className="size-5" />
          </Button>
          <div className="flex items-center gap-2 font-semibold">
            <Users className="size-4 text-muted-foreground" />
            <span className="text-sm">Friends</span>
          </div>
          <span className="hidden h-4 w-px bg-border md:inline-block" />
          <div className="hidden items-center gap-1 md:flex">
            {(
              [
                ["online", `Online (${onlineFriends.length})`],
                ["all", `All (${friends.length})`],
                ["pending", `Pending (${incoming.length + outgoing.length})`],
                ["blocked", `Blocked (${blocked.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition",
                  tab === id
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <Button
          size="xs"
          className="shrink-0"
          variant={tab === "add" ? "secondary" : "default"}
          onClick={() => setTab("add")}
        >
          <UserPlus className="size-3.5" /> Add Friend
        </Button>
      </header>

      <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-border px-3 py-2 md:hidden">
        {(
          [
            ["online", `Online (${onlineFriends.length})`],
            ["all", `All (${friends.length})`],
            ["pending", `Pending (${incoming.length + outgoing.length})`],
            ["blocked", `Blocked (${blocked.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cn(
              "shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition",
              tab === id
                ? "bg-accent text-accent-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-6">
        {tab === "add" && (
          <div className="max-w-lg space-y-4">
            <div>
              <h2 className="text-base font-semibold">Add Friend</h2>
              <p className="text-xs text-muted-foreground">
                Enter an exact @username (e.g. <code className="font-mono">charlie</code> or{" "}
                <code className="font-mono">bob</code>) to send a friend request.
              </p>
            </div>

            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const cleaned = usernameInput.trim().replace(/^@/, "");
                if (!cleaned) return;
                sendRequestMutation.mutate(cleaned);
              }}
            >
              <Input
                placeholder="Enter username..."
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
              />
              <Button type="submit" disabled={sendRequestMutation.isPending}>
                Send Request
              </Button>
            </form>

            {(searchQuery.data?.users.length ?? 0) > 0 && (
              <div className="space-y-1.5 rounded-lg border border-border p-2">
                <div className="px-2 text-[10px] font-semibold text-muted-foreground uppercase">
                  Suggestions
                </div>
                {(searchQuery.data?.users ?? []).map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between rounded-md px-2 py-1.5 text-sm hover:bg-muted"
                  >
                    <div className="flex items-center gap-2.5">
                      <UserAvatar name={u.name} image={u.image} size="sm" />
                      <div>
                        <div className="font-medium">{u.name}</div>
                        <div className="text-xs text-muted-foreground">@{u.username}</div>
                      </div>
                    </div>
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => u.username && sendRequestMutation.mutate(u.username)}
                    >
                      Add
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {(tab === "online" || tab === "all") && (
          <div className="max-w-2xl space-y-2">
            {(tab === "online" ? onlineFriends : friends).length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No {tab === "online" ? "online " : ""}friends to display.
              </p>
            ) : (
              (tab === "online" ? onlineFriends : friends).map((f) => {
                const status = getStatus(f.user.id, f.user.liveStatus);
                return (
                  <div
                    key={f.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2.5 sm:px-4"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <UserAvatar name={f.user.name} image={f.user.image} status={status} showStatus size="md" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold">{f.user.name}</div>
                        <div className="truncate text-xs text-muted-foreground">
                          @{f.user.username} • {status}
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        size="icon-sm"
                        variant="secondary"
                        onClick={() => openDmMutation.mutate(f.user.id)}
                        title="Send Message"
                      >
                        <MessageSquare className="size-4" />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => blockMutation.mutate(f.user.id)}
                        title="Block"
                      >
                        <Ban className="size-4 text-muted-foreground" />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => removeMutation.mutate(f.id)}
                        title="Remove Friend"
                      >
                        <X className="size-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === "pending" && (
          <div className="max-w-2xl space-y-6">
            <div>
              <h3 className="mb-2 text-xs font-semibold text-muted-foreground uppercase">
                Incoming Requests ({incoming.length})
              </h3>
              {incoming.length === 0 ? (
                <p className="text-xs text-muted-foreground">No incoming requests.</p>
              ) : (
                <div className="space-y-2">
                  {incoming.map((req) => (
                    <div
                      key={req.id}
                      className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-2.5"
                    >
                      <div className="flex items-center gap-3">
                        <UserAvatar name={req.user.name} image={req.user.image} size="md" />
                        <div>
                          <div className="text-sm font-semibold">{req.user.name}</div>
                          <div className="text-xs text-muted-foreground">@{req.user.username}</div>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button size="icon-sm" onClick={() => acceptMutation.mutate(req.id)}>
                          <Check className="size-4" />
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="outline"
                          onClick={() => removeMutation.mutate(req.id)}
                        >
                          <X className="size-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold text-muted-foreground uppercase">
                Outgoing Requests ({outgoing.length})
              </h3>
              {outgoing.length === 0 ? (
                <p className="text-xs text-muted-foreground">No outgoing requests.</p>
              ) : (
                <div className="space-y-2">
                  {outgoing.map((req) => (
                    <div
                      key={req.id}
                      className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-2.5"
                    >
                      <div className="flex items-center gap-3">
                        <UserAvatar name={req.user.name} image={req.user.image} size="md" />
                        <div>
                          <div className="text-sm font-semibold">{req.user.name}</div>
                          <div className="text-xs text-muted-foreground">@{req.user.username}</div>
                        </div>
                      </div>
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => removeMutation.mutate(req.id)}
                      >
                        Cancel
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "blocked" && (
          <div className="max-w-2xl space-y-2">
            {blocked.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No blocked users.</p>
            ) : (
              blocked.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-2.5"
                >
                  <div className="flex items-center gap-3">
                    <UserAvatar name={b.user.name} image={b.user.image} size="md" />
                    <div>
                      <div className="text-sm font-semibold">{b.user.name}</div>
                      <div className="text-xs text-muted-foreground">@{b.user.username}</div>
                    </div>
                  </div>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => unblockMutation.mutate(b.user.id)}
                  >
                    Unblock
                  </Button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
