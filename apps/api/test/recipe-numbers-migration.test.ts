import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestPostgres, type TestPostgres } from "./postgres.ts";

// The migrations that turn a recipe's time and servings from text into whole
// numbers, run over rows written in the older shape: what each text becomes.
// Anything not read becomes null.

const TIMES: [string | null, number | null][] = [
  ["45", 45],
  ["45 min", 45],
  ["45min", 45],
  ["45 mins", 45],
  ["45 minutos", 45],
  ["45 minutes", 45],
  ["1 h", 60],
  ["1h", 60],
  ["1 hora", 60],
  ["2 horas", 120],
  ["1 hour", 60],
  ["2 hours", 120],
  ["1 h 20 min", 80],
  ["1h20min", 80],
  ["1 hora 20 minutos", 80],
  ["1 h y 20 min", 80],
  ["1 hour and 20 minutes", 80],
  [" 1 Hora ", 60],
  ["0", null],
  ["unos 40 min", null],
  ["40-50 min", null],
  ["1,5 h", null],
  ["toda la noche", null],
  ["12345 min", null],
  [null, null],
];

const SERVINGS: [string | null, number | null][] = [
  ["4", 4],
  ["4 personas", 4],
  ["4 raciones", 4],
  ["4 porciones", 4],
  ["para 4", 4],
  ["para 4 personas", 4],
  ["4 servings", 4],
  ["4 people", 4],
  ["serves 4", 4],
  [" Para 4 Personas ", 4],
  ["0", null],
  ["4-6", null],
  ["4 a 6", null],
  ["una familia", null],
  ["12345", null],
  [null, null],
];

let postgres: TestPostgres;
let read: Map<string, { time: number | null; servings: number | null }>;

beforeAll(async () => {
  postgres = await startTestPostgres("0003_curly_imperial_guard");
  const client = new Client({ connectionString: postgres.connectionString });
  await client.connect();
  await client.query(
    "insert into \"user\" (id, name, email) values ('cook', 'Cook', 'cook@example.com')",
  );
  const rows = [
    ...TIMES.map(([time], i) => [`time ${i}`, time, null]),
    ...SERVINGS.map(([servings], i) => [`servings ${i}`, null, servings]),
  ];
  for (const [title, time, servings] of rows) {
    await client.query(
      `insert into recipe (copy_owner_id, title, language, time, servings, ingredients, steps, created_at, updated_at)
       values ('cook', $1, 'es', $2, $3, '[]', '[]', now(), now())`,
      [title, time, servings],
    );
  }

  await postgres.migrateRest();

  const { rows: after } = await client.query<{
    title: string;
    time_minutes: number | null;
    servings_count: number | null;
  }>("select title, time_minutes, servings_count from recipe");
  await client.end();
  read = new Map(
    after.map((row) => [row.title, { time: row.time_minutes, servings: row.servings_count }]),
  );
}, 30_000);

afterAll(async () => {
  await postgres.stop();
});

describe("the migration of a recipe's time and servings", () => {
  it.each(TIMES.map(([text, minutes], i) => [text, minutes, i] as const))(
    "reads the time %j as %j minutes",
    (_, minutes, i) => {
      expect(read.get(`time ${i}`)?.time).toBe(minutes);
    },
  );

  it.each(SERVINGS.map(([text, number], i) => [text, number, i] as const))(
    "reads the servings %j as %j",
    (_, number, i) => {
      expect(read.get(`servings ${i}`)?.servings).toBe(number);
    },
  );

  it("drops the text columns", async () => {
    const client = new Client({ connectionString: postgres.connectionString });
    await client.connect();
    const { rows } = await client.query<{ column_name: string }>(
      "select column_name from information_schema.columns where table_name = 'recipe' and column_name in ('time', 'servings')",
    );
    await client.end();

    expect(rows).toEqual([]);
  });
});
