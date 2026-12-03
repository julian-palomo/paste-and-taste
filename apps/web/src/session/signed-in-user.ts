import { type ApiClient, ApiError, ApiUnreachableError } from "@paste-and-taste/api-client";
import { relayed } from "./relay.ts";

// Who is signed in, for the pages that show it: the account page, and the
// avatar on every signed-in page. Each Set-Cookie the API answers with, a
// renewed session's, goes to appendSetCookie unchanged.
export type SessionDeps = {
  client: ApiClient;
  headers: Record<string, string>;
  appendSetCookie: (cookie: string) => void;
};

export type SignedInUser =
  | { kind: "ok"; email: string }
  | { kind: "signed-out" }
  | { kind: "unreachable" };

export async function readSignedInUser(deps: SessionDeps): Promise<SignedInUser> {
  try {
    const { user } = await deps.client.get(
      "/login/session",
      relayed(deps.headers, deps.appendSetCookie),
    );
    return { kind: "ok", email: user.email };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return { kind: "signed-out" };
    if (error instanceof ApiError || error instanceof ApiUnreachableError) {
      return { kind: "unreachable" };
    }
    // Anything else is a bug here, not a state of the API.
    throw error;
  }
}

// The avatar's letter: the address's first character, as a capital. Spread,
// so a character outside the basic plane stays whole.
export function initialOf(email: string): string {
  return ([...email][0] ?? "").toLocaleUpperCase();
}

// What a signed-in page's loader hands the root for the avatar.
export type Avatar = { initial: string };

export const avatarFor = (user: SignedInUser): Avatar | undefined =>
  user.kind === "ok" ? { initial: initialOf(user.email) } : undefined;
