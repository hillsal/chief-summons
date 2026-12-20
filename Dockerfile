# ── Build stage ──
FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY server/package*.json server/
COPY client/package*.json client/
RUN cd server && npm ci && cd ../client && npm ci
COPY server server
COPY client client
RUN cd server && npx prisma generate && npm run build
RUN cd client && npm run build
RUN cd server && npm prune --omit=dev

# ── Runtime stage ──
FROM node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app/server
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/* \
  && useradd --system --uid 1001 csms && mkdir -p /app/server/uploads && chown csms /app/server/uploads
COPY --from=build /app/server/node_modules ./node_modules
COPY --from=build /app/server/dist ./dist
COPY --from=build /app/server/prisma ./prisma
COPY --from=build /app/server/package.json ./package.json
COPY --from=build /app/client/dist /app/client/dist
USER csms
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://localhost:4000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/index.js"]
