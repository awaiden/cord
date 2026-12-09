# Cord

**An open-source, self-hosted alternative to Discord** — built with Bun, Hono, React 19, Drizzle ORM, WebRTC, and Better Auth.

Live instance: **[cord.awaiden.com](https://cord.awaiden.com)** · License: **[MIT](LICENSE)**

---

## Features

- **Servers, Channels & Direct Messages** — Guilds with categorized text, announcement, and voice channels, invite links, friends list, and 1:1 DMs.
- **WebRTC Voice Channels** — Peer-to-peer WebRTC audio mesh over the real-time WebSocket gateway, with a persistent voice connection bar, sidebar participant list, and a live Voice Stage with a collapsible text chat drawer.
- **Built-in Bot Ecosystem (`@cord/bot-sdk`)** — Five first-party bots ready out of the box:
  - **Milo** (`@cord/milo`) — Utility & server info (`/ping`, `/poll`, `/serverinfo`, welcomes)
  - **Aegis** (`@cord/aegis`) — Moderation & server safety (`/modhelp`, moderation tools)
  - **Chrono** (`@cord/chrono`) — Scheduled events & reminders (`/events`)
  - **Jinx** (`@cord/jinx`) — Games & fun (`/trivia`, `/8ball`)
  - **Lyra** (`@cord/lyra`) — Synchronized music bot (SomaFM stations, direct audio URLs, `yt-dlp`)
- **Roles & Permissions (RBAC)** — Granular guild & channel permissions with drag-and-drop role hierarchy ordering.
- **Authentication & Security** — Powered by Better Auth with Email/Password, Google OAuth, Two-Factor Authentication (TOTP authenticator app, Email OTP, and backup codes), and transactional emails via `@cord/emails` (React Email + SMTP).
- **PWA & Themes** — Installable Progressive Web App with dark and light theme support.

## Tech Stack

- **Runtime & Package Manager**: Bun
- **Backend**: Hono (REST + WebSocket Gateway), Drizzle ORM, PostgreSQL
- **Frontend**: React 19, Vite+, TanStack (Router, Query, Form, Table), shadcn/ui (`@base-ui/react`), Tailwind CSS
- **Auth & Email**: Better Auth (OAuth + 2FA), React Email, Nodemailer
- **Realtime**: WebSockets (`/gateway`), WebRTC

## Monorepo Layout

```text
apps/
  web/          # Hono API + WebSocket Gateway + React 19 PWA client
packages/
  shared/       # Shared Zod schemas and types
  emails/       # React Email templates & SMTP sender
  bot-sdk/      # SDK for building Cord bots
  milo/         # Utility bot
  aegis/        # Moderation bot
  chrono/       # Events bot
  jinx/         # Fun & trivia bot
  lyra/         # Music bot
```

## Quick Start

1. **Configure environment variables**:
   ```bash
   cp .env.example .env
   ```
   Update `.env` with your PostgreSQL URL, `BETTER_AUTH_SECRET`, and optional Google OAuth / SMTP credentials.

2. **Start PostgreSQL**:
   ```bash
   docker compose up -d
   # or: podman compose up -d
   ```

3. **Install dependencies, push schema, and seed**:
   ```bash
   bun install
   bun run db:push
   bun run db:seed
   ```

4. **Start development servers** (API, client, and all 5 bots):
   ```bash
   bun run dev
   ```

## Self-Hosting (Docker / Dokploy)

A production `Dockerfile` is included at the repository root for containerized deployments (such as Dokploy). Build and run with:

```bash
docker build -t cord .
docker run -p 3000:3000 --env-file .env cord
```

## Scripts

- `bun run dev` — Start API, Vite+ client, and all bots in parallel
- `bun run build` — Build all packages and the web app
- `bun run start` — Start production web server and bots
- `bun run lint` — Run Oxlint and TypeScript typechecking (`vp lint`)
- `bun run test` — Run Vitest test suite (`vp test run`)
- `bun run db:push` — Push Drizzle schema to PostgreSQL
- `bun run db:seed` — Seed initial data and bots

## License

[MIT](LICENSE)
