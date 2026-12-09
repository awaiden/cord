import { cn } from "cn";
import type { UserStatus } from "@cord/shared/gateway";

const STATUS_COLORS: Record<UserStatus, string> = {
  online: "bg-emerald-500",
  idle: "bg-amber-500",
  dnd: "bg-rose-500",
  offline: "bg-zinc-500",
};

export function BotBadge() {
  return (
    <span className="inline-flex items-center rounded bg-primary px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-primary-foreground uppercase">
      BOT
    </span>
  );
}

export function UserAvatar({
  name,
  image,
  status,
  showStatus = false,
  isBot = false,
  size = "md",
  className,
}: {
  name: string;
  image?: string | null;
  status?: UserStatus;
  showStatus?: boolean;
  isBot?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || "?";

  const sizeClass =
    size === "sm"
      ? "size-7 text-xs"
      : size === "lg"
        ? "size-10 text-sm"
        : "size-8 text-xs";

  const dotSize = size === "sm" ? "size-2.5" : "size-3";

  return (
    <div className={cn("relative inline-flex shrink-0 items-center justify-center", className)}>
      {image ? (
        <img
          src={image}
          alt={name}
          className={cn(
            "rounded-full object-cover select-none",
            isBot && "ring-1 ring-primary/40",
            sizeClass,
          )}
        />
      ) : (
        <div
          className={cn(
            "flex items-center justify-center rounded-full font-semibold select-none",
            isBot
              ? "bg-primary/20 text-primary ring-1 ring-primary/40"
              : "bg-secondary text-secondary-foreground",
            sizeClass,
          )}
        >
          {initials}
        </div>
      )}
      {showStatus && status && (
        <span
          className={cn(
            "absolute -right-0.5 -bottom-0.5 rounded-full ring-2 ring-sidebar",
            dotSize,
            STATUS_COLORS[status] ?? STATUS_COLORS.offline,
          )}
          title={status}
        />
      )}
    </div>
  );
}
