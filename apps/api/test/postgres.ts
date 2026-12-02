import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";

export type TestPostgres = {
  connectionString: string;
  // Applies the migrations after the tag given to startTestPostgres.
  migrateRest: () => Promise<void>;
  stop: () => Promise<void>;
};

const MIGRATIONS = new URL("../drizzle", import.meta.url).pathname;

// A real Postgres for the tests, with no account and no network: PGlite runs
// in this process, and the socket server speaks the wire protocol on a free
// local port, so the code under test connects with the real `pg` client.
// It starts with the committed migrations applied, so every test that uses it
// also proves they work.
// maxConnections stays above 1: the server forgets a closed connection only on
// the next tick, and a request right after another would be refused.
// Given a migration's tag, it stops after that one, so a test can write rows
// in the older shape before migrateRest() converts them.
export async function startTestPostgres(upTo?: string): Promise<TestPostgres> {
  const db = await PGlite.create();
  const server = new PGLiteSocketServer({ db, host: "127.0.0.1", port: 0, maxConnections: 10 });
  await server.start();
  const connectionString = `postgres://postgres@${server.getServerConn()}/postgres`;

  async function migrateFrom(folder: string) {
    const client = new Client({ connectionString });
    await client.connect();
    await migrate(drizzle(client), { migrationsFolder: folder });
    await client.end();
  }

  if (upTo) {
    const folder = migrationsUpTo(upTo);
    await migrateFrom(folder);
    rmSync(folder, { recursive: true });
  } else {
    await migrateFrom(MIGRATIONS);
  }

  return {
    connectionString,
    // Drizzle's migrator applies each migration newer than the last one the
    // database has, as `db:migrate` does on a real database.
    migrateRest: () => migrateFrom(MIGRATIONS),
    stop: async () => {
      await server.stop();
      await db.close();
    },
  };
}

// A copy of the migrations whose journal ends at the tag, in a temporary folder.
function migrationsUpTo(tag: string): string {
  const folder = mkdtempSync(join(tmpdir(), "migrations-"));
  cpSync(MIGRATIONS, folder, { recursive: true });
  const journalFile = join(folder, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalFile, "utf8")) as { entries: { tag: string }[] };
  const last = journal.entries.findIndex((entry) => entry.tag === tag);
  if (last === -1) throw new Error(`No migration is tagged ${tag}.`);
  journal.entries = journal.entries.slice(0, last + 1);
  writeFileSync(journalFile, JSON.stringify(journal));
  return folder;
}
