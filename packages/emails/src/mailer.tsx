import { render } from "@react-email/render";
import nodemailer, { type Transporter } from "nodemailer";
import type { ReactElement } from "react";
import { GuildInviteEmail } from "../emails/guild-invite";
import { ResetPasswordEmail } from "../emails/reset-password";
import { TwoFactorOtpEmail } from "../emails/two-factor-otp";
import { VerifyEmail } from "../emails/verify-email";
import { WelcomeEmail } from "../emails/welcome";

let cachedTransporter: Transporter | null = null;

export function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST?.trim());
}

function getTransporter(): Transporter | null {
  const host = process.env.SMTP_HOST?.trim();
  if (!host) return null;

  if (cachedTransporter) return cachedTransporter;

  const port = Number(process.env.SMTP_PORT ?? "587");
  const secure = process.env.SMTP_SECURE === "true" || port === 465;
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS;

  cachedTransporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: user && pass ? { user, pass } : undefined,
  });

  return cachedTransporter;
}

export async function sendEmail(options: {
  to: string;
  subject: string;
  react: ReactElement;
}): Promise<{ sent: boolean; messageId?: string }> {
  const html = await render(options.react);
  const text = await render(options.react, { plainText: true });

  const transporter = getTransporter();
  if (!transporter) {
    console.log(`[Emails] SMTP_HOST not set; skipping send to ${options.to} (${options.subject})`);
    return { sent: false };
  }

  const from = process.env.SMTP_FROM?.trim() || "Cord <no-reply@cord.local>";
  const info = await transporter.sendMail({
    from,
    to: options.to,
    subject: options.subject,
    html,
    text,
  });

  return { sent: true, messageId: info.messageId };
}

export async function sendVerificationEmail(params: { to: string; name: string; url: string }) {
  return sendEmail({
    to: params.to,
    subject: "Verify your Cord email address",
    react: <VerifyEmail name={params.name} verificationUrl={params.url} />,
  });
}

export async function sendResetPasswordEmail(params: { to: string; name: string; url: string }) {
  return sendEmail({
    to: params.to,
    subject: "Reset your Cord password",
    react: <ResetPasswordEmail name={params.name} resetUrl={params.url} />,
  });
}

export async function sendWelcomeEmail(params: { to: string; name: string; appUrl: string }) {
  return sendEmail({
    to: params.to,
    subject: "Welcome to Cord!",
    react: <WelcomeEmail name={params.name} appUrl={params.appUrl} />,
  });
}

export async function sendGuildInviteEmail(params: {
  to: string;
  inviterName: string;
  guildName: string;
  inviteUrl: string;
}) {
  return sendEmail({
    to: params.to,
    subject: `${params.inviterName} invited you to join ${params.guildName} on Cord`,
    react: (
      <GuildInviteEmail
        inviterName={params.inviterName}
        guildName={params.guildName}
        inviteUrl={params.inviteUrl}
      />
    ),
  });
}

export async function sendTwoFactorOtpEmail(params: { to: string; name: string; otp: string }) {
  return sendEmail({
    to: params.to,
    subject: "Your Cord 2FA verification code",
    react: <TwoFactorOtpEmail name={params.name} otp={params.otp} />,
  });
}