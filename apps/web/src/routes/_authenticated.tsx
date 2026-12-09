import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { GuildRail } from "@/components/discord/guild-rail";
import { MobileNavProvider, useMobileNav } from "@/components/discord/mobile-nav-context";
import { useSession } from "@/lib/auth-client";
import { GatewayProvider } from "@/lib/gateway-client";
import { VoiceProvider } from "@/lib/voice-context";

export const Route = createFileRoute("/_authenticated")({
  component: AuthenticatedLayout,
});

function AuthenticatedShell() {
  const { navOpen, closeNav } = useMobileNav();

  return (
    <div className="relative flex h-dvh w-full overflow-hidden bg-background pt-[env(safe-area-inset-top)] text-foreground">
      {navOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/55 backdrop-blur-[1px] md:hidden"
          onClick={closeNav}
          aria-hidden="true"
        />
      )}
      <GuildRail />
      <div className="flex min-w-0 flex-1 overflow-hidden">
        <Outlet />
      </div>
    </div>
  );
}

function AuthenticatedLayout() {
  const { data: session, isPending } = useSession();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isPending && !session) {
      void navigate({ to: "/sign-in" });
    }
  }, [isPending, session, navigate]);

  if (isPending) {
    return (
      <div className="flex h-dvh items-center justify-center bg-background text-sm text-muted-foreground">
        Checking session...
      </div>
    );
  }

  if (!session) {
    return null;
  }

  return (
    <GatewayProvider>
      <VoiceProvider>
        <MobileNavProvider>
          <AuthenticatedShell />
        </MobileNavProvider>
      </VoiceProvider>
    </GatewayProvider>
  );
}
