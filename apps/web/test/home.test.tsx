import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BuildingView } from "../src/home/building-view.tsx";
import { homePage } from "../src/home/home.ts";
import { homeOf } from "../src/home/home-of.ts";
import { messagesFor } from "../src/i18n/i18n.ts";

it.each([
  ["development", "health"],
  ["preview", "health"],
  ["production", "building"],
] as const)("in %s, the home is the %s page", (environment, home) => {
  expect(homeOf(environment)).toBe(home);
});

describe.each(["en", "es"] as const)("the building page in %s", (lang) => {
  const messages = messagesFor(lang);
  const html = renderToString(<BuildingView messages={messages} />);
  // Text as renderToString writes it.
  const escaped = (text: string) => text.replaceAll("&", "&amp;").replaceAll("'", "&#x27;");

  it("says what the app is and that it is being built", () => {
    expect(html).toContain(`<h1>${escaped(messages.buildingHeading)}</h1>`);
    expect(html).toContain(escaped(messages.buildingAbout));
    expect(html).toContain(escaped(messages.buildingNotOpen));
  });

  // Nothing about a visitor is asked for, stored or sent.
  it("has no form, no input, no script and no other site", () => {
    expect(html).not.toMatch(/<form|<input|<script|https?:\/\//);
  });

  it("takes every value from the tokens", () => {
    const classes = [...html.matchAll(/class="([^"]*)"/g)].flatMap(([, list = ""]) =>
      list.split(/\s+/),
    );
    expect(classes.filter((name) => /[[(]/.test(name))).toEqual([]);
    expect(html).not.toContain("style=");
  });
});

// Where the login runs, someone signed in is taken to Mis recetas; signed out,
// or when the API can't say, the home is as before. Where it doesn't run, no
// session is asked for.
describe("homePage", () => {
  const health = { kind: "ok" } as never;
  const fakes = (user: "ok" | "signed-out" | "unreachable") => {
    const calls = { user: 0, health: 0 };
    return {
      calls,
      readUser: async () => {
        calls.user++;
        return user === "ok" ? { kind: "ok" as const, email: "ana@example.com" } : { kind: user };
      },
      readHealth: async () => {
        calls.health++;
        return health;
      },
    };
  };

  it("takes someone signed in to Mis recetas, with no health read", async () => {
    const { calls, ...deps } = fakes("ok");
    expect(await homePage({ environment: "development", ...deps })).toEqual({ kind: "recipes" });
    expect(calls.health).toBe(0);
  });

  it.each(["signed-out", "unreachable"] as const)("shows the health when %s", async (user) => {
    const { calls, ...deps } = fakes(user);
    expect(await homePage({ environment: "preview", ...deps })).toEqual({ kind: "health", health });
    expect(calls.user).toBe(1);
  });

  it("in production, shows the building page and asks for no session", async () => {
    const { calls, ...deps } = fakes("ok");
    expect(await homePage({ environment: "production", ...deps })).toEqual({ kind: "building" });
    expect(calls).toEqual({ user: 0, health: 0 });
  });
});
