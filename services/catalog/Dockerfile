# Image of the catalog service. The build context is the repository root (monorepo):
#   docker build -f services/catalog/Dockerfile .

# Step 1: production dependencies only, as in the pipeline (no install scripts).
FROM node:26-alpine AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY services/catalog/package.json services/catalog/
RUN npm ci --omit=dev --ignore-scripts --workspace @collector/catalog && npm cache clean --force

# Step 2: a clean image with the strict minimum, no build tools, no tests.
FROM node:26-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=dependencies /app/node_modules ./node_modules
COPY package.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/shared/src packages/shared/src
COPY services/catalog/package.json services/catalog/
COPY services/catalog/src services/catalog/src
COPY services/catalog/migrations services/catalog/migrations

# The files belong to root and the service runs as "node": it can read its code, not change it.
USER node
WORKDIR /app/services/catalog
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/health/live || exit 1

# Apply the pending migrations, then start. "exec" makes Node the main process, so it receives
# the stop signal (SIGTERM) and shuts down cleanly.
CMD ["sh", "-c", "npm run migrate && exec node src/server.ts"]
