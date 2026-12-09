import { useEffect, useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import type { OAuth2AuthorizeInfoDto } from "@cord/shared/types";
import { Check, ExternalLink, Server, Shield } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const Route = createFileRoute("/oauth2/authorize")({
  component: OAuth2AuthorizePage,
});

const SCOPE_LABELS: Record<string, { title: string; detail: string }> = {
  identify: {
    title: "Access your username and avatar",
    detail: "Allows this app to see your Cord profile.",
  },
  guilds: {
    title: "Know what servers you are in",
    detail: "Allows this app to list servers you can manage.",
  },
  bot: {
    title: "Add bot to a server",
    detail: "Installs the bot into the selected server with its requested permissions.",
  },
};

function OAuth2AuthorizePage() {
  const navigate = useNavigate();
  const { data: session, isPending: sessionLoading } = useSession();

  const params = useMemo(() => {
    if (typeof window === "undefined") {
      return new URLSearchParams();
    }
    return new URLSearchParams(window.location.search);
  }, []);

  const clientId = params.get("client_id") ?? "";
  const redirectUri = params.get("redirect_uri") ?? "";
  const responseType = params.get("response_type") ?? "code";
  const scope = params.get("scope") ?? "identify";
  const state = params.get("state") ?? undefined;
  const guildIdParam = params.get("guild_id") ?? undefined;
  const permissionsParam = params.get("permissions") ?? undefined;

  const [info, setInfo] = useState<OAuth2AuthorizeInfoDto | null>(null);
  const [selectedGuildId, setSelectedGuildId] = useState<string>(guildIdParam ?? "");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (sessionLoading) return;
    if (!session?.user) {
      const returnTo =
        typeof window !== "undefined"
          ? `${window.location.pathname}${window.location.search}`
          : "/oauth2/authorize";
      void navigate({ to: "/sign-in", search: { redirect: returnTo } as never });
      return;
    }

    if (!clientId || !redirectUri) {
      setError("Missing required OAuth2 parameters (client_id and redirect_uri).");
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    const qs = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: responseType,
      scope,
    });
    if (state) qs.set("state", state);
    if (guildIdParam) qs.set("guild_id", guildIdParam);
    if (permissionsParam) qs.set("permissions", permissionsParam);

    apiFetch<OAuth2AuthorizeInfoDto>(`/api/oauth2/authorize-info?${qs.toString()}`)
      .then((res) => {
        if (cancelled) return;
        setInfo(res);
        if (!selectedGuildId && res.guilds.length > 0) {
          setSelectedGuildId(res.requestedGuildId ?? res.guilds[0]!.id);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load authorization details");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    sessionLoading,
    session?.user,
    clientId,
    redirectUri,
    responseType,
    scope,
    state,
    guildIdParam,
    permissionsParam,
    navigate,
    selectedGuildId,
  ]);

  function handleCancel() {
    if (!redirectUri) {
      void navigate({ to: "/channels/@me" });
      return;
    }
    try {
      const target = new URL(redirectUri);
      target.searchParams.set("error", "access_denied");
      if (state) target.searchParams.set("state", state);
      window.location.href = target.toString();
    } catch {
      void navigate({ to: "/channels/@me" });
    }
  }

  async function handleAuthorize() {
    if (!info) return;
    setSubmitting(true);
    setError(null);
    try {
      const needsBot = info.scopes.includes("bot");
      const res = await apiFetch<{ redirectUrl: string }>("/api/oauth2/authorize", {
        method: "POST",
        body: JSON.stringify({
          client_id: clientId,
          redirect_uri: redirectUri,
          scope,
          state,
          guild_id: needsBot ? selectedGuildId || undefined : undefined,
          permissions: permissionsParam ?? info.requestedPermissions,
        }),
      });
      window.location.href = res.redirectUrl;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authorization failed");
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md border-border bg-card shadow-xl">
        {loading || sessionLoading ? (
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Loading authorization request...
          </CardContent>
        ) : error && !info ? (
          <>
            <CardHeader>
              <CardTitle>Authorization Error</CardTitle>
              <CardDescription>Could not validate this OAuth2 request.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </div>
            </CardContent>
            <CardFooter className="justify-end">
              <Button variant="outline" onClick={() => void navigate({ to: "/channels/@me" })}>
                Back to Cord
              </Button>
            </CardFooter>
          </>
        ) : info ? (
          <>
            <CardHeader className="items-center text-center">
              <div className="mb-2 flex items-center justify-center gap-3">
                {info.bot.botUser.image ? (
                  <img
                    src={info.bot.botUser.image}
                    alt={info.bot.name}
                    className="size-12 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex size-12 items-center justify-center rounded-full bg-primary/15 text-base font-bold text-primary">
                    {info.bot.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <ExternalLink className="size-4 text-muted-foreground" />
                {session?.user?.image ? (
                  <img
                    src={session.user.image}
                    alt={session.user.name ?? "You"}
                    className="size-12 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex size-12 items-center justify-center rounded-full bg-secondary text-base font-bold text-secondary-foreground">
                    {(session?.user?.name ?? "U").slice(0, 2).toUpperCase()}
                  </div>
                )}
              </div>
              <CardTitle className="text-lg">
                {info.bot.name} wants to access your Cord account
              </CardTitle>
              <CardDescription>
                Signed in as{" "}
                <span className="font-medium text-foreground">
                  @{session?.user?.username ?? session?.user?.name}
                </span>
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              {error && (
                <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {error}
                </div>
              )}

              <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <Shield className="size-3.5" />
                  This will allow {info.bot.name} to:
                </div>
                <ul className="space-y-2">
                  {info.scopes.map((s) => {
                    const meta = SCOPE_LABELS[s] ?? {
                      title: `Scope: ${s}`,
                      detail: "Grants access to this capability.",
                    };
                    return (
                      <li key={s} className="flex items-start gap-2.5 text-sm">
                        <Check className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                        <div>
                          <div className="font-medium text-foreground">{meta.title}</div>
                          <div className="text-xs text-muted-foreground">{meta.detail}</div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {info.scopes.includes("bot") && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="oauth-guild-select"
                    className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                  >
                    <Server className="size-3.5" />
                    Add to Server
                  </label>
                  {info.guilds.length === 0 ? (
                    <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                      You don&apos;t manage any servers yet. Create a server in Cord first.
                    </p>
                  ) : (
                    <select
                      id="oauth-guild-select"
                      value={selectedGuildId}
                      onChange={(e) => setSelectedGuildId(e.target.value)}
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      {info.guilds.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name} {g.botInstalled ? "(Already added)" : ""}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </CardContent>

            <CardFooter className="flex items-center justify-between gap-3 border-t border-border pt-4">
              <Button type="button" variant="ghost" onClick={handleCancel} disabled={submitting}>
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => void handleAuthorize()}
                disabled={
                  submitting || (info.scopes.includes("bot") && (!selectedGuildId || info.guilds.length === 0))
                }
              >
                {submitting ? "Authorizing..." : "Authorize"}
              </Button>
            </CardFooter>
          </>
        ) : null}
      </Card>
    </div>
  );
}
