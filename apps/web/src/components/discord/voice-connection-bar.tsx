import { Link } from "@tanstack/react-router";
import { HeadphoneOff, Headphones, Mic, MicOff, PhoneOff, Signal } from "lucide-react";
import { useVoice } from "@/lib/voice-context";
import { useMobileNav } from "./mobile-nav-context";

export function VoiceConnectionBar() {
  const {
    activeChannel,
    connectionStatus,
    selfMute,
    selfDeaf,
    toggleMute,
    toggleDeafen,
    leaveVoice,
  } = useVoice();
  const { closeNav } = useMobileNav();

  if (!activeChannel) return null;

  return (
    <div className="border-t border-sidebar-border bg-emerald-500/10 px-2.5 py-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-500">
            <Signal className="size-3.5 shrink-0" />
            <span className="truncate">
              {connectionStatus === "connecting" ? "Connecting..." : "Voice Connected"}
            </span>
          </div>
          <Link
            to="/channels/$guildId/$channelId"
            params={{ guildId: activeChannel.guildId, channelId: activeChannel.channelId }}
            onClick={closeNav}
            className="block truncate text-[11px] text-muted-foreground hover:text-foreground hover:underline"
          >
            {activeChannel.channelName} / {activeChannel.guildName}
          </Link>
        </div>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={toggleMute}
            title={selfMute ? "Unmute" : "Mute"}
            className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition hover:bg-sidebar-accent hover:text-foreground"
          >
            {selfMute ? <MicOff className="size-4 text-rose-500" /> : <Mic className="size-4" />}
          </button>
          <button
            type="button"
            onClick={toggleDeafen}
            title={selfDeaf ? "Undeafen" : "Deafen"}
            className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition hover:bg-sidebar-accent hover:text-foreground"
          >
            {selfDeaf ? (
              <HeadphoneOff className="size-4 text-rose-500" />
            ) : (
              <Headphones className="size-4" />
            )}
          </button>
          <button
            type="button"
            onClick={leaveVoice}
            title="Disconnect"
            className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition hover:bg-destructive/15 hover:text-destructive"
          >
            <PhoneOff className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}