import type { WebConfig } from "../config/config.ts";
import type { HealthState } from "../health/read-health.ts";
import type { SignedInUser } from "../session/signed-in-user.ts";
import { signInShown } from "../sign-in/sign-in-shown.ts";
import { homeOf } from "./home-of.ts";

// What /en and /es do. Where the login runs, someone signed in is taken to
// Mis recetas; signed out, or when the API can't say, the home is what homeOf
// picks. Where the login doesn't run, no session is asked for.
export type HomePage =
  | { kind: "recipes" }
  | { kind: "health"; health: HealthState }
  | { kind: "building" };

export async function homePage(deps: {
  environment: WebConfig["environment"];
  readUser: () => Promise<SignedInUser>;
  readHealth: () => Promise<HealthState>;
}): Promise<HomePage> {
  if (signInShown(deps.environment) && (await deps.readUser()).kind === "ok") {
    return { kind: "recipes" };
  }
  return homeOf(deps.environment) === "building"
    ? { kind: "building" }
    : { kind: "health", health: await deps.readHealth() };
}
