import { createFileRoute, notFound } from "@tanstack/react-router";
import { pageHead } from "../../head.ts";
import { messagesFor, parseLanguage } from "../../i18n/i18n.ts";
import { keepErrorOnServer } from "../../layout/keep-error-on-server.ts";
import { getPrivacyPage } from "../../privacy/privacy.functions.ts";
import { PrivacyView } from "../../privacy/privacy-view.tsx";

// In every environment, with or without a session.
export const Route = createFileRoute("/$lang/privacy")({
  params: {
    parse: ({ lang }) => {
      const language = parseLanguage(lang);
      if (!language) throw notFound();
      return { lang: language };
    },
  },
  loader: () => getPrivacyPage(),
  onError: keepErrorOnServer,
  head: ({ params, loaderData }) =>
    loaderData ? pageHead(params.lang, loaderData.origin, "privacy") : {},
  component: PrivacyPage,
});

function PrivacyPage() {
  const { lang } = Route.useParams();
  return <PrivacyView messages={messagesFor(lang)} />;
}
