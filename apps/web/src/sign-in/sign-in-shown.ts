import { loginRunsIn } from "@paste-and-taste/api/login-environments";
import type { WebConfig } from "../config/config.ts";

// The sign-in page answers only where the API mounts its /login routes,
// through the same rule; anywhere else it is 404.
export function signInShown(environment: WebConfig["environment"]): boolean {
  return loginRunsIn(environment);
}
