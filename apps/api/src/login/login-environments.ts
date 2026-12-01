// Where the login runs: the one list of environments. The API mounts /login,
// /recipes and the daily cron through it, and the web app shows the sign-in
// and the recipe pages through it (package.json, "./login-environments"), so
// the two can't drift apart. No imports: the web app's server bundles this
// file alone.
type Environment = "development" | "preview" | "production";

export function loginRunsIn(environment: Environment): boolean {
  return environment === "development" || environment === "preview";
}
