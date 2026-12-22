FROM node:22.23.4-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund

FROM deps AS build
ARG VITE_GAME_PLATFORM=web
ARG VITE_TELEGRAM_BOT
ARG VITE_VK_APP_ID
ARG VITE_YANDEX_HOSTED
ARG VITE_YANDEX_GAME_ID
ARG VITE_SITE_URL
ARG VITE_PAIRING_ORIGIN
ARG SOURCE_COMMIT
COPY . .
RUN sh scripts/revision.sh > revision.txt
RUN printf '%s' "$SOURCE_COMMIT" > commit.txt
RUN npm run build

FROM nginx:1.28-alpine AS web
COPY --from=build /app/dist /usr/share/nginx/html
COPY --from=build /app/commit.txt /release-id
COPY deploy/publish.sh /publish.sh
COPY deploy/routes.inc /etc/nginx/routes.inc
COPY deploy/frontend.conf /etc/nginx/conf.d/default.conf

FROM deps AS runtime-deps
RUN npm prune --omit=dev --no-audit --no-fund

FROM nginx:1.28-alpine AS proxy
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY deploy/traefik.conf /etc/nginx/conf.d/real-ip.conf

FROM oven/bun:1.4.3-alpine AS api
WORKDIR /app
ENV NODE_ENV=production API_HOST=0.0.0.0 API_PORT=8790
COPY --from=runtime-deps /app/node_modules ./node_modules
COPY package.json tsconfig.json ./
COPY lib ./lib
COPY server ./server
COPY --from=build /app/dist ./dist
COPY --from=build /app/revision.txt ./
COPY --from=build /app/commit.txt ./
USER bun
CMD ["bun","server/src/index.ts"]
