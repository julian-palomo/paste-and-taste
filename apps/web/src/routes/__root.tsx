import {
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
  useLocation,
  useMatches,
} from "@tanstack/react-router";
import { VIEWPORT } from "../head.ts";
import { languageOfPath } from "../layout/language-path.ts";
import { Layout } from "../layout/layout.tsx";
import { NotFoundPage } from "../layout/not-found-page.tsx";
import { chromeOf, schemeOf, scrollPaddingOf } from "../layout/page-chrome.ts";
import appCss from "../styles/app.css?url";
import { fontPreloads } from "../styles/fonts.ts";

export const Route = createRootRoute({
  head: () => ({
    meta: [{ charSet: "utf-8" }, { name: "viewport", content: VIEWPORT }],
    links: [{ rel: "stylesheet", href: appCss }, ...fontPreloads],
  }),
  component: RootDocument,
  // Any address no route matches, and any notFound() a route throws, lands
  // here: the root still renders the layout and its <Outlet> shows this, 404.
  notFoundComponent: NotFoundPage,
});

// The language comes from the address, not the matched route's params, so a
// not-found page under /es is in Spanish too: it has no params of its own.
function RootDocument() {
  const { pathname } = useLocation();
  const lang = languageOfPath(pathname);
  const { account, app } = chromeOf(useMatches());
  return (
    <html lang={lang} className={scrollPaddingOf(app)} data-scheme={schemeOf(app)}>
      <head>
        <HeadContent />
      </head>
      <body>
        <Layout lang={lang} path={pathname} account={account} app={app}>
          <Outlet />
        </Layout>
        <Scripts />
      </body>
    </html>
  );
}
