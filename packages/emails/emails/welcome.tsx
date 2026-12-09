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

export interface WelcomeEmailProps {
  name: string;
  appUrl: string;
}

export function WelcomeEmail({ name, appUrl }: WelcomeEmailProps) {
  return (
    <Html>
      <Head />
      <Preview>Welcome to Cord, {name}!</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Text style={styles.brand}>CORD</Text>
          <Heading style={styles.heading}>Welcome to Cord!</Heading>
          <Text style={styles.text}>Hi {name},</Text>
          <Text style={styles.text}>
            Your account is ready. Jump into your servers, join voice channels, and try out slash
            commands with Milo, Aegis, Chrono, Jinx, and Lyra.
          </Text>
          <Section style={styles.buttonWrap}>
            <Button style={styles.button} href={appUrl}>
              Open Cord
            </Button>
          </Section>
          <Hr style={styles.hr} />
          <Text style={styles.footer}>Cord • Real-time communities, voice &amp; bots</Text>
        </Container>
      </Body>
    </Html>
  );
}

WelcomeEmail.PreviewProps = {
  name: "Alice Mercer",
  appUrl: "http://localhost:5173/channels/@me",
} satisfies WelcomeEmailProps;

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

export default WelcomeEmail;