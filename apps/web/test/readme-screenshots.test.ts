import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  cookiesFromSetCookie,
  isAllowedRequest,
  SCREENS,
} from "../scripts/readme-screenshots/screens.ts";

// The README and the folder are outside apps/web: apps/web/turbo.json makes
// them inputs of these tests, so a change to either runs them again.
const README = readFileSync(new URL("../../../README.md", import.meta.url), "utf8");
const FOLDER = new URL("../../../docs/screenshots/", import.meta.url);

// Every <img> of the README that shows a screenshot, as its file and its alt.
const galleryImages = () =>
  [...README.matchAll(/<img\s[^>]*>/g)]
    .map(([tag]) => ({
      src: /\ssrc="docs\/screenshots\/([^"]+)"/.exec(tag)?.[1],
      alt: /\salt="([^"]*)"/.exec(tag)?.[1],
    }))
    .filter((image) => image.src !== undefined);

describe("isAllowedRequest", () => {
  it.each([
    "http://localhost:4173/es/recipes",
    "http://127.0.0.1:8790/ready",
    "http://[::1]:8787/health",
    "https://localhost/",
    "ws://localhost:4173/",
    "data:image/svg+xml,%3Csvg%2F%3E",
    "blob:http://localhost:4173/0f1c",
  ])("lets this machine's %s through", (url) => {
    expect(isAllowedRequest(url)).toBe(true);
  });

  it.each([
    "https://fonts.googleapis.com/css2?family=Outfit",
    "http://example.com/",
    "http://localhost.example.com/",
    "http://127.0.0.2/",
    "wss://example.com/socket",
    "ftp://localhost/file",
    "not a url",
  ])("refuses %s", (url) => {
    expect(isAllowedRequest(url)).toBe(false);
  });
});

describe("cookiesFromSetCookie", () => {
  it("keeps each cookie's name and value for the page's address, without its attributes", () => {
    expect(
      cookiesFromSetCookie(
        [
          "better-auth.session_token=abc.def; Path=/; HttpOnly; SameSite=Lax",
          "better-auth.dont_remember=true.sig; Path=/; HttpOnly",
        ],
        "http://localhost:4173",
      ),
    ).toEqual([
      { name: "better-auth.session_token", value: "abc.def", url: "http://localhost:4173" },
      { name: "better-auth.dont_remember", value: "true.sig", url: "http://localhost:4173" },
    ]);
  });

  it("keeps a value that holds = whole", () => {
    expect(cookiesFromSetCookie(["token=a=b=; Path=/"], "http://localhost:4173")).toEqual([
      { name: "token", value: "a=b=", url: "http://localhost:4173" },
    ]);
  });
});

describe("SCREENS", () => {
  const ids = { recipe: "7b0c1c2e-0000-4000-8000-000000000001" };

  it("has five or six captures, each with a file of its own, in order", () => {
    const files = SCREENS.map((screen) => screen.file);

    expect(SCREENS.length).toBeGreaterThanOrEqual(5);
    expect(SCREENS.length).toBeLessThanOrEqual(6);
    expect(new Set(files).size).toBe(files.length);
    files.forEach((file, index) => {
      expect(file).toMatch(/^\d{2}-[a-z-]+\.png$/);
      expect(file.startsWith(String(index + 1).padStart(2, "0"))).toBe(true);
    });
  });

  it("captures only Spanish pages, each with alt text", () => {
    for (const screen of SCREENS) {
      expect(screen.path(ids)).toMatch(/^\/es\//);
      expect(screen.alt.trim().length).toBeGreaterThan(0);
    }
  });

  it("captures the sign-in signed out, and every other screen signed in", () => {
    const signIn = SCREENS.filter((screen) => !screen.signedIn);

    expect(signIn.map((screen) => screen.path(ids))).toEqual(["/es/sign-in"]);
  });

  it("captures the recipe's page and its form for the same recipe", () => {
    const paths = SCREENS.map((screen) => screen.path(ids));

    expect(paths).toContain(`/es/recipes/${ids.recipe}`);
    expect(paths).toContain(`/es/recipes/${ids.recipe}/edit`);
  });
});

describe("the README's gallery", () => {
  it("shows every screen, in order, each with its alt text", () => {
    expect(galleryImages()).toEqual(
      SCREENS.map((screen) => ({ src: screen.file, alt: screen.alt })),
    );
  });

  it("has in docs/screenshots/ the screens' files and nothing else", () => {
    expect(readdirSync(FOLDER).sort()).toEqual(SCREENS.map((screen) => screen.file).sort());
  });
});
