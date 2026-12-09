import { useEffect, useMemo, useState } from "react";
import {
  Bell,
  Bot,
  CheckCircle2,
  ChevronLeft,
  ExternalLink,
  Hash,
  LogOut,
  Megaphone,
  MessageSquarePlus,
  Plus,
  Send,
  Settings,
  Shield,
  Sparkles,
  Terminal,
  Trash2,
  UserPlus,
} from "lucide-react";

interface UserSummary {
  id: string;
  name: string;
  username: string | null;
  image: string | null;
}

interface GuildSummary {
  id: string;
  name: string;
  description: string | null;
  iconUrl: string | null;
  canManage: boolean;
  botInstalled: boolean;
}

interface AutoResponderRule {
  id: string;
  trigger: string;
  response: string;
  matchType: "contains" | "exact";
}

interface MiloGuildConfig {
  welcomeEnabled: boolean;
  welcomeChannelId: string | null;
  welcomeMessage: string;
  autoRoleId: string | null;
  disabledCommands: string[];
  autoResponders: AutoResponderRule[];
}

interface ChannelItem {
  id: string;
  name: string;
  type: string;
}

interface RoleItem {
  id: string;
  name: string;
  color: string;
}

interface GuildDetailResponse {
  guild: GuildSummary;
  config: MiloGuildConfig;
  channels: ChannelItem[];
  roles: RoleItem[];
}

const COMMANDS = [
  { name: "ping", description: "Check Milo latency and gateway status" },
  { name: "poll", description: "Create an interactive server poll" },
  { name: "roll", description: "Roll dice (e.g. 2d6)" },
  { name: "serverinfo", description: "Display server statistics" },
  { name: "help", description: "List available Milo commands" },
];

type TabKey = "overview" | "welcome" | "responders" | "commands" | "announce";

