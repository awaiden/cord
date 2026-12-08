import { createContext, useContext } from "react";
import type {
  BotCommandDto,
  ChannelDto,
  GuildDto,
  MemberDto,
  RoleDto,
} from "@/lib/api";

export interface GuildViewContextValue {
  guild: GuildDto;
  isOwner: boolean;
  myPermissions: string;
  channels: ChannelDto[];
  roles: RoleDto[];
  members: MemberDto[];
  commands: BotCommandDto[];
  memberListOpen: boolean;
  toggleMemberList: () => void;
  openEvents: () => void;
}

export const GuildViewContext = createContext<GuildViewContextValue | null>(null);

export function useGuildView() {
  const ctx = useContext(GuildViewContext);
  if (!ctx) throw new Error("useGuildView must be used inside GuildLayout");
  return ctx;
}
