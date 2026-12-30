FROM node:24.20.0-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build \
    && npm prune --omit=dev

FROM node:24.20.0-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
COPY --chown=node:node data ./data
COPY --chown=node:node scripts/db.mjs ./scripts/db.mjs
COPY --chown=node:node api/src/database/migrations ./api/src/database/migrations
USER node
EXPOSE 3000
CMD ["node", "dist/api/src/server.js"]
