#!/usr/bin/env bash
# Dump MongoDB and upload it to S3. Run from the folder that holds docker-compose.yml, e.g. via cron:
#   0 3 * * * cd /home/ec2-user/app && ./deploy/backup.sh >> backup.log 2>&1
set -euo pipefail
source .env
STAMP=$(date +%Y-%m-%d-%H%M)
FILE="/tmp/nutrigold-$STAMP.archive.gz"
docker compose exec -T mongo mongodump --username "${MONGO_USER:-nutrigold}" --password "$MONGO_PASSWORD" \
  --authenticationDatabase admin --db nutrigold --archive --gzip > "$FILE"
aws s3 cp "$FILE" "s3://${BACKUP_BUCKET:?set BACKUP_BUCKET}/backups/$STAMP.archive.gz"
rm -f "$FILE"
echo "backup $STAMP done"
# Restore:  aws s3 cp s3://BUCKET/backups/X.archive.gz - | docker compose exec -T mongo mongorestore --username U --password P --authenticationDatabase admin --archive --gzip --drop
