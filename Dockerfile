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
COPY . .
RUN npm run build

FROM nginx:1.28-alpine AS web
COPY --from=build /app/dist /usr/share/nginx/html
COPY deploy/frontend.conf /etc/nginx/conf.d/default.conf

FROM build AS runtime-deps
RUN npm prune --omit=dev --no-audit --no-fund

FROM oven/bun:1.4.3-alpine AS api
WORKDIR /app
ENV NODE_ENV=production API_HOST=0.0.0.0 API_PORT=8790
COPY --from=runtime-deps /app/node_modules ./node_modules
COPY package.json tsconfig.json ./
COPY lib ./lib
COPY server ./server
COPY --from=build /app/dist ./dist
USER bun
CMD ["bun","server/src/index.ts"]
