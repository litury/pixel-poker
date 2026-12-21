FROM node:22.23.4-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund

FROM deps AS build
ARG NEXT_PUBLIC_GAME_PLATFORM=web
ARG NEXT_PUBLIC_TELEGRAM_BOT
ARG NEXT_PUBLIC_VK_APP_ID
ARG NEXT_PUBLIC_YANDEX_HOSTED
ARG NEXT_PUBLIC_YANDEX_GAME_ID
ARG NEXT_PUBLIC_SITE_URL
ENV NEXT_TELEMETRY_DISABLED=1 INTERNAL_API_URL=http://api:8790
COPY . .
RUN npm run build

FROM node:22.23.4-alpine AS web
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
CMD ["node","server.js"]

FROM node:22.23.4-alpine AS api
WORKDIR /app
ENV NODE_ENV=production API_HOST=0.0.0.0 API_PORT=8790
COPY package*.json tsconfig.json ./
RUN npm ci --omit=dev --no-audit --no-fund && node -e "require('sharp')"
COPY lib ./lib
COPY server ./server
USER node
CMD ["node","--import","tsx","server/src/index.ts"]
