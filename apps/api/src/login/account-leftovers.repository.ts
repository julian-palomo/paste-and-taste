import { eq, or, sql } from "drizzle-orm";
import type { Database } from "../database/database.ts";
import { requestLimit, verification } from "../database/schema.ts";
import { uninvite } from "./invited-address.repository.ts";
import { LIMITS } from "./request-limiter.ts";

// The rows that name a user and that no foreign key ties to them, so
// deleting the user leaves them behind. Better Auth deletes the user, their
// sessions and auth accounts; the cascade takes passkeys and recipes. A table
// that names a user without a foreign key adds its delete here.
export async function deleteAccountLeftovers(
  db: Database,
  user: { id: string; email: string },
): Promise<void> {
  const email = user.email.toLowerCase();
  // A pending sign-in code is under `sign-in-otp-<address>` (Better Auth's
  // email OTP). A passkey challenge, registration or a sign-in asked for with a
  // session, keeps the user's id inside its JSON value. strpos, not LIKE, so
  // nothing in the id is read as a pattern.
  await db
    .delete(verification)
    .where(
      or(
        eq(verification.identifier, `sign-in-otp-${email}`),
        sql`strpos(${verification.value}, ${user.id}) > 0`,
      ),
    );
  await db
    .delete(requestLimit)
    .where(eq(requestLimit.key, `${LIMITS.codePerAddress.name}:${email}`));
  // Normally gone at the first sign-in, unless the address was invited again.
  await uninvite(db, email);
}
