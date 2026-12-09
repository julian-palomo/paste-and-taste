# Deploying the API and the web app

A merge to `main` deploys `apps/api` and `apps/web` from GitHub Actions
([`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml)). This page
is the owner's: how to set it up, how to read a run, and what to do when it
goes red. Why it works this way is in the records for
[the API](adr/2026-11-15-how-the-api-deploys.md) and
[the web app](adr/2026-11-23-how-the-web-app-deploys.md).

Each run is a chain of gates. Each job starts only when the one before it is
green:

1. **Checks**: the seven jobs CI runs on a pull request (`ci.yml`, called as a
   reusable workflow).
2. **Deploy to preview**: the API. `wrangler deploy --env preview`, then the
   smoke script against the preview Worker, which must also answer that it is
   `preview`, reach its database through `/wake`, and answer `/login/session`
   with no cookie with 401, since the login runs there.
3. **Deploy web to preview**: the web app built for preview
   (`CLOUDFLARE_ENV=preview pnpm build`), `wrangler deploy --env preview`, then
   its check against the preview web Worker: the health pages, `/en/health`
   and `/es/health`, must show the status `ok` and `preview`; the homes, `/en`
   and `/es`, must answer 200; each with `X-Robots-Tag: noindex`; and `/` must
   answer 302. Production's home is the building page, not the health
   ([the record](adr/2026-11-25-production-home-is-the-building-page.md)), so
   the check reads the health on its own page in every environment. Its server reaches the preview API through a Service binding.
4. **Deploy to production**: the API, the same as step 2, with `--env
   production`, and the Worker must answer that it is `production`, and
   `/login/session` with 404, since the login doesn't run there.
5. **Deploy web to production**: the same as step 3, for production.

Nothing reaches production until both services passed on preview.

Agents never deploy, provision or set a secret. Everything below is done by
the owner.

## Setting it up

Do it in this order. Step 1 comes before any run of the deploy workflow: a
workflow that names an environment GitHub doesn't have creates it, with no
branch rule.

### 1. The two GitHub environments

In the repo's **Settings > Environments**, create `preview` and
`production`. In each one, under **Deployment branches and tags**, choose
**Selected branches and tags** and add `main`.

That branch rule is what keeps the token away from any branch other than
`main`. A pull request's branch can edit a workflow to name an environment,
but GitHub refuses to run that job. Never remove the rule.

### 2. The Cloudflare token

In the Cloudflare dashboard, **My Profile > API Tokens > Create Token**, start
from the **Edit Cloudflare Workers** template, then trim it to what this
deploy uses. The token ends up with five permissions:

| Policy  | Permission       | Level |
| ------- | ---------------- | ----- |
| Account | Workers Scripts  | Edit  |
| Account | Account Settings | Read  |
| Zone    | Workers Routes   | Edit  |
| User    | User Details     | Read  |
| User    | Memberships      | Read  |

A token trimmed this way deployed both environments on 22 November 2026
([the run](https://github.com/julian-palomo/paste-and-taste/actions/runs/45010902680)).

- **In the zone policy, keep Workers Routes only, on `pasteandtaste.app`.**
  Under its resources, choose **Specific zone** and `pasteandtaste.app`. Each
  Worker answers on a Custom Domain there, which `wrangler deploy` creates, and
  that needs "*Zone* > *Workers Routes* > *Write*, scoped to each affected
  zone" ([Cloudflare's roles page](https://developers.cloudflare.com/workers/authorization/workers/)).
  The page names no DNS or SSL permission for it; the first deploy with the
  domains shows whether one is needed.
- **In the account policy, untick everything but its two rows above.** On 22
  November 2026 the template also ticked Cloudflare Pages, Containers, Workers
  Agents Configuration, Workers Builds Configuration, Workers KV Storage,
  Workers Observability, Workers R2 Storage and Workers Tail. The Worker has
  no KV namespace, no R2 bucket and no container, the pipeline never reads a
  Worker's live logs, and Cloudflare's own builds aren't used. Left in, they
  would let the token write storage and other products across the account.
  The template's list changes: go by the table, not by a count. A row comes
  back in the pull request that needs it, such as a binding or a custom
  domain.
- **Leave the user policy as it is.**
- **In the account policy's resources, choose this account only.** Workers
  Scripts Edit can't be narrowed to one Worker, so the token can still change
  every Worker in the account.

The dashboard says Edit where
[Cloudflare's templates page](https://developers.cloudflare.com/fundamentals/api/reference/template/)
says Write.

If `wrangler deploy` fails on a permission, its error names the one it
lacks: add that row to the token and re-run the job.

Both Workers' configs turn on Workers Logs (`observability`), and the token
has no Workers Observability row. [Cloudflare's roles page](https://developers.cloudflare.com/workers/authorization/workers/)
maps Workers Scripts Edit to a role that covers observability, so the token
is expected to be enough; the first deploy with the setting shows it. If it
fails naming that permission, add Workers Observability, at Edit, to the
account policy and re-run the job. Preview deploys first, so production is
untouched until then.

The API has a Hyperdrive binding. [Cloudflare's roles page](https://developers.cloudflare.com/workers/authorization/workers/)
says a Worker with bindings to KV, R2 or D1 deploys with no permission on
those resources, and names no exception; whether that holds for Hyperdrive
was not tried. If the first deploy with the binding fails naming a Hyperdrive
permission, add "Hyperdrive Read" to the account policy and re-run the job.
Preview deploys first, so production is untouched until then.

Preview's API has a `send_email` binding, `ALERT_EMAIL`, for the alert on
failed sign-in emails. [Cloudflare's roles page](https://developers.cloudflare.com/workers/authorization/workers/)
names no permission for it, and deploying it with this token was not tried:
if the first deploy with it fails naming an Email Routing or Email Sending
permission, add that row to the account or zone policy and re-run the job.
Preview deploys first, so production is untouched until then.

The web app's Workers use the same token. A Service binding needs no
permission of its own:
[Cloudflare's roles page](https://developers.cloudflare.com/workers/authorization/workers/)
says "You do not need separate permissions on the bound resources to deploy
the Worker". The same page says "Creating a new Worker requires Workers Admin
because per-Worker permissions can only apply to Workers that already exist",
yet this token created both API Workers on their first runs. The web's Workers
also upload static assets, whose upload
[accepts](https://developers.cloudflare.com/api/resources/workers/subresources/scripts/subresources/assets/subresources/upload/methods/create/)
"Workers Admin" or "Workers Scripts Write". The token is expected to be
enough, which only the web's first deploy shows.

Give the token an expiry date, and note that date: when the token expires,
deploys fail at the `wrangler deploy` step until it is replaced. Before
creating it, check the summary's start date: it should be today or earlier.

The account ID is in **Account home**: search (`Cmd/Ctrl + K`) for
`Copy account ID`
([Cloudflare's page](https://developers.cloudflare.com/fundamentals/account/find-account-and-zone-ids/)).

### 3. What goes in each environment

Before the merge, in each of `preview` and `production`:

| Kind     | Name                    | Value                                                     |
| -------- | ----------------------- | --------------------------------------------------------- |
| Secret   | `CLOUDFLARE_API_TOKEN`  | The token from step 2 (the same one in both).             |
| Secret   | `CLOUDFLARE_ACCOUNT_ID` | The account ID.                                           |
| Variable | `API_URL`               | `preview`: `https://api.preview.pasteandtaste.app`; `production`: `https://api.pasteandtaste.app` |
| Variable | `WEB_URL`               | `preview`: `https://preview.pasteandtaste.app`; `production`: `https://pasteandtaste.app` |

`API_URL` and `WEB_URL` are variables, not secrets: the workflow reads
`vars.API_URL` and `vars.WEB_URL`, and a secret with either name is never
read. They must match the Custom Domains in each `wrangler.jsonc`
([the record](adr/2026-11-25-the-apps-own-domain.md)); the Workers have no
`workers.dev` address. The web's server doesn't use `WEB_URL` or `API_URL`:
it reaches the API through its binding. `WEB_URL` is only where the check
looks.

The addresses are public: they are in the repo and in every run's log. The
secrets never show: GitHub masks them, and only the `wrangler deploy` step
receives them.

### Moving to `pasteandtaste.app`

Once, for the pull request that gives the Workers their Custom Domains:

1. **The token.** Edit the existing token (**My Profile > API Tokens**, its
   **Edit**) and add the zone policy from step 2. Without it, the first deploy
   fails at the preview API step and nothing reaches production.
2. **DNS.** In the zone's **DNS > Records**, check that `pasteandtaste.app`,
   `preview`, `api` and `api.preview` have no record: a Custom Domain can't be
   created over an existing CNAME
   ([Cloudflare's page](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)).
   Leave the sign-in email's records (section 6) and `_dmarc` as they are.
3. **The variables, right before the merge.** Change `API_URL` and `WEB_URL`
   in both environments to the values in step 3, then merge that pull request,
   and merge no other one in between: every push to `main` runs the deploy,
   and until the domains exist its smoke would read addresses that don't
   answer yet.
4. **The run.** The deploy creates each Custom Domain, with its DNS record and
   certificate, turns the `workers.dev` addresses off, and checks the new
   addresses. Each of the four jobs creates its own domain and checks it at
   once, with no wait: if a job's check can't reach its new address yet,
   re-run that job.
5. **After it**, paste in the pull request what these show:

   ```bash
   curl -sI https://preview.pasteandtaste.app/en
   curl -sI https://pasteandtaste.app/en
   curl -sI https://api.preview.pasteandtaste.app/health
   curl -sI https://api.pasteandtaste.app/health
   ```

   The web answers `200` with `x-robots-tag: noindex`; the API answers
   `200`.

If that first deploy fails at the preview API step on a permission, fix the
token and re-run the failed job; don't revert. The error may not name the
permission it lacks, so look at the zone policy from step 2 first. Production
isn't touched until preview passes.

### 4. The databases: Neon and Hyperdrive

Each environment has its own database, in its own Neon project, so none
shares another's data or its free compute: Neon's Free plan gives 100
CU-hours a month per project, and past them suspends the compute until the
next month ([Neon's plans](https://neon.com/docs/introduction/plans)). Do
this before the merge that brings the API its Hyperdrive binding. Every
command runs in your own terminal, never through an agent, and nothing it
prints is pasted anywhere except the two ids.

1. **Wrangler's account.** `pnpm -C apps/api exec wrangler whoami`, and
   `pnpm -C apps/api exec wrangler login` if it shows no account. The deploy
   token lives only in GitHub.
2. **Three Neon projects.** In the Neon console, **New Project**, three times:
   `paste-and-taste-development`, `paste-and-taste-preview` and
   `paste-and-taste-production`, each in **AWS Europe (London)**. For each,
   **Connect** with **Connection pooling** off, and copy the direct string:
   Hyperdrive pools, and local development connects straight.
3. **Hyperdrive for preview and production**, each with its cache disabled.
   `read -rs` takes the paste without showing it or keeping it in the shell
   history:

   ```bash
   read -rs DATABASE_URL && export DATABASE_URL     # paste the preview string, then Enter; nothing shows
   pnpm -C apps/api exec wrangler hyperdrive create paste-and-taste-preview --connection-string="$DATABASE_URL" --caching-disabled
   unset DATABASE_URL
   ```

   Then the same with the production string and the name
   `paste-and-taste-production`. Each prints an `id`. If wrangler offers to
   add the binding to the config file, answer no. Keep `--caching-disabled`:
   Hyperdrive caches reads by default, and a cached answer to `/wake` would
   not wake the database.
4. **The ids in the repo.** Each id replaces the zeros in its block of
   `apps/api/wrangler.jsonc`, `env.preview` and `env.production`, through a
   pull request. They are not secrets: using one needs a token on the
   account. The top-level block keeps its zeros: development has no
   Hyperdrive.
5. **Development, on your Mac.** The development string goes in
   `apps/api/.env`, which git ignores:

   ```bash
   read -rs DATABASE_URL     # paste the development string, then Enter; nothing shows
   printf 'CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE=%s\n' "$DATABASE_URL" > apps/api/.env
   chmod 600 apps/api/.env
   unset DATABASE_URL
   ```

   Then `pnpm -C apps/api dev`, and in a second terminal
   `pnpm -C apps/api smoke http://localhost:8787`. Wrangler reads `.env` from
   `apps/api` and connects straight to that database.

**Watching the free plan.** Read production's CU-hours for the month in the
Neon console now and then. One request every few minutes keeps a compute
awake, and nothing in the API refuses that yet. If more than half of the 100
are spent by the middle of the month, something is keeping it awake: that is
the sign to look at who calls `/wake`, or at the plan.

### 5. The login and the recipes, in development

The API's login (`/login/*`) and a user's recipes (`/recipes/*`) run in
development and preview, where `loginRunsIn`
(`apps/api/src/login/login-environments.ts`) says; in production those routes
answer 404 until launch
([the record](adr/2026-12-01-the-login-runs-in-preview.md)). This section is
development, and section 7 is preview. Locally they need their tables in
the development database, and Better Auth's secret in `apps/api/.env`. As above, every command runs in your own
terminal, and nothing it prints is pasted anywhere.

1. **The migrations**, from `apps/api/drizzle/`, to the development
   database. The connection string is read from its line in `apps/api/.env`,
   written in section 4, so it is never pasted or shown:

   ```bash
   export DATABASE_URL="$(sed -n 's/^CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE=//p' apps/api/.env)"
   pnpm -C apps/api db:migrate
   unset DATABASE_URL
   ```

   Run it again after every merge that adds a migration; it applies only the
   new ones. An agent never runs this. Preview gets the same migrations, with
   its own string pasted, as section 7 says.

   **A migration that converts data can't be walked back by a revert.**
   `0005_read-time-and-servings.sql` reads each recipe's time and servings,
   text until then, into whole numbers, and `0006` drops the text: "45 min",
   "1 h 20 min" and "2 horas" become minutes, and "4", "4 personas" and
   "serves 4" a number of servings. `apps/api/test/recipe-numbers-migration.test.ts`
   lists every case it reads; anything else becomes null. To see what a
   database holds before migrating it, run `select time, servings from
   recipe;` in Neon's SQL editor. Migrate development first: `db:migrate`
   applies the pending migrations in one transaction, so one that fails
   leaves the rows as they were, and preview is never reached.
2. **The secret**, generated and **appended**, so the line from section 4
   stays:

   ```bash
   printf 'BETTER_AUTH_SECRET=%s\n' "$(openssl rand -hex 32)" >> apps/api/.env
   ```

   Never `>` here: it would replace the file and lose the connection string.
3. **Try it.** Without `RESEND_API_KEY` in `apps/api/.env`, `pnpm -C apps/api
   dev` prints each sign-in code in its terminal, as `Sign-in code for
   <address>: <code>`, and no email is sent; with it, the code arrives by
   email (section 6). In a second terminal, with any address of your own:

   ```bash
   curl -s -X POST localhost:8787/login/code -H 'content-type: application/json' -d '{"email":"<address>"}'
   curl -s -c /tmp/pt-cookies -X POST localhost:8787/login/sign-in -H 'content-type: application/json' \
     -d '{"email":"<address>","code":"<code from the terminal>","rememberMe":false}'
   curl -s -b /tmp/pt-cookies localhost:8787/login/session
   rm /tmp/pt-cookies
   ```

   The first answers `{"sent":true}`, the second and the third
   `{"user":{…}}` with that address.

   With the same cookies, before removing them, a recipe can be added and
   listed:

   ```bash
   curl -s -b /tmp/pt-cookies -X POST localhost:8787/recipes -H 'content-type: application/json' \
     -d '{"title":"Gazpacho","language":"es","servings":null,"time":null,"ingredients":[{"name":"tomate","quantity":"1","unit":"kg"}],"steps":["Triturar y enfriar."],"source":null}'
   curl -s -b /tmp/pt-cookies localhost:8787/recipes
   ```

   The first answers the recipe with its `id`, the second
   `{"recipes":[…]}` with its summary.

   Deleting it, with that `id`, answers with no body, so this prints only
   the status, `204`; the list after it no longer has the recipe:

   ```bash
   curl -s -o /dev/null -w '%{http_code}\n' -b /tmp/pt-cookies -X DELETE localhost:8787/recipes/<id>
   curl -s -b /tmp/pt-cookies localhost:8787/recipes
   ```

A code lasts 5 minutes and allows 3 tries. Asking for codes is limited to 3
per address every 15 minutes and 10 per IP every hour, and any other login
request to 60 per IP every hour; past a limit the API answers 429
([the record](adr/2026-11-25-login-behind-the-apis-own-routes.md)). The whole
app sends at most 40 codes a day, past which every address gets 429 too.

**Sign-up is by invitation until launch**
([the record](adr/2026-11-26-sign-up-by-invitation.md)). `SIGN_UP` in
`apps/api/wrangler.jsonc` is `invited` in preview and production and `open`
in development. With `invited`, only an address with an account or on the
invited list gets a code; any other gets the same answer and nothing is sent.
The web app's sign-in page says to everyone, above the form, that the app is
by invitation for now, while `signUpByInvitation` in
`apps/web/src/sign-in/sign-up.ts` is `true`. `apps/web/test/sign-up.test.ts`
fails when that differs from production's `SIGN_UP`, so opening sign-up in
production sets it to `false` in the same pull request, which also brings
back the code step's texts that say a code was sent.

- **Inviting an address**, or removing one, for the database `DATABASE_URL`
  names. The command asks for the address and prints only `Invited.`,
  `Removed.` or `Not on the list.` For the development database:

  ```bash
  export DATABASE_URL="$(sed -n 's/^CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE=//p' apps/api/.env)"
  pnpm -C apps/api invite add
  unset DATABASE_URL
  ```

  For preview or production, set `DATABASE_URL` with `read -rs DATABASE_URL &&
  export DATABASE_URL` and paste that database's string, as for its
  migrations. `invite remove` takes an address off the list; it doesn't close
  an account. An agent never runs this.
- **Trying it in development**, after the migrations above:
  1. Append `SIGN_UP=invited` to `apps/api/.env`: `wrangler dev` reads it over
     `wrangler.jsonc`'s `vars`. That is wrangler 4.162.0's behaviour, seen in
     its code (`getVarsForDev`), not a documented rule.
  2. Invite your own address with the command above, and start `pnpm -C
     apps/api dev`.
  3. Ask for a code for your address: it is printed or sent as usual.
  4. Ask for one for an address that isn't on the list: the answer is the
     same `{"sent":true}`, and nothing is printed or sent.
  5. Remove the `SIGN_UP=invited` line from `apps/api/.env`.

**Expired rows are deleted once a day**, at 03:17 UTC, by a Cron Trigger on
the API's Worker: limit windows that ended, codes and sessions that expired
([the record](adr/2026-11-25-how-long-login-rows-live.md)).

- **Where the cron runs:** preview and production inherit the trigger from
  `apps/api/wrangler.jsonc`. Preview deletes its own expired rows, as
  development does; production, where the login doesn't run, returns at once,
  without opening a database client.
- **Locally:** `pnpm -C apps/api dev` never fires it on its own. To run it
  once, while the dev server runs:

  ```bash
  curl "http://localhost:8787/cdn-cgi/local/scheduled"
  ```

  This deletes the expired rows of the development database. The dev
  server's terminal then shows
  `Deleted expired login rows: request limits <n>, codes <n>, sessions <n>`.
- **Changing the schedule:** a change takes up to 15 minutes to reach
  Cloudflare's network after its deploy
  ([Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/)).
- **The account's limit:** each environment is one of the account's Cron
  Triggers, shared with every other Worker in the account: 5 on Workers Free,
  more on Workers Paid, which the account moves to for the login (section 7;
  [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)).
  With no room left, `wrangler deploy` fails at the preview API step and
  changes nothing.

### 6. Sending the sign-in code

The code goes by email through Resend, from `Paste & Taste
<login@pasteandtaste.app>`
([the record](adr/2026-11-25-resend-for-the-sign-in-code.md), and
[the sender's own](adr/2026-11-30-the-sign-in-code-comes-from-the-root-domain.md)).
Without its key,
development prints the code instead, so none of this is needed to sign in
locally. As above, every step is the owner's, and nothing it shows is pasted
anywhere.

1. **The app's own Resend account**, apart from any other project's: the free
   plan's limits and the bounce rate are per account.
2. **The domain.** In Resend, **Domains** > **Add Domain**: `pasteandtaste.app`,
   keeping the default return path. The DNS records it needs for SPF and DKIM
   are the ones the domain's **Records** tab shows; on 1 Dec 2026 they were
   `send`, `rsend` and `resend._domainkey`. Add each, exactly as shown, at the
   domain's DNS host (a CNAME as **DNS only**), then **Verify** in Resend.
3. **DMARC**, at the same DNS host, as a TXT record:

   ```text
   _dmarc.pasteandtaste.app   TXT   v=DMARC1; p=none
   ```

   No `rua=`: that address would be public in DNS, and the app publishes none.
   If reports are wanted later, use a dedicated address on the domain, never a
   personal one. Move `p=` to `quarantine`, then `reject`, once the emails
   pass ([Resend's DMARC page](https://resend.com/docs/dashboard/domains/dmarc)).
4. **The key.** In Resend, **API Keys** > **Create**: **Sending access**,
   limited to `pasteandtaste.app`. Then add it to `apps/api/.env` without
   showing it, appending so the other lines stay:

   ```bash
   read -rs RESEND_API_KEY     # paste the key, then Enter; nothing shows
   printf 'RESEND_API_KEY=%s\n' "$RESEND_API_KEY" >> apps/api/.env
   unset RESEND_API_KEY
   ```

   For preview, a key of its own, set as section 7 says
   ([Cloudflare's secrets page](https://developers.cloudflare.com/workers/configuration/secrets/)).
   Without it there, the Worker refuses to start, naming the key.
5. **Try it**, as in section 5, with `"language":"es"` and then `"en"` in the
   code request:

   ```bash
   curl -s -X POST localhost:8787/login/code -H 'content-type: application/json' \
     -d '{"email":"<address>","language":"es"}'
   ```

   It answers `{"sent":true}` and the code arrives in that language; check it
   isn't in spam. A 502 means Resend refused it: the terminal shows one line
   with Resend's status and error name.
6. **Watching it.** Resend's dashboard, **Metrics**, shows the bounce rate,
   which Resend asks to keep under 4%. When a sign-in email fails, bounces,
   is delayed, suppressed or marked as spam, Resend calls the API's webhook
   and you get an email
   ([the record](adr/2026-12-08-alerts-on-failed-sign-in-emails.md)): the
   event, its reason, the environment, the time and Resend's email id, never
   the address. Set it up **before merging** the pull request that brings it
   to preview: without its two secrets, preview's API won't start, and the
   deploy's smoke fails. Every step is yours, in your own terminal and
   dashboards, and nothing it prints is pasted anywhere.

   1. **Where the alert goes.** In Cloudflare, `pasteandtaste.app`, **Email**,
      **Email Routing**, **Destination addresses**: your address must be
      there and verified (privacy@ forwards to it already; if it isn't
      listed, add it and open the verification email). Then put it on
      preview's Worker:

      ```bash
      pnpm -C apps/api exec wrangler secret put ALERT_EMAIL_TO --env preview   # type your address when asked
      ```

   2. **The webhook.** In Resend, **Webhooks**, **Add endpoint**: the address
      `https://api.preview.pasteandtaste.app/webhooks/resend` and the five
      events `email.failed`, `email.bounced`, `email.delivery_delayed`,
      `email.complained` and `email.suppressed`. The free plan has one
      endpoint, and it hears every email the account sends, every
      environment's. Copy its **Signing secret** (`whsec_…`), then:

      ```bash
      pnpm -C apps/api exec wrangler secret put RESEND_WEBHOOK_SECRET --env preview   # paste it when asked
      pnpm -C apps/api exec wrangler secret list --env preview
      ```

      The list shows both names among preview's secrets, never their values.
   3. **After the merge's deploy, the check.** Preview sends a code only to an
      invited address, so invite Resend's test address first, then ask for a
      code for it on `https://preview.pasteandtaste.app/es/sign-in`:

      ```bash
      read -rs DATABASE_URL && export DATABASE_URL     # paste preview's string, then Enter; nothing shows
      pnpm -C apps/api invite add                      # bounced@resend.dev
      ```

      `bounced@resend.dev` bounces on purpose ("SMTP 550 5.1.1 (Unknown
      User)") without harming the domain's reputation, but it counts against
      the day's 100 emails ([Resend's test addresses](https://resend.com/docs/dashboard/emails/send-test-emails)).
      Within minutes an email arrives: `Paste & Taste: email.bounced in
      preview`, reason `Permanent/…`. Then `pnpm -C apps/api invite remove`
      the same address, and `unset DATABASE_URL`.
   4. **When no alert comes.** Resend's **Webhooks** page shows each
      delivery and its answer:
      - **401:** the signing secret (step 2 again).
      - **502:** the email to you, which Workers Logs shows as `Resend alert
        not sent` with Cloudflare's reason. With a reason about the
        destination, such as `E_RECIPIENT_NOT_ALLOWED`, it is step 1. With
        `E_SENDER_DOMAIN_NOT_AVAILABLE` ("Sender domain not onboarded to
        Email Service, owned by another account, or not active for
        sending", [Cloudflare's page](https://developers.cloudflare.com/email-service/api/send-emails/workers-api/)),
        step 1 doesn't fix it: `pasteandtaste.app` has to be set up for
        sending in Cloudflare, under **Email**, **Email Service**.
      - **Anything else**, such as a 403 or a page of HTML: something in
        front of the Worker stopped Resend's call before the API saw it,
        such as a WAF rule or bot protection on
        `api.preview.pasteandtaste.app`.

      Resend tries a failed delivery again for about a day, then disables
      the endpoint and emails the team.

   The day production's login opens, the endpoint's address moves to
   `https://api.pasteandtaste.app/webhooks/resend`, which then alerts for
   every environment, and production gets its `send_email` binding and the
   two secrets.

#### Moving the sender from the `mail` subdomain

Once, for the pull request that moves the sender to `pasteandtaste.app`
([the record](adr/2026-11-30-the-sign-in-code-comes-from-the-root-domain.md)).
Until then the account sends from the `mail` subdomain. The order keeps
sending working at every step: the new domain and key come first, and the old
ones go only after a code has arrived from the new address.

1. **Note the old records.** In Resend, open the `mail` subdomain's
   **Records** tab and write down each record's name. Step 5 removes exactly
   those at the DNS host. `_dmarc` is not one of them and stays.
2. **The new domain**, as step 2 above. Before adding its records, check that
   the DNS host has nothing on `send`, `rsend` or `resend._domainkey` at the
   root: a CNAME can't share its name with any other record
   ([Resend's MX page](https://resend.com/docs/knowledge-base/how-do-i-avoid-conflicting-with-my-mx-records)).
3. **The new key**, limited to `pasteandtaste.app`, replacing the old one in
   `apps/api/.env` without showing it:

   ```bash
   read -rs RESEND_API_KEY     # paste the key, then Enter; nothing shows
   grep -v '^RESEND_API_KEY=' apps/api/.env > apps/api/.env.new
   printf 'RESEND_API_KEY=%s\n' "$RESEND_API_KEY" >> apps/api/.env.new
   mv apps/api/.env.new apps/api/.env
   unset RESEND_API_KEY
   ```

4. **Try it** on the pull request's branch, as step 5 above. The email arrives
   from `login@pasteandtaste.app`. Open its original headers (in Gmail,
   **Show original**): `Authentication-Results` says `dmarc=pass`. With
   `p=none` an email that fails DMARC still arrives, so arriving alone doesn't
   prove it.
5. **Remove the old.** In Resend, delete the old key and the `mail`
   subdomain. At the DNS host, delete the records noted in step 1.
6. **Try it once more**, as step 4, to see that nothing removed in step 5 was
   still needed.

The pull request records whether steps 4 and 6 passed, without addresses,
codes or headers.

### 7. The login on preview

The login and a user's recipes run in preview as in development; production
keeps them off until launch
([the record](adr/2026-12-01-the-login-runs-in-preview.md)). Do these before
the merge that brings them, in this order. As above, every step is yours, in
your own terminal or the dashboard, and nothing it prints is pasted anywhere.

1. **Workers Paid.** Move the account to it in the Cloudflare dashboard
   ([the record](adr/2026-11-25-workers-free-until-login-ships.md)).
2. **The tables and your invitation**, in preview's database, with its string
   pasted and never shown:

   ```bash
   read -rs DATABASE_URL && export DATABASE_URL     # paste preview's string, then Enter; nothing shows
   pnpm -C apps/api db:migrate
   pnpm -C apps/api invite add                     # your own address
   unset DATABASE_URL
   ```

   `db:migrate` applies every migration in `apps/api/drizzle/`: the login's
   tables, the recipes' and the invited list. `invite add` prints `Invited.`
   Preview's `SIGN_UP` is `invited` (`apps/api/wrangler.jsonc`), so only an
   invited address, or one with an account, gets a code. Later, migrate preview
   before merging any pull request that adds a migration. Until that merge is
   deployed, preview's API still runs the code before it; when a migration
   drops a column that code reads, as `0006` does, preview's recipes answer
   errors until the deploy finishes.

   **`0007` is the exception: migrate after the deploy.** It clears the IP
   address and the browser of every session
   ([the record](adr/2026-12-02-sessions-keep-no-ip-or-browser.md)), and the
   code before it writes them into each new session. Run before the deploy,
   it would leave those of every sign-in in between. No code reads the two
   columns, so the order breaks nothing. Once it has run, this returns 0:

   ```sql
   select count(*) from session where coalesce(ip_address, '') <> '' or coalesce(user_agent, '') <> '';
   ```
3. **The secrets**, on preview's API Worker:

   ```bash
   openssl rand -hex 32 | pnpm -C apps/api exec wrangler secret put BETTER_AUTH_SECRET --env preview
   pnpm -C apps/api exec wrangler secret put RESEND_API_KEY --env preview     # paste preview's key when asked
   pnpm -C apps/api exec wrangler secret list --env preview
   ```

   - **`BETTER_AUTH_SECRET`:** the first command generates preview's own,
     never development's, and never shows it.
   - **`RESEND_API_KEY`:** a new key in Resend, made as section 6, step 4
     says (**Sending access**, limited to `pasteandtaste.app`), apart from
     development's, so either can be revoked alone.
   - **The check:** the list shows both names, never their values.
   - **The alert on failed sign-in emails** adds two more,
     `RESEND_WEBHOOK_SECRET` and `ALERT_EMAIL_TO`: section 6, step 6.

   Each `secret put` deploys a new version of the Worker at once, with the
   code already there, which doesn't use them yet
   ([wrangler's commands](https://developers.cloudflare.com/workers/wrangler/commands/workers/)).
   `PASSKEY_RP_ID` and `PASSKEY_ORIGIN` are not secrets. They are in
   `apps/api/wrangler.jsonc`'s preview block, `preview.pasteandtaste.app`, so
   a passkey made on preview belongs to preview only.
4. **Merge.** The Deploy run deploys the login with preview's API, and its
   smoke expects 401 from `/login/session`. If a setting is missing, the API
   Worker refuses to start, naming it, and the run stops before production.

**Trying it**, in Chrome, at `https://preview.pasteandtaste.app/es/sign-in`
(or `/en/sign-in`):

1. Sign in with a code: it arrives by email, in the page's language.
2. Add a passkey.
3. Sign out.
4. Sign in with the passkey.
5. **Check the logs, once.** Right after the first sign-in, open one logged
   request to `/login/` in Workers Logs, for the preview API Worker, then for
   the preview web Worker. Read only its field names: `cookie` and
   `set-cookie` must show as REDACTED
   ([the logs record](adr/2026-11-25-logs-in-workers-logs.md)). If either
   shows a value, sign out at once, which ends that session, and open an
   issue to turn preview's per-request logs off.

Record the result on the pull request, with no address, code or value.

### 8. Backups, and restoring one

Preview's database holds the invited friends' accounts and recipes, so it is
backed up once a day ([the record](adr/2026-12-03-database-backups.md)).
`.github/workflows/backup.yml` runs at 03:00 UTC: `pg_dump` of preview's
database, encrypted with [age](https://github.com/FiloSottile/age) to your
public key as it is written, uploaded to a private R2 bucket, and deleted there
after 30 days. Nothing readable touches the runner's disk, the log or an
artifact; the log shows the server's major version, the copy's name and its
size. Production joins with a second secret the day its login opens.

**Setting it up.** Every step is yours, in your own terminal or the
dashboards, and nothing it prints is pasted anywhere except the public key.
Do steps 1 to 6 before the merge that brings the workflow: its schedule names
the environment `backup`, and a workflow that names an environment GitHub
doesn't have creates it, with no branch rule.

1. **The age key pair**, on your Mac (`brew install age`):

   ```bash
   age-keygen -pq=false -o backup-key.txt
   ```

   `-pq=false` asks for a classic X25519 key. Homebrew's age 1.4.0 makes a
   post-quantum one by default (`age1pq1…`), which the older age that apt
   installs on the runner refuses (1.2.1 in CI on 9 December 2026); the
   `Backup dry run` check encrypts to `recipient.txt` with the runner's age
   and prints its version, so such a key fails the pull request. It prints `Public key: age1…`. That line, and only that line, goes in the
   repo, as `.github/backup/recipient.txt`, through a pull request: it can only
   encrypt. Put the whole of `backup-key.txt` in your password manager, then
   delete the file. Without that key no backup can be read, by anyone.
2. **The bucket**, in the Cloudflare dashboard, R2: create
   `paste-and-taste-backups` with the **EU** jurisdiction. The jurisdiction
   can't be changed after the bucket exists
   ([R2's data location](https://developers.cloudflare.com/r2/reference/data-location/)),
   and the privacy page says the backups are kept in the EU. In its settings,
   add an object lifecycle rule that deletes objects 30 days after they are
   uploaded. R2 deletes them typically within 24 hours of that
   ([R2's object lifecycles](https://developers.cloudflare.com/r2/buckets/object-lifecycles/)).
3. **An R2 API token** with **Object Read & Write**, applied to that bucket
   only. Keep its access key id, its secret access key and the bucket's EU S3
   endpoint, `https://<ACCOUNT_ID>.eu.r2.cloudflarestorage.com`, for step 5.
4. **A read-only role for the dump**, in preview's Neon project, so the job's
   string can't change the database. Run it with preview's string, the role
   that ran `db:migrate`:

   ```bash
   read -rs DATABASE_URL && export DATABASE_URL     # paste preview's string, then Enter; nothing shows
   psql "$DATABASE_URL"
   ```

   Then, in `psql`, with a password of your own:

   ```sql
   CREATE ROLE backup_reader LOGIN PASSWORD '<a new password>';
   GRANT pg_read_all_data TO backup_reader;
   ```

   [Neon's roles page](https://neon.com/docs/manage/roles) describes
   `pg_read_all_data` as reading all tables, views and sequences. If the grant
   is refused, `neon roles create --access read_only` is the CLI's way; if
   that isn't open to you either, grant it by hand, still as the role that
   runs the migrations, so that tables a later migration adds are readable
   too:

   ```sql
   GRANT USAGE ON SCHEMA public, drizzle TO backup_reader;
   GRANT SELECT ON ALL TABLES IN SCHEMA public, drizzle TO backup_reader;
   GRANT SELECT ON ALL SEQUENCES IN SCHEMA public, drizzle TO backup_reader;
   ALTER DEFAULT PRIVILEGES IN SCHEMA public, drizzle GRANT SELECT ON TABLES TO backup_reader;
   ALTER DEFAULT PRIVILEGES IN SCHEMA public, drizzle GRANT SELECT ON SEQUENCES TO backup_reader;
   ```

   `public` holds the app's tables and `drizzle` holds
   `__drizzle_migrations`, the record of which migrations ran. Then `\q` and
   `unset DATABASE_URL`, and copy `backup_reader`'s direct string from
   **Connect**, with **Connection pooling** off.
5. **The GitHub environment `backup`**, as in step 1 of this page: **Selected
   branches and tags**, `main` only. Its secrets:
   - `PREVIEW_DATABASE_URL`: `backup_reader`'s string;
   - `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`: the token's;
   - `R2_ENDPOINT`: the EU endpoint.

   It is an environment of its own, so the deploy jobs never see the R2 token
   and the backup never sees the deploy token.
6. **`Backup dry run`** in `main`'s required checks, next to the other six.
   It runs `dump.sh` against made-up rows in a throwaway Postgres, with a
   throwaway key, on every pull request: no secret and no R2.
7. **One run by hand** (below), then the restore drill (below), once.

**Running it by hand.** The **Actions** tab, workflow **Backup**, **Run
workflow** on `main`. The last line of a good run is
`backup: preview/<UTC date and time>.dump.age, <size> bytes, encrypted.`; the
object is in the bucket under `preview/`. Each run's backup has its own name,
so a run by hand never replaces an earlier one: run it before touching
anything when something looks wrong, and the morning's backup is still
there.

**When it fails.** GitHub emails a scheduled run's failure to whoever last
changed the workflow's `cron` line. Open the run: it names the step.

- **`holds no age public key`:** `recipient.txt` is missing or wrong.
- **`age can't encrypt to .github/backup/recipient.txt`**, in the `Backup dry
  run` check of a pull request: the runner's age can't read that key, such as
  a post-quantum one; make a classic one, as in step 1.
- **At the install step, from `psql`:** `PREVIEW_DATABASE_URL` is missing,
  wrong, or its role was removed.
- **`the dump failed; nothing was uploaded`:** `pg_dump` or `age` failed; the
  lines above it say which. Nothing was written to the bucket.
- **At the upload:** the R2 token or `R2_ENDPOINT`.

**Is it still running?** In a public repository GitHub turns a schedule off
after 60 days with no activity in the repository. No run then fails, so no
failure email comes either. Now
and then, open the workflow **Backup** in the **Actions** tab and read the
date of its last run. If GitHub has turned it off, the page says so and lets
you enable it again.

**What the R2 token can do.** It can read, write and delete objects in the
bucket. A leaked token can't read a backup, which only your key decrypts, but
it can delete them. The later answer is a bucket lock, which blocks deleting
and overwriting for a set period, lifecycle rules included
([R2's bucket locks](https://developers.cloudflare.com/r2/buckets/bucket-locks/));
its period would then have to agree with the 30 days.

**Restoring one.** Into a scratch database, never preview's or production's.
Two things to know first:

- **The restore brings back accounts deleted after the copy's date.** A
  restored database used for anything but this check must have them deleted
  again first.
- **The target's PostgreSQL major version must be at least the copy's.** The
  run's log prints preview's. `pg_restore` into an older server can fail on
  what a newer one wrote.

The steps:

1. **Download the copy** from the bucket in the R2 dashboard, under
   `preview/`.
2. **Decrypt it**, with the key from your password manager saved to a file
   for the moment:

   ```bash
   age --decrypt -i backup-key.txt <date and time>.dump.age > restore.dump
   ```

3. **Check development's version**, the target:

   ```bash
   read -rs DATABASE_URL && export DATABASE_URL     # paste development's string, then Enter; nothing shows
   psql "$DATABASE_URL" -tA -c 'SHOW server_version'
   ```

   If it is older than preview's, restore into a Postgres on your Mac
   instead (`brew install postgresql@<preview's major>`).
4. **An empty database** in development's project, then the restore into it,
   with a `pg_restore` of at least preview's major (macOS ships none:
   `brew install postgresql@<major>`):

   ```bash
   psql "$DATABASE_URL" -c 'CREATE DATABASE restore_check'
   read -rs RESTORE_URL && export RESTORE_URL       # the same string with restore_check as the database name, before any ?
   pg_restore --no-owner --no-acl -d "$RESTORE_URL" restore.dump
   ```

5. **Read a recipe you added before the copy's date:**

   ```bash
   psql "$RESTORE_URL" -c 'SELECT title, created_at FROM recipe ORDER BY created_at DESC LIMIT 5'
   ```

6. **Clean up:** `psql "$DATABASE_URL" -c 'DROP DATABASE restore_check'`,
   `unset DATABASE_URL RESTORE_URL`, and delete `restore.dump`,
   `backup-key.txt` and the downloaded copy.

Record on the pull request or issue that it worked, how old the copy was and
how long the restore took, with no address or data.

## Reading a run

The **Actions** tab, workflow **Deploy**. A run's graph has five boxes:
`Checks` (open it to see the seven jobs), `Deploy to preview`,
`Deploy web to preview`, `Deploy to production` and
`Deploy web to production`.

- **Green through the end:** all four Workers are deployed, and each answered
  its check. The last line of each API job is
  `OK <address> (<environment>): /health, /wake, an unknown route and /login/session answer as specified`,
  and of each web job
  `OK <address> (<environment>): /en, /es, their health pages and / answer as specified`.
- **Red in `Checks`:** nothing was deployed. Every deploy job shows as
  skipped. Fix it with a pull request, like any red CI.
- **Red at `wrangler deploy`:** that environment wasn't changed. Usually the
  token: expired, revoked, or missing from that environment.
- **Red at the smoke:** see below.

Runs never overlap. While one runs, the next waits; a third push while one
waits replaces the waiting run, which never started. A run in progress is
never cancelled.

## Reading the logs

Each deployed Worker keeps what it logs in Workers Logs, set by the
`observability` block in its `wrangler.jsonc`
([why](adr/2026-11-25-logs-in-workers-logs.md)). In the Cloudflare dashboard:
**Workers & Pages**, select the Worker, then **Observability**
([Cloudflare's page](https://developers.cloudflare.com/workers/observability/logs/workers-logs/#view-logs-from-the-dashboard)).

- **What is kept.** Production keeps only the lines our code logs. In the
  API: an unexpected error, with the request's method and path, and a
  database that timed out or couldn't be reached. In the web app: a page that
  failed to load, and a failed wake. Preview also keeps a line per request,
  with the request and the response, which is where a slow or failed request
  in a run can be read. Our code never logs an email address, a sign-in code,
  a cookie or a session token.
- **The daily ceiling on codes.** When the app reaches it, one line, once per
  window: `The ceiling of 40 sign-in codes a day is reached; no more are sent
  until its window ends.` It holds no address.
- **The daily cron.** Where the login runs, its one line is
  `Deleted expired login rows: request limits <n>, codes <n>, sessions <n>`,
  or `Deleting expired login rows failed:` with the error. Where it doesn't,
  production for now, it logs nothing. Preview also shows one line per run,
  written by Cloudflare like the line per request: that is the run happening,
  not the deletion.
- **How long, and how much.** Until 30 November 2026, on Workers Free,
  200,000 lines a day, each kept 3 days. From 1 December 2026 the account's
  Free allowance is 0.5 GB a day of logs and traces together, each kept seven
  days. Once the day's allowance is used, nothing more is kept until 00:00 UTC
  ([Cloudflare's pricing](https://developers.cloudflare.com/observability/pricing/)).
  Those are Workers Free's; on Workers Paid, which the account moves to for
  the login (section 7), the same page gives Paid's. Both can change: check
  the pages before relying on them.

Logs aren't read live here: for that, `wrangler tail` still works, run by the
owner.

## When the smoke fails

The smoke's `FAIL` lines say which route answered what.

- **On preview:** production wasn't touched, and its job shows as skipped.
  Preview runs the failing build until the next deploy. Fix it with a pull
  request; its merge deploys again.
- **On production:** the build is live and failing. Nothing rolls back on its
  own. Either roll back in the Cloudflare dashboard, **Workers & Pages >**
  the Worker **> Deployments**, the three-dot menu on the last good version,
  **Rollback**
  ([Cloudflare's page](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/)),
  or merge a revert, which deploys through the same chain.

If `/health` names the wrong environment, as in
`/health answered environment "production"; expected "preview"`, the Worker at
`API_URL` is up but belongs to the other environment, so this job's Worker
wasn't checked. Fix `API_URL` in that GitHub environment and re-run the job.

If `/wake` answers 503, the Worker is up but didn't reach its database:

- **`The database could not be reached.`**: check that environment's
  Hyperdrive id in `apps/api/wrangler.jsonc`, and that its Neon project and
  Hyperdrive configuration exist.
- **`The database did not answer within 5 seconds.`**: in the Neon console,
  check whether the project's compute is suspended because the month's
  CU-hours ran out. A database waking from sleep takes about a second, well
  inside the limit.

If `/login/session` answers 404 on preview, the login didn't mount there:
check `loginRunsIn` in `apps/api/src/login/login-environments.ts`. If it
answers 401 on production, the login is on where it shouldn't be: roll back as
above. If the API Worker didn't start at all, its error names the missing
setting: set it as section 7 says, then re-run the job.

If the smoke can't reach the address at all, check `API_URL` in that
environment first. A new Custom Domain's DNS record and certificate can take
a moment to answer: re-run that job before concluding anything.

## When a web check fails

Its `FAIL` lines say which address answered what.

- **`/en/health doesn't show the status ok; it says "…"`** quotes the page's own
  message. "The API cannot be reached" or "answered with an error" means the
  web Worker is up but its binding to the API isn't answering as it should:
  check that the API's job for that environment is green, and the `services`
  entry for that environment in `apps/web/wrangler.jsonc`.
- **`shows the environment "production"; expected "preview"`**: the binding
  points to the other environment's API. Fix `apps/web/wrangler.jsonc` with a
  pull request.
- **`could not reach`**, or a 404 on every address: check `WEB_URL` in that
  GitHub environment first. A new Custom Domain's DNS record and certificate
  can take a moment to answer: re-run the job before concluding anything.
- **`/en answered 500; expected 200`**, or any other status, on a home: the
  web Worker failed to render it; the job's log has the error.
- **`has no X-Robots-Tag: noindex`**: `INDEXING` in that environment's block of
  `apps/web/wrangler.jsonc` doesn't match the check's list.

What a red web job stops:

- **On preview:** both production jobs are skipped, the API's included.
  Preview's web runs the failing build until the next deploy.
- **On production:** the build is live and failing. Roll back the Worker
  `paste-and-taste-web-production` in the dashboard, as for the API above, or
  merge a revert.

## Trying the deployed path locally

`pnpm -C apps/web dev` calls the API over HTTP at `API_URL`. To run the
binding path, as deployed, on your machine (nothing is sent to Cloudflare),
first copy your development string for the preview environment:
`wrangler dev --env preview` reads `apps/api/.env.preview`, not `.env`. It
holds the development database's string, never preview's, and git ignores
it too:

```bash
cp apps/api/.env apps/api/.env.preview
```

The login runs there as on preview, so the API refuses to start unless
`.env.preview` holds `BETTER_AUTH_SECRET` and `RESEND_API_KEY`. The copy
brings both when `.env` has them, and then a code asked for there goes by
real email. The passkey belongs to `preview.pasteandtaste.app`, so it can't
be tried on `localhost`; the code can.

Then:

```bash
CLOUDFLARE_ENV=preview pnpm -C apps/web build
# terminal 1
CLOUDFLARE_DEV_REGISTRY_PATH=/tmp/pt-registry pnpm -C apps/api exec wrangler dev --env preview
# terminal 2
CLOUDFLARE_DEV_REGISTRY_PATH=/tmp/pt-registry pnpm -C apps/web exec vite preview
# terminal 3
pnpm -C apps/web smoke http://localhost:4173 preview
```

The shared `CLOUDFLARE_DEV_REGISTRY_PATH` is what lets the two find each
other: wrangler and the Vite plugin otherwise keep their local registries in
different folders. It was observed, not documented. Stopping the API means
ending the whole `wrangler dev` (Ctrl+C in its terminal): its Worker keeps
answering the binding while any of its processes runs.

## Deploying again without a new commit

On the run's page, **Re-run all jobs**. It deploys that run's commit, so
re-running an old run puts old code live. To redeploy what is on `main`,
re-run its latest run. The workflow can't be started by hand from a branch.
