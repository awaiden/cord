import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useState } from "react";
import { ChannelSidebar } from "@/components/discord/channel-sidebar";
import { EventsModal } from "@/components/discord/events-modal";
import { GuildSettingsModal } from "@/components/discord/guild-settings-modal";
import { GuildViewContext } from "@/components/discord/guild-view-context";
import { MemberList } from "@/components/discord/member-list";
import {
  apiFetch,
  type BotCommandDto,
  type ChannelDto,
  type GuildDto,
  type GuildEventDto,
  type MemberDto,
  type RoleDto,
} from "@/lib/api";

export const Route = createFileRoute("/_authenticated/channels/$guildId")({
  component: GuildLayout,
});

function GuildLayout() {
  const { guildId } = Route.useParams();
  const [memberListOpen, setMemberListOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true,
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [eventsOpen, setEventsOpen] = useState(false);

  const guildQuery = useQuery({
    queryKey: ["guild", guildId],
    queryFn: () =>
      apiFetch<{
        guild: GuildDto;
        isOwner: boolean;
        myPermissions: string;
        myHighestPosition: number;
        roles: RoleDto[];
      }>(`/api/guilds/${guildId}`),
  });

  const channelsQuery = useQuery({
    queryKey: ["guild", guildId, "channels"],
    queryFn: () => apiFetch<{ channels: ChannelDto[] }>(`/api/guilds/${guildId}/channels`),
  });

  const membersQuery = useQuery({
    queryKey: ["guild", guildId, "members"],
    queryFn: () => apiFetch<{ members: MemberDto[] }>(`/api/guilds/${guildId}/members`),
  });

  const eventsQuery = useQuery({
    queryKey: ["guild", guildId, "events"],
    queryFn: () => apiFetch<{ events: GuildEventDto[] }>(`/api/guilds/${guildId}/events`),
  });

  const commandsQuery = useQuery({
    queryKey: ["guild", guildId, "commands"],
    queryFn: () => apiFetch<{ commands: BotCommandDto[] }>(`/api/guilds/${guildId}/commands`),
  });

  if (guildQuery.isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
        Loading server...
      </div>
    );
  }

  if (guildQuery.isError || !guildQuery.data) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-destructive">
        {guildQuery.error instanceof Error ? guildQuery.error.message : "Failed to load server"}
      </div>
    );
  }

  const { guild, isOwner, myPermissions, myHighestPosition, roles } = guildQuery.data;
  const channels = channelsQuery.data?.channels ?? [];
  const members = membersQuery.data?.members ?? [];
  const events = eventsQuery.data?.events ?? [];
  const commands = commandsQuery.data?.commands ?? [];

  return (
    <GuildViewContext.Provider
      value={{
        guild,
        isOwner,
        myPermissions,
        channels,
        roles,
        members,
        commands,
        memberListOpen,
        toggleMemberList: () => setMemberListOpen((v) => !v),
        openEvents: () => setEventsOpen(true),
      }}
    >
      <div className="flex min-w-0 flex-1 overflow-hidden">
        <ChannelSidebar
          guild={guild}
          isOwner={isOwner}
          myPermissions={myPermissions}
          channels={channels}
          events={events}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenEvents={() => setEventsOpen(true)}
        />

        <Outlet />

        {memberListOpen && (
          <MemberList
            guildId={guildId}
            ownerId={guild.ownerId}
            myPermissions={myPermissions}
            myHighestPosition={myHighestPosition}
            isOwner={isOwner}
            members={members}
            roles={roles}
            onClose={() => setMemberListOpen(false)}
          />
        )}

        {settingsOpen && (
          <GuildSettingsModal
            guild={guild}
            isOwner={isOwner}
            myPermissions={myPermissions}
            roles={roles}
            channels={channels}
            members={members}
            onClose={() => setSettingsOpen(false)}
          />
        )}

        {eventsOpen && (
          <EventsModal
            guildId={guildId}
            myPermissions={myPermissions}
            events={events}
            channels={channels}
            onClose={() => setEventsOpen(false)}
          />
        )}
      </div>
    </GuildViewContext.Provider>
  );
}
