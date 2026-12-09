#!/bin/sh
# Container entrypoint. With a backup bucket configured, restore the database from the latest
# backup when the volume is empty, then run the app under Litestream for continuous backups.
# Without one (e.g. before `fly storage create`), just run the app.
set -e

if [ -n "$BACKUP_BUCKET_NAME" ]; then
  litestream restore -if-db-not-exists -if-replica-exists "$DATABASE_PATH"
  exec litestream replicate -exec "npm start"
fi

echo "BACKUP_BUCKET_NAME is not set: running without database backups." >&2
exec npm start
