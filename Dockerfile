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

FROM deps AS build
COPY . .
RUN bun run build

FROM deps AS runner
ENV NODE_ENV=production
COPY --from=build /app/tsconfig.base.json ./tsconfig.base.json
COPY --from=build /app/apps/web/dist ./apps/web/dist
COPY --from=build /app/apps/web/drizzle.config.ts ./apps/web/drizzle.config.ts
COPY --from=build /app/apps/web/tsconfig.json ./apps/web/tsconfig.json
COPY --from=build /app/apps/web/server ./apps/web/server
COPY --from=build /app/packages/shared/dist ./packages/shared/dist
COPY --from=build /app/packages/bot-sdk/dist ./packages/bot-sdk/dist
COPY --from=build /app/packages/emails/dist ./packages/emails/dist
COPY --from=build /app/packages/milo/dist ./packages/milo/dist
COPY --from=build /app/packages/aegis/dist ./packages/aegis/dist
COPY --from=build /app/packages/chrono/dist ./packages/chrono/dist
COPY --from=build /app/packages/jinx/dist ./packages/jinx/dist
COPY --from=build /app/packages/lyra/dist ./packages/lyra/dist

RUN apk add --no-cache python3 ca-certificates curl \
  && curl -fsSL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp \
  && chmod a+rx /usr/local/bin/yt-dlp

ENV UPLOADS_DIR=/app/data/uploads
RUN mkdir -p /app/data/uploads && chown -R bun:bun /app/data

USER bun
EXPOSE 3000
CMD ["sh", "-c", "bun run db:push && bun run db:seed && bun run start"]
