<p align="center">
  <img src="docs/design/food/tomato.svg" width="56" alt="">
  <img src="docs/design/food/garlic.svg" width="56" alt="">
  <img src="docs/design/food/lemon.svg" width="56" alt="">
  <img src="docs/design/food/aubergine.svg" width="56" alt="">
  <img src="docs/design/food/mushroom.svg" width="56" alt="">
</p>

# Paste & Taste

Hi! This is the source of Paste & Taste, an app I'm building to save a recipe
shared on Instagram, YouTube or any web page, keep it in one clean format, and
cook from it. It's social only among friends: no followers, nobody becomes
famous, and whoever keeps a recipe gets their own copy.

I'm building it in the open with Claude Code, under written rules, and it's
also how I'm learning: every task names the concept it practises.

> **Being built, not launched.** [pasteandtaste.app](https://pasteandtaste.app)
> shows a holding page. What's below runs in development and on a preview
> deployment, with sign-up by invitation.

<table>
  <tr>
    <td><img src="docs/screenshots/01-sign-in.png" width="240" alt="The sign-in screen on a phone: an email field, a button that sends a code, and signing in with a passkey."></td>
    <td><img src="docs/screenshots/02-my-recipes.png" width="240" alt="Mis recetas on a phone: five made-up recipes, each with its food drawing, and the bottom navigation."></td>
    <td><img src="docs/screenshots/03-recipe.png" width="240" alt="A made-up recipe on a phone: its drawing, its servings and time, its ingredients and its steps."></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/04-recipe-form.png" width="240" alt="The form for editing a recipe on a phone: its title, its icon, servings and time, where it came from, and its ingredients."></td>
    <td><img src="docs/screenshots/05-account.png" width="240" alt="The account page on a phone: the made-up address, the language, privacy, signing out and deleting the account."></td>
  </tr>
</table>

<sub>Made-up data, taken by `pnpm -C apps/web readme-screenshots`.</sub>

## What works today

- **Sign in without a password:** a six-digit code by email, and a passkey for
  the next times if you want one. Tick "Keep me signed in" and the session
  lasts 90 days from its last use; otherwise it ends when you close the
  browser, or after a day.
- **Your recipes:** list, open, add by hand, edit and delete them, on phone
  screens with a bottom navigation. Time and servings are numbers, and each
  recipe has an icon, a food drawing on its own tile: one you choose, or one
  guessed from its main ingredient.
- **Delete your account** with everything in it, from the account page your
  initial at the top right opens, after a question; a session older than a
  day signs in again first.
- **A privacy page** that says what is kept, for how long and why.
- **Spanish and English** from day one: every page has an address in each,
  `/es/…` and `/en/…`.

Next comes the import: one tap from an Instagram post, its video and carousel
included. Then the native app, then friends, groups and sharing.
[`docs/roadmap.md`](docs/roadmap.md) has the order and each phase's state, and
[`docs/product.md`](docs/product.md) what the app must do.

## How a page reaches you

```mermaid
flowchart LR
  B([Your browser]) --> W[Web app]
  W -- "wake" --> A[API]
  W -- "typed call" --> A
  A --> D[(Your recipes)]
  A -. "sign-in code" .-> E([Your inbox])
```

| Step | In plain words | For developers |
| --- | --- | --- |
| 1. You open a page | The app's server builds the page in your language before it reaches you. | TanStack Start on a Cloudflare Worker, rendered on the server at `/en` or `/es`. |
| 2. The database wakes | The free database sleeps when nobody uses it, so every page sends it a tiny request first. | `/wake` on every page load. In the spike, Neon's first read after a sleep went from a median of about 920 ms to 189 ms. |
| 3. The page asks the API | The web app talks to the API in one agreed format, so neither can drift from the other. | `packages/api-client`, generated from the API's OpenAPI document, over a Service binding; the server relays your cookie. |
| 4. The API checks it's you | Your session says who you are; without one, you see the sign-in. | Better Auth behind the API's own routes, with its own limits. |
| 5. Your recipes come back | Only yours, from the database. | Hono on a Worker, Drizzle, Postgres on Neon through Hyperdrive. |

## How a change is built

```mermaid
flowchart TB
  subgraph plan [Before any code]
    direction LR
    I[Issue] --> P[Plan] --> R[Plan review]
  end
  subgraph build [Building it]
    direction LR
    T[Test first] --> C[Code] --> H[Checks and docs]
  end
  subgraph ship [Shipping it]
    direction LR
    PR[Pull request] --> CR[Second review] --> M[I merge] --> D[Deploy]
  end
  plan --> build --> ship
```

| Step | In plain words | For developers |
| --- | --- | --- |
| 1. The task | I write each task as a GitHub issue that says what "done" means, in checks anyone can run. | [`task.md`](.github/ISSUE_TEMPLATE/task.md): Goal, Out of scope, Done when, Plan review, What this practises. |
| 2. The plan | A Claude Code session writes its plan on the issue before any code: each file, each test, each open choice. | `/implement-issue <N>`, in its own git worktree. |
| 3. The plan's review | A reviewer AI checks that every "done" has its proof. Plans that touch login, data or deploys wait for me. | The `plan-reviewer` subagent; `Plan review: owner`. |
| 4. Test first | Each test is written first and seen failing for the right reason. | Vitest; database tests on PGlite, a Postgres that runs inside the test; browser tests in Playwright's Chromium, the built app against the real API code. |
| 5. Checks and docs | Everything CI runs passes, and every doc the change made untrue is fixed. | `/handoff`: `pnpm verify`, and `pnpm test:browser` when the web app changes. |
| 6. The pull request | It goes to GitHub, where eight checks run again. | `/ship-pr`: Hook tests, Biome, knip, Contract, Typecheck, Tests, Backup dry run, Browser tests. |
| 7. The second review | Another Claude reviews it, runs it, and often breaks the code on purpose to see that the tests notice. | A review that starts with `Verdict:`, with the commands it ran. |
| 8. I merge | Only I accept a change. | Agents never merge or push to `main`. |
| 9. It deploys | Every merge goes to preview and is checked, then to production and is checked again. | GitHub Actions: a deploy and a smoke test per environment ([the guide](docs/deploying-the-api.md)). |

[`AGENTS.md`](AGENTS.md) has the rules every session follows, and
[`.claude/README.md`](.claude/README.md) explains the rules, hooks, skills and
reviewer.

## Choices that started as constraints

- **No password.** The API ran on Cloudflare's free plan, which allows 10 ms
  of CPU per request. Hashing a password took a median of 88 to 158 ms, and
  Cloudflare cut 32 of 120 such requests. A code by email and a passkey fit,
  so there is no password at all
  ([the record](docs/adr/2026-11-25-login-without-a-password.md)).
- **A wake request.** Neon's free database sleeps after 5 idle minutes and
  can't be told not to. Instead of paying for one that never sleeps, every
  page wakes it before you need it
  ([the record](docs/adr/2026-11-25-database-host-and-drizzle.md)).
- **One contract for two apps.** The web app and the future native app call
  the same API. Its routes declare their input and output with zod, the API
  writes an OpenAPI document from them, the client's types come from that
  document, and CI fails if either is stale
  ([the record](docs/adr/2026-11-16-api-contract-from-openapi.md)).
- **Prototypes before promises.** Reading an Instagram post with one tap is
  the requirement least sure to be possible, so throwaway code in
  [`prototypes/`](prototypes) measured it, and the AI that turns a post into a
  recipe, before anything was built on either
  ([the figures](docs/research/instagram-reading.md)).
- **Changing a column under a running app.** Time and servings went from text
  to numbers in steps: add the new columns, copy, then drop the old ones, so
  the deployed code never meets a column it doesn't expect.
- **No cookie banner.** There are no analytics, advertising or tracking
  cookies, only the app's own: the login's, and a mark that a passkey was used
  in this browser, which says nothing about who you are
  ([the record](docs/adr/2026-12-03-a-mark-that-a-passkey-was-used-here.md)).
  Staying signed in for 90 days is a box you tick
  ([the record](docs/adr/2026-11-24-staying-signed-in.md)).

Every choice like these has a short record, with the options that lost, in
[`docs/adr/`](docs/adr/README.md).

## The stack

| | |
| --- | --- |
| [`apps/web`](apps/web) | React 19 and TanStack Start, Tailwind CSS 4 from one tokens file, light and dark |
| [`apps/api`](apps/api) | Hono on Cloudflare Workers, one module per feature; Better Auth; Drizzle |
| [`packages/api-client`](packages/api-client) | The typed client, generated from `apps/api/openapi.json` |
| Data | Postgres on Neon, through Hyperdrive |
| Email | Resend, for the sign-in code; Cloudflare, for the owner's alert when one fails |
| Tooling | pnpm workspaces with a version catalog, Turborepo, Biome, knip, Vitest, lefthook |

## Running it locally

You need the Node and pnpm versions pinned in `.node-version` and
`package.json`. The API needs a Postgres database and a secret in
`apps/api/.env`: sections
[4](docs/deploying-the-api.md#4-the-databases-neon-and-hyperdrive) and
[5](docs/deploying-the-api.md#5-the-login-and-the-recipes-in-development) of
the deploy guide set them up. Without a Resend key, the sign-in code is
printed in the API's terminal.

```bash
pnpm install              # dependencies, and the pre-commit hook
pnpm -C apps/api dev      # the API, localhost:8787
pnpm -C apps/web dev      # the web app, localhost:5173
pnpm verify               # everything CI runs
```

| Command | What it does |
| --- | --- |
| `pnpm check` | Biome, then typecheck |
| `pnpm test` | Tests in every workspace |
| `pnpm knip` | Unused files, exports and dependencies |
| `pnpm contract:check` | The OpenAPI document and the client's types are up to date |
| `pnpm -C apps/api db:generate` | A migration from the schema |
| `pnpm -C apps/api smoke <address> [environment]` | Checks a running API |
| `pnpm -C apps/web smoke <address> <environment>` | Checks a running web app |
| `pnpm -C apps/web readme-screenshots` | Takes the screenshots above again, with made-up data |
| `bash .claude/hooks/tests/run.sh` | Tests for the Claude Code hooks |

## Docs

| Doc | What it holds |
| --- | --- |
| [`docs/product.md`](docs/product.md) | What the app must do |
| [`docs/roadmap.md`](docs/roadmap.md) | The order of the work |
| [`DESIGN.md`](DESIGN.md) | How the app looks, with its drawings in [`docs/design/`](docs/design) |
| [`GLOSSARY.md`](GLOSSARY.md) | One word for each of the app's concepts |
| [`docs/adr/`](docs/adr/README.md) | Every decision, and what is not decided yet |
| [`docs/deploying-the-api.md`](docs/deploying-the-api.md) | Setting up and reading the deploys |
| [`docs/research/`](docs/research) | The prototypes' measurements |

## Licence

None yet, so all rights are reserved for now.
