import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import {
  deleteAccountForm,
  getAccountPage,
  signInAgainForm,
} from "../../../account/account.functions.ts";
import { parseDeleteError } from "../../../account/account.ts";
import { AccountUnavailable, DeleteQuestion } from "../../../account/account-view.tsx";
import { pageHead } from "../../../head.ts";
import { messagesFor, parseLanguage } from "../../../i18n/i18n.ts";
import { keepErrorOnServer } from "../../../layout/keep-error-on-server.ts";
import { signOutForm } from "../../../sign-in/sign-in.functions.ts";

// Asks before deleting the account. Loading it only reads the session; the
// delete is the form's POST. ?error= comes from the page's address, after a
// delete that failed.
export const Route = createFileRoute("/$lang/account/delete")({
  params: {
    parse: ({ lang }) => {
      const language = parseLanguage(lang);
      if (!language) throw notFound();
      return { lang: language };
    },
  },
  validateSearch: ({ error }: Record<string, unknown>) => ({ error: parseDeleteError(error) }),
  loader: async ({ params, location }) => {
    const page = await getAccountPage();
    if (page.state.kind === "not-shown") throw notFound();
    if (page.state.kind === "signed-out") {
      throw redirect({
        href: `/${params.lang}/sign-in?${new URLSearchParams({ next: location.pathname })}`,
      });
    }
    return page;
  },
  onError: keepErrorOnServer,
  head: ({ params, loaderData }) =>
    loaderData ? pageHead(params.lang, loaderData.origin, "accountDelete") : {},
  component: DeleteAccountPage,
});

function DeleteAccountPage() {
  const { lang } = Route.useParams();
  const { state } = Route.useLoaderData();
  const { error } = Route.useSearch();
  const messages = messagesFor(lang);
  if (state.kind !== "ok") return <AccountUnavailable messages={messages} />;
  return (
    <DeleteQuestion
      lang={lang}
      messages={messages}
      action={deleteAccountForm.url}
      actions={{ signOut: signOutForm.url, signInAgain: signInAgainForm.url }}
      error={error}
    />
  );
}
