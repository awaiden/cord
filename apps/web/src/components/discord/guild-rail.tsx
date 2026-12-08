import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Bot, Compass, Download, MessageSquare, Plus, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiFetch, type GuildDto } from "@/lib/api";
import { useGateway } from "@/lib/gateway-client";
import { useMobileNav } from "./mobile-nav-context";
import { usePwa } from "@/components/pwa/pwa-context";

export function GuildRail() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { connectionState } = useGateway();
  const { navOpen, closeNav } = useMobileNav();
  const { canInstall, isIosInstallable, isInstalled, installApp } = usePwa();
  const showInstall = (canInstall || isIosInstallable) && !isInstalled;

  const [modalOpen, setModalOpen] = useState(false);
  const [tab, setTab] = useState<"create" | "join">("create");
  const [guildName, setGuildName] = useState("");
  const [guildDesc, setGuildDesc] = useState("");
  const [inviteCode, setInviteCode] = useState("");

  const guildsQuery = useQuery({
    queryKey: ["guilds"],
    queryFn: () => apiFetch<{ guilds: GuildDto[] }>("/api/guilds"),
  });

  const createGuildMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ guild: GuildDto }>("/api/guilds", {
        method: "POST",
        body: JSON.stringify({
          name: guildName.trim(),
          description: guildDesc.trim() || undefined,
        }),
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ["guilds"] });
      setGuildName("");
      setGuildDesc("");
      setModalOpen(false);
      closeNav();
      toast.success(`Created server "${res.guild.name}"`);
      void navigate({ to: "/channels/$guildId", params: { guildId: res.guild.id } });
    },
    onError: (err) => toast.error(err.message),
  });

  const joinInviteMutation = useMutation({
    mutationFn: (rawCode: string) => {
      const code = rawCode.trim().split("/").pop() ?? rawCode.trim();
      return apiFetch<{ guild: GuildDto }>(`/api/invites/${encodeURIComponent(code)}/join`, {
        method: "POST",
      });
    },
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ["guilds"] });
      setInviteCode("");
      setModalOpen(false);
      closeNav();
      toast.success(`Joined "${res.guild.name}"`);
      void navigate({ to: "/channels/$guildId", params: { guildId: res.guild.id } });
    },
    onError: (err) => toast.error(err.message),
  });

  const isHome = pathname.startsWith("/channels/@me");
  const isDevPortal = pathname.startsWith("/developers");

  return (
    <>
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-[72px] shrink-0 flex-col items-center gap-2 border-r border-border bg-rail py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition-transform duration-200 md:static md:z-auto md:translate-x-0",
          navOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        {/* Direct Messages / Friends */}
        <Link
          to="/channels/@me"
          title="Direct Messages & Friends"
          className={cn(
            "group relative flex size-12 items-center justify-center rounded-2xl transition-all",
            isHome
              ? "rounded-xl bg-primary text-primary-foreground shadow-sm"
              : "bg-card text-foreground hover:rounded-xl hover:bg-primary hover:text-primary-foreground",
          )}
        >
          <MessageSquare className="size-5" />
          <span
            title={`Gateway: ${connectionState}`}
            className={cn(
              "absolute -right-0.5 -bottom-0.5 size-3 rounded-full ring-2 ring-rail",
              connectionState === "connected"
                ? "bg-emerald-500"
                : connectionState === "connecting"
                  ? "bg-amber-500"
                  : "bg-rose-500",
            )}
          />
        </Link>

        <div className="my-0.5 h-0.5 w-8 rounded-full bg-border" />

        {/* Guild List */}
        <div className="flex flex-1 flex-col items-center gap-2 overflow-y-auto px-2">
          {(guildsQuery.data?.guilds ?? []).map((guild) => {
            const active = pathname.startsWith(`/channels/${guild.id}`);
            const initials = guild.name
              .split(/\s+/)
              .slice(0, 2)
              .map((w) => w[0]?.toUpperCase() ?? "")
              .join("");

            return (
              <Link
                key={guild.id}
                to="/channels/$guildId"
                params={{ guildId: guild.id }}
                title={guild.name}
                className={cn(
                  "relative flex size-12 shrink-0 items-center justify-center rounded-2xl text-sm font-bold transition-all",
                  active
                    ? "rounded-xl bg-primary text-primary-foreground shadow-sm"
                    : "bg-card text-foreground hover:rounded-xl hover:bg-primary hover:text-primary-foreground",
                )}
              >
                {active && (
                  <span className="absolute top-2 bottom-2 -left-2.5 w-1 rounded-r-full bg-foreground" />
                )}
                {initials}
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            title="Create or Join a Server"
            className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-card text-emerald-500 transition-all hover:rounded-xl hover:bg-emerald-600 hover:text-white"
          >
            <Plus className="size-5" />
          </button>
        </div>

        <div className="my-0.5 h-0.5 w-8 rounded-full bg-border" />

        {/* Bot Developer Portal */}
        <Link
          to="/developers"
          onClick={closeNav}
          title="Bot Developer Portal"
          className={cn(
            "flex size-11 items-center justify-center rounded-2xl transition-all",
            isDevPortal
              ? "rounded-xl bg-primary text-primary-foreground"
              : "bg-card text-muted-foreground hover:rounded-xl hover:bg-primary hover:text-primary-foreground",
          )}
        >
          <Bot className="size-5" />
        </Link>

        {showInstall && (
          <button
            type="button"
            onClick={() => void installApp()}
            title="Install Cord App"
            aria-label="Install Cord App"
            className="flex size-11 items-center justify-center rounded-2xl bg-card text-emerald-500 transition-all hover:rounded-xl hover:bg-emerald-600 hover:text-white"
          >
            <Download className="size-5" />
          </button>
        )}

        <ThemeToggle />
      </aside>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-xl border border-border bg-card p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">
                {tab === "create" ? "Create a Server" : "Join a Server"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-4 flex gap-2 rounded-lg bg-muted p-1">
              <button
                type="button"
                onClick={() => setTab("create")}
                className={cn(
                  "flex-1 rounded-md py-1.5 text-xs font-medium transition",
                  tab === "create"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Create Server
              </button>
              <button
                type="button"
                onClick={() => setTab("join")}
                className={cn(
                  "flex-1 rounded-md py-1.5 text-xs font-medium transition",
                  tab === "join"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Join via Invite
              </button>
            </div>

            {tab === "create" ? (
              <form
                className="mt-4 space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  createGuildMutation.mutate();
                }}
              >
                <div className="space-y-1.5">
                  <Label htmlFor="new-guild-name">Server Name</Label>
                  <Input
                    id="new-guild-name"
                    placeholder="My Awesome Server"
                    value={guildName}
                    onChange={(e) => setGuildName(e.target.value)}
                    required
                    minLength={2}
                    maxLength={64}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="new-guild-desc">Description (optional)</Label>
                  <Input
                    id="new-guild-desc"
                    placeholder="What is this community about?"
                    value={guildDesc}
                    onChange={(e) => setGuildDesc(e.target.value)}
                    maxLength={300}
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={createGuildMutation.isPending}>
                    {createGuildMutation.isPending ? "Creating..." : "Create Server"}
                  </Button>
                </div>
              </form>
            ) : (
              <form
                className="mt-4 space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  joinInviteMutation.mutate(inviteCode);
                }}
              >
                <div className="space-y-1.5">
                  <Label htmlFor="join-invite-code">Invite Code or URL</Label>
                  <Input
                    id="join-invite-code"
                    placeholder="e.g. cordhq or /invite/cordhq"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    required
                  />
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Compass className="size-3.5" /> Demo invite: <code className="font-mono">cordhq</code>
                  </p>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={joinInviteMutation.isPending}>
                    {joinInviteMutation.isPending ? "Joining..." : "Join Server"}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
