import {
  HeadphoneOff,
  Headphones,
  LogOut,
  Menu,
  MessageSquare,
  Mic,
  MicOff,
  Music,
  Pause,
  PhoneOff,
  Play,
  Radio,
  Repeat,
  Repeat1,
  Shuffle,
  SkipForward,
  SlidersHorizontal,
  Square,
  Users,
  Volume2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { hasPermission, PermissionFlags } from "@cord/shared/permissions";
import { ChatArea } from "@/components/chat/chat-area";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch, type BotCommandDto, type ChannelDto, type GuildDto } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { useGateway } from "@/lib/gateway-client";
import { cn } from "@/lib/utils";
import { useVoice } from "@/lib/voice-context";
import { useMobileNav } from "./mobile-nav-context";
import { UserAvatar } from "./user-avatar";

const QUICK_STATIONS = ["lofi", "synthwave", "jazz", "ambient", "vaporwave"] as const;

export function VoiceStage({
  channel,
  guild,
  commands,
  memberListOpen,
  onToggleMemberList,
  onOpenEvents,
}: {
  channel: ChannelDto;
  guild: GuildDto;
  commands: BotCommandDto[];
  memberListOpen: boolean;
  onToggleMemberList: () => void;
  onOpenEvents: () => void;
}) {
  const { data: session } = useSession();
  const { openNav } = useMobileNav();
  const { getVoiceParticipants, getVoiceMediaState } = useGateway();
  const {
    activeChannel,
    connectionStatus,
    selfMute,
    selfDeaf,
    speakingUsers,
    peerStates,
    audioInputs,
    audioOutputs,
    selectedInputId,
    selectedOutputId,
    musicVolume,
    joinVoice,
    leaveVoice,
    toggleMute,
    toggleDeafen,
    selectAudioInput,
    selectAudioOutput,
    setMusicVolume,
    refreshDevices,
  } = useVoice();

  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);
  const [audioMenuOpen, setAudioMenuOpen] = useState(false);
  const [playQuery, setPlayQuery] = useState("");
  const [invokingCmd, setInvokingCmd] = useState(false);

  const participants = getVoiceParticipants(channel.id);
  const mediaState = getVoiceMediaState(channel.id);
  const isConnectedHere = activeChannel?.channelId === channel.id;
  const canConnect = hasPermission(channel.permissions, PermissionFlags.CONNECT);
  const canSpeak = hasPermission(channel.permissions, PermissionFlags.SPEAK);
  const canModerateVoice =
    hasPermission(channel.permissions, PermissionFlags.MUTE_MEMBERS) ||
    hasPermission(channel.permissions, PermissionFlags.MANAGE_CHANNELS);
  const hasPlayCommand = commands.some((c) => c.name === "play");

  async function invokeBotCommand(name: string, args: Record<string, string> = {}) {
    const cmd = commands.find((c) => c.name === name);
    if (!cmd) {
      toast.error(`/${name} command is not available in this server`);
      return;
    }
    setInvokingCmd(true);
    try {
      await apiFetch(`/api/channels/${channel.id}/commands`, {
        method: "POST",
        body: JSON.stringify({ commandId: cmd.id, args }),
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Failed to run /${name}`);
    } finally {
      setInvokingCmd(false);
    }
  }

  async function disconnectParticipant(userId: string) {
    try {
      await apiFetch(`/api/voice/channels/${channel.id}/disconnect/${userId}`, {
        method: "POST",
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to disconnect user");
    }
  }

  return (
    <div className="flex min-w-0 flex-1 overflow-hidden bg-background">
      <div className="relative flex min-w-0 flex-1 flex-col">
        {/* Header */}
        <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border px-3">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={openNav}
              className="size-9 shrink-0 md:hidden"
              aria-label="Open navigation"
            >
              <Menu className="size-5" />
            </Button>
            <Volume2 className="size-5 shrink-0 text-muted-foreground" />
            <span className="truncate text-sm font-semibold">{channel.name}</span>
            {channel.topic && (
              <span className="hidden truncate border-l border-border pl-2 text-xs text-muted-foreground sm:inline">
                {channel.topic}
              </span>
            )}
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
              {participants.length} {participants.length === 1 ? "user" : "users"}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <div className="relative">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  void refreshDevices();
                  setAudioMenuOpen((v) => !v);
                }}
                title="Audio Settings"
              >
                <SlidersHorizontal className="size-4" />
              </Button>

              {audioMenuOpen && (
                <div className="absolute top-10 right-0 z-40 w-72 space-y-3 rounded-xl border border-border bg-popover p-3 shadow-xl">
                  <div className="text-xs font-semibold text-popover-foreground">
                    Audio Settings
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-muted-foreground">
                      Microphone
                    </label>
                    <select
                      value={selectedInputId}
                      onChange={(e) => void selectAudioInput(e.target.value)}
                      className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="">Default Microphone</option>
                      {audioInputs.map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || `Mic (${d.deviceId.slice(0, 6)})`}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-muted-foreground">
                      Speaker / Output
                    </label>
                    <select
                      value={selectedOutputId}
                      onChange={(e) => void selectAudioOutput(e.target.value)}
                      className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="">Default Output</option>
                      {audioOutputs.map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || `Speaker (${d.deviceId.slice(0, 6)})`}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>

            <Button
              variant={chatDrawerOpen ? "secondary" : "ghost"}
              size="icon"
              onClick={() => setChatDrawerOpen((v) => !v)}
              title="Toggle Voice Chat"
            >
              <MessageSquare className="size-4" />
            </Button>
            <Button
              variant={memberListOpen ? "secondary" : "ghost"}
              size="icon"
              onClick={onToggleMemberList}
              title="Toggle Member List"
            >
              <Users className="size-4" />
            </Button>
          </div>
        </header>

        {/* Stage Content */}
        <div className="flex flex-1 flex-col overflow-y-auto p-4 sm:p-6">
          {/* Quick Play / Queue Bar */}
          {isConnectedHere && hasPlayCommand && (
            <div className="mb-4 space-y-2 rounded-xl border border-border bg-card/60 p-3">
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const q = playQuery.trim();
                  if (!q) return;
                  setPlayQuery("");
                  void invokeBotCommand("play", { query: q });
                }}
              >
                <Input
                  value={playQuery}
                  onChange={(e) => setPlayQuery(e.target.value)}
                  placeholder="Play a station (lofi), audio URL, or YouTube search..."
                  className="h-9 flex-1 text-sm"
                />
                <Button type="submit" size="sm" disabled={invokingCmd || !playQuery.trim()}>
                  <Play className="mr-1.5 size-3.5" />
                  Play
                </Button>
              </form>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-muted-foreground">Stations:</span>
                {QUICK_STATIONS.map((st) => (
                  <button
                    key={st}
                    type="button"
                    disabled={invokingCmd}
                    onClick={() => void invokeBotCommand("play", { query: st })}
                    className="rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground transition hover:border-primary hover:text-foreground"
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Now Playing Banner */}
          {mediaState && mediaState.track && mediaState.status !== "stopped" && (
            <div className="mb-6 space-y-3 rounded-xl border border-border bg-card p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                    {mediaState.track.source === "station" ? (
                      <Radio className="size-5" />
                    ) : (
                      <Music className="size-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold">
                        {mediaState.track.title}
                      </span>
                      <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary uppercase">
                        {mediaState.status}
                      </span>
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      Requested by @
                      {mediaState.track.requestedBy.username ?? mediaState.track.requestedBy.name}
                      {mediaState.queue.length > 0 && ` • ${mediaState.queue.length} in queue`}
                      {mediaState.loopMode !== "off" && ` • Loop: ${mediaState.loopMode}`}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isConnectedHere && (
                    <div className="flex items-center gap-1">
                      <Button
                        variant="secondary"
                        size="icon"
                        className="size-8"
                        disabled={invokingCmd}
                        onClick={() =>
                          void invokeBotCommand(mediaState.status === "playing" ? "pause" : "resume")
                        }
                        title={mediaState.status === "playing" ? "Pause" : "Resume"}
                      >
                        {mediaState.status === "playing" ? (
                          <Pause className="size-3.5" />
                        ) : (
                          <Play className="size-3.5" />
                        )}
                      </Button>
                      <Button
                        variant="secondary"
                        size="icon"
                        className="size-8"
                        disabled={invokingCmd}
                        onClick={() => void invokeBotCommand("skip")}
                        title="Skip"
                      >
                        <SkipForward className="size-3.5" />
                      </Button>
                      <Button
                        variant={mediaState.loopMode !== "off" ? "default" : "secondary"}
                        size="icon"
                        className="size-8"
                        disabled={invokingCmd}
                        onClick={() => {
                          const nextMode =
                            mediaState.loopMode === "off"
                              ? "track"
                              : mediaState.loopMode === "track"
                                ? "queue"
                                : "off";
                          void invokeBotCommand("loop", { mode: nextMode });
                        }}
                        title={`Loop: ${mediaState.loopMode}`}
                      >
                        {mediaState.loopMode === "track" ? (
                          <Repeat1 className="size-3.5" />
                        ) : (
                          <Repeat className="size-3.5" />
                        )}
                      </Button>
                      <Button
                        variant="secondary"
                        size="icon"
                        className="size-8"
                        disabled={invokingCmd || mediaState.queue.length < 2}
                        onClick={() => void invokeBotCommand("shuffle")}
                        title="Shuffle Queue"
                      >
                        <Shuffle className="size-3.5" />
                      </Button>
                      <Button
                        variant="secondary"
                        size="icon"
                        className="size-8"
                        disabled={invokingCmd}
                        onClick={() => void invokeBotCommand("stop")}
                        title="Stop & Clear Queue"
                      >
                        <Square className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 text-destructive hover:bg-destructive/15"
                        disabled={invokingCmd}
                        onClick={() => void invokeBotCommand("leave")}
                        title="Disconnect MusicBot"
                      >
                        <LogOut className="size-3.5" />
                      </Button>
                    </div>
                  )}

                  <div className="flex items-center gap-2 pl-1">
                    <Volume2 className="size-4 text-muted-foreground" />
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(musicVolume * 100)}
                      onChange={(e) => setMusicVolume(Number(e.target.value) / 100)}
                      className="w-24 accent-primary"
                      title="Local MusicBot Volume"
                    />
                  </div>
                </div>
              </div>

              {mediaState.queue.length > 0 && (
                <div className="border-t border-border pt-2">
                  <div className="mb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    Up Next
                  </div>
                  <div className="space-y-0.5 text-xs text-muted-foreground">
                    {mediaState.queue.slice(0, 5).map((q, idx) => (
                      <div key={q.id} className="truncate">
                        {idx + 1}. {q.title}
                      </div>
                    ))}
                    {mediaState.queue.length > 5 && (
                      <div className="text-[11px] opacity-75">
                        +{mediaState.queue.length - 5} more in queue
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Participant Grid */}
          {participants.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
              <div className="flex size-16 items-center justify-center rounded-full bg-muted">
                <Volume2 className="size-8 text-muted-foreground" />
              </div>
              <div className="space-y-1">
                <h2 className="text-lg font-semibold">{channel.name}</h2>
                <p className="text-sm text-muted-foreground">
                  No one is currently in this voice channel.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {participants.map((p) => {
                const isSpeaking = Boolean(speakingUsers[p.userId]);
                const peerState = peerStates[p.userId];
                return (
                  <div
                    key={p.userId}
                    className={cn(
                      "flex flex-col items-center justify-center gap-3 rounded-xl border bg-card p-6 transition",
                      isSpeaking
                        ? "border-emerald-500 ring-2 ring-emerald-500/30"
                        : "border-border",
                    )}
                  >
                    <div
                      className={cn(
                        "rounded-full p-1 transition",
                        isSpeaking && "ring-2 ring-emerald-500",
                      )}
                    >
                      <UserAvatar name={p.user.name} image={p.user.image} isBot={p.user.isBot} size="lg" />
                    </div>
                    <div className="min-w-0 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <span className="truncate text-sm font-semibold">{p.user.name}</span>
                        {p.user.isBot && (
                          <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary uppercase">
                            Bot
                          </span>
                        )}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        @{p.user.username ?? "user"}
                        {peerState && peerState !== "connected" && ` • ${peerState}`}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {p.selfMute && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-medium text-rose-500">
                          <MicOff className="size-3" /> Muted
                        </span>
                      )}
                      {p.selfDeaf && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-medium text-rose-500">
                          <HeadphoneOff className="size-3" /> Deafened
                        </span>
                      )}
                      {canModerateVoice && p.userId !== session?.user?.id && (
                        <button
                          type="button"
                          onClick={() => void disconnectParticipant(p.userId)}
                          title={`Disconnect ${p.user.name}`}
                          className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive transition hover:bg-destructive/20"
                        >
                          <PhoneOff className="size-3" /> Disconnect
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Bottom Control Dock */}
        <div className="flex shrink-0 items-center justify-center border-t border-border bg-card/60 p-3">
          {!isConnectedHere ? (
            <Button
              disabled={!canConnect || connectionStatus === "connecting"}
              onClick={() =>
                void joinVoice({
                  guildId: guild.id,
                  channelId: channel.id,
                  channelName: channel.name,
                  guildName: guild.name,
                })
              }
              className="gap-2"
            >
              <Volume2 className="size-4" />
              {!canConnect
                ? "Missing CONNECT permission"
                : connectionStatus === "connecting"
                  ? "Connecting..."
                  : "Join Voice"}
            </Button>
          ) : (
            <div className="flex items-center gap-2">
              <Button
                variant={selfMute ? "destructive" : "secondary"}
                size="icon"
                disabled={!canSpeak}
                onClick={toggleMute}
                title={
                  !canSpeak
                    ? "You do not have SPEAK permission in this channel"
                    : selfMute
                      ? "Unmute"
                      : "Mute"
                }
              >
                {selfMute ? <MicOff className="size-4" /> : <Mic className="size-4" />}
              </Button>
              <Button
                variant={selfDeaf ? "destructive" : "secondary"}
                size="icon"
                onClick={toggleDeafen}
                title={selfDeaf ? "Undeafen" : "Deafen"}
              >
                {selfDeaf ? <HeadphoneOff className="size-4" /> : <Headphones className="size-4" />}
              </Button>
              <Button variant="destructive" onClick={leaveVoice} className="gap-2">
                <PhoneOff className="size-4" />
                Disconnect
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Collapsible Text Chat Drawer */}
      {chatDrawerOpen && (
        <div className="flex w-full shrink-0 border-l border-border md:w-96">
          <ChatArea
            channelId={channel.id}
            channelName={channel.name}
            channelType="text"
            topic={channel.topic}
            guildId={guild.id}
            permissions={channel.permissions}
            commands={commands}
            memberListOpen={memberListOpen}
            onToggleMemberList={onToggleMemberList}
            onOpenEvents={onOpenEvents}
          />
        </div>
      )}
    </div>
  );
}