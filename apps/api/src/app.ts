import { OpenAPIHono } from "@hono/zod-openapi";
import { type AppConfig, ConfigError, parseConfig } from "./config/config.schema.ts";
import { type DatabaseSource, type WithDatabase, withDatabase } from "./database/database.ts";
import { loggableError } from "./errors/loggable-error.ts";
import { notFound, onError } from "./errors/problem-details.ts";
import { healthRoutes } from "./health/health.routes.ts";
import { type CodeSender, chooseCodeSender } from "./login/code-sender.ts";
import { deleteExpiredLoginRows } from "./login/expired-rows.repository.ts";
import { loginRoutes } from "./login/login.routes.ts";
import { loginRunsIn } from "./login/login-environments.ts";
import { createRequestLimiter, LIMITS } from "./login/request-limiter.ts";
import { createSessionReader } from "./login/session-reader.ts";
import { createWithAuth } from "./login/with-auth.ts";
import { createPostgresRecipesRepository } from "./recipes/postgres-recipes.repository.ts";
import { recipesRoutes } from "./recipes/recipes.routes.ts";
import { createRecipesService } from "./recipes/recipes.service.ts";
import { wakeRoutes } from "./wake/wake.routes.ts";
import {
  type AlertEmailBinding,
  type AlertSender,
  chooseAlertSender,
} from "./webhooks/alert-sender.ts";
import { webhooksRoutes } from "./webhooks/webhooks.routes.ts";

// The path other workspaces import to build the app (package.json, "./app"),
// so what they need to call createApp is exported from here. The other,
// "./login-environments", is only where the login runs.
export { type DatabaseSource, noDatabase } from "./database/database.ts";

// What a caller may choose instead of the default. Tests pass a sender that
// keeps the codes, a daily ceiling on codes and an alert sender of their own;
// everywhere else the default applies. The Worker passes its send_email
// binding, which only src/worker.ts reads.
type AppOptions = {
  codeSender?: CodeSender;
  codesPerDay?: number;
  alertSender?: AlertSender;
  alertEmail?: AlertEmailBinding | undefined;
};

// The composition root, with createScheduledWork below for the cron: the
// only places that read the raw variables or create a dependency. Everything a module needs is created here and passed
// to it. The database is required: an application built without one is a
// mistake typecheck should catch, so callers that never use it pass
// noDatabase.
export function createApp(
  variables: unknown,
  database: DatabaseSource,
  options: AppOptions = {},
): OpenAPIHono {
  const config = parseConfig(variables);
  const withThisDatabase: WithDatabase = (work) => withDatabase(database, work);

  const app = new OpenAPIHono();
  app.route("/health", healthRoutes({ config }));
  app.route("/wake", wakeRoutes({ withDatabase: withThisDatabase }));
  // In preview and production /login/* and /recipes/* are the usual 404.
  if (loginIsMounted(config)) {
    if (config.APP_ENV !== "development") requireLoginSettings(config);
    const withAuth = createWithAuth({
      withDatabase: withThisDatabase,
      settings: {
        secret: config.BETTER_AUTH_SECRET,
        passkeyRpId: config.PASSKEY_RP_ID,
        passkeyOrigin: config.PASSKEY_ORIGIN,
      },
    });
    app.route(
      "/login",
      loginRoutes({
        withAuth,
        requestLimiter: createRequestLimiter(),
        codeSender: options.codeSender ?? chooseCodeSender(config),
        // A missing value fails closed.
        signUp: config.SIGN_UP ?? "invited",
        codesPerDay: { ...LIMITS.codesPerDay, max: options.codesPerDay ?? LIMITS.codesPerDay.max },
      }),
    );
    // What Resend says about the sign-in emails, where they are sent from.
    app.route(
      "/webhooks",
      webhooksRoutes({
        secret: config.RESEND_WEBHOOK_SECRET,
        alertSender: options.alertSender ?? chooseAlertSender(config, options.alertEmail),
      }),
    );
    // A user's recipes need a session, so they run where the login does.
    app.route(
      "/recipes",
      recipesRoutes({
        service: createRecipesService(createPostgresRecipesRepository(withThisDatabase)),
        currentUser: createSessionReader(withAuth),
      }),
    );
  }

  app.notFound(notFound);
  app.onError(onError);
  return app;
}

// Where the login runs is one rule, which the web app reads too. The routes
// and the scheduled run both ask here, so they can't drift apart.
function loginIsMounted(config: AppConfig): boolean {
  return loginRunsIn(config.APP_ENV);
}

// Deployed, a login without its settings would answer 503 to every sign-in,
// so the Worker refuses to start instead, naming each one missing. Development
// starts without them: it prints the code, and a login route answers 503
// naming what is missing, so a local run with no secret still serves /health.
const DEPLOYED_LOGIN_SETTINGS = [
  "BETTER_AUTH_SECRET",
  "RESEND_API_KEY",
  "PASSKEY_RP_ID",
  "PASSKEY_ORIGIN",
  "RESEND_WEBHOOK_SECRET",
  "ALERT_EMAIL_TO",
] as const;

function requireLoginSettings(config: AppConfig): void {
  const missing = DEPLOYED_LOGIN_SETTINGS.filter((name) => !config[name]);
  if (missing.length === 0) return;
  throw new ConfigError(
    `The login runs in ${config.APP_ENV} and needs ${missing.join(", ")}: set each one for that environment (docs/deploying-the-api.md).`,
  );
}

// What the Worker's daily Cron Trigger runs: deletes the login's expired rows
// (docs/adr/2026-11-25-how-long-login-rows-live.md). Where the login isn't
// mounted it returns at once, without opening a database client, so the cron
// never wakes a database whose tables may not exist.
export function createScheduledWork(
  variables: unknown,
  database: DatabaseSource,
): (now?: Date) => Promise<void> {
  const config = parseConfig(variables);
  if (!loginIsMounted(config)) return async () => {};

  return async (now = new Date()) => {
    try {
      const deleted = await withDatabase(database, (db) => deleteExpiredLoginRows(db, now));
      // Counts only: never a key, an address, a code or a token.
      console.log(
        `Deleted expired login rows: request limits ${deleted.requestLimits}, codes ${deleted.codes}, sessions ${deleted.sessions}`,
      );
    } catch (error) {
      console.error(`Deleting expired login rows failed: ${loggableError(error)}`);
      // Rethrown, so Cloudflare records the run as failed.
      throw error;
    }
  };
}
