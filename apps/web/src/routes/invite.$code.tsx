import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { apiFetch, type GuildDto } from "@/lib/api";
import { useSession } from "@/lib/auth-client";

export const Route = createFileRoute("/invite/$code")({
  component: InvitePage,
});

function InvitePage() {
  const { code } = Route.useParams();
  const { data: session } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const inviteQuery = useQuery({
    queryKey: ["invite", code],
    queryFn: () =>
      apiFetch<{
        invite: {
          code: string;
          guildId: string;
          memberCount: number;
          guild: { id: string; name: string; description: string | null };
        };
      }>(`/api/invites/${encodeURIComponent(code)}`),
  });

  const joinMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ guild: GuildDto }>(`/api/invites/${encodeURIComponent(code)}/join`, {
        method: "POST",
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ["guilds"] });
      toast.success(`Joined ${res.guild.name}`);
      void navigate({ to: "/channels/$guildId", params: { guildId: res.guild.id } });
    },
    onError: (err) => toast.error(err.message),
  });

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <Card className="w-full max-w-md">
        {inviteQuery.isLoading ? (
          <CardHeader>
            <CardTitle>Loading invite...</CardTitle>
          </CardHeader>
        ) : inviteQuery.isError || !inviteQuery.data ? (
          <>
            <CardHeader>
              <CardTitle>Invalid Invite</CardTitle>
              <CardDescription>
                {inviteQuery.error instanceof Error
                  ? inviteQuery.error.message
                  : "This invite may have expired or been revoked."}
              </CardDescription>
            </CardHeader>
            <CardFooter>
              <Link to="/channels/@me" className="w-full">
                <Button variant="outline" className="w-full">
                  Return Home
                </Button>
              </Link>
            </CardFooter>
          </>
        ) : (
          <>
            <CardHeader>
              <CardDescription>You have been invited to join</CardDescription>
              <CardTitle className="text-2xl">{inviteQuery.data.invite.guild.name}</CardTitle>
              {inviteQuery.data.invite.guild.description && (
                <p className="text-sm text-muted-foreground">
                  {inviteQuery.data.invite.guild.description}
                </p>
              )}
            </CardHeader>
            <CardContent>
              <div className="inline-flex items-center gap-2 rounded-full border border-border bg-muted px-3 py-1 text-xs text-muted-foreground">
                <Users className="size-3.5" />
                <span>{inviteQuery.data.invite.memberCount} members</span>
              </div>
            </CardContent>
            <CardFooter className="flex flex-col gap-2">
              {session ? (
                <Button
                  className="w-full"
                  disabled={joinMutation.isPending}
                  onClick={() => joinMutation.mutate()}
                >
                  {joinMutation.isPending ? "Joining..." : "Accept Invite"}
                </Button>
              ) : (
                <Link to="/sign-in" className="w-full">
                  <Button className="w-full">Sign in to Accept Invite</Button>
                </Link>
              )}
            </CardFooter>
          </>
        )}
      </Card>
    </div>
  );
}
