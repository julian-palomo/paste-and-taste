// Usage: pnpm -C prototypes/web-page marks <absolute folder>
// Reads the owner's filled marks.csv and the separate marks-key.csv, and
// prints how many split lines are right, in total, by language, by rule and
// by what the line holds. The owner marks blind; only this command joins the
// sheet to its key.

import { join } from "node:path";
import { fail, outsideRepo, share, table } from "./cli.ts";
import { readCsv } from "./csv.ts";
import { FEATURES } from "./to-app-shape.ts";

const USAGE = "Usage: pnpm -C prototypes/web-page marks <absolute folder>";
const [folderArg, ...extra] = process.argv.slice(2);
if (extra.length > 0) fail(USAGE);
const folder = outsideRepo(folderArg, USAGE);

type Key = { language: string; rule: string; features: string[] };
const key = new Map<string, Key>();
for (const [row, , , language = "?", rule = "?", features = ""] of await readCsv(
  join(folder, "marks-key.csv"),
)) {
  if (row) key.set(row, { language, rule, features: features.split(" ").filter(Boolean) });
}

type Marked = Key & { right: boolean };
const marked: Marked[] = [];
for (const cells of await readCsv(join(folder, "marks.csv"))) {
  const row = cells[0] ?? "";
  const mark = (cells[5] ?? "").toLowerCase();
  if (mark !== "right" && mark !== "wrong")
    fail(`marks.csv row ${row}: the mark must be right or wrong`);
  const found = key.get(row);
  if (!found) fail(`marks.csv row ${row} is not in the key`);
  marked.push({ ...found, right: mark === "right" });
}

console.log(`Date: ${new Date().toISOString()}`);
console.log(`Place: this machine, from marks.csv and marks-key.csv; no request`);
console.log(`Marked: ${marked.length} lines\n`);

const line = (label: string, own: Marked[]) => [
  label,
  own.length,
  share(own.filter((entry) => entry.right).length, own.length),
];

table(["Lines", "Marked", "Right"], [line("all", marked)]);
table(
  ["Language", "Marked", "Right"],
  [...new Set(marked.map((entry) => entry.language))].sort().map((language) =>
    line(
      language,
      marked.filter((entry) => entry.language === language),
    ),
  ),
);
table(
  ["Rule", "Marked", "Right"],
  [...new Set(marked.map((entry) => entry.rule))].sort().map((rule) =>
    line(
      rule,
      marked.filter((entry) => entry.rule === rule),
    ),
  ),
);
table(
  ["The line holds", "Marked", "Right"],
  FEATURES.map((feature) =>
    line(
      feature,
      marked.filter((entry) => entry.features.includes(feature)),
    ),
  ).filter(([, count]) => count !== 0),
);
