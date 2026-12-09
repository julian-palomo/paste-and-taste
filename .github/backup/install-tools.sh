#!/usr/bin/env bash
# Installs age and the PostgreSQL client of the major version given, from the
# PostgreSQL project's apt repository, on an Ubuntu runner. The runner's own
# client is older than the servers it dumps, and pg_dump refuses a server of a
# newer major. Prints the directory holding that client's binaries, with its
# trailing /, for PG_BIN.
set -euo pipefail

major="${1:?the PostgreSQL major version to install, such as 18}"
# The repository's setup script ships with postgresql-common, which the runner
# has; -y answers its prompt, and it runs apt-get update.
sudo /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y >/dev/null
sudo apt-get install -y -qq --no-install-recommends age "postgresql-client-$major" >/dev/null
echo "/usr/lib/postgresql/$major/bin/"
