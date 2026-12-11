# syntax=docker/dockerfile:1
FROM node:22-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ENV DATABASE_PATH=/tmp/build.db
RUN npm run build && npm prune --omit=dev

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 DATABASE_PATH=/data/app.db
# Litestream verifies the backup bucket's HTTPS certificate against the system CA store, which the slim
# image lacks (Node bundles its own, so the feed upload works without it).
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
# Litestream for continuous SQLite backups (matches the build machine's architecture).
ARG TARGETARCH=amd64
ADD https://github.com/benbjohnson/litestream/releases/download/v0.3.13/litestream-v0.3.13-linux-${TARGETARCH}.tar.gz /tmp/litestream.tar.gz
RUN tar -C /usr/local/bin -xzf /tmp/litestream.tar.gz && rm /tmp/litestream.tar.gz
COPY --from=build /app /app
COPY litestream.yml /etc/litestream.yml
EXPOSE 3000
# Restores from backup on an empty volume and runs with backups when a backup bucket is set (see the script).
CMD ["sh", "scripts/start.sh"]
