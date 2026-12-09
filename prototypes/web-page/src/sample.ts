// Reads the owner's sample, which lives outside the repo. One page per line:
// `<link> [kind] [es|en]`; blank lines and lines starting with # are skipped.
// Errors name the line number and never quote the line, which holds a link.

import { readFile } from "node:fs/promises";
import { KINDS, type Kind, LANGUAGES, type Language, type SamplePage } from "./types.ts";

function isKind(value: string): value is Kind {
  return KINDS.some((kind) => kind === value);
}

function isLanguage(value: string): value is Language {
  return LANGUAGES.some((language) => language === value);
}

function parseSample(text: string): SamplePage[] {
  const pages: SamplePage[] = [];
  for (const [index, raw] of text.split("\n").entries()) {
    const number = index + 1;
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) continue;

    const [url = "", ...rest] = line.split(/\s+/);
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new Error(`line ${number}: the first field is not a link`);
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error(`line ${number}: the link must be http or https`);
    }

    let kind: Kind | null = null;
    let language: Language | null = null;
    for (const field of rest) {
      if (isKind(field) && kind === null) kind = field;
      else if (isLanguage(field) && language === null) language = field;
      else {
        throw new Error(
          `line ${number}: after the link, only a kind (${KINDS.join(", ")}) and a language (${LANGUAGES.join(", ")})`,
        );
      }
    }
    pages.push({ number, url, kind, language });
  }
  return pages;
}

export async function readSample(path: string): Promise<SamplePage[]> {
  return parseSample(await readFile(path, "utf8"));
}
