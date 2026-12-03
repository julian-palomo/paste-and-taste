import type { Avatar } from "../session/signed-in-user.ts";

// The avatar the header shows, from the deepest page's loader data: a
// signed-in page's loader returns `account`, and any other page gives none.
// The root reads it here, since the layout wraps every page and holds no
// data of its own.
export function avatarOf(matches: readonly { loaderData?: unknown }[]): Avatar | undefined {
  for (const { loaderData } of [...matches].reverse()) {
    if (typeof loaderData !== "object" || loaderData === null || !("account" in loaderData)) {
      continue;
    }
    const { account } = loaderData;
    if (
      typeof account === "object" &&
      account !== null &&
      "initial" in account &&
      typeof account.initial === "string"
    ) {
      return { initial: account.initial };
    }
    return undefined;
  }
  return undefined;
}
