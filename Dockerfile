FROM node:24-slim AS build

WORKDIR /usr/src/app
RUN corepack enable && corepack prepare pnpm@10.34.7 --activate

COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm run build:taxi-wallet

FROM node:24-slim AS runtime

WORKDIR /usr/src/app
ENV NODE_ENV=production

COPY --from=build /usr/src/app/server.js ./server.js
COPY --from=build /usr/src/app/artifacts/taxi-wallet/dist/public ./artifacts/taxi-wallet/dist/public

EXPOSE 3000
CMD ["node", "server.js"]
