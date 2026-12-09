import type { CordBotClient, VoiceMediaStateDto, VoiceStateDto, VoiceTrackDto } from "@cord/bot-sdk";

export type LoopMode = "off" | "track" | "queue";

export class GuildMusicPlayer {
  readonly guildId: string;
  readonly botUserId: string;
  private readonly bot: CordBotClient;

  channelId: string | null = null;
  confirmedInChannel = false;
  status: "playing" | "paused" | "stopped" = "stopped";
  current: VoiceTrackDto | null = null;
  queue: VoiceTrackDto[] = [];
  startedAtMs: number | null = null;
  positionSec = 0;
  volume = 80;
  loopMode: LoopMode = "off";
  private advanceTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(bot: CordBotClient, guildId: string, botUserId: string) {
    this.bot = bot;
    this.guildId = guildId;
    this.botUserId = botUserId;
  }

  private clearTimer() {
    if (this.advanceTimer) {
      clearTimeout(this.advanceTimer);
      this.advanceTimer = null;
    }
  }

  private scheduleAutoAdvance() {
    this.clearTimer();
    if (this.status !== "playing" || !this.current?.durationSec) return;
    const remainingMs = Math.max(250, (this.current.durationSec - this.positionSec) * 1000);
    this.advanceTimer = setTimeout(() => {
      this.skip();
    }, remainingMs);
  }

  private broadcastState() {
    if (!this.channelId) return;
    const state: VoiceMediaStateDto | null =
      this.status === "stopped" && !this.current
        ? null
        : {
            guildId: this.guildId,
            channelId: this.channelId,
            botUserId: this.botUserId,
            status: this.status,
            track: this.current,
            queue: [...this.queue],
            startedAtMs: this.startedAtMs,
            positionSec: this.positionSec,
            volume: this.volume,
            loopMode: this.loopMode,
            updatedAt: new Date().toISOString(),
          };
    this.bot.updateVoiceMediaState({
      guildId: this.guildId,
      channelId: this.channelId,
      state,
    });
  }

  joinChannel(channelId: string) {
    if (this.channelId !== channelId || !this.confirmedInChannel) {
      this.channelId = channelId;
      this.confirmedInChannel = false;
      this.bot.updateVoiceState({
        guildId: this.guildId,
        channelId,
        selfMute: false,
        selfDeaf: true,
      });
    }
  }

  markConfirmedInChannel(channelId: string) {
    if (this.channelId === channelId) {
      this.confirmedInChannel = true;
    }
  }

  handleExternalDisconnect() {
    this.clearTimer();
    this.channelId = null;
    this.confirmedInChannel = false;
    this.status = "stopped";
    this.current = null;
    this.queue = [];
    this.positionSec = 0;
    this.startedAtMs = null;
  }

  enqueue(channelId: string, track: VoiceTrackDto): { startedImmediately: boolean; position: number } {
    this.joinChannel(channelId);

    if (!this.current) {
      this.current = track;
      this.status = "playing";
      this.positionSec = 0;
      this.startedAtMs = Date.now();
      this.scheduleAutoAdvance();
      this.broadcastState();
      return { startedImmediately: true, position: 0 };
    }

    this.queue.push(track);
    this.broadcastState();
    return { startedImmediately: false, position: this.queue.length };
  }

  pause(): boolean {
    if (this.status !== "playing" || !this.current) return false;
    if (this.startedAtMs !== null) {
      this.positionSec += Math.max(0, (Date.now() - this.startedAtMs) / 1000);
    }
    this.startedAtMs = null;
    this.status = "paused";
    this.clearTimer();
    this.broadcastState();
    return true;
  }

  resume(): boolean {
    if (this.status !== "paused" || !this.current) return false;
    this.startedAtMs = Date.now();
    this.status = "playing";
    this.scheduleAutoAdvance();
    this.broadcastState();
    return true;
  }

  skip(): VoiceTrackDto | null {
    this.clearTimer();
    const prev = this.current;
    if (prev && this.loopMode === "track") {
      this.current = prev;
      this.positionSec = 0;
      this.startedAtMs = Date.now();
      this.status = "playing";
      this.scheduleAutoAdvance();
      this.broadcastState();
      return this.current;
    }

    if (prev && this.loopMode === "queue") {
      this.queue.push(prev);
    }

    const next = this.queue.shift() ?? null;
    this.current = next;
    this.positionSec = 0;
    if (next) {
      this.status = "playing";
      this.startedAtMs = Date.now();
      this.scheduleAutoAdvance();
    } else {
      this.status = "stopped";
      this.startedAtMs = null;
    }
    this.broadcastState();
    return next;
  }

