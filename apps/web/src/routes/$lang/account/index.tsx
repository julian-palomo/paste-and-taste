import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import {
  deleteAccountForm,
  getAccountPage,
  signInAgainForm,
} from "../../../account/account.functions.ts";
import { AccountUnavailable, AccountView } from "../../../account/account-view.tsx";
import { DeleteSheet } from "../../../account/delete-sheet.tsx";
import { pageHead } from "../../../head.ts";
import { messagesFor, parseLanguage } from "../../../i18n/i18n.ts";
import { keepErrorOnServer } from "../../../layout/keep-error-on-server.ts";
import { signOutForm } from "../../../sign-in/sign-in.functions.ts";

// The account page, where the login runs. Signed out, the sign-in, and back.
export const Route = createFileRoute("/$lang/account/")({
  params: {
    parse: ({ lang }) => {
      const language = parseLanguage(lang);
      if (!language) throw notFound();
      return { lang: language };
    },
  },
  loader: async ({ params, location }) => {
    const page = await getAccountPage();
    if (page.state.kind === "not-shown") throw notFound();
    if (page.state.kind === "signed-out") {
      throw redirect({
        href: `/${params.lang}/sign-in?${new URLSearchParams({ next: location.pathname })}`,
      });
    }
    return { ...page, app: { navigation: "none" } as const };
  },
  onError: keepErrorOnServer,
  head: ({ params, loaderData }) =>
    loaderData ? pageHead(params.lang, loaderData.origin, "account") : {},
  component: AccountPage,
});

function AccountPage() {
  const { lang } = Route.useParams();
  const { state } = Route.useLoaderData();
  const messages = messagesFor(lang);
  if (state.kind !== "ok") return <AccountUnavailable messages={messages} />;
  return (
    <AccountView
      lang={lang}
      messages={messages}
      email={state.email}
      actions={{ signOut: signOutForm.url }}
      deleteButton={
        <DeleteSheet
          lang={lang}
          messages={messages}
          action={deleteAccountForm.url}
          actions={{ signOut: signOutForm.url, signInAgain: signInAgainForm.url }}
        />
      }
    />
  );
}
