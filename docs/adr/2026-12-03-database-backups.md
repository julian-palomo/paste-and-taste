# A daily encrypted backup of the database, kept 30 days in R2

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

The database is Postgres on Neon's Free plan, one project per environment
([the record](2026-11-25-database-host-and-drizzle.md)). Free keeps a history
of 6 hours, or 1 GB of changes, and one manual snapshot. A mistake noticed
later, such as a wrong migration, which the owner applies by hand, can't be
undone, and nothing outside Neon holds the data.

The login runs in development and preview only
([the record](2026-12-01-the-login-runs-in-preview.md)), so the invited
friends' accounts and recipes are in preview's database. Production's holds
nothing personal until its login opens.

A copy of the database holds every account's email address and recipes, and
the repository, its workflow logs and its artifacts are public. A deleted
account stays in the copies until they expire, and the privacy page has to say
for how long.

The pages below were read on 3 Dec 2026: Neon's
[pricing](https://neon.com/pricing), [plans](https://neon.com/docs/introduction/plans)
and [backup and restore](https://neon.com/docs/guides/backup-restore);
Cloudflare's [R2 pricing](https://developers.cloudflare.com/r2/pricing/),
[object lifecycles](https://developers.cloudflare.com/r2/buckets/object-lifecycles/),
[data location](https://developers.cloudflare.com/r2/reference/data-location/)
and [bucket locks](https://developers.cloudflare.com/r2/buckets/bucket-locks/);
GitHub's [schedule event](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)
and [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions).

## Decision

**Once a day, a GitHub Actions workflow dumps preview's database with
`pg_dump`, encrypts it with age to the owner's public key as it is written,
and uploads it to a private R2 bucket in the EU, which deletes each backup
after 30 days.** Neon's 6-hour history stays as it is, for the last hours.

- **Nothing readable leaves the pipe.** The runner's disk holds only the
  encrypted file, and only until the job ends. The upload happens only when
  every stage succeeded. The log shows the server's major version, the file's
  name and its size; nothing is uploaded as an artifact. Only the owner holds
  the private key, offline.
- **The dump reads as a read-only role**, whose string is the one secret
  that reaches the database.
- **The secrets live in a GitHub environment of their own, `backup`**, which
  only `main` may use, so the deploy jobs never see the R2 token and the
  backup never sees the deploy token.
- **A dry run on every pull request**, the CI job `Backup dry run`, runs the
  same script against made-up rows with a throwaway key, and checks that the
  backup restores, that a failed dump uploads nothing, and that the output
  holds no data or password.
- **Production joins** with a second secret the day its login opens.
- **The restore** is written as steps for the owner
  (`docs/deploying-the-api.md`, section 8), into a scratch database, never
  preview's or production's.

The owner chose it on 3 Dec 2026, with the 30 days, the read-only role and the
EU bucket.

## Alternatives considered

- **Neon's Launch plan**, with up to 7 days of history and daily scheduled
  snapshots kept up to 35 days. Compute is billed at 0.106 USD per CU-hour
  with none included, so about 3 to 11 USD a month at today's use, and the
  plan is the organization's, so every project's compute is billed. The
  backups would stay with the same provider and account as the database.
- **A manual snapshot on a fixed day.** Free, but Free keeps a single one,
  so it reaches one point a week back at most, and a forgotten week goes
  unnoticed.
- **Staying as it is.** Free, and a mistake noticed after 6 hours, or a
  lost Neon project or account, loses the friends' recipes.

## Consequences

- **It costs nothing at this size.** R2's free tier is 10 GB-month, and a
  backup is kilobytes; standard runners are free in a public repository; the
  dump wakes preview's compute for a few minutes a day, about 0.6 of Free's
  100 CU-hours a month.
- **A backup can be up to a day old.** A mistake noticed within 6 hours
  still has Neon's history; one noticed later goes back to the last backup
  before it.
- **A deleted account leaves the backups within about 31 days**: 30, plus
  the up to 24 hours R2 takes to apply the rule. The privacy page says so, and
  a restore brings back accounts deleted after the backup's date.
- **It has to be watched.** GitHub emails a failed scheduled run to whoever
  last changed its `cron` line, but turns a schedule off after 60 days with
  no activity in a public repository, and then no run fails to send one. The
  owner reads the last run's date now and then.
- **Each backup is named by its UTC date and time**, so a run by hand, made
  before acting on a mistake, never replaces the morning's backup. The 30-day
  rule deletes by age, so the names don't change how long one is kept.
- **The R2 token can delete backups**, though it can't read them. A bucket
  lock is the later answer, with a period that agrees with the 30 days.
- **Losing the private key loses every backup.** It lives in the owner's
  password manager.
- **The restore's tools must keep up with the server.** `pg_dump` and
  `pg_restore` must be at least the server's major version; the workflow
  installs the client matching it, and the restore checks the target's.
