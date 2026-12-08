import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Menu } from "lucide-react";
import { toast } from "sonner";
import { useMobileNav } from "@/components/discord/mobile-nav-context";
import { usePwa } from "@/components/pwa/pwa-context";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { apiFetch } from "@/lib/api";
import { authClient, useSession } from "@/lib/auth-client";

export const Route = createFileRoute("/_authenticated/account")({
  component: AccountPage,
});

const SW_LABELS: Record<string, string> = {
  registered: "Active",
  registering: "Registering...",
  insecure: "Requires HTTPS or localhost",
  unsupported: "Not supported",
  error: "Registration failed",
};

function StatusRow({ label, value, tone }: { label: string; value: string; tone: "ok" | "warn" }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span
        className={
          tone === "ok"
            ? "rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-400"
            : "rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-400"
        }
      >
        {value}
      </span>
    </div>
  );
}

function PwaCard() {
  const {
    isOnline,
    isInstalled,
    canInstall,
    isIosInstallable,
    swStatus,
    updateAvailable,
    installApp,
    applyUpdate,
    checkForUpdates,
  } = usePwa();
  const showInstall = (canInstall || isIosInstallable) && !isInstalled;

  return (
    <Card>
      <CardHeader>
        <CardTitle>App &amp; Installation (PWA)</CardTitle>
        <CardDescription>
          Install Cord to your home screen or desktop for a full-screen, app-like experience.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-2 sm:grid-cols-3">
        <StatusRow label="Mode" value={isInstalled ? "Installed App" : "Browser"} tone="ok" />
        <StatusRow label="Network" value={isOnline ? "Online" : "Offline"} tone={isOnline ? "ok" : "warn"} />
        <StatusRow
          label="Service Worker"
          value={SW_LABELS[swStatus] ?? swStatus}
          tone={swStatus === "registered" ? "ok" : "warn"}
        />
      </CardContent>
      <CardFooter className="flex flex-wrap gap-2 pt-4">
        {showInstall && <Button onClick={() => void installApp()}>Install Cord App</Button>}
        {updateAvailable && (
          <Button variant="secondary" onClick={applyUpdate}>
            Reload to Update
          </Button>
        )}
        {swStatus === "registered" && (
          <Button variant="outline" onClick={() => void checkForUpdates()}>
            Check for Updates
          </Button>
        )}
        {swStatus === "insecure" && (
          <p className="text-xs text-muted-foreground">
            Open Cord over HTTPS (e.g. Tailscale Serve) or localhost to enable offline support and
            installation.
          </p>
        )}
      </CardFooter>
    </Card>
  );
}

function AccountPage() {
  const { data: session, refetch } = useSession();
  const { openNav } = useMobileNav();
  const user = session?.user;

  const [name, setName] = useState(user?.name ?? "");
  const [username, setUsername] = useState(user?.username ?? "");
  const [bio, setBio] = useState(user?.bio ?? "");
  const [customStatus, setCustomStatus] = useState(user?.customStatus ?? "");
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  if (!user) return null;

  async function handleProfileSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error("Name cannot be empty");
      return;
    }

    setSavingProfile(true);
    try {
      await apiFetch("/api/me", {
        method: "PATCH",
        body: JSON.stringify({
          name: trimmed,
          username: username.trim().toLowerCase() || undefined,
          bio: bio.trim() || null,
          customStatus: customStatus.trim() || null,
        }),
      });
      await refetch();
      toast.success("Profile updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update profile");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error("New passwords do not match");
      return;
    }

    setSavingPassword(true);
    const res = await authClient.changePassword({
      currentPassword,
      newPassword,
      revokeOtherSessions: false,
    });
    setSavingPassword(false);

    if (res.error) {
      toast.error(res.error.message ?? "Failed to change password");
      return;
    }

    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    toast.success("Password updated");
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-background">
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
        <span className="truncate text-sm font-semibold">Account Settings</span>
      </header>
      <div className="flex-1 overflow-y-auto p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-6">
        <div className="mx-auto max-w-4xl space-y-6">
          <div>
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Account Settings</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Manage your @username, bio, custom status, and password.
            </p>
          </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Profile</CardTitle>
              <CardDescription>Visible to friends and server members.</CardDescription>
            </CardHeader>
            <form onSubmit={(e) => void handleProfileSubmit(e)}>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="account-name">Display Name</Label>
                  <Input
                    id="account-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="account-username">Username</Label>
                  <Input
                    id="account-username"
                    type="text"
                    value={username}
                    onChange={(e) =>
                      setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))
                    }
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="account-status">Custom Status</Label>
                  <Input
                    id="account-status"
                    type="text"
                    placeholder="What are you up to?"
                    value={customStatus}
                    onChange={(e) => setCustomStatus(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="account-bio">Bio</Label>
                  <Input
                    id="account-bio"
                    type="text"
                    placeholder="Tell others a bit about yourself"
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="account-email">Email</Label>
                  <Input id="account-email" type="email" value={user.email} disabled />
                </div>
              </CardContent>
              <CardFooter className="pt-4">
                <Button type="submit" disabled={savingProfile}>
                  {savingProfile ? "Saving..." : "Save changes"}
                </Button>
              </CardFooter>
            </form>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Change password</CardTitle>
              <CardDescription>Update the password used to sign in.</CardDescription>
            </CardHeader>
            <form onSubmit={(e) => void handlePasswordSubmit(e)}>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="current-password">Current password</Label>
                  <PasswordInput
                    id="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="new-password">New password</Label>
                  <PasswordInput
                    id="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    minLength={8}
                    autoComplete="new-password"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="confirm-password">Confirm new password</Label>
                  <PasswordInput
                    id="confirm-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={8}
                    autoComplete="new-password"
                  />
                </div>
              </CardContent>
              <CardFooter className="pt-4">
                <Button type="submit" disabled={savingPassword}>
                  {savingPassword ? "Updating..." : "Update password"}
                </Button>
              </CardFooter>
            </form>
          </Card>
        </div>

        <PwaCard />
        </div>
      </div>
    </div>
  );
}
