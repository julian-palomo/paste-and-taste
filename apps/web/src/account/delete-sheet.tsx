import { useRef } from "react";
import type { Language, Messages } from "../i18n/i18n.ts";
import { Button } from "../pieces/button.tsx";
import { type Actions, DeleteQuestion } from "./account-view.tsx";
import { openSheet } from "./delete-sheet-flow.ts";

// The red button and the sheet it opens over the account page. Rendered on
// the server, the button is a link to the question's page, which is what a
// click does before JavaScript runs. Once it runs, a click opens the dialog
// with showModal: outside it everything is inert, and Esc closes it (MDN,
// https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog).
// It rises from the bottom, and with reduced motion it is simply there.
export function DeleteSheet({
  lang,
  messages,
  action,
  actions,
}: {
  lang: Language;
  messages: Messages;
  action: string;
  actions: Actions;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button
        kind="danger"
        href={`/${lang}/account/delete`}
        wide
        onClick={(event) => openSheet(event, dialog.current)}
      >
        {messages.accountDelete}
      </Button>
      <dialog
        ref={dialog}
        aria-label={messages.accountDeleteQuestion}
        className="mx-0 mt-auto mb-0 w-full max-w-none animate-rise rounded-t-card border-0 bg-surface-raised px-4 py-8 text-text"
      >
        <DeleteQuestion
          lang={lang}
          messages={messages}
          action={action}
          actions={actions}
          error={undefined}
          cancel="dialog"
        />
      </dialog>
    </>
  );
}
