import type { FormEvent } from "react";
import type { Language, Messages } from "../i18n/i18n.ts";
import { Button } from "../pieces/button.tsx";

// The email step's way in with a passkey, as it looks: a thin divider with
// "o", then a text action in its own form. No hook and no server import, so
// tests render it on Node; passkey.tsx decides whether it shows and what a
// press does.
// The thin "o" between two ways in; a second way in always comes after it
// (DESIGN.md, section 10). For the eye only: a screen reader reads the two
// ways in as they are.
export function OrDivider({ messages }: { messages: Messages }) {
  return (
    <div aria-hidden="true" className="flex w-full items-center gap-3 text-small text-text-muted">
      <span className="h-px flex-1 bg-border" />
      <span>{messages.signInOr}</span>
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

export function PasskeySignInForm({
  messages,
  onSubmit,
  busy,
}: {
  messages: Messages;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  // Its words while the passkey it started signs in.
  busy?: string | undefined;
}) {
  return (
    <div className="flex flex-col items-center gap-4">
      <OrDivider messages={messages} />
      <form onSubmit={onSubmit}>
        <Button kind="text" type="submit" busy={busy}>
          {messages.signInWithPasskey}
        </Button>
      </form>
    </div>
  );
}

// Passkey-first's one main button, in a GET form to the email step: with no
// JavaScript, or where the browser can't, a press opens the email step;
// passkey.tsx's submit runs the passkey instead. "Mantener la sesión
// iniciada" stays outside this form, or the email step's address would get
// the tick and drop it.
export function PasskeyFirstForm({
  lang,
  messages,
  next,
  onSubmit,
  busy,
}: {
  lang: Language;
  messages: Messages;
  next: string | undefined;
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  busy?: string | undefined;
}) {
  return (
    <form action={`/${lang}/sign-in`} method="get" onSubmit={onSubmit}>
      <input type="hidden" name="step" value="email" />
      {next && <input type="hidden" name="next" value={next} />}
      <Button kind="main" type="submit" wide busy={busy}>
        {messages.signInWithYourPasskey}
      </Button>
    </form>
  );
}
