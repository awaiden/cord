FROM oven/bun:1-alpine AS base
WORKDIR /app

FROM base AS deps
COPY package.json bun.lock ./
COPY apps/web/package.json ./apps/web/package.json
COPY packages/shared/package.json ./packages/shared/package.json
COPY packages/bot-sdk/package.json ./packages/bot-sdk/package.json
COPY packages/emails/package.json ./packages/emails/package.json
COPY packages/milo/package.json ./packages/milo/package.json
COPY packages/aegis/package.json ./packages/aegis/package.json
COPY packages/chrono/package.json ./packages/chrono/package.json
COPY packages/jinx/package.json ./packages/jinx/package.json
COPY packages/lyra/package.json ./packages/lyra/package.json
RUN bun install --frozen-lockfile --ignore-scripts

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN bun run build

FROM base AS runner
ENV NODE_ENV=production
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/apps/web/dist ./apps/web/dist
COPY --from=build /app/apps/web/package.json ./apps/web/package.json
COPY --from=build /app/apps/web/drizzle.config.ts ./apps/web/drizzle.config.ts
COPY --from=build /app/apps/web/tsconfig.json ./apps/web/tsconfig.json
COPY --from=build /app/apps/web/server ./apps/web/server
COPY --from=build /app/packages/shared/dist ./packages/shared/dist
COPY --from=build /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=build /app/packages/bot-sdk/dist ./packages/bot-sdk/dist
COPY --from=build /app/packages/bot-sdk/package.json ./packages/bot-sdk/package.json
COPY --from=build /app/packages/emails/dist ./packages/emails/dist
COPY --from=build /app/packages/emails/package.json ./packages/emails/package.json
COPY --from=build /app/packages/milo/dist ./packages/milo/dist
COPY --from=build /app/packages/milo/package.json ./packages/milo/package.json
COPY --from=build /app/packages/aegis/dist ./packages/aegis/dist
COPY --from=build /app/packages/aegis/package.json ./packages/aegis/package.json
COPY --from=build /app/packages/chrono/dist ./packages/chrono/dist
COPY --from=build /app/packages/chrono/package.json ./packages/chrono/package.json
COPY --from=build /app/packages/jinx/dist ./packages/jinx/dist
COPY --from=build /app/packages/jinx/package.json ./packages/jinx/package.json
COPY --from=build /app/packages/lyra/dist ./packages/lyra/dist
COPY --from=build /app/packages/lyra/package.json ./packages/lyra/package.json
COPY --from=deps /app/node_modules ./node_modules

USER bun
EXPOSE 3000
CMD ["sh", "-c", "bun run db:push && bun run db:seed && bun run start"]
