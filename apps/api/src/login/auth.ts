import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { passkey as passkeyPlugin } from "@better-auth/passkey";
import { betterAuth } from "better-auth";
import { emailOTP } from "better-auth/plugins/email-otp";
import type { Database } from "../database/database.ts";
import { authAccount, passkey, session, user, verification } from "../database/schema.ts";
import { deleteAccountLeftovers } from "./account-leftovers.repository.ts";
import type { Outbox } from "./outbox.ts";
import { rememberMeHook } from "./remember-me.ts";

const DAY_SECONDS = 24 * 60 * 60;

// The adapter finds a model as schema[modelName], so the renamed account
// model is under its table's name.
const AUTH_SCHEMA = { user, session, verification, passkey, auth_account: authAccount };

export type AuthSettings = {
  secret: string;
  baseURL: string;
  passkeyRpId: string;
  passkeyOrigin: string;
  outbox: Outbox;
};

// One Better Auth instance for one request. Never hoist it to module scope or
// share it: it holds the request's database client, and a client shared
// between requests leaves the next ones hung on Workers
// (docs/adr/2026-11-25-database-host-and-drizzle.md).
export function createAuth(db: Database, settings: AuthSettings) {
  return betterAuth({
    baseURL: settings.baseURL,
    secret: settings.secret,
    database: drizzleAdapter(db, { provider: "pg", schema: AUTH_SCHEMA }),
    account: { modelName: "auth_account" },
    // Ticked "Mantener la sesión iniciada": 90 days from the last use, renewed
    // when used more than a day after the last renewal
    // (docs/adr/2026-11-25-a-remembered-session-lasts-90-days.md).
    // freshAge is Better Auth's default, written out so an upgrade can't change
    // it: deleting an account and registering a passkey need a session that
    // started within it. Renewal doesn't move a session's start.
    session: { expiresIn: 90 * DAY_SECONDS, updateAge: DAY_SECONDS, freshAge: DAY_SECONDS },
    user: {
      deleteUser: {
        enabled: true,
        // Runs after the session and its freshness are checked and before any
        // row is deleted, so a failure here leaves the account whole for the
        // user to retry. Deleting these after Better Auth's own would leave
        // them for good when it failed, with no account left to retry from.
        beforeDelete: (user) => deleteAccountLeftovers(db, user),
      },
    },
    hooks: { after: rememberMeHook },
    // The app's own limiter replaces this one: auth.api calls skip it anyway.
    rateLimit: { enabled: false },
    telemetry: { enabled: false },
    // A session keeps no IP address and no browser: the app never reads them
    // (docs/adr/2026-12-02-sessions-keep-no-ip-or-browser.md). Better Auth
    // writes "" when it has none; null is what migration 0007 leaves in older
    // sessions. Its own reader of the IP, the rate limiter, is off above.
    advanced: { ipAddress: { disableIpTracking: true } },
    databaseHooks: {
      session: {
        create: {
          before: async (session) => ({ data: { ...session, ipAddress: null, userAgent: null } }),
        },
      },
    },
    plugins: [
      emailOTP({
        // Better Auth's defaults, written out so an upgrade can't change them.
        otpLength: 6,
        expiresIn: 300,
        allowedAttempts: 3,
        // Encrypted with the secret. "hashed" is an unsalted SHA-256, which
        // anyone who reads the row reverses by trying the 10^6 codes.
        storeOTP: "encrypted",
        // Only kept for the route to send: see outbox.ts for why.
        sendVerificationOTP: async ({ email, otp }) => {
          settings.outbox.put(email, otp);
        },
      }),
      // The passkey belongs to rpID; the browser runs the ceremony on the web
      // app's page, so that page's address is the origin, not the API's.
      passkeyPlugin({
        rpID: settings.passkeyRpId,
        rpName: "Paste & Taste",
        origin: settings.passkeyOrigin,
      }),
    ],
  });
}
