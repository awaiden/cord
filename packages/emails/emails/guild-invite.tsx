import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";

export interface GuildInviteEmailProps {
  inviterName: string;
  guildName: string;
  inviteUrl: string;
}

export function GuildInviteEmail({ inviterName, guildName, inviteUrl }: GuildInviteEmailProps) {
  return (
    <Html>
      <Head />
      <Preview>
        {inviterName} invited you to join {guildName} on Cord
      </Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Text style={styles.brand}>CORD</Text>
          <Heading style={styles.heading}>You&apos;re invited to {guildName}</Heading>
          <Text style={styles.text}>
            <strong>{inviterName}</strong> invited you to join <strong>{guildName}</strong> on
            Cord.
          </Text>
          <Section style={styles.buttonWrap}>
            <Button style={styles.button} href={inviteUrl}>
              Accept Invite
            </Button>
          </Section>
          <Hr style={styles.hr} />
          <Text style={styles.footer}>Cord • Real-time communities, voice &amp; bots</Text>
        </Container>
      </Body>
    </Html>
  );
}

GuildInviteEmail.PreviewProps = {
  inviterName: "Alice Mercer",
  guildName: "Cord HQ",
  inviteUrl: "http://localhost:5173/invite/cordhq",
} satisfies GuildInviteEmailProps;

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
  buttonWrap: {
    margin: "24px 0",
  },
  button: {
    backgroundColor: "#5865f2",
    borderRadius: "8px",
    color: "#ffffff",
    display: "inline-block",
    fontSize: "14px",
    fontWeight: "600",
    padding: "12px 24px",
    textDecoration: "none",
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

export default GuildInviteEmail;