import { type ReactNode, useRef } from "react";
import { Button } from "./button.tsx";
import { openSheet } from "./sheet-flow.ts";

// The sheet that confirms a destructive action, the same way everywhere, or
// shows something without leaving the page, such as a cooking step's
// ingredients (DESIGN.md, the screen rules). Rendered on the server, its
// trigger is a link to the same content's own page, which is what a click
// does before JavaScript
// runs. Once it runs, a click opens the dialog with showModal: outside it
// everything is inert, and Esc closes it (MDN,
// https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog).
// It rises from the bottom, and with reduced motion it is simply there. Its
// content puts the focus on its safe action (see the question's cancel).
export function Sheet({
  trigger,
  label,
  children,
}: {
  trigger: { href: string; text: string; kind: "danger" | "danger-text" | "text"; wide?: boolean };
  label: string;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button
        kind={trigger.kind}
        href={trigger.href}
        wide={trigger.wide ?? false}
        onClick={(event) => openSheet(event, dialog.current)}
      >
        {trigger.text}
      </Button>
      <dialog
        ref={dialog}
        aria-label={label}
        className="mx-0 mt-auto mb-0 w-full max-w-none animate-rise rounded-t-card border-0 bg-surface-raised px-4 py-8 text-text"
      >
        {children}
      </dialog>
    </>
  );
}
