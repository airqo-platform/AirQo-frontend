# Install dependencies only when needed
FROM node:24-alpine AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Install dependencies
COPY package.json yarn.lock .yarnrc.yml ./
RUN corepack enable \
  && corepack prepare yarn@4.18.0 --activate \
  && yarn install --immutable


# Rebuild the source code only when needed
FROM node:24-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /root/.cache/node/corepack /root/.cache/node/corepack
COPY . .

RUN corepack enable \
  && corepack prepare yarn@4.18.0 --activate

ENV NEXT_TELEMETRY_DISABLED=1
RUN node -e "const { loadEnvConfig } = require('@next/env'); loadEnvConfig(process.cwd()); const token = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN?.trim(); if (!token || !token.startsWith('pk.')) { console.error('Map configuration is missing or invalid for this build.'); process.exit(1); }" \
  && yarn build


# Deployment image, copy all the files and run next
FROM node:24-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
# Uncomment the following line in case you want to disable telemetry during runtime.
ENV NEXT_TELEMETRY_DISABLED=1

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# You only need to copy next.config.js if you are NOT using the default configuration
COPY --from=builder /app/next.config.mjs ./
COPY --from=builder /app/package.json ./package.json

# Automatically leverage output traces to reduce image size
# https://nextjs.org/docs/advanced-features/output-file-tracing
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

CMD ["node", "server.js"]
