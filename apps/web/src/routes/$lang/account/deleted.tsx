import { createFileRoute, notFound } from "@tanstack/react-router";
import { getAccountDeletedPage } from "../../../account/account.functions.ts";
import { AccountDeletedView } from "../../../account/account-view.tsx";
import { pageHead } from "../../../head.ts";
import { messagesFor, parseLanguage } from "../../../i18n/i18n.ts";
import { keepErrorOnServer } from "../../../layout/keep-error-on-server.ts";

// After a delete: signed out, so it reads no session, and shows no avatar.
export const Route = createFileRoute("/$lang/account/deleted")({
  params: {
    parse: ({ lang }) => {
      const language = parseLanguage(lang);
      if (!language) throw notFound();
      return { lang: language };
    },
  },
  loader: async () => {
    const page = await getAccountDeletedPage();
    if (!page.shown) throw notFound();
    return page;
  },
  onError: keepErrorOnServer,
  head: ({ params, loaderData }) =>
    loaderData ? pageHead(params.lang, loaderData.origin, "accountDeleted") : {},
  component: AccountDeletedPage,
});

function AccountDeletedPage() {
  const { lang } = Route.useParams();
  return <AccountDeletedView lang={lang} messages={messagesFor(lang)} />;
}
