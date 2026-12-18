// What `pnpm -C apps/web readme-screenshots` decides without a browser: its
// ports, which requests a page may make, the session's cookies, and the
// screens it captures. Node runs it directly, so .ts imports and erasable
// syntax only.

// The browser tests' three ports: the API's harness, its control server and
// `vite preview`. They are written here once, on the script's side only:
// apps/api/scripts/browser-api.ts holds its own two, and the web's is the
// `--port` flag. Keep them in step with apps/web/playwright.config.ts.
export const SCREENSHOT_PORTS = { api: 8787, control: 8790, web: 4173 } as const;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const NETWORK_PROTOCOLS = new Set(["http:", "https:", "ws:", "wss:"]);
const PAGE_PROTOCOLS = new Set(["data:", "blob:"]);

// True for a request to this machine, or one that never leaves the page. A
// capture must need no network, so anything else stops the script.
export function isAllowedRequest(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (PAGE_PROTOCOLS.has(parsed.protocol)) return true;
  return NETWORK_PROTOCOLS.has(parsed.protocol) && LOCAL_HOSTS.has(parsed.hostname);
}

export type BrowserCookie = { name: string; value: string; url: string };

// The harness's Set-Cookie values as Playwright's context.addCookies takes
// them: the name and value only, for the page's address. Cut at the first ";"
// and then at the first "=", so a value holding "=" stays whole.
export function cookiesFromSetCookie(setCookies: string[], url: string): BrowserCookie[] {
  return setCookies.map((cookie) => {
    const pair = cookie.slice(0, cookie.indexOf(";") === -1 ? undefined : cookie.indexOf(";"));
    const equals = pair.indexOf("=");
    return { name: pair.slice(0, equals), value: pair.slice(equals + 1), url };
  });
}

type ScreenIds = { recipe: string };

export type Screen = {
  file: string;
  path: (ids: ScreenIds) => string;
  alt: string;
  signedIn: boolean;
};

// The README's gallery, in its order. The file names are what the README
// links to; test/readme-screenshots.test.ts checks the two agree.
export const SCREENS: readonly Screen[] = [
  {
    file: "01-sign-in.png",
    path: () => "/es/sign-in",
    alt: "The sign-in screen on a phone: an email field, a button that sends a code, and signing in with a passkey.",
    signedIn: false,
  },
  {
    file: "02-my-recipes.png",
    path: () => "/es/recipes",
    alt: "Mis recetas on a phone: five made-up recipes, each with its food drawing, and the bottom navigation.",
    signedIn: true,
  },
  {
    file: "03-recipe.png",
    path: ({ recipe }) => `/es/recipes/${recipe}`,
    alt: "A made-up recipe on a phone: its drawing, its servings and time, its ingredients and its steps.",
    signedIn: true,
  },
  {
    file: "04-recipe-form.png",
    path: ({ recipe }) => `/es/recipes/${recipe}/edit`,
    alt: "The form for editing a recipe on a phone: its title, its icon, servings and time, where it came from, and its ingredients.",
    signedIn: true,
  },
  {
    file: "05-account.png",
    path: () => "/es/account",
    alt: "The account page on a phone: the made-up address, the language, privacy, signing out and deleting the account.",
    signedIn: true,
  },
];
