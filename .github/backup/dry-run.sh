#!/usr/bin/env bash
# The backup's dry run (docs/adr/2026-12-03-database-backups.md): dump.sh
# against a Postgres holding only made-up rows, with a throwaway age key and a
# local directory standing in for the R2 bucket. It proves what dump.sh writes
# and where, with no real data:
#   0. the age this run has can encrypt to the repo's own recipient.txt, so a
#      key it can't read fails the pull request, not the night's backup;
#   1. a good run leaves one age file in the bucket, named by its UTC date and
#      time, which decrypts with the key and restores with the made-up recipe,
#      and its output holds neither the recipe's title nor the database's
#      password;
#   2. a run that can't reach the database exits non-zero, uploads nothing
#      and leaves no file behind.
#
# Needs: psql, pg_dump and pg_restore of at least the server's version (in
# $PG_BIN, or on PATH), age and age-keygen, and ADMIN_URL, a connection string
# to a Postgres where this may create and drop two databases. CI gives it a
# service container (.github/workflows/ci.yml, "Backup dry run").
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bin="${PG_BIN:-}"
: "${ADMIN_URL:?ADMIN_URL must name a Postgres this run may create databases in}"

fail() {
  echo "dry run: FAIL: $*" >&2
  exit 1
}

work="$(mktemp -d)"
cleanup() {
  "${bin}psql" "$ADMIN_URL" -q -c 'DROP DATABASE IF EXISTS backup_source' -c 'DROP DATABASE IF EXISTS backup_restored' >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

# 0. The repo's recipient, with this run's age. A key this age can't read,
# such as a post-quantum age1pq1… key, which the runner's older age from apt
# refuses, fails here; the line below prints which age that is.
echo "dry run: $(age --version)"
if ! printf 'dry run\n' | age --encrypt -R "$here/recipient.txt" > "$work/recipient.age" 2> "$work/recipient.log"; then
  cat "$work/recipient.log" >&2
  fail "age can't encrypt to .github/backup/recipient.txt"
fi
head -c 21 "$work/recipient.age" | grep -qxF 'age-encryption.org/v1' || fail "encrypting to recipient.txt didn't write an age file"
echo "dry run: age encrypts to the repo's recipient.txt"

# A database URL for another database on the same server.
url_for() {
  local url="${ADMIN_URL%%\?*}"
  echo "${url%/*}/$1"
}
source_url="$(url_for backup_source)"
restored_url="$(url_for backup_restored)"
password="$(echo "$ADMIN_URL" | sed -E 's#^[a-z]+://[^:/@]+:([^@]*)@.*#\1#')"

title="Tortilla de prueba 7f3a"
"${bin}psql" "$ADMIN_URL" -q -v ON_ERROR_STOP=1 -c 'CREATE DATABASE backup_source' -c 'CREATE DATABASE backup_restored'
"${bin}psql" "$source_url" -q -v ON_ERROR_STOP=1 <<SQL
CREATE TABLE "user" (id text PRIMARY KEY, email text NOT NULL);
CREATE TABLE recipe (id text PRIMARY KEY, user_id text REFERENCES "user"(id), title text NOT NULL);
INSERT INTO "user" VALUES ('u1', 'cook@example.invalid');
INSERT INTO recipe VALUES ('r1', 'u1', '$title');
SQL

age-keygen -o "$work/key.txt" 2>/dev/null
age-keygen -y "$work/key.txt" > "$work/recipient.txt"

run_dump() {
  local url="$1" bucket="$2" tmp="$3"
  mkdir -p "$bucket" "$tmp"
  DATABASE_URL="$url" AGE_RECIPIENT_FILE="$work/recipient.txt" DESTINATION="$bucket" \
    BACKUP_LABEL=preview RUNNER_TEMP="$tmp" PG_BIN="$bin" \
    bash "$here/dump.sh"
}

# 1. A good run.
if ! run_dump "$source_url" "$work/bucket" "$work/tmp" > "$work/good.log" 2>&1; then
  cat "$work/good.log" >&2
  fail "the good run exited non-zero"
fi
copies=("$work"/bucket/preview/*.dump.age)
[ -f "${copies[0]}" ] || fail "no encrypted copy under preview/"
[ "${#copies[@]}" -eq 1 ] || fail "more than one copy for one run"
# The time in the name keeps a second run on the same day from replacing the first.
[[ "$(basename "${copies[0]}")" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{6}Z\.dump\.age$ ]] ||
  fail "the copy's name isn't its UTC date and time"
[ -z "$(ls -A "$work/tmp")" ] || fail "the run left a file in its temp directory"
# A custom-format dump is compressed, so its text never shows: check for age's header instead.
head -c 21 "${copies[0]}" | grep -qxF 'age-encryption.org/v1' || fail "the copy isn't an age file"
age --decrypt -i "$work/key.txt" "${copies[0]}" > "$work/copy.dump"
"${bin}pg_restore" --no-owner --no-acl -d "$restored_url" "$work/copy.dump"
restored="$("${bin}psql" "$restored_url" -tA -c "SELECT title FROM recipe WHERE id = 'r1'")"
[ "$restored" = "$title" ] || fail "the restored copy doesn't hold the recipe"
if grep -q "$title" "$work/good.log"; then fail "the output shows a recipe's title"; fi
if [ -n "$password" ] && grep -qF "$password" "$work/good.log"; then fail "the output shows the password"; fi
echo "dry run: a good run wrote one encrypted copy, which restores, and showed no data"

# 2. A run that can't reach the database: a wrong password.
wrong_url="$(echo "$source_url" | sed -E 's#^([a-z]+://[^:/@]+):[^@]*@#\1:not-the-password@#')"
if run_dump "$wrong_url" "$work/bucket-2" "$work/tmp-2" > "$work/bad.log" 2>&1; then
  fail "a run that couldn't reach the database exited 0"
fi
[ -z "$(ls -A "$work/bucket-2")" ] || fail "a failed run uploaded something"
[ -z "$(ls -A "$work/tmp-2")" ] || fail "a failed run left a file behind"
if grep -qF "not-the-password" "$work/bad.log"; then fail "the output shows the password"; fi
echo "dry run: a failed run exited non-zero, uploaded nothing and left nothing"
