import { createFileRoute } from "@tanstack/react-router";
import { ChatArea } from "@/components/chat/chat-area";
import { useGuildView } from "@/components/discord/guild-view-context";
import { VoiceStage } from "@/components/discord/voice-stage";

export const Route = createFileRoute("/_authenticated/channels/$guildId/$channelId")({
  component: GuildChannelPage,
});

function GuildChannelPage() {
  const { channelId } = Route.useParams();
  const { guild, channels, commands, memberListOpen, toggleMemberList, openEvents } =
    useGuildView();

  const channel = channels.find((c) => c.id === channelId);
  if (!channel) {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
        Channel not found or you do not have VIEW_CHANNEL permission.
      </div>
    );
  }

  if (channel.type === "voice") {
    return (
      <VoiceStage
        channel={channel}
        guild={guild}
        commands={commands}
        memberListOpen={memberListOpen}
        onToggleMemberList={toggleMemberList}
        onOpenEvents={openEvents}
      />
    );
  }

  return (
    <ChatArea
      channelId={channel.id}
      channelName={channel.name}
      channelType={channel.type === "announcement" ? "announcement" : "text"}
      topic={channel.topic}
      guildId={guild.id}
      permissions={channel.permissions}
      commands={commands}
      memberListOpen={memberListOpen}
      onToggleMemberList={toggleMemberList}
      onOpenEvents={openEvents}
    />
  );
}
