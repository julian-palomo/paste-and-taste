import type { ReactNode } from "react";
import type { Language, Messages } from "../i18n/i18n.ts";
import { Button } from "../pieces/button.tsx";
import { Card } from "../pieces/card.tsx";
import type { DeleteError } from "./account.ts";

// The account's screens, plain React with no router. Each follows DESIGN.md's
// screen rules: one centred column, the list from the left, one filled button
// per step, every other action plain text.
// <h1> and <p role="alert"> carry no class: tests match them exactly.

const column = "mx-auto flex w-full max-w-sm flex-col gap-8";
const textAction =
  "inline-flex min-h-touch items-center px-3 font-bold text-body text-accent underline underline-offset-4 transition-colors hover:text-text";

export type Actions = { signOut: string; signInAgain: string };

// A form that posts to a server function, with the page's language, which
// the redirect goes back to.
function PostForm({
  action,
  lang,
  children,
}: {
  action: string;
  lang: Language;
  children: ReactNode;
}) {
  return (
    <form action={action} method="post" encType="multipart/form-data" className="flex flex-col">
      <input type="hidden" name="lang" value={lang} />
      {children}
    </form>
  );
}

// An error: centred while it fits on one line, from the left once it wraps.
function Alert({ text }: { text: string }) {
  return (
    <div className="mx-auto w-fit text-left text-body text-danger">
      <p role="alert">{text}</p>
    </div>
  );
}

export function AccountView({
  lang,
  messages,
  email,
  actions,
  deleteButton,
}: {
  lang: Language;
  messages: Messages;
  email: string;
  actions: Pick<Actions, "signOut">;
  // The red button: the page passes the sheet, whose button is still a link
  // to the question's page. With none, that link alone.
  deleteButton?: ReactNode;
}) {
  return (
    <section className={column}>
      <div className="flex flex-col gap-2 text-center">
        <h1>{messages.accountHeading}</h1>
        <p className="text-body">
          {messages.accountSignedInWith} <strong>{email}</strong>
        </p>
      </div>
      <Card>
        {/* The language, moved here from the top row: a link to this same
            page in the other language, named by where it goes. */}
        <a
          href={`/${lang === "en" ? "es" : "en"}/account`}
          hrefLang={lang === "en" ? "es" : "en"}
          aria-label={messages.accountLanguageSwitch}
          className="flex min-h-touch items-center justify-between gap-4 text-body"
        >
          <span className="font-bold">{messages.accountLanguage}</span>
          <span className="flex items-center gap-2 text-text-muted">
            {messages.accountLanguageName}
            <span aria-hidden="true">›</span>
          </span>
        </a>
        {/* Settings and information live here on signed-in screens, not in a
            footer on each one (DESIGN.md): the privacy page, like the
            language. */}
        <a
          href={`/${lang}/privacy`}
          className="flex min-h-touch items-center justify-between gap-4 border-t border-border text-body"
        >
          <span className="font-bold">{messages.accountPrivacy}</span>
          <span className="text-text-muted">
            <span aria-hidden="true">›</span>
          </span>
        </a>
      </Card>
      <div className="flex justify-center">
        <PostForm action={actions.signOut} lang={lang}>
          <Button kind="text" type="submit">
            {messages.signInSignOut}
          </Button>
        </PostForm>
      </div>
      <hr className="border-border" />
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2 text-center">
          <h2 className="font-display text-xl font-bold">{messages.accountDelete}</h2>
          <p className="text-body text-text-muted">{messages.accountDeleteSummary}</p>
        </div>
        {deleteButton ?? (
          <Button kind="danger" href={`/${lang}/account/delete`} wide>
            {messages.accountDelete}
          </Button>
        )}
      </div>
    </section>
  );
}

export function AccountUnavailable({ messages }: { messages: Messages }) {
  return (
    <section className={column}>
      <div className="text-center">
        <h1>{messages.accountHeading}</h1>
      </div>
      <Alert text={messages.accountUnreachable} />
    </section>
  );
}

// The question before the delete: the same content on its own page, with no
// JavaScript, and in the sheet over the account page. Both send the same form.
// On the page, cancelling is a link back; in the sheet, a button in a
// method="dialog" form, which closes it and submits nothing (MDN, <dialog>).
export function DeleteQuestion({
  lang,
  messages,
  action,
  actions,
  error,
  cancel = "link",
}: {
  lang: Language;
  messages: Messages;
  action: string;
  actions: Actions;
  error: DeleteError | undefined;
  cancel?: "link" | "dialog";
}) {
  return (
    <section className={column}>
      <div className="text-center">
        {cancel === "link" ? (
          <h1>{messages.accountDeleteQuestion}</h1>
        ) : (
          <h2 className="font-display text-xl font-bold">{messages.accountDeleteQuestion}</h2>
        )}
      </div>
      <div className="flex flex-col gap-2 text-body">
        <p>{messages.accountDeleteBeforeList}</p>
        <ul className="list-disc pl-6">
          <li>{messages.accountDeleteItemAddress}</li>
          <li>{messages.accountDeleteItemRecipes}</li>
          <li>{messages.accountDeleteItemPasskeys}</li>
          <li>{messages.accountDeleteItemSessions}</li>
        </ul>
        <p className="font-bold">{messages.accountDeleteCannotUndo}</p>
      </div>
      {error === "sign-in-again" ? (
        // A delete can't succeed until the user signs in again, so that is
        // the step's one filled button, and there is no delete form.
        <>
          <Alert text={messages.accountDeleteSignInAgain} />
          <PostForm action={actions.signInAgain} lang={lang}>
            <Button kind="main" type="submit" wide>
              {messages.accountSignInAgain}
            </Button>
          </PostForm>
        </>
      ) : (
        <>
          {error && (
            <Alert
              text={
                error === "unreachable"
                  ? messages.accountDeleteUnreachable
                  : messages.accountDeleteApiError
              }
            />
          )}
          <PostForm action={action} lang={lang}>
            <Button kind="danger" type="submit" wide>
              {messages.accountDeleteConfirm}
            </Button>
          </PostForm>
        </>
      )}
      <div className="flex justify-center">
        {cancel === "link" ? (
          <a href={`/${lang}/account`} className={textAction}>
            {messages.accountDeleteCancel}
          </a>
        ) : (
          <form method="dialog">
            {/* showModal() focuses the control marked autofocus, or else the
                first one, the confirm: Enter to open and Enter again would
                delete. Never move the focus to the confirm. */}
            <Button kind="text" type="submit" autoFocus>
              {messages.accountDeleteCancel}
            </Button>
          </form>
        )}
      </div>
    </section>
  );
}

export function AccountDeletedView({ lang, messages }: { lang: Language; messages: Messages }) {
  return (
    <section className={column}>
      <div className="flex flex-col gap-2 text-center">
        <h1>{messages.accountDeletedHeading}</h1>
        <p className="text-body">{messages.accountDeletedBody}</p>
      </div>
      <Button kind="main" href={`/${lang}`} wide>
        {messages.accountDeletedHome}
      </Button>
    </section>
  );
}
