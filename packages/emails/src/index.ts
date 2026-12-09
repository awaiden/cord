export { GuildInviteEmail, type GuildInviteEmailProps } from "../emails/guild-invite";
export { ResetPasswordEmail, type ResetPasswordEmailProps } from "../emails/reset-password";
export { TwoFactorOtpEmail, type TwoFactorOtpEmailProps } from "../emails/two-factor-otp";
export { VerifyEmail, type VerifyEmailProps } from "../emails/verify-email";
export { WelcomeEmail, type WelcomeEmailProps } from "../emails/welcome";
export {
  isSmtpConfigured,
  sendEmail,
  sendGuildInviteEmail,
  sendResetPasswordEmail,
  sendTwoFactorOtpEmail,
  sendVerificationEmail,
  sendWelcomeEmail,
} from "./mailer";