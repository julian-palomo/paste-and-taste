// What the three commands share: their arguments, the folder outside the repo
// and the header every output starts with.

import { isAbsolute, relative, resolve } from "node:path";
import type { Kind, Language, SamplePage } from "./types.ts";
import { KINDS, LANGUAGES } from "./types.ts";

export function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

/**
 * Pages' contents and the owner's marks are other people's content: the
 * folder that holds them must never be inside the repo.
 */
export function outsideRepo(path: string | undefined, usage: string): string {
  if (!path || !isAbsolute(path)) fail(usage);
  const repoRoot = resolve(import.meta.dirname, "../../..");
  const fromRepo = relative(repoRoot, path);
  if (!fromRepo.startsWith("..") && !isAbsolute(fromRepo))
    fail("The folder must be outside the repo.");
  return path;
}

function countBy<T extends string>(values: (T | null)[], known: readonly T[]): string {
  const parts = known.map((value) => `${value} ${values.filter((v) => v === value).length}`);
  const none = values.filter((value) => value === null).length;
  return [...parts, `not given ${none}`].join(", ");
}

/** The lines every command prints first, so pasted output carries its date, place and sample. */
export function printHeader(place: string, pages: SamplePage[], extra: string[] = []): void {
  const hosts = new Set(pages.map((page) => new URL(page.url).host)).size;
  console.log(`Date: ${new Date().toISOString()}`);
  console.log(`Place: ${place}`);
  console.log(`Sample: ${pages.length} pages from ${hosts} hosts`);
  console.log(
    `By language: ${countBy<Language>(
      pages.map((page) => page.language),
      LANGUAGES,
    )}`,
  );
  console.log(
    `By kind: ${countBy<Kind>(
      pages.map((page) => page.kind),
      KINDS,
    )}`,
  );
  for (const line of extra) console.log(line);
  console.log("");
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[middle] ?? null)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

export function share(part: number, whole: number): string {
  return whole === 0
    ? `${part} of 0`
    : `${part} of ${whole} (${Math.round((part / whole) * 100)}%)`;
}

/** A Markdown table, so the output pastes into the pull request as it is. */
export function table(head: string[], rows: (string | number)[][]): void {
  console.log(`| ${head.join(" | ")} |`);
  console.log(`| ${head.map(() => "---").join(" | ")} |`);
  for (const row of rows) console.log(`| ${row.join(" | ")} |`);
  console.log("");
}
