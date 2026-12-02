import type { FormEvent } from "react";
import type { Messages } from "../i18n/i18n.ts";
import { Button } from "../pieces/button.tsx";

// The email step's way in with a passkey, as it looks: a thin divider with
// "o", then a text action in its own form. No hook and no server import, so
// tests render it on Node; passkey.tsx decides whether it shows and what a
// press does.
export function PasskeySignInForm({
  messages,
  onSubmit,
}: {
  messages: Messages;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <div className="flex flex-col items-center gap-4">
      {/* For the eye only: a screen reader reads the two ways in as they are. */}
      <div aria-hidden="true" className="flex w-full items-center gap-3 text-small text-text-muted">
        <span className="h-px flex-1 bg-border" />
        <span>{messages.signInOr}</span>
        <span className="h-px flex-1 bg-border" />
      </div>
      <form onSubmit={onSubmit}>
        <Button kind="text" type="submit">
          {messages.signInWithPasskey}
        </Button>
      </form>
    </div>
  );
}
