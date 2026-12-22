FROM node:22.23.4-alpine AS practice
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --include=dev --ignore-scripts --no-audit --no-fund
COPY lib ./lib
COPY scripts/telegram-dev.mjs ./scripts/
RUN ./node_modules/.bin/esbuild scripts/telegram-dev.mjs --bundle --platform=node --format=esm --outfile=/bot.mjs

FROM node:22.23.4-alpine AS base
USER node
CMD ["node", "/bot.mjs"]

FROM base AS dev
COPY --from=practice /bot.mjs /bot.mjs

FROM base AS live
COPY deploy/telegram.mjs /bot.mjs
