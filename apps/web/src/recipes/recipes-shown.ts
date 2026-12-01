import { loginRunsIn } from "@paste-and-taste/api/login-environments";
import type { WebConfig } from "../config/config.ts";

// The recipe pages answer only where the API mounts its /recipes routes,
// which run where the login does, through the same rule; anywhere else they
// are 404.
export function recipesShown(environment: WebConfig["environment"]): boolean {
  return loginRunsIn(environment);
}
