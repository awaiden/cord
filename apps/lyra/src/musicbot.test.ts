import { describe, expect, it, vi } from "vite-plus/test";
import type { CordBotClient } from "@cord/bot-sdk";
import { GuildMusicPlayer } from "./player";
import { resolveTrack } from "./resolver";

function createMockBot() {
  const updateVoiceState = vi.fn(() => true);
  const updateVoiceMediaState = vi.fn(() => true);
  const bot = {
    updateVoiceState,
    updateVoiceMediaState,
  } as unknown as CordBotClient;
  return { bot, updateVoiceState, updateVoiceMediaState };
}

describe("musicbot resolver & player", () => {
  it("resolves built-in stations and direct audio URLs", async () => {
    const requester = { id: "u1", name: "Alice", username: "alice" };

    const station = await resolveTrack("lofi", requester);
    expect(station.source).toBe("station");
    expect(station.url).toContain("somafm.com");

    const direct = await resolveTrack("https://example.com/audio/track.mp3", requester);
    expect(direct.source).toBe("direct");
    expect(direct.title).toBe("track.mp3");
  });

  it("manages queue, pause/resume, skip, loop modes, and volume", async () => {
    const { bot, updateVoiceState } = createMockBot();
    const player = new GuildMusicPlayer(bot, "g1", "bot-1");
    const requester = { id: "u1", name: "Alice", username: "alice" };

    const t1 = await resolveTrack("lofi", requester);
    const t2 = await resolveTrack("synthwave", requester);

    const r1 = player.enqueue("vc-1", t1);
    expect(r1.startedImmediately).toBe(true);
    expect(player.status).toBe("playing");
    expect(updateVoiceState).toHaveBeenCalledWith({
      guildId: "g1",
      channelId: "vc-1",
      selfMute: false,
      selfDeaf: true,
    });

    const r2 = player.enqueue("vc-1", t2);
    expect(r2.startedImmediately).toBe(false);
    expect(r2.position).toBe(1);

    expect(player.pause()).toBe(true);
    expect(player.status).toBe("paused");
    expect(player.resume()).toBe(true);
    expect(player.status).toBe("playing");

    player.setVolume(45);
    expect(player.volume).toBe(45);

    player.setLoopMode("track");
    const looped = player.skip();
    expect(looped?.id).toBe(t1.id);

    player.setLoopMode("off");
    const next = player.skip();
    expect(next?.id).toBe(t2.id);

    player.leave();
    expect(player.status).toBe("stopped");
    expect(player.channelId).toBeNull();

    // External disconnect resets state so next enqueue rejoins the voice channel
    player.enqueue("vc-1", t1);
    expect(updateVoiceState).toHaveBeenCalledTimes(4);
    player.handleExternalDisconnect();
    expect(player.channelId).toBeNull();
    player.enqueue("vc-1", t2);
    expect(updateVoiceState).toHaveBeenCalledTimes(5);
  });
});