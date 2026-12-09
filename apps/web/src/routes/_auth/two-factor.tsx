import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { KeyRound, Mail, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_auth/two-factor")({
  component: TwoFactorPage,
});

type Method = "totp" | "otp" | "backup";

function TwoFactorPage() {
  const navigate = useNavigate();
  const [method, setMethod] = useState<Method>("totp");
  const [code, setCode] = useState("");
  const [trustDevice, setTrustDevice] = useState(true);
  const [otpSent, setOtpSent] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSendOtp() {
    setError(null);
    setSendingOtp(true);
    try {
      const { error: sendErr } = await authClient.twoFactor.sendOtp();
      if (sendErr) {
        setError(sendErr.message ?? "Failed to send verification code.");
        return;
      }
      setOtpSent(true);
      toast.success("Verification code sent to your email");
    } catch {
      setError("Failed to send verification code.");
    } finally {
      setSendingOtp(false);
    }
  }

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) return;

    setError(null);
    setVerifying(true);
    try {
      const res =
        method === "totp"
          ? await authClient.twoFactor.verifyTotp({ code: trimmed, trustDevice })
          : method === "otp"
            ? await authClient.twoFactor.verifyOtp({ code: trimmed, trustDevice })
            : await authClient.twoFactor.verifyBackupCode({ code: trimmed, trustDevice });

      if (res.error) {
        setError(res.error.message ?? "Invalid verification code.");
        return;
      }

      void navigate({ to: "/channels/@me" });
    } catch {
      setError("Verification failed. Please try again.");
    } finally {
      setVerifying(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Two-Factor Authentication</CardTitle>
        <CardDescription>
          Enter a verification code from your authenticator app, email, or a backup code.
        </CardDescription>
      </CardHeader>
      <form onSubmit={handleVerify}>
        <CardContent className="space-y-4">
          {error && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          )}

          <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-border bg-muted/40 p-1">
            <button
              type="button"
              onClick={() => {
                setMethod("totp");
                setCode("");
                setError(null);
              }}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition",
                method === "totp"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <ShieldCheck className="size-3.5" />
              App
            </button>
            <button
              type="button"
              onClick={() => {
                setMethod("otp");
                setCode("");
                setError(null);
              }}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition",
                method === "otp"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Mail className="size-3.5" />
              Email
            </button>
            <button
              type="button"
              onClick={() => {
                setMethod("backup");
                setCode("");
                setError(null);
              }}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition",
                method === "backup"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <KeyRound className="size-3.5" />
              Backup
            </button>
          </div>

          {method === "otp" && (
            <div className="flex items-center justify-between rounded-md border border-border bg-muted/40 px-3 py-2">
              <span className="text-xs text-muted-foreground">
                {otpSent ? "Code sent to your email." : "Send a 6-digit code to your email."}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={sendingOtp}
                onClick={() => void handleSendOtp()}
              >
                {sendingOtp ? "Sending..." : otpSent ? "Resend" : "Send Code"}
              </Button>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="two-factor-code">
              {method === "backup" ? "Backup Code" : "6-Digit Code"}
            </Label>
            <Input
              id="two-factor-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={method === "backup" ? "xxxx-xxxx" : "123456"}
              autoComplete="one-time-code"
              required
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
            <Checkbox
              checked={trustDevice}
              onCheckedChange={(nextChecked) => setTrustDevice(Boolean(nextChecked))}
            />
            Trust this device for 30 days
          </label>
        </CardContent>
        <CardFooter className="flex flex-col gap-3">
          <Button type="submit" className="w-full" disabled={verifying || !code.trim()}>
            {verifying ? "Verifying..." : "Verify"}
          </Button>
          <Link
            to="/sign-in"
            className="text-center text-xs text-muted-foreground underline-offset-4 hover:underline"
          >
            Back to sign in
          </Link>
        </CardFooter>
      </form>
    </Card>
  );
}