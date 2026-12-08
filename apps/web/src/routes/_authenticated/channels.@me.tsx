import { createFileRoute, Outlet } from "@tanstack/react-router";
import { DmSidebar } from "@/components/discord/dm-sidebar";

export const Route = createFileRoute("/_authenticated/channels/@me")({
  component: DirectMessagesLayout,
});

function DirectMessagesLayout() {
  return (
    <div className="flex min-w-0 flex-1 overflow-hidden">
      <DmSidebar />
      <Outlet />
    </div>
  );
}
