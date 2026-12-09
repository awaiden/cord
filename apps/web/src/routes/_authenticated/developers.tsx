import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Bot, Copy, KeyRound, Menu, Plus, Server, Terminal, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { INTENT_CATALOG } from "@cord/shared/gateway";
import { PERMISSION_CATALOG, serializePermissions } from "@cord/shared/permissions";
import { useMobileNav } from "@/components/discord/mobile-nav-context";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiFetch, type BotDto, type GuildDto } from "@/lib/api";

export const Route = createFileRoute("/_authenticated/developers")({
  component: DeveloperPortalPage,
});

function DeveloperPortalPage() {
  const queryClient = useQueryClient();
  const { openNav } = useMobileNav();

  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [revealedToken, setRevealedToken] = useState<{ botName: string; token: string } | null>(
    null,
  );
  const [selectedBotId, setSelectedBotId] = useState<string>("");

  // Install to guild state
  const [installGuildId, setInstallGuildId] = useState("");
  const [installPerms, setInstallPerms] = useState<bigint>(
    PERMISSION_CATALOG.slice(0, 5).reduce((a, p) => a | p.bit, 0n),
  );

  const botsQuery = useQuery({
    queryKey: ["bots", "owned"],
    queryFn: () => apiFetch<{ bots: BotDto[] }>("/api/bots"),
  });

  const guildsQuery = useQuery({
    queryKey: ["guilds"],
    queryFn: () => apiFetch<{ guilds: GuildDto[] }>("/api/guilds"),
  });

  const createBotMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ bot: BotDto; token: string }>("/api/bots", {
        method: "POST",
        body: JSON.stringify({
          name: newName.trim(),
          description: newDesc.trim() || undefined,
          intents: 127,
          publicBot: true,
        }),
      }),
    onSuccess: (res) => {
      setNewName("");
      setNewDesc("");
      setSelectedBotId(res.bot.id);
      setRevealedToken({ botName: res.bot.name, token: res.token });
      void queryClient.invalidateQueries({ queryKey: ["bots"] });
      toast.success(`Created bot "${res.bot.name}"`);
    },
    onError: (err) => toast.error(err.message),
  });

  const updateBotMutation = useMutation({
    mutationFn: ({ botId, patch }: { botId: string; patch: Record<string, unknown> }) =>
      apiFetch(`/api/bots/${botId}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["bots"] });
    },
    onError: (err) => toast.error(err.message),
  });

  const resetTokenMutation = useMutation({
    mutationFn: (bot: BotDto) =>
      apiFetch<{ token: string }>(`/api/bots/${bot.id}/reset-token`, { method: "POST" }).then(
        (res) => ({ botName: bot.name, token: res.token }),
      ),
    onSuccess: (res) => {
      setRevealedToken(res);
      void queryClient.invalidateQueries({ queryKey: ["bots"] });
      toast.success("Bot token rotated");
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteBotMutation = useMutation({
    mutationFn: (botId: string) => apiFetch(`/api/bots/${botId}`, { method: "DELETE" }),
    onSuccess: () => {
      setSelectedBotId("");
      void queryClient.invalidateQueries({ queryKey: ["bots"] });
      toast.success("Bot deleted");
    },
    onError: (err) => toast.error(err.message),
  });

  const installMutation = useMutation({
    mutationFn: (botId: string) =>
      apiFetch(`/api/bots/${botId}/install`, {
        method: "POST",
        body: JSON.stringify({
          guildId: installGuildId || guilds[0]?.id,
          permissions: serializePermissions(installPerms),
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["guild"] });
      toast.success("Bot added to server");
    },
    onError: (err) => toast.error(err.message),
  });

  const bots = botsQuery.data?.bots ?? [];
  const guilds = guildsQuery.data?.guilds ?? [];
  const selectedBot = bots.find((b) => b.id === selectedBotId) ?? bots[0];

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-background">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-3 md:hidden">
        <Button
          variant="ghost"
          size="icon"
          onClick={openNav}
          className="size-9 shrink-0"
          aria-label="Open navigation"
          title="Open navigation"
        >
          <Menu className="size-5" />
        </Button>
        <Bot className="size-4 text-primary" />
        <span className="truncate text-sm font-semibold">Bot Developer Portal</span>
      </header>
      <div className="flex-1 overflow-y-auto p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-6">
        <div className="mx-auto max-w-5xl space-y-6">
          <div>
            <div className="flex items-center gap-2">
              <Bot className="size-6 text-primary" />
              <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
                Bot Developer Portal
              </h1>
            </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Create Discord-compatible bot accounts, manage hashed tokens &amp; Gateway intents,
            register slash commands, and authorize bots into your servers.
          </p>
        </div>

        {revealedToken && (
          <div className="rounded-xl border border-amber-500/50 bg-amber-500/10 p-4">
            <div className="text-sm font-semibold text-amber-400">
              Secret Bot Token for {revealedToken.botName} (shown once — copy now!)
            </div>
            <div className="mt-2 flex items-center gap-2">
              <Input readOnly value={revealedToken.token} className="font-mono text-xs" />
              <Button
                size="sm"
                onClick={() => {
                  void navigator.clipboard.writeText(revealedToken.token);
                  toast.success("Copied Bot token");
                }}
              >
                <Copy className="size-3.5" /> Copy
              </Button>
            </div>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
          {/* Left: Create & List Bots */}
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">New Bot Application</CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  className="space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    createBotMutation.mutate();
                  }}
                >
                  <div className="space-y-1">
                    <Label className="text-xs">Bot Name</Label>
                    <Input
                      placeholder="ModHelper"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Description</Label>
                    <Input
                      placeholder="Automated helper bot"
                      value={newDesc}
                      onChange={(e) => setNewDesc(e.target.value)}
                    />
                  </div>
                  <Button
                    type="submit"
                    className="w-full"
                    size="sm"
                    disabled={createBotMutation.isPending}
                  >
                    <Plus className="size-3.5" /> Create Bot
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Your Bots ({bots.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5">
                {bots.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedBotId(b.id)}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition ${
                      selectedBot?.id === b.id
                        ? "border-primary bg-primary/10"
                        : "border-border hover:bg-muted"
                    }`}
                  >
                    <div>
                      <div className="font-semibold">{b.name}</div>
                      <div className="text-muted-foreground">@{b.botUser.username}</div>
                    </div>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {b.tokenPrefix}...
                    </span>
                  </button>
                ))}
              </CardContent>
            </Card>
          </div>

          {/* Right: Selected Bot Config */}
          {selectedBot ? (
            <div className="min-w-0 space-y-5">
              <Card>
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <CardTitle>{selectedBot.name}</CardTitle>
                    <CardDescription>
                      @{selectedBot.botUser.username} • Token prefix:{" "}
                      <code className="font-mono">{selectedBot.tokenPrefix}...</code>
                    </CardDescription>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => resetTokenMutation.mutate(selectedBot)}
                    >
                      <KeyRound className="size-3.5" /> Reset Token
                    </Button>
                    {selectedBot.botUser.username !== "cordbot" && (
                      <Button
                        size="xs"
                        variant="destructive"
                        onClick={() => deleteBotMutation.mutate(selectedBot.id)}
                      >
                        <Trash2 className="size-3.5" /> Delete
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <h3 className="mb-2 text-xs font-semibold text-muted-foreground uppercase">
                      Gateway Intents
                    </h3>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {INTENT_CATALOG.map((item) => {
                        const enabled = (selectedBot.intents & item.bit) === item.bit;
                        return (
                          <label
                            key={item.key}
                            className="flex cursor-pointer items-start justify-between gap-2 rounded-lg border border-border p-2.5 text-xs hover:bg-muted/40"
                          >
                            <div>
                              <div className="font-medium">{item.label}</div>
                              <div className="text-muted-foreground">{item.description}</div>
                            </div>
                            <Checkbox
                              checked={enabled}
                              onCheckedChange={(nextChecked) => {
                                const next = nextChecked
                                  ? selectedBot.intents | item.bit
                                  : selectedBot.intents & ~item.bit;
                                updateBotMutation.mutate({
                                  botId: selectedBot.id,
                                  patch: { intents: next },
                                });
                              }}
                            />
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Slash Commands */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Terminal className="size-4 text-primary" /> Slash Commands
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-xs text-muted-foreground">
                    Slash commands are registered dynamically by the bot via{" "}
                    <code className="font-mono text-foreground">@cord/bot-sdk</code> (
                    <code className="font-mono text-foreground">PUT /api/bots/@me/commands</code>)
                    when it connects.
                  </p>

                  {(selectedBot.commands ?? []).length === 0 ? (
                    <div className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
                      No commands synced yet. Start your bot process to register its slash commands.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {(selectedBot.commands ?? []).map((cmd) => (
                        <div
                          key={cmd.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-xs"
                        >
                          <div>
                            <span className="font-mono font-semibold text-primary">
                              /{cmd.name}
                            </span>
                            <span className="ml-2 text-muted-foreground">{cmd.description}</span>
                          </div>
                          {cmd.optionsSchema.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {cmd.optionsSchema.map((opt) => (
                                <span
                                  key={opt.name}
                                  className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                                >
                                  {opt.name}
                                  {opt.required ? "*" : ""}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Add to Server */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Server className="size-4 text-primary" /> Add Bot to Server
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <select
                      value={installGuildId || guilds[0]?.id || ""}
                      onChange={(e) => setInstallGuildId(e.target.value)}
                      className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                    >
                      {guilds.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                    <Button
                      size="sm"
                      disabled={guilds.length === 0 || installMutation.isPending}
                      onClick={() => installMutation.mutate(selectedBot.id)}
                    >
                      Authorize &amp; Add to Server
                    </Button>
                    {selectedBot.dashboardUrl && (
                      <a
                        href={selectedBot.dashboardUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-8 items-center rounded-md border border-border bg-secondary px-3 text-xs font-medium text-secondary-foreground hover:bg-secondary/80"
                      >
                        Open Dashboard
                      </a>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs">
                    <span className="font-medium text-muted-foreground">OAuth2 Client ID:</span>
                    <code className="font-mono text-foreground">{selectedBot.id}</code>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 text-xs"
                      onClick={() => {
                        void navigator.clipboard.writeText(selectedBot.id);
                        toast.success("Copied Client ID");
                      }}
                    >
                      <Copy className="size-3" />
                    </Button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {PERMISSION_CATALOG.slice(0, 8).map((perm) => {
                      const has = (installPerms & perm.bit) === perm.bit;
                      return (
                        <button
                          key={perm.key}
                          type="button"
                          onClick={() =>
                            setInstallPerms((prev) => (has ? prev & ~perm.bit : prev | perm.bit))
                          }
                          className={`rounded-full border px-2.5 py-0.5 text-xs ${
                            has
                              ? "border-primary bg-primary/15 text-primary"
                              : "border-border text-muted-foreground"
                          }`}
                        >
                          {perm.label}
                        </button>
                      );
                    })}
                  </div>

                  <pre className="max-w-full overflow-x-auto rounded-lg border border-border bg-card p-3 font-mono text-[11px] text-muted-foreground">
                    {`// Build bots with @cord/bot-sdk:
import { CordBotClient, GatewayIntents } from "@cord/bot-sdk";

const bot = new CordBotClient({
  token: process.env.CORD_BOT_TOKEN!,
  baseUrl: "${typeof window !== "undefined" ? window.location.origin : "http://localhost:3000"}",
  intents: ${selectedBot.intents},
  syncCommandsOnReady: true,
});

bot.command({ name: "ping", description: "Health check" }, async (ctx) => {
  await ctx.reply("Pong from @cord/bot-sdk!");
});

await bot.connect();`}
                  </pre>
                </CardContent>
              </Card>
            </div>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>No Bot Selected</CardTitle>
                <CardDescription>Create a bot application on the left to configure it.</CardDescription>
              </CardHeader>
            </Card>
          )}
        </div>
        </div>
      </div>
    </div>
  );
}
