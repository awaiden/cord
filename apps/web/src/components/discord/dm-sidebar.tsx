import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Plus, Users, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiFetch, type DmChannelDto, type FriendListDto } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { useGateway } from "@/lib/gateway-client";
import { useMobileNav } from "./mobile-nav-context";
import { UserAvatar } from "./user-avatar";
import { UserBar } from "./user-bar";

export function DmSidebar() {
  const { data: session } = useSession();
  const { getStatus } = useGateway();
  const { navOpen, closeNav } = useMobileNav();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const [groupOpen, setGroupOpen] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);

  const dmsQuery = useQuery({
    queryKey: ["dms"],
    queryFn: () => apiFetch<{ channels: DmChannelDto[] }>("/api/dms"),
  });

  const friendsQuery = useQuery({
    queryKey: ["friends"],
    queryFn: () => apiFetch<FriendListDto>("/api/friends"),
  });

  const createGroupMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ channel: DmChannelDto }>("/api/dms/group", {
        method: "POST",
        body: JSON.stringify({
          name: groupName.trim(),
          recipientIds: selectedFriends,
        }),
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ["dms"] });
      setGroupName("");
      setSelectedFriends([]);
      setGroupOpen(false);
      closeNav();
      toast.success("Created group DM");
      void navigate({
        to: "/channels/@me/$channelId",
        params: { channelId: res.channel.id },
      });
    },
    onError: (err) => toast.error(err.message),
  });

  const meId = session?.user?.id;
  const friends = friendsQuery.data?.friends ?? [];
  const incomingCount = friendsQuery.data?.incoming.length ?? 0;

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
        <div className="flex h-12 items-center justify-between border-b border-sidebar-border px-3">
          <span className="text-sm font-semibold tracking-tight text-sidebar-foreground">
            Direct Messages
          </span>
          <button
            type="button"
            onClick={() => {
              closeNav();
              setGroupOpen(true);
            }}
            title="New Group DM"
            className="rounded-md p-1 text-muted-foreground transition hover:bg-sidebar-accent hover:text-foreground"
          >
            <Plus className="size-4" />
          </button>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto p-2">
          <Link
            to="/channels/@me"
            onClick={closeNav}
            className={cn(
              "flex items-center justify-between rounded-md px-2.5 py-2 text-sm font-medium transition",
              pathname === "/channels/@me"
                ? "bg-sidebar-accent text-sidebar-accent-foreground"
                : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
            )}
          >
            <span className="flex items-center gap-2.5">
              <Users className="size-4" />
              Friends
            </span>
            {incomingCount > 0 && (
              <span className="rounded-full bg-destructive px-1.5 py-0.5 text-[10px] font-bold text-white">
                {incomingCount}
              </span>
            )}
          </Link>

          <div className="px-2 pt-3 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
            Conversations
          </div>

          {(dmsQuery.data?.channels ?? []).map((ch) => {
            const others = ch.recipients.filter((r) => r.id !== meId);
            const primary = others[0];
            const displayName =
              ch.type === "group_dm"
                ? ch.name
                : (primary?.name ?? primary?.username ?? ch.name);
            const active = pathname === `/channels/@me/${ch.id}`;
            const status = primary
              ? getStatus(primary.id, primary.liveStatus ?? "offline")
              : "online";

            return (
              <Link
                key={ch.id}
                to="/channels/@me/$channelId"
                params={{ channelId: ch.id }}
                onClick={closeNav}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition",
                  active
                    ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                    : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
                )}
              >
                {ch.type === "group_dm" ? (
                  <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/20 text-xs font-semibold text-primary">
                    {ch.recipients.length}
                  </div>
                ) : (
                  <UserAvatar
                    name={displayName}
                    image={primary?.image}
                    status={status}
                    showStatus
                    isBot={primary?.isBot}
                    size="sm"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate">{displayName}</div>
                  {ch.type === "group_dm" && (
                    <div className="truncate text-[11px] opacity-70">
                      {ch.recipients.length} members
                    </div>
                  )}
                </div>
                {ch.unread && !active && (
                  <span className="size-2 shrink-0 rounded-full bg-primary" />
                )}
              </Link>
            );
          })}
        </div>

        <UserBar />
      </aside>

      {groupOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Create Group DM</h2>
              <button
                type="button"
                onClick={() => setGroupOpen(false)}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="size-4" />
              </button>
            </div>
            <form
              className="mt-4 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                createGroupMutation.mutate();
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="group-dm-name">Group Name</Label>
                <Input
                  id="group-dm-name"
                  placeholder="Weekend Crew"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Select Friends</Label>
                {friends.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Add friends first to include them in a Group DM.
                  </p>
                ) : (
                  <div className="max-h-44 space-y-1 overflow-y-auto rounded-md border border-border p-2">
                    {friends.map((f) => {
                      const checked = selectedFriends.includes(f.user.id);
                      return (
                        <label
                          key={f.user.id}
                          className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-muted"
                        >
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(nextChecked) =>
                              setSelectedFriends((prev) =>
                                nextChecked
                                  ? [...prev, f.user.id]
                                  : prev.filter((id) => id !== f.user.id),
                              )
                            }
                          />
                          <span>{f.user.name}</span>
                          <span className="text-xs text-muted-foreground">@{f.user.username}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setGroupOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={createGroupMutation.isPending || selectedFriends.length === 0}
                >
                  Create Group
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
