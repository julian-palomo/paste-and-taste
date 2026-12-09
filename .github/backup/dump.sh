#!/usr/bin/env bash
# One database backup (docs/adr/2026-12-03-database-backups.md): pg_dump,
# encrypted with age to the owner's public key as it is written, so nothing
# readable touches the disk, then uploaded only if every stage succeeded.
#
#   DATABASE_URL        the database to dump (a read-only role's string)
#   AGE_RECIPIENT_FILE  the age public key to encrypt to (.github/backup/recipient.txt)
#   BACKUP_LABEL        the copy's folder: preview, later production
#   DESTINATION         s3://<bucket> for R2, or a local directory (the dry run)
#   S3_ENDPOINT         R2's S3 endpoint, for an s3:// destination
#   PG_BIN              optional: the directory holding pg_dump, with its trailing /
#
# Never echo a variable here, and never add `set -x`: the job's log is public,
# and DATABASE_URL holds a password.
set -euo pipefail

: "${DATABASE_URL:?}" "${AGE_RECIPIENT_FILE:?}" "${BACKUP_LABEL:?}" "${DESTINATION:?}" "${RUNNER_TEMP:?}"
grep -q '^age1' "$AGE_RECIPIENT_FILE" || {
  echo "backup: $AGE_RECIPIENT_FILE holds no age public key (a line starting age1)." >&2
  exit 1
}

# The time keeps a run by hand from replacing that day's earlier backup, which
# may be the last good one. The bucket's 30-day rule deletes by age, not name.
name="$(date -u +%FT%H%M%SZ).dump.age"
file="$RUNNER_TEMP/$BACKUP_LABEL-$name"
trap 'rm -f "$file"' EXIT

# Inside an `if`, a failed pipe doesn't end the script under `set -e`; with
# pipefail the condition is false when any stage fails, pg_dump included,
# since age would otherwise encrypt an empty stream into a valid-looking file.
if "${PG_BIN:-}pg_dump" --format=custom --no-owner --no-acl "$DATABASE_URL" |
  age --encrypt -R "$AGE_RECIPIENT_FILE" > "$file"; then
  :
else
  echo "backup: the dump failed; nothing was uploaded." >&2
  exit 1
fi

case "$DESTINATION" in
  s3://*)
    # R2 speaks S3 with the region "auto". It implements only some of S3's
    # checksum headers (https://developers.cloudflare.com/r2/api/s3/api/), so
    # the CLI sends a checksum only when an operation requires one.
    AWS_DEFAULT_REGION=auto \
      AWS_REQUEST_CHECKSUM_CALCULATION=when_required \
      AWS_RESPONSE_CHECKSUM_VALIDATION=when_required \
      aws s3 cp "$file" "$DESTINATION/$BACKUP_LABEL/$name" \
      --endpoint-url "${S3_ENDPOINT:?}" --only-show-errors
    ;;
  *)
    mkdir -p "$DESTINATION/$BACKUP_LABEL"
    cp "$file" "$DESTINATION/$BACKUP_LABEL/$name"
    ;;
esac
echo "backup: $BACKUP_LABEL/$name, $(wc -c < "$file" | tr -d ' ') bytes, encrypted."
