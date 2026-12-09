import { Link } from "@tanstack/react-router";
import { LogOut, Settings } from "lucide-react";
import { useState } from "react";
import type { UserStatus } from "@cord/shared/gateway";
import { signOut, useSession } from "@/lib/auth-client";
import { useGateway } from "@/lib/gateway-client";
import { useMobileNav } from "./mobile-nav-context";
import { UserAvatar } from "./user-avatar";
import { VoiceConnectionBar } from "./voice-connection-bar";

const STATUS_OPTIONS: Array<{ value: UserStatus; label: string; dot: string }> = [
  { value: "online", label: "Online", dot: "bg-emerald-500" },
  { value: "idle", label: "Idle", dot: "bg-amber-500" },
  { value: "dnd", label: "Do Not Disturb", dot: "bg-rose-500" },
];

export function UserBar() {
  const { data: session } = useSession();
  const { getStatus, updatePresence, connectionState } = useGateway();
  const { closeNav } = useMobileNav();
  const [menuOpen, setMenuOpen] = useState(false);

  const user = session?.user;
  if (!user) return null;

  const currentStatus = getStatus(user.id, user.status ?? "online");

  return (
    <>
      <VoiceConnectionBar />
      <div className="relative flex items-center justify-between border-t border-sidebar-border bg-rail/70 px-2.5 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      <button
        type="button"
        onClick={() => setMenuOpen((v) => !v)}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1 py-1 text-left transition hover:bg-sidebar-accent"
      >
        <UserAvatar name={user.name} image={user.image} status={currentStatus} showStatus size="sm" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-semibold text-foreground">{user.name}</div>
          <div className="truncate text-[11px] text-muted-foreground">
            @{user.username ?? "user"}{" "}
            <span className="opacity-70">
              • {connectionState === "connected" ? currentStatus : connectionState}
            </span>
          </div>
        </div>
      </button>

      <div className="flex items-center gap-0.5">
        <Link
          to="/account"
          onClick={closeNav}
          className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition hover:bg-sidebar-accent hover:text-foreground"
          title="Account Settings"
        >
          <Settings className="size-4" />
        </Link>
        <button
          type="button"
          onClick={() => void signOut()}
          className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition hover:bg-destructive/15 hover:text-destructive"
          title="Sign out"
        >
          <LogOut className="size-4" />
        </button>
      </div>

      {menuOpen && (
        <div className="absolute right-2 bottom-14 left-2 z-50 rounded-lg border border-border bg-popover p-1.5 shadow-xl">
          <div className="px-2 py-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
            Set Status
          </div>
          {STATUS_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                updatePresence(opt.value);
                setMenuOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-popover-foreground transition hover:bg-accent"
            >
              <span className={`size-2.5 rounded-full ${opt.dot}`} />
              <span className="flex-1 text-left">{opt.label}</span>
              {currentStatus === opt.value && (
                <span className="text-[10px] text-primary">Active</span>
              )}
            </button>
          ))}
        </div>
      )}
      </div>
    </>
  );
}
