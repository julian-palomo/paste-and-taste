import { eq } from "drizzle-orm";
import type { Database } from "../database/database.ts";
import { passkey } from "../database/schema.ts";

// Whether the user has a passkey, so the web app offers one only to an
// account that has none. One row is enough: passkey_user_id_idx finds it.
export async function hasPasskey(db: Database, userId: string): Promise<boolean> {
  const rows = await db
    .select({ id: passkey.id })
    .from(passkey)
    .where(eq(passkey.userId, userId))
    .limit(1);
  return rows.length > 0;
}
