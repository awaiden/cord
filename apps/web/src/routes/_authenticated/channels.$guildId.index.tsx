import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Menu } from "lucide-react";
import { useEffect } from "react";
import { useGuildView } from "@/components/discord/guild-view-context";
import { useMobileNav } from "@/components/discord/mobile-nav-context";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/channels/$guildId/")({
  component: GuildIndexPage,
});

function GuildIndexPage() {
  const { guild, channels } = useGuildView();
  const { openNav } = useMobileNav();
  const navigate = useNavigate();

  const firstChannel =
    channels.find((c) => c.type === "text" || c.type === "announcement") ??
    channels.find((c) => c.type !== "category");

  useEffect(() => {
    if (firstChannel) {
      void navigate({
        to: "/channels/$guildId/$channelId",
        params: { guildId: guild.id, channelId: firstChannel.id },
        replace: true,
      });
    }
  }, [firstChannel, guild.id, navigate]);

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-background">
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
        <span className="truncate text-sm font-semibold">{guild.name}</span>
      </header>
      <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-muted-foreground">
        {firstChannel
          ? "Opening channel..."
          : "No viewable text channels in this server yet."}
      </div>
    </div>
  );
}
