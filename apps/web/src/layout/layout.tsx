import type { ReactNode } from "react";
import { type Language, messagesFor } from "../i18n/i18n.ts";
import type { Avatar } from "../session/signed-in-user.ts";
import { BottomNavigation } from "./bottom-navigation.tsx";
import { pathInLanguage } from "./language-path.ts";
import { type AppScreen, hasBar } from "./page-chrome.ts";
import { PageContext } from "./page-context.ts";

// What every page shares: a header with the app's name, a link to the same
// page in the other language and, signed in, the avatar that opens the
// account page; and the page's own content in <main>. A signed-in app screen
// (`app`) has no header: only the avatar at the top right, beside the page's
// first row, and the bottom navigation; its language is changed on the
// account page. No footer until it has something to hold, such as the legal
// links at launch.
// The language link is a plain <a>, not the router's <Link>: it works without
// JavaScript, and a full page load on a language switch is fine.
export function Layout({
  lang,
  path,
  account,
  app,
  children,
}: {
  lang: Language;
  path: string;
  account?: Avatar | undefined;
  app?: AppScreen | undefined;
  children: ReactNode;
}) {
  const messages = messagesFor(lang);
  // The interface has two languages: the link goes to the one not shown.
  const other: Language = lang === "en" ? "es" : "en";
  // The initial on a soft tint, a touch target, named for screen readers by
  // where it goes.
  // A cooking screen has none, whatever its loader gives: only "Salir".
  const avatar = account && !app?.cooking && (
    <a
      href={`/${lang}/account`}
      aria-label={messages.accountHeading}
      className="inline-flex size-touch items-center justify-center rounded-control bg-accent-soft font-display font-bold text-on-accent-soft transition-colors hover:bg-accent-middle"
    >
      {account.initial}
    </a>
  );
  if (app) {
    const navigation = app.navigation;
    return (
      <PageContext value={{ lang, path }}>
        <div className="relative mx-auto flex min-h-dvh w-full max-w-3xl flex-col">
          {avatar && (
            <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-end px-page">
              <div className="pointer-events-auto">{avatar}</div>
            </div>
          )}
          <main className={`w-full flex-1 px-page pt-5 ${mainBottom(app)}`}>{children}</main>
          {navigation !== false && (
            <BottomNavigation lang={lang} messages={messages} current={navigation} />
          )}
        </div>
      </PageContext>
    );
  }
  return (
    <PageContext value={{ lang, path }}>
      <div className="flex min-h-dvh flex-col">
        <header className="border-b border-border">
          <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-page py-3">
            <a href={`/${lang}`} className="font-display font-extrabold text-text">
              {messages.appName}
            </a>
            <div className="flex items-center gap-4">
              <a
                className="text-accent underline underline-offset-4 transition-colors hover:text-text"
                href={pathInLanguage(path, other)}
                hrefLang={other}
                lang={other}
              >
                {messages.otherLanguage}
              </a>
              {avatar}
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-3xl flex-1 px-page py-8">{children}</main>
      </div>
    </PageContext>
  );
}

// The room under an app screen's content: its floating bar's, or a margin; a
// cooking screen fills <main> to the bottom, and its actions keep the safe
// area themselves (pb-page).
function mainBottom(app: AppScreen): string {
  if (app.cooking) return "flex flex-col";
  return hasBar(app) ? "pb-under-bar" : "pb-8";
}