export function App() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<UserSummary | null>(null);
  const [guilds, setGuilds] = useState<GuildSummary[]>([]);
  const [cordPublicUrl, setCordPublicUrl] = useState("https://cord.awaiden.com");
  const [selectedGuildId, setSelectedGuildId] = useState<string | null>(() => {
    const match = /^\/guilds\/([^/]+)/.exec(window.location.pathname);
    return match ? decodeURIComponent(match[1]!) : null;
  });
  const [guildDetail, setGuildDetail] = useState<GuildDetailResponse | null>(null);
  const [config, setConfig] = useState<MiloGuildConfig | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Auto-responder form
  const [newTrigger, setNewTrigger] = useState("");
  const [newResponse, setNewResponse] = useState("");
  const [newMatchType, setNewMatchType] = useState<"contains" | "exact">("contains");

  // Announcement form
  const [announceChannelId, setAnnounceChannelId] = useState("");
  const [announceTitle, setAnnounceTitle] = useState("");
  const [announceContent, setAnnounceContent] = useState("");
  const [sendingAnnounce, setSendingAnnounce] = useState(false);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3200);
  }

  useEffect(() => {
    void fetch("/api/me")
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as {
          user: UserSummary | null;
          guilds: GuildSummary[];
          cordPublicUrl?: string;
        };
      })
      .then((data) => {
        if (data?.cordPublicUrl) setCordPublicUrl(data.cordPublicUrl);
        if (data?.user) {
          setUser(data.user);
          setGuilds(data.guilds ?? []);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!user || !selectedGuildId) {
      setGuildDetail(null);
      setConfig(null);
      return;
    }

    fetch(`/api/guilds/${encodeURIComponent(selectedGuildId)}`)
      .then(async (res) => {
        if (res.status === 404 || res.status === 403) {
          setSelectedGuildId(null);
          window.history.replaceState(null, "", "/");
          return null;
        }
        if (!res.ok) throw new Error("Failed to load server");
        return (await res.json()) as GuildDetailResponse;
      })
      .then((data) => {
        if (!data) return;
        setGuildDetail(data);
        setConfig(data.config);
        if (data.channels.length > 0) {
          setAnnounceChannelId((prev) => prev || data.channels[0]!.id);
        }
      })
      .catch(() => notify("Could not load server settings"));
  }, [user, selectedGuildId]);

  function openGuild(guildId: string) {
    setSelectedGuildId(guildId);
    setActiveTab("overview");
    window.history.pushState(null, "", `/guilds/${encodeURIComponent(guildId)}`);
  }

  function backToServers() {
    setSelectedGuildId(null);
    window.history.pushState(null, "", "/");
  }

  async function saveConfig(next: MiloGuildConfig) {
    if (!selectedGuildId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/guilds/${encodeURIComponent(selectedGuildId)}/config`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { config: MiloGuildConfig };
      setConfig(data.config);
      notify("Settings saved!");
    } catch {
      notify("Failed to save settings");
    } finally {
      setSaving(false);
    }
  }

  async function sendTestWelcome() {
    if (!selectedGuildId) return;
    try {
      const res = await fetch(`/api/guilds/${encodeURIComponent(selectedGuildId)}/test-welcome`, {
        method: "POST",
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        notify(err.error ?? "Failed to send test welcome");
        return;
      }
      notify("Test welcome message sent!");
    } catch {
      notify("Failed to send test welcome");
    }
  }

  async function sendAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedGuildId || !announceChannelId || !announceContent.trim()) return;
    setSendingAnnounce(true);
    try {
      const formatted = announceTitle.trim()
        ? `📢 **${announceTitle.trim()}**\n\n${announceContent.trim()}`
        : announceContent.trim();
      const res = await fetch(`/api/guilds/${encodeURIComponent(selectedGuildId)}/announce`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channelId: announceChannelId, content: formatted }),
      });
      if (!res.ok) throw new Error();
      setAnnounceTitle("");
      setAnnounceContent("");
      notify("Announcement sent!");
    } catch {
      notify("Failed to send announcement");
    } finally {
      setSendingAnnounce(false);
    }
  }

  const welcomePreview = useMemo(() => {
    if (!config || !guildDetail) return "";
    const handle = user?.username ? `@${user.username}` : user?.name ?? "@friend";
    return config.welcomeMessage
      .replaceAll("{user}", handle)
      .replaceAll("{server}", guildDetail.guild.name)
      .replaceAll("{memberCount}", "42");
  }, [config, guildDetail, user]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-zinc-400">
        Loading Milo Dashboard...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0b0d12] text-zinc-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-20 border-b border-zinc-800/80 bg-[#11141c]/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <img
              src={`${cordPublicUrl}/avatars/milo.jpg`}
              alt="Milo"
              className="size-9 rounded-full object-cover ring-2 ring-indigo-500/40"
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
            />
            <div>
              <div className="flex items-center gap-2 font-bold tracking-tight">
                <span>Milo</span>
                <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] font-semibold text-indigo-300">
                  DASHBOARD
                </span>
              </div>
              <p className="text-xs text-zinc-400">Cord Bot Control Center</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <a
              href={cordPublicUrl}
              className="hidden items-center gap-1.5 rounded-lg border border-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800/60 sm:inline-flex"
            >
              Open Cord <ExternalLink className="size-3.5" />
            </a>
            {user ? (
              <div className="flex items-center gap-3">
                <span className="text-sm text-zinc-300">@{user.username ?? user.name}</span>
                <form method="POST" action="/logout">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800/60"
                  >
                    <LogOut className="size-3.5" /> Log out
                  </button>
                </form>
              </div>
            ) : (
              <a
                href="/login"
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
              >
                Login with Cord
              </a>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      {!user ? (
        <main className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6">
          <div className="mx-auto mb-6 flex size-20 items-center justify-center rounded-2xl bg-indigo-500/15 ring-1 ring-indigo-500/30">
            <Bot className="size-10 text-indigo-400" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            Supercharge your Cord server with Milo
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-base text-zinc-400">
            Authorize with your Cord account to configure welcome messages, auto-roles, custom
            auto-responder triggers, slash commands, and announcements.
          </p>
          <div className="mt-8 flex justify-center gap-3">
            <a
              href="/login"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-500"
            >
              Login with Cord
            </a>
          </div>

          <div className="mt-14 grid gap-4 text-left sm:grid-cols-3">
            <div className="rounded-xl border border-zinc-800 bg-[#11141c] p-5">
              <UserPlus className="mb-3 size-5 text-indigo-400" />
              <h3 className="font-semibold">Welcome & Auto-Role</h3>
              <p className="mt-1 text-xs text-zinc-400">
                Greet new members with custom templates and automatically assign starter roles.
              </p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-[#11141c] p-5">
              <MessageSquarePlus className="mb-3 size-5 text-emerald-400" />
              <h3 className="font-semibold">Auto-Responder</h3>
              <p className="mt-1 text-xs text-zinc-400">
                Create instant keyword triggers so Milo answers common questions automatically.
              </p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-[#11141c] p-5">
              <Megaphone className="mb-3 size-5 text-amber-400" />
              <h3 className="font-semibold">Announcements & Commands</h3>
              <p className="mt-1 text-xs text-zinc-400">
                Broadcast formatted announcements as Milo and toggle slash commands per server.
              </p>
            </div>
          </div>
        </main>
      ) : !selectedGuildId ? (
        <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
          <h1 className="text-2xl font-bold tracking-tight">Select a Server</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Choose a server you manage to configure Milo or invite Milo to a new server.
          </p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {guilds.map((g) => (
              <div
                key={g.id}
                className="flex flex-col justify-between rounded-xl border border-zinc-800 bg-[#11141c] p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="truncate font-semibold">{g.name}</h2>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        g.botInstalled
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-zinc-800 text-zinc-400"
                      }`}
                    >
                      {g.botInstalled ? "Active" : "Not Added"}
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs text-zinc-400">
                    {g.description ?? "Cord community server"}
                  </p>
                </div>
                <div className="mt-5">
                  {g.botInstalled ? (
                    <button
                      type="button"
                      onClick={() => openGuild(g.id)}
                      className="w-full rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
                    >
                      Manage Server
                    </button>
                  ) : (
                    <a
                      href={`/invite/${encodeURIComponent(g.id)}`}
                      className="block w-full rounded-lg border border-zinc-700 px-3 py-2 text-center text-sm font-semibold text-zinc-200 hover:bg-zinc-800"
                    >
                      Invite Milo
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </main>
      ) : !guildDetail || !config ? (
        <div className="flex min-h-[60vh] items-center justify-center text-sm text-zinc-400">
          Loading server configuration...
        </div>
      ) : (
        <main className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[240px_1fr]">
          {/* Sidebar */}
          <aside className="space-y-4">
            <button
              type="button"
              onClick={backToServers}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-200"
            >
              <ChevronLeft className="size-4" /> All Servers
            </button>
            <div className="rounded-xl border border-zinc-800 bg-[#11141c] p-4">
              <div className="font-semibold">{guildDetail.guild.name}</div>
              <div className="mt-1 flex items-center gap-1.5 text-xs text-emerald-400">
                <CheckCircle2 className="size-3.5" /> Milo Connected
              </div>
            </div>
            <nav className="space-y-1">
              {(
                [
                  { id: "overview", label: "Overview", icon: Settings },
                  { id: "welcome", label: "Welcome & Auto-Role", icon: Bell },
                  { id: "responders", label: "Auto-Responder", icon: Sparkles },
                  { id: "commands", label: "Slash Commands", icon: Terminal },
                  { id: "announce", label: "Announcements", icon: Megaphone },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                      active
                        ? "bg-indigo-600/20 text-indigo-300"
                        : "text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-200"
                    }`}
                  >
                    <Icon className="size-4" />
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Panel */}
          <section className="space-y-6">
            {activeTab === "overview" && (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-xl border border-zinc-800 bg-[#11141c] p-4">
                    <div className="text-xs text-zinc-400">Text Channels</div>
                    <div className="mt-1 text-2xl font-bold">{guildDetail.channels.length}</div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-[#11141c] p-4">
                    <div className="text-xs text-zinc-400">Assignable Roles</div>
                    <div className="mt-1 text-2xl font-bold">{guildDetail.roles.length}</div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-[#11141c] p-4">
                    <div className="text-xs text-zinc-400">Auto-Responders</div>
                    <div className="mt-1 text-2xl font-bold">{config.autoResponders.length}</div>
                  </div>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-[#11141c] p-5">
                  <h2 className="text-base font-semibold">Quick Status</h2>
                  <ul className="mt-3 space-y-2 text-sm text-zinc-300">
                    <li>
                      Welcome Messages:{" "}
                      <span className="font-semibold">
                        {config.welcomeEnabled ? "Enabled" : "Disabled"}
                      </span>
                    </li>
                    <li>
                      Enabled Commands:{" "}
                      <span className="font-semibold">
                        {COMMANDS.length - config.disabledCommands.length} / {COMMANDS.length}
                      </span>
                    </li>
                  </ul>
                </div>
              </div>
            )}

            {activeTab === "welcome" && (
              <div className="space-y-4 rounded-xl border border-zinc-800 bg-[#11141c] p-6">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold">Welcome & Auto-Role</h2>
                  <button
                    type="button"
                    onClick={() => void sendTestWelcome()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium hover:bg-zinc-800"
                  >
                    <Send className="size-3.5" /> Send Test Welcome
                  </button>
                </div>

                <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                  <input
                    type="checkbox"
                    checked={config.welcomeEnabled}
                    onChange={(e) => setConfig({ ...config, welcomeEnabled: e.target.checked })}
                    className="size-4 accent-indigo-600"
                  />
                  Enable welcome messages when new members join
                </label>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-400">
                    Welcome Channel
                  </label>
                  <select
                    value={config.welcomeChannelId ?? ""}
                    onChange={(e) =>
                      setConfig({ ...config, welcomeChannelId: e.target.value || null })
                    }
                    className="w-full rounded-lg border border-zinc-800 bg-[#0b0d12] px-3 py-2 text-sm"
                  >
                    <option value="">Server System Channel (Default)</option>
                    {guildDetail.channels.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        #{ch.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-400">
                    Welcome Template (supports {"{user}"}, {"{server}"}, {"{memberCount}"})
                  </label>
                  <textarea
                    rows={3}
                    value={config.welcomeMessage}
                    onChange={(e) => setConfig({ ...config, welcomeMessage: e.target.value })}
                    className="w-full rounded-lg border border-zinc-800 bg-[#0b0d12] px-3 py-2 text-sm"
                  />
                  <div className="mt-2 rounded-lg border border-zinc-800/80 bg-[#0b0d12] p-3 text-xs text-zinc-300">
                    <span className="font-semibold text-zinc-400">Preview: </span>
                    {welcomePreview}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-400">
                    Auto-Role on Join
                  </label>
                  <select
                    value={config.autoRoleId ?? ""}
                    onChange={(e) => setConfig({ ...config, autoRoleId: e.target.value || null })}
                    className="w-full rounded-lg border border-zinc-800 bg-[#0b0d12] px-3 py-2 text-sm"
                  >
                    <option value="">None</option>
                    {guildDetail.roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void saveConfig(config)}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Welcome Settings"}
                </button>
              </div>
            )}

            {activeTab === "responders" && (
              <div className="space-y-5 rounded-xl border border-zinc-800 bg-[#11141c] p-6">
                <div>
                  <h2 className="text-lg font-semibold">Auto-Responder Rules</h2>
                  <p className="text-xs text-zinc-400">
                    Milo automatically replies when a message matches a trigger.
                  </p>
                </div>

                <div className="grid gap-3 rounded-lg border border-zinc-800 bg-[#0b0d12] p-4 sm:grid-cols-[1fr_130px]">
                  <input
                    type="text"
                    placeholder="Trigger keyword (e.g. rules)"
                    value={newTrigger}
                    onChange={(e) => setNewTrigger(e.target.value)}
                    className="rounded-lg border border-zinc-800 bg-[#11141c] px-3 py-2 text-sm"
                  />
                  <select
                    value={newMatchType}
                    onChange={(e) => setNewMatchType(e.target.value as "contains" | "exact")}
                    className="rounded-lg border border-zinc-800 bg-[#11141c] px-3 py-2 text-sm"
                  >
                    <option value="contains">Contains</option>
                    <option value="exact">Exact match</option>
                  </select>
                  <textarea
                    rows={2}
                    placeholder="Milo's reply..."
                    value={newResponse}
                    onChange={(e) => setNewResponse(e.target.value)}
                    className="rounded-lg border border-zinc-800 bg-[#11141c] px-3 py-2 text-sm sm:col-span-2"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newTrigger.trim() || !newResponse.trim()) return;
                      const next: MiloGuildConfig = {
                        ...config,
                        autoResponders: [
                          ...config.autoResponders,
                          {
                            id: crypto.randomUUID(),
                            trigger: newTrigger.trim(),
                            response: newResponse.trim(),
                            matchType: newMatchType,
                          },
                        ],
                      };
                      setNewTrigger("");
                      setNewResponse("");
                      void saveConfig(next);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-500 sm:col-span-2"
                  >
                    <Plus className="size-4" /> Add Auto-Responder
                  </button>
                </div>

                <div className="space-y-2">
                  {config.autoResponders.length === 0 ? (
                    <p className="text-xs text-zinc-500">No auto-responders configured yet.</p>
                  ) : (
                    config.autoResponders.map((rule) => (
                      <div
                        key={rule.id}
                        className="flex items-start justify-between gap-3 rounded-lg border border-zinc-800 bg-[#0b0d12] p-3"
                      >
                        <div>
                          <div className="flex items-center gap-2 text-sm font-semibold">
                            <span>{rule.trigger}</span>
                            <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">
                              {rule.matchType}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-zinc-400">{rule.response}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const next: MiloGuildConfig = {
                              ...config,
                              autoResponders: config.autoResponders.filter((r) => r.id !== rule.id),
                            };
                            void saveConfig(next);
                          }}
                          className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-red-400"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {activeTab === "commands" && (
              <div className="space-y-4 rounded-xl border border-zinc-800 bg-[#11141c] p-6">
                <h2 className="text-lg font-semibold">Slash Commands</h2>
                <div className="space-y-2">
                  {COMMANDS.map((cmd) => {
                    const enabled = !config.disabledCommands.includes(cmd.name);
                    return (
                      <label
                        key={cmd.name}
                        className="flex cursor-pointer items-center justify-between rounded-lg border border-zinc-800 bg-[#0b0d12] p-3"
                      >
                        <div>
                          <div className="flex items-center gap-2 font-mono text-sm font-semibold">
                            <Shield className="size-3.5 text-indigo-400" /> /{cmd.name}
                          </div>
                          <div className="text-xs text-zinc-400">{cmd.description}</div>
                        </div>
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={(e) => {
                            const nextDisabled = e.target.checked
                              ? config.disabledCommands.filter((c) => c !== cmd.name)
                              : [...config.disabledCommands, cmd.name];
                            const next = { ...config, disabledCommands: nextDisabled };
                            setConfig(next);
                            void saveConfig(next);
                          }}
                          className="size-4 accent-indigo-600"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === "announce" && (
              <form
                onSubmit={(e) => void sendAnnouncement(e)}
                className="space-y-4 rounded-xl border border-zinc-800 bg-[#11141c] p-6"
              >
                <h2 className="text-lg font-semibold">Send Announcement as Milo</h2>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-400">
                    Target Channel
                  </label>
                  <select
                    value={announceChannelId}
                    onChange={(e) => setAnnounceChannelId(e.target.value)}
                    className="w-full rounded-lg border border-zinc-800 bg-[#0b0d12] px-3 py-2 text-sm"
                  >
                    {guildDetail.channels.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        <Hash className="size-3" /> #{ch.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-400">
                    Title (optional)
                  </label>
                  <input
                    type="text"
                    placeholder="Server Update"
                    value={announceTitle}
                    onChange={(e) => setAnnounceTitle(e.target.value)}
                    className="w-full rounded-lg border border-zinc-800 bg-[#0b0d12] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-400">
                    Message
                  </label>
                  <textarea
                    rows={4}
                    required
                    placeholder="Write your announcement..."
                    value={announceContent}
                    onChange={(e) => setAnnounceContent(e.target.value)}
                    className="w-full rounded-lg border border-zinc-800 bg-[#0b0d12] px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={sendingAnnounce}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  <Send className="size-4" />
                  {sendingAnnounce ? "Sending..." : "Send Announcement"}
                </button>
              </form>
            )}
          </section>
        </main>
      )}

      {toast && (
        <div className="fixed right-5 bottom-5 z-50 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-100 shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
