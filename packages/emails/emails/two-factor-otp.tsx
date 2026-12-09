import {
  Body,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";

export interface TwoFactorOtpEmailProps {
  name: string;
  otp: string;
}

export function TwoFactorOtpEmail({ name, otp }: TwoFactorOtpEmailProps) {
  return (
    <Html>
      <Head />
      <Preview>Your Cord 2FA verification code: {otp}</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Text style={styles.brand}>CORD</Text>
          <Heading style={styles.heading}>Two-Factor Verification Code</Heading>
          <Text style={styles.text}>Hi {name},</Text>
          <Text style={styles.text}>
            Use the 6-digit verification code below to complete your sign-in to Cord:
          </Text>
          <Section style={styles.codeBox}>
            <Text style={styles.code}>{otp}</Text>
          </Section>
          <Text style={styles.muted}>
            This code expires shortly. If you didn&apos;t try to sign in, please change your
            password immediately.
          </Text>
          <Hr style={styles.hr} />
          <Text style={styles.footer}>Cord • Real-time communities, voice &amp; bots</Text>
        </Container>
      </Body>
    </Html>
  );
}

TwoFactorOtpEmail.PreviewProps = {
  name: "Alice Mercer",
  otp: "482910",
} satisfies TwoFactorOtpEmailProps;

const styles = {
  body: {
    backgroundColor: "#0f1117",
    color: "#e4e6eb",
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    margin: "0",
    padding: "32px 16px",
  },
  container: {
    backgroundColor: "#181b24",
    border: "1px solid #2a2f3d",
    borderRadius: "12px",
    margin: "0 auto",
    maxWidth: "520px",
    padding: "32px",
  },
  brand: {
    color: "#5865f2",
    fontSize: "13px",
    fontWeight: "700",
    letterSpacing: "0.14em",
    margin: "0 0 12px",
  },
  heading: {
    color: "#ffffff",
    fontSize: "22px",
    fontWeight: "700",
    margin: "0 0 16px",
  },
  text: {
    color: "#c9cdd6",
    fontSize: "15px",
    lineHeight: "24px",
    margin: "0 0 14px",
  },
  codeBox: {
    backgroundColor: "#0f1117",
    border: "1px solid #2a2f3d",
    borderRadius: "8px",
    margin: "20px 0",
    padding: "16px",
    textAlign: "center" as const,
  },
  code: {
    color: "#ffffff",
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
    fontSize: "28px",
    fontWeight: "700",
    letterSpacing: "0.28em",
    margin: "0",
  },
  muted: {
    color: "#8b92a5",
    fontSize: "13px",
    lineHeight: "20px",
    margin: "0",
  },
  hr: {
    borderColor: "#2a2f3d",
    margin: "24px 0 16px",
  },
  footer: {
    color: "#6b7280",
    fontSize: "12px",
    margin: "0",
  },
};

export default TwoFactorOtpEmail;