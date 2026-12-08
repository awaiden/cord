import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { UserMinus, UserPlus, Users, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ChatArea } from "@/components/chat/chat-area";
import { Button } from "@/components/ui/button";
import { apiFetch, type DmChannelDto, type FriendListDto } from "@/lib/api";
import { useSession } from "@/lib/auth-client";

export const Route = createFileRoute("/_authenticated/channels/@me/$channelId")({
  component: DmChannelPage,
});

function DmChannelPage() {
  const { channelId } = Route.useParams();
  const { data: session } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [membersOpen, setMembersOpen] = useState(false);

  const dmsQuery = useQuery({
    queryKey: ["dms"],
    queryFn: () => apiFetch<{ channels: DmChannelDto[] }>("/api/dms"),
  });

  const friendsQuery = useQuery({
    queryKey: ["friends"],
    queryFn: () => apiFetch<FriendListDto>("/api/friends"),
    enabled: membersOpen,
  });

  const addMemberMutation = useMutation({
    mutationFn: (userId: string) =>
      apiFetch(`/api/dms/${channelId}/recipients`, {
        method: "POST",
        body: JSON.stringify({ userId }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["dms"] });
      toast.success("Member added to group DM");
    },
    onError: (err) => toast.error(err.message),
  });

  const removeMemberMutation = useMutation({
    mutationFn: (userId: string) =>
      apiFetch(`/api/dms/${channelId}/recipients/${userId}`, {
        method: "DELETE",
      }),
    onSuccess: (_res, removedId) => {
      void queryClient.invalidateQueries({ queryKey: ["dms"] });
      if (removedId === session?.user?.id) {
        void navigate({ to: "/channels/@me" });
      }
    },
    onError: (err) => toast.error(err.message),
  });

  const channel = dmsQuery.data?.channels.find((c) => c.id === channelId);
  const myId = session?.user?.id ?? "";
  const others = channel?.recipients.filter((r) => r.id !== myId) ?? [];
  const title =
    channel?.type === "group_dm"
      ? channel.name
      : (others[0]?.name ?? others[0]?.username ?? "Direct Message");

  const existingIds = new Set(channel?.recipients.map((r) => r.id) ?? []);
  const addableFriends = (friendsQuery.data?.friends ?? []).filter(
    (f) => !existingIds.has(f.user.id),
  );

  return (
    <div className="relative flex min-w-0 flex-1 overflow-hidden">
      <ChatArea
        channelId={channelId}
        channelName={title}
        channelType={channel?.type ?? "dm"}
        topic={
          channel?.type === "group_dm"
            ? `${channel.recipients.length} participants`
            : others[0]?.username
              ? `@${others[0].username}`
              : null
        }
        headerExtra={
          channel?.type === "group_dm" ? (
            <Button
              size="xs"
              variant={membersOpen ? "secondary" : "ghost"}
              onClick={() => setMembersOpen((v) => !v)}
            >
              <Users className="size-3.5" /> Group ({channel.recipients.length})
            </Button>
          ) : null
        }
      />

      {membersOpen && channel?.type === "group_dm" && (
        <>
          <div
            className="fixed inset-0 z-30 bg-black/50 lg:hidden"
            onClick={() => setMembersOpen(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 right-0 z-40 w-[min(82vw,280px)] shrink-0 border-l border-border bg-sidebar p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl lg:static lg:z-auto lg:w-64 lg:shadow-none">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase">
                Group Members
              </h3>
              <button
                type="button"
                onClick={() => setMembersOpen(false)}
                aria-label="Close group members"
                className="rounded p-1 hover:bg-sidebar-accent"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="mt-3 space-y-2">
              {channel.recipients.map((r) => (
                <div key={r.id} className="flex items-center justify-between text-xs">
                  <span className="truncate">
                    {r.name} <span className="text-muted-foreground">@{r.username}</span>
                  </span>
                  {(channel.ownerId === myId || r.id === myId) && r.id !== channel.ownerId && (
                    <button
                      type="button"
                      onClick={() => removeMemberMutation.mutate(r.id)}
                      className="text-muted-foreground hover:text-destructive"
                      title="Remove"
                    >
                      <UserMinus className="size-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {channel.ownerId === myId && addableFriends.length > 0 && (
              <div className="mt-5 border-t border-border pt-3">
                <div className="mb-2 text-[11px] font-semibold text-muted-foreground uppercase">
                  Add Friend
                </div>
                <div className="space-y-1.5">
                  {addableFriends.map((f) => (
                    <div key={f.user.id} className="flex items-center justify-between text-xs">
                      <span className="truncate">{f.user.name}</span>
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => addMemberMutation.mutate(f.user.id)}
                      >
                        <UserPlus className="size-3" /> Add
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </>
      )}
    </div>
  );
}
