# syntax=docker/dockerfile:1
# Dukastack API — production container. Multi-stage: build the whole workspace,
# then ship a runtime image that boots the Fastify API. Runs on Railway (and any
# container host). Migrations run on boot when MIGRATE_ON_BOOT=true.

FROM node:22-slim AS builder
WORKDIR /app
# Install workspace deps against the committed lockfile, then compile all packages.
COPY . .
RUN npm ci && npm run build

FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
# Copy installed deps + built packages + the API. (Storefront is not shipped in
# the API image; its deps remain in node_modules but are never loaded.)
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/apps/api ./apps/api
# Drop root privileges.
USER node
# Railway injects PORT; the app reads it (falls back to 8080 locally).
EXPOSE 8080
CMD ["node", "apps/api/dist/server.js"]
