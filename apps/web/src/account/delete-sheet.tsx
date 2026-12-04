import type { Language, Messages } from "../i18n/i18n.ts";
import { Sheet } from "../pieces/sheet.tsx";
import { type Actions, DeleteQuestion } from "./account-view.tsx";

// The account's red button and the question it opens over the account page.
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
  return (
    <Sheet
      trigger={{
        href: `/${lang}/account/delete`,
        text: messages.accountDelete,
        kind: "danger",
        wide: true,
      }}
      label={messages.accountDeleteQuestion}
    >
      <DeleteQuestion
        lang={lang}
        messages={messages}
        action={action}
        actions={actions}
        error={undefined}
        cancel="dialog"
      />
    </Sheet>
  );
}
