FROM oven/bun:1-alpine AS base
WORKDIR /app

FROM base AS deps
COPY package.json bun.lock ./
COPY apps/web/package.json ./apps/web/package.json
COPY packages/shared/package.json ./packages/shared/package.json
COPY packages/bot-sdk/package.json ./packages/bot-sdk/package.json
COPY packages/cordbot/package.json ./packages/cordbot/package.json
RUN bun install --frozen-lockfile --ignore-scripts

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN bun run build

FROM base AS runner
ENV NODE_ENV=production
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/apps/web/dist ./apps/web/dist
COPY --from=build /app/apps/web/package.json ./apps/web/package.json
COPY --from=build /app/packages/shared/dist ./packages/shared/dist
COPY --from=build /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=build /app/packages/bot-sdk/dist ./packages/bot-sdk/dist
COPY --from=build /app/packages/bot-sdk/package.json ./packages/bot-sdk/package.json
COPY --from=build /app/packages/cordbot/dist ./packages/cordbot/dist
COPY --from=build /app/packages/cordbot/package.json ./packages/cordbot/package.json
COPY --from=deps /app/node_modules ./node_modules

USER bun
EXPOSE 3000
CMD ["bun", "run", "scripts/start-all.ts"]
