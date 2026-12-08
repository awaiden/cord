import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Bot, CalendarDays, Download, MessageSquare, Shield, Users } from "lucide-react";
import { useEffect } from "react";
import { usePwa } from "@/components/pwa/pwa-context";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { useSession } from "@/lib/auth-client";

export const Route = createFileRoute("/")({
  component: LandingPage,
});

function LandingPage() {
  const { data: session, isPending } = useSession();
  const navigate = useNavigate();
  const { canInstall, isIosInstallable, isInstalled, installApp } = usePwa();
  const showInstall = (canInstall || isIosInstallable) && !isInstalled;
  useEffect(() => {
    if (!isPending && session) {
      void navigate({ to: "/channels/@me" });
    }
  }, [isPending, session, navigate]);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex items-center gap-2.5 text-lg font-bold tracking-tight">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <MessageSquare className="size-4" />
            </span>
            <span>Cord</span>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <ThemeToggle />
            <Link to="/sign-in">
              <Button variant="outline" size="sm">
                Sign in
              </Button>
            </Link>
            <Link to="/sign-up">
              <Button size="sm">Get Started</Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-10 sm:px-6 sm:py-14">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
            Bun + Hono + WebSocket Gateway + Drizzle ORM + TanStack
          </div>
          <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-5xl">
            Real-time community chat, built end-to-end in TypeScript.
          </h1>
          <p className="mt-4 text-base text-muted-foreground">
            Create servers, organize channels, enforce 64-bit RBAC role hierarchies and channel
            overwrites, host scheduled events, message friends &amp; groups, and run WebSocket bots
            with slash commands.
          </p>

          <div className="mt-7 flex flex-wrap gap-3">
            <Link to="/sign-in">
              <Button size="lg">Open Cord</Button>
            </Link>
            <Link to="/sign-up">
              <Button size="lg" variant="outline">
                Create Account
              </Button>
            </Link>
            {showInstall && (
              <Button size="lg" variant="secondary" onClick={() => void installApp()}>
                <Download className="size-4" />
                Install App
              </Button>
            )}
          </div>

          <div className="mt-6 rounded-xl border border-border bg-card p-4 text-xs break-words text-muted-foreground">
            <strong className="text-foreground">Seeded Demo Accounts</strong> (password:{" "}
            <code className="font-mono text-foreground">password123</code>):{" "}
            <code className="font-mono">alice@cord.local</code> (Admin),{" "}
            <code className="font-mono">bob@cord.local</code> (VIP),{" "}
            <code className="font-mono">charlie@cord.local</code> (Invite tester)
          </div>
        </div>

        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Shield,
              title: "Bitmask RBAC",
              desc: "Role hierarchy, hoisted colors, and per-channel allow/deny overwrites.",
            },
            {
              icon: Bot,
              title: "Bots & Slash Commands",
              desc: "Developer portal with hashed Bot tokens, Gateway intents, and CordBot.",
            },
            {
              icon: Users,
              title: "Friends & Group DMs",
              desc: "Unique @usernames, friend requests, blocks, 1:1 & group messaging.",
            },
            {
              icon: CalendarDays,
              title: "Gateway & Events",
              desc: "WebSocket opcodes, live typing/presence, and Guild Scheduled Events.",
            },
          ].map((item) => (
            <div key={item.title} className="rounded-xl border border-border bg-card p-4">
              <item.icon className="size-5 text-primary" />
              <h2 className="mt-3 text-sm font-semibold">{item.title}</h2>
              <p className="mt-1 text-xs text-muted-foreground">{item.desc}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
