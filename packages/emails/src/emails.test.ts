import { render } from "@react-email/render";
import { describe, expect, it } from "vite-plus/test";
import { ResetPasswordEmail } from "../emails/reset-password";
import { VerifyEmail } from "../emails/verify-email";
import { isSmtpConfigured } from "./mailer";

describe("@cord/emails", () => {
  it("renders VerifyEmail and ResetPasswordEmail to HTML and plain text", async () => {
    const verifyHtml = await render(
      VerifyEmail({ name: "Alice", verificationUrl: "https://cord.local/verify?t=1" }),
    );
    expect(verifyHtml).toContain("Verify your email address");
    expect(verifyHtml).toContain("https://cord.local/verify?t=1");

    const resetText = await render(
      ResetPasswordEmail({ name: "Bob", resetUrl: "https://cord.local/reset?t=2" }),
      { plainText: true },
    );
    expect(resetText).toContain("RESET YOUR PASSWORD");
    expect(resetText).toContain("https://cord.local/reset?t=2");
  });

  it("reports SMTP configuration state from SMTP_HOST", () => {
    const prev = process.env.SMTP_HOST;
    delete process.env.SMTP_HOST;
    expect(isSmtpConfigured()).toBe(false);
    process.env.SMTP_HOST = "smtp.example.com";
    expect(isSmtpConfigured()).toBe(true);
    if (prev === undefined) delete process.env.SMTP_HOST;
    else process.env.SMTP_HOST = prev;
  });
});