  stop() {
    this.clearTimer();
    this.current = null;
    this.queue = [];
    this.status = "stopped";
    this.positionSec = 0;
    this.startedAtMs = null;
    this.broadcastState();
  }

  leave() {
    this.stop();
    if (this.channelId) {
      this.bot.updateVoiceState({
        guildId: this.guildId,
        channelId: null,
      });
      this.channelId = null;
    }
  }

  setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(100, Math.round(vol)));
    this.broadcastState();
  }

  setLoopMode(mode: LoopMode) {
    this.loopMode = mode;
    this.broadcastState();
  }

  shuffle() {
    for (let i = this.queue.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.queue[i], this.queue[j]] = [this.queue[j]!, this.queue[i]!];
    }
    this.broadcastState();
  }
}

export class MusicManager {
  private readonly bot: CordBotClient;
  private botUserId = "";
  private readonly players = new Map<string, GuildMusicPlayer>();
  private readonly voiceChannelByUser = new Map<string, { guildId: string; channelId: string }>();
  private readonly membersByVoiceChannel = new Map<string, Set<string>>();

  constructor(bot: CordBotClient) {
    this.bot = bot;

    bot.on("READY", (ready) => {
      this.botUserId = ready.user.id;
      this.voiceChannelByUser.clear();
      this.membersByVoiceChannel.clear();
      for (const player of this.players.values()) {
        player.handleExternalDisconnect();
      }

      if (ready.voiceStates) {
        for (const [channelId, list] of Object.entries(ready.voiceStates)) {
          for (const state of list) {
            this.trackVoiceState(state);
          }
          if (list.length === 0) {
            this.membersByVoiceChannel.delete(channelId);
          }
        }
      }
    });

    bot.on("VOICE_STATE_UPDATE", (ev) => {
      this.trackVoiceState(ev);
    });
  }

  private trackVoiceState(ev: {
    guildId: string;
    channelId: string | null;
    userId: string;
    user?: VoiceStateDto["user"];
  }) {
    const prev = this.voiceChannelByUser.get(ev.userId);
    if (prev && prev.channelId !== ev.channelId) {
      const prevSet = this.membersByVoiceChannel.get(prev.channelId);
      if (prevSet) {
        prevSet.delete(ev.userId);
        if (prevSet.size === 0) {
          this.membersByVoiceChannel.delete(prev.channelId);
        }
      }
    }

    if (!ev.channelId) {
      this.voiceChannelByUser.delete(ev.userId);
      if (ev.userId === this.botUserId) {
        this.players.get(ev.guildId)?.handleExternalDisconnect();
      }
      if (prev) {
        this.checkAutoLeave(prev.guildId, prev.channelId);
      }
      return;
    }

    if (ev.userId === this.botUserId) {
      this.players.get(ev.guildId)?.markConfirmedInChannel(ev.channelId);
    }

    this.voiceChannelByUser.set(ev.userId, { guildId: ev.guildId, channelId: ev.channelId });
    let set = this.membersByVoiceChannel.get(ev.channelId);
    if (!set) {
      set = new Set();
      this.membersByVoiceChannel.set(ev.channelId, set);
    }
    set.add(ev.userId);
  }

  private checkAutoLeave(guildId: string, channelId: string) {
    const player = this.players.get(guildId);
    if (!player || player.channelId !== channelId) return;
    const members = this.membersByVoiceChannel.get(channelId);
    const humanCount = members
      ? Array.from(members).filter((uid) => uid !== this.botUserId).length
      : 0;
    if (humanCount === 0) {
      player.leave();
    }
  }

  getUserVoiceChannel(userId: string): { guildId: string; channelId: string } | null {
    return this.voiceChannelByUser.get(userId) ?? null;
  }

  getPlayer(guildId: string): GuildMusicPlayer {
    let player = this.players.get(guildId);
    if (!player) {
      player = new GuildMusicPlayer(this.bot, guildId, this.botUserId);
      this.players.set(guildId, player);
    }
    return player;
  }
}