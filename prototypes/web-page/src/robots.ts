// What a site's robots.txt says for a page's path, by RFC 9309
// (https://www.rfc-editor.org/rfc/rfc9309.html, read 2026-12-09). Counted for
// the report, which is not legal advice; the page is fetched either way, by
// the owner's choice.

import { getPage } from "./fetch-page.ts";
import type { RobotsAnswer } from "./types.ts";

/** The product token the groups are matched against: the User-Agent's name, without its version. */
const PRODUCT_TOKEN = "paste-and-taste-web-page-spike";

/** Section 2.5: a parser must read at least 500 KiB. */
const PARSE_LIMIT = 500 * 1024;

type Rule = { allow: boolean; pattern: string };
type Group = { agents: string[]; rules: Rule[] };

function parse(text: string): Group[] {
  const groups: Group[] = [];
  let current: Group | null = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n|\r/)) {
    const line = raw.replace(/#.*/, "").trim();
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === "user-agent") {
      // Consecutive user-agent lines open one group together.
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if ((key === "allow" || key === "disallow") && current) {
      // An empty Disallow disallows nothing.
      if (value !== "") current.rules.push({ allow: key === "allow", pattern: normalise(value) });
      lastWasAgent = false;
    } else {
      lastWasAgent = false;
    }
  }
  return groups;
}

/**
 * Section 2.2.2: octets outside ASCII are percent-encoded and percent-encoded
 * ASCII is decoded before comparing, except reserved characters.
 */
function normalise(path: string): string {
  const encoded = Array.from(path, (char) =>
    char.charCodeAt(0) > 0x7f ? encodeURIComponent(char) : char,
  ).join("");
  return encoded.replace(/%([0-9a-f]{2})/gi, (whole, hex: string) => {
    const char = String.fromCharCode(parseInt(hex, 16));
    return /[A-Za-z0-9\-._~]/.test(char) ? char : whole.toUpperCase();
  });
}

/** Section 2.2.3: `*` matches any run of characters, and a final `$` anchors the end. */
function matches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith("$");
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const source = body
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${source}${anchored ? "$" : ""}`).test(path);
}

/** Section 2.2.1 for the group, 2.2.2 for the rule: the longest match, and allow on a tie. */
function answerFor(text: string, path: string): "allowed" | "disallowed" {
  const groups = parse(text);
  const ours = groups.filter((group) => group.agents.includes(PRODUCT_TOKEN));
  const chosen = ours.length > 0 ? ours : groups.filter((group) => group.agents.includes("*"));
  const rules = chosen.flatMap((group) => group.rules);
  const target = normalise(path);
  let best: Rule | null = null;
  for (const rule of rules) {
    if (!matches(rule.pattern, target)) continue;
    if (
      !best ||
      rule.pattern.length > best.pattern.length ||
      (rule.pattern.length === best.pattern.length && rule.allow)
    ) {
      best = rule;
    }
  }
  return best && !best.allow ? "disallowed" : "allowed";
}

/** The site's file, read once per host. */
export async function readRobots(
  origin: string,
): Promise<{ status: number | null; text: string | null }> {
  const { fetched, text } = await getPage(`${origin}/robots.txt`, PARSE_LIMIT);
  return { status: fetched.status, text };
}

/**
 * Section 2.3.1: a 2xx is parsed; a 4xx means there is none, so nothing is
 * disallowed; a 5xx or no answer means it is unreachable, which a crawler
 * must read as everything disallowed.
 */
export function robotsAnswer(
  robots: { status: number | null; text: string | null },
  path: string,
): RobotsAnswer {
  if (
    robots.status !== null &&
    robots.status >= 200 &&
    robots.status < 300 &&
    robots.text !== null
  ) {
    return answerFor(robots.text, path);
  }
  if (robots.status !== null && robots.status >= 400 && robots.status < 500) return "no-file";
  return "unreachable";
}
