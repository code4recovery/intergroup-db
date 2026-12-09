# syntax=docker/dockerfile:1
FROM node:22-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
ARG NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY
ENV DATABASE_PATH=/tmp/build.db
RUN npm run build && npm prune --omit=dev

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000 DATABASE_PATH=/data/app.db
ADD https://github.com/benbjohnson/litestream/releases/download/v0.3.13/litestream-v0.3.13-linux-amd64.tar.gz /tmp/litestream.tar.gz
RUN tar -C /usr/local/bin -xzf /tmp/litestream.tar.gz && rm /tmp/litestream.tar.gz
COPY --from=build /app /app
COPY litestream.yml /etc/litestream.yml
EXPOSE 3000
# Restore the database from the backup if the volume is empty, then run the app with continuous backups.
CMD ["sh", "-c", "litestream restore -if-db-not-exists -if-replica-exists $DATABASE_PATH && exec litestream replicate -exec 'npm start'"]
