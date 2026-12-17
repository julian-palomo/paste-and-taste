---
paths:
  - "apps/web/**"
---

# How the web app is put together

TanStack Start checks none of this; this rule and the reviews do. The records
are `docs/adr/2026-11-14-tanstack-start-for-the-web.md`,
`docs/adr/2026-11-23-web-addresses-per-language.md`,
`docs/adr/2026-11-23-how-the-web-app-deploys.md`,
`docs/adr/2026-11-23-tailwind-and-css-motion.md` and
`docs/adr/2026-11-24-fonts-from-the-app-and-dark-mode-from-the-device.md`.

**Every page is rendered on the server.** The HTML the server sends already
holds the content, its `<title>` and its meta description, so search engines
read it. A page's `head` builds them with `pageHead` (`src/head.ts`), which
also adds the `hreflang` links.

**Routes live in `src/routes/`**, one file per address, and the router plugin
writes `src/routeTree.gen.ts` from them. Each page lives under `$lang/`: its
`params.parse` runs `parseLanguage` and throws `notFound()` for any other
value. Each page route sets `onError: keepErrorOnServer`
(`src/layout/keep-error-on-server.ts`). `/` (`src/routes/index.tsx`) is a
server handler that answers 302 to a language's address. A route file wires;
it holds no logic of its own.

**The layout comes from the root.** `src/routes/__root.tsx` reads the
language from the address with `languageOfPath` and wraps every page in
`Layout` (`src/layout/`): the header with the app's name and the link to the
same page in the other language, and `<main>`; a signed-in app screen gets
the avatar and the bottom navigation instead of the header (below). There is no footer until it has
something to hold, such as the legal links at launch. A page renders only its
own content, starting with its one `<h1>`; it never renders `<main>`, a header
or a footer. `Layout` also provides the page's language and address,
which `usePage()` reads.

**Not found and errors.** Any address no route matches, and any `notFound()`
a route throws, renders the root's `notFoundComponent`, `NotFoundPage`, inside
the layout, with status 404. An error thrown while a page loads (its `loader`
or `beforeLoad`) renders the router's `defaultErrorComponent`, `ErrorPage`, in
its place, with status 500; never set `errorComponent` on the root, which
would replace the layout and `<html>`. The router sends a load's error to the
browser with its message, in the page's hydration script: `keepErrorOnServer`
logs the original and throws a bare error in its place, so a page route
without it leaks the message. Read data that can fail in a loader, not while
rendering: an error thrown while rendering answers 200 with an empty
`<main>`, and the error page appears only once JavaScript runs (under `vite
dev`, React also writes the message and the stack into the HTML). Not checked
yet: what a failed server function sends to the browser on a client-side
navigation.

**A feature is one folder, `src/<feature>/`**, as in `apps/api`. It holds a
server function in `<feature>.functions.ts`, the code that reads the API, and
a view that is plain React with no router, so tests render it with
`renderToString`. `src/health/` is the model.

**The sign-in relays the login between the browser and the API.** The
browser never calls the API, so a server function that calls a `/login`
route sends the API the browser's `cookie` and `cf-connecting-ip`, never
its `user-agent`, built by `relayHeaders` (`src/session/relay.ts`), and
hands each `Set-Cookie` the API answers with back to the browser unchanged.
The IP is read as the `cf-connecting-ip` header, never with Start's
`getRequestIP`, which finds nothing on Workers. Nothing reads, rewrites or
logs a cookie. The address being signed in with sits between the steps in a
cookie of the web app's own, `sign_in_pending` (`HttpOnly`, 15 minutes, and
`Secure` when the page is served over HTTPS), never in the page's address.
After "Enviar otro código" the cookie also carries `resent: true`, set only
when the address already had a code, and the code step shows a notice that
another code went out, unless the page came back with an error: a card with
the envelope (`src/sign-in/notice-drawing.tsx`) that moves once, in CSS, from
the tokens' animations, and stays still with reduced motion; the code
field then takes the focus and names the notice first in `aria-describedby`,
since a live region isn't read on a page load. "Mantener la sesión
iniciada" is asked once, on the email step, the page's only remember box:
`sendCode` keeps it in the pending cookie as `remember: true`, after an error
too, so the box comes back ticked; the code step shows no box and sends it on
as a hidden `remember=on` in its code form and its "Enviar otro código" form;
and the passkey's submit reads the email step's box from the page. With
JavaScript, the email step also runs passkey autofill
(`src/sign-in/passkey-autofill.ts`): where
`isConditionalMediationAvailable()` is true, a conditional WebAuthn request
waits, so the browser offers the passkey in the email field
(`autocomplete="email webauthn"`), and a choice signs in through the
passkey's route with the box as it is then. One request at a time: each
start opens a generation and drops what an older one gets back, and the
button stops the autofill, and waits for its options request, before asking
for its own, since each options request replaces the challenge cookie. The
options are renewed every 4 minutes (the challenge lasts 5) from a budget of
4 options requests per page load, which renewals, restarts and failures
share, because each counts against the API's login limit per IP; a request
that ends with no passkey within 10 seconds of starting waits for the next
start instead, since only a browser that can't keep one ends it so soon; a
hidden tab stops it. It never starts on load, nor on the focus the page gives
the field after an error: a tap in the email field or its first key starts
it (`wireAutofill`, `pointerdown` and `keydown`), and showing the tab again
resumes it only after one, so nothing asks someone with no passkey, who has
just signed out, or who only mistyped an address. A server function's call
that rejects (no connection: TanStack Start's `serverFnFetcher` rethrows the
failed `fetch`) ends a passkey as `unreachable` (`passkey-flow.ts`, the
autofill), so the page still goes to its error.
The passkey mark (`src/sign-in/passkey-mark.ts`,
`docs/adr/2026-12-03-a-mark-that-a-passkey-was-used-here.md`) is a cookie
of the web app's own, `passkey_used`, never relayed to the API: `passkeySignIn`
sets it on success and clears it on a 401, `registerPasskey` sets it, and
deleting the account clears it. With it, signed out and with no pending
address, the page is passkey-first: `PasskeyFirstForm`, a GET form to
`?step=email` that a script turns into the passkey's sign-in, and a link to
the email step; "Mantener la sesión iniciada" sits outside that form. The
session's `hasPasskey` hides the passkey offer from an account that has one.
Every action that waits on the server shows its working state
(`src/pieces/working.tsx`, around each page that has one: the sign-in, a
recipe, its delete page and its form, where "Guardar receta" says
"Guardando…" and "Borrar receta", on the page or in the sheet,
"Borrando…"): a form's submit, or a passkey handed over
(`handedOver`), starts it; the step's `<section>` is `inert` and
`aria-busy`, its fields `readOnly`, the button that carries the words says
them, and a `role="status"` line after the section, outside what is inert,
says them too. A failed passkey keeps it until the next page shows the error
(`goAfterPasskey`); a page restored from the back/forward cache ends it. The
code step's "Entrar" waits for the six digits (`src/sign-in/code.ts`): with
scripts, `app.css` gives it the waiting look from the first frame while the
field is empty (`@media (scripting: enabled)`, `:has()` and
`:placeholder-shown`, the field's placeholder a space), the script adds
`aria-disabled` and covers one to five digits, and its click, before the
browser's validation and the form's submit, stops an early press, focuses
the field and says `signInCodeMissing` there. With no JavaScript it is
active and the server checks. The code path works with no JavaScript: each
step is a form posted to a server function's `url`, which answers with a 303
back to the page, the cookies on it, and `?error=<kind>` when it failed; the
field with the error is rendered with `autoFocus`, which React writes into
the server's HTML. Each step shows only the errors that come back to it: an
address with another step's kind, from a reload or going back once the cookie
is gone, shows nothing. `too-soon` is the code step's own centred line where
the notice goes, named by the code field in `aria-describedby`, with the
field neither red nor invalid. Asking for a code sends the page's language, so the email
arrives in it, and a 502 (the email couldn't be sent) is `code-not-sent`, shown
only on the email step. Start refuses a server function request that carries no
`Sec-Fetch-Site`, `Origin` or `Referer` of the same origin, with 403, so a
script trying a form has to send them as a browser does. The passkey needs
JavaScript: WebAuthn runs in the browser with its own JSON helpers, and its
options and answers cross the server functions as JSON text;
`src/sign-in/passkey-flow.ts` holds both ceremonies with the browser's calls
passed in, so tests run them on Node. A passkey that couldn't be created
(`passkey-not-created`) and one that couldn't sign in (`passkey-failed`) have
their own words. The page answers only where the API mounts `/login`,
development and preview (`signInShown`), and so does every sign-in server function: each is an
address of its own, so each checks it, and a form answers 404 elsewhere.
While sign-up is by invitation, the address step says so to everyone, under
its heading and before the form: the API answers an address that isn't
invited as it answers one that is, so the page never says it of one address.
The code step then says only what the page knows: the line above the
address and the notice take their `…IfInvited` texts, and the ones that say a
code went out return with open sign-up.
`signUpByInvitation` (`src/sign-in/sign-up.ts`) decides both, and
`test/sign-up.test.ts` fails when it differs from production's `SIGN_UP` in
`apps/api/wrangler.jsonc`.

**Recipes, in `src/recipes/`.** The list, a recipe, one form for a new
recipe and an edited one, the page that asks before a delete, and the
cooking mode, at `/<lang>/recipes`, `/new`, `/<id>`, `/<id>/edit`,
`/<id>/delete` and `/<id>/cook`, answer
only where the API mounts `/recipes`, development and preview
(`recipesShown`); every page and server function there checks it, and a GET
function answers 404 elsewhere with `setResponseStatus`. What the sign-in and
the recipes share sits in `src/session/`: `relayHeaders`, which passes the
browser's `cookie` and `cf-connecting-ip` on and never the web
app's own cookies (`sign_in_pending`, `recipe_draft_*`), `relayed` and
`formResponse`. A read returns a state (`ok`, `signed-out`, `not-found`,
`unreachable`, `api-error`, `not-shown`); the loader turns `signed-out` into
`redirect` to `/<lang>/sign-in?next=<path>` and `not-found` into `notFound()`.
The sign-in keeps `next` in the address through its steps, takes it only when
it is a path of this site (`parseNext`), and goes there after a code or a
passkey (`afterSignIn`); with none, a passkey goes to "Mis recetas" and a code
to the passkey offer, whose "Ahora no" goes there too. The sign-in page,
opened signed in, decides by `signedInLanding` (`src/sign-in/relay.ts`), the
table of every case: back to `next`; else it stays around the offer, after a
new passkey, or with an `?error=`, which a redirect would hide; else on to
"Mis recetas", the offer's step included when the account already has a
passkey. The form works with no JavaScript: it posts to
`saveRecipeForm`, which checks the API's own rules first (`checkRecipe`, since
the API's 400 names no field), and on an error answers a 303 back with
`?error=&field=` and what was typed in `recipe_draft_0` to `_2` (`HttpOnly`,
5 minutes, `Secure` on HTTPS; a fourth would push the `Cookie` header past
what `vite dev` accepts). The draft names its form, `new` or the recipe's id,
and only that form's loader reads and deletes it, once the page shows the
form. The new recipe's page asks for the sign-in on load (`readSignedIn`), as
the other three do; a 401 on save sends to the sign-in with the draft kept.
An id that isn't a UUID is not found before the API is asked, so a 400 on an
edit is a body the API refuses and goes back to the form as a new recipe's
does. Ingredients and steps are rows: spare empty rows to add, a cleared row
to remove, and a `Nº` number to reorder; an ingredient is a fieldset of two
lines, "Nº" at the left, "Cantidad" and "Unidad" on the first and
"Ingrediente" on the second, each field with its own label inside and named
by it and then the row's hidden legend (`TextField`'s `row`), and a 2px line
between one ingredient and the next; a step's "Nº" is named the same way.
With JavaScript (`src/recipes/form-rows.tsx`) the lists take the rows over:
the server's HTML is the form above, and the `scripting` and `no-scripting`
variants (`app.css`, `@media (scripting: …)`) hide from the first paint the
"Nº" boxes and the spare rows (`spareRows`) and show the handles and "+
Añadir"; React hydrates that markup unchanged, then an effect reads what
the page holds, drops the spare rows and posts the rows numbered by their
place, with no "Nº", which `readRecipeForm` keeps in that order. The rows
keep their first render's keys and the "Nº" box its slot, so no field is
remounted. A row's handle opens a `role="menu"` line ("Subir", "Bajar",
"Quitar") or drags it (`src/recipes/row-drag.ts`, pointer capture, no
library); during a drag React's order doesn't change, since moving the
handle's node would release its capture: the others slide aside and the
order is committed on release, removed over the × (`form[data-dragging]`
moves the save bar aside). The logic is pure in `row-order.ts` and
`row-drag.ts`, tested on Node. The icon is a radio group named `icon`
in a `<details>` (`src/recipes/icon-choice.tsx`), "Automático" (`""`, the
API's guess) first; only a name in `RECIPE_ICONS` is kept, and the draft
carries it. With JavaScript the line above it follows the tile picked.
"Guardar receta" sits in the save bar, floating at the bottom, with
"Cancelar" at its left. A recipe keeps its own language:
a new one takes the page's, an edited one sends back its own from a hidden
field, and its content carries its `lang`, which may not be the interface's.
A recipe's page can show it for another number of servings: `?servings=`,
read by the route's `validateSearch` (`searchServings`) and checked against
the recipe (`servingsShown`), with the quantities scaled by
`src/recipes/scale.ts`, pure and tested on Node. "−", "+" and the way back
are links to the page with that number, the recipe's own being the page with
no search; with JavaScript a plain click navigates in place, replacing the
entry, with no loader call (`browser/servings.spec.ts` holds it). Nothing is
saved.
The cooking mode, `/<id>/cook`, shows a recipe one step per screen
(`src/recipes/cook-view.tsx`), from the page's main button "Cocinar paso a
paso". The address is the whole state: `?step=N`, `?step=end` and the
recipe's `?servings=`, read by `cookSearch` and turned into a screen by
`cookScreen`, which also gives every action's address (`cookActions`), all
pure in `src/recipes/cook-screens.ts`. Its loader is the recipe page's, and
not found for a recipe with no steps; signed out, the sign-in comes back to
the same address, search included. With JavaScript a plain click navigates
in place, replacing the entry, so "back" leaves the mode in one go, with no
loader call (`browser/cook.spec.ts` holds it); the screen's step and its
"Paso N de M" are a polite live region, and when the action pressed is gone
from the new screen the focus moves to its `<h1>`, whose size is set by its
parent (`*:text-step`), since the `<h1>` carries no class. "Ingredientes" is
a `Sheet` over the step, and with no JavaScript `/<id>/cook/ingredients`,
not found where a step has no "Ingredientes" (`cookIngredientsPage`). The
route keeps the screen on with `keepScreenOn` (`src/recipes/screen-on.ts`,
the Screen Wake Lock API with the browser's objects passed in, tested on
Node), asked again each time the page is visible and let go on leaving.
A recipe's page links to `/<id>/delete`, which only reads the recipe: the
delete is that page's form, posted to `deleteRecipeForm`, never a link, which
preloading or a crawler could follow. With JavaScript the link opens the same
question in a `Sheet` over the recipe (`RecipeDeleteQuestion`, the page's and
the sheet's one component), with the same form and its cancel focused. It answers a 303 to the list; a 404
goes to the recipe's page, not found; a 401 goes to the sign-in and back to
the question, never to a delete; any other failure goes back to it with
`?error=`.

**The account, in `src/account/`.** `/<lang>/account` shows the address,
signing out (the sign-in's `signOutForm`) and the red button, a link to
`/<lang>/account/delete`, which only reads the session: the delete is that
page's form, posted to `deleteAccountForm`, never a link. It answers a 303 to
`/<lang>/account/deleted` with the API's cookies, which sign the browser
out; a 401 goes to the sign-in and back to the question; a 403, a session
older than a day, goes back to it with `?error=sign-in-again`, whose one
button, `signInAgainForm`, signs out first and then opens the sign-in with
the question as `next`, since the sign-in sends a signed-in user with `next`
straight back; any other failure goes back with `?error=`. With
JavaScript, the red button opens the same question in a sheet over the
account page (`src/account/delete-sheet.tsx`, from the `Sheet` piece): a
`<dialog>` opened with `showModal`, which `openSheet`
(`src/pieces/sheet-flow.ts`) does in place of following the link, unless
the click is for a new tab; its cancel is a
`method="dialog"` form, which sends nothing, and the one control marked
`autoFocus`, so the sheet opens on it: `showModal()` otherwise focuses the
first control, the confirm, and Enter twice would delete the account. The pages answer
where the login runs (`signInShown`). The account page also changes the
language: an "Idioma" row links to the same page in the other one, and a
"Privacidad" row links to the privacy page. Settings and information live
there on signed-in screens, never in a footer on each one (DESIGN.md, the
screen rules); the sign-in keeps its own privacy link.

**Signed-in app screens.** The recipes and the account are app screens: their
loaders return `app: { navigation }` and, where the avatar shows, `account`,
the initial of the address (`src/session/signed-in-user.ts`), read beside
the page's own call. The root finds both with `chromeOf`
(`src/layout/page-chrome.ts`) and passes them to `Layout`. A cooking screen
returns `app: { navigation: false, cooking: true }`: `Layout` draws no
avatar there, whatever `account` holds, and lets the screen fill `<main>`
to the bottom, its actions keeping the safe area (`pb-page`); the root
writes `data-scheme="dark"` on `<html>` (`schemeOf`). An app screen has
no header: the avatar sits at the top right, beside the page's first row, and
the bottom navigation (`src/layout/bottom-navigation.tsx`) holds "Mis
recetas" and "Añadir", with `"recipes"` current on the list, `"none"` on a
recipe and the account, and `false`, no navigation and no avatar, on the form
(`saveBar: true`: its own bar holds "Guardar receta") and the delete page (a
question). Both bars float (DESIGN.md, section 5): a full-width
`pointer-events-none` fixed layer at `bottom-float`, the page's column
(`max-w-3xl px-page`) inside it, and the pill (`h-bar`, `shadow-float`)
inside that, so a wide screen keeps them at the column's width and taps
beside them reach the page. A screen with a bar (`hasBar`) gets
`pb-under-bar` on `<main>`, so its last content scrolls clear, and
`scroll-pb-under-bar` on `<html>` (`scrollPaddingOf`), so a field that takes
the focus by keyboard is scrolled clear of the bar, never under it (WCAG 2.2,
2.4.11); the delete page gets neither. The browser scrolls a focused control
only when it is out of the window, so the scroll padding's 4rem is what
keeps a taller control beside it in a row clear. Every page has
`viewport-fit=cover` (`VIEWPORT`, `src/head.ts`), so the bars, `<main>` and
the header take the safe-area insets themselves (`bottom-float`, `px-page`
in `app.css`). Any
other page keeps the header, with the avatar when its loader returns
`account`: the sign-in does.

**Where the login runs is the API's rule.** `signInShown` and `recipesShown`
call `loginRunsIn` from `@paste-and-taste/api/login-environments`, the same
function the API mounts `/login` and `/recipes` by, never a list of their own;
`test/login-environments.test.ts` fails when the web app and the API
disagree. That export is the only API code the server bundles: never import
`@paste-and-taste/api/app` outside tests, which would bundle the whole API.

**The home depends on the environment.** Where the login runs, someone
signed in is redirected to `/<lang>/recipes` (`homePage`, `src/home/home.ts`,
which reads the session as the recipes do); signed out, or when the API
can't say, and anywhere the login doesn't run, which reads no session,
`homeOf` (`src/home/home-of.ts`) picks it: the API's health in development and preview, the building page in
production, which reads no health and has no form, input or script of its own.
The health also has its own page in every environment, `/<lang>/health`, and
that is what the deploy's smoke reads (`scripts/check-web.ts`), whatever the
home shows; the smoke also checks that each home answers 200 with its `lang`
and, where indexing is blocked, `noindex`
(`docs/adr/2026-11-25-production-home-is-the-building-page.md`).

**Every screen follows `DESIGN.md`'s screen rules** (section 10): one
centred column, long text from the left, one main button as wide as the
column, every other action a text action, no line that says what the screen
shows, and a destructive action confirmed the same way everywhere. A change
to a screen meets them, and a plan that touches a screen lists each screen it
changes with how it meets each rule, or which it breaks and why.

**Shared pieces live in `src/pieces/`**: the button (main, secondary,
danger, text or danger-text, `wide` to span its column, `size="bar"` for a
button fixed in a floating bar, 48px tall and filling what the bar leaves,
`href` for a link
that looks the same and opens a page, `busy` for its working state, its words
laid over its own and the spinner hanging off them, taking no room, and
`waiting` for `aria-disabled` with the disabled look), the text field
(its label inside it, resting where the text goes and floated onto the top
border by CSS alone, from the box's named group (`group/field`,
`group-has-*/field`, so no group around a field moves its label) on the input's
`:placeholder-shown`, `:autofill` and `:focus`, its placeholder always a
space; the floated label's cut takes the page's `surface`, or a card's
with `raised`; `readOnly`, `shortCode` for a short code of a fixed length, shown
centred and spaced by `tracking-code`, a `suffix` written inside it and shown
once the label floats, `row` for
a field in a fieldset's row, named by its label and the row's legend, and its
error, `FieldError`, centred on one line or two, which a feature's own field,
such as the recipe form's text area, uses too; `app.css` keeps an autofilled
field's own colours), the checkbox (its label text, or text with its own
markup such as a bold quantity), the card, and the sheet that confirms a
destructive action, or shows something without leaving the page from a
text action's trigger, one file each. A piece is plain React with no router
and no server function, takes its texts as props, and is styled only from the
tokens. Anything only one feature uses stays in that feature's folder; a
piece moves to `src/pieces/` when a second feature needs it. A screen
arranges pieces and never picks a colour or a size of its own. Every piece is
shown in every state on the showcase page, `/en/showcase` and `/es/showcase`
(`src/showcase/`), which answers in development and preview and is 404 in
production, through `showcaseShown`: a new piece, or a new state of one, goes
there too.

**The API is called only from the web app's server**, inside a server
function or by the wake below, through
`createApiClient` from `@paste-and-taste/api-client` with `WebConfig.api`:
never a hand-written `fetch`, never a copied type, and never from the browser
(the API sends no CORS headers). `WebConfig.api` is the Service binding `API`
when deployed and `API_URL` over HTTP under `vite dev`; never call the
binding's `fetch` detached from it. A call catches `ApiError` and `ApiUnreachableError` and turns
them into states the view shows, with text from the translation files. Never
an error's own message, and never a stack trace.

**Logs.** Deployed, everything the web app's server logs is kept in Workers
Logs (`docs/adr/2026-11-25-logs-in-workers-logs.md`), so nothing our code logs
holds an email address, a sign-in code, a cookie or a session token.

**A page load wakes the database.** `src/server.ts` wraps Start's handler in
`withWake` (`src/wake/wake.ts`): a `GET` that asks for HTML and isn't under
`/_serverFn` sends the API's `GET /wake` beside the page, kept alive with the
Workers runtime's `waitUntil`, which `src/server.ts` imports from
`cloudflare:workers` and passes in. The page never awaits it, and a failed wake
is only logged on the server. Nothing is stored in the browser for it, and
nothing is remembered between requests: each page load sends one, the redirect
at `/` included. Server functions, the favicon and anything not asking for HTML
send none.

**Styles are Tailwind utilities from the tokens.** Every colour, font, text
size, radius, control size, duration, easing and animation is a token in
`src/styles/tokens.css`, named by its role, never by its value. A component
takes those only from the tokens' utilities (`bg-surface`, `text-text-muted`,
`rounded-control`, `duration-quick`): never a raw or arbitrary one like `bg-[#fff]` or
`duration-[300ms]`, never a variable like `animate-(--x)`, and never a number
Tailwind turns into a value with no token, like `duration-300`;
`test/showcase.test.tsx` fails on all three in the showcase page. Spacing
uses Tailwind's own scale; a control's height (`h-control`), the touch target
(`min-h-touch`) and the text sizes of `DESIGN.md` (`text-body`,
`text-small`) are tokens, and Tailwind's other type sizes stay. Tailwind's own
palette, fonts, radii, easings and animations are removed there, so
`bg-red-500` and `animate-spin` don't exist. Every colour has a light value in
`@theme static` and a dark one in the `prefers-color-scheme: dark` block after it, so
no component knows which mode is on; `test/tokens.test.ts` fails when the two
sets name different tokens. A screen dark in both modes, a cooking screen,
gets the same dark values from `:root[data-scheme="dark"]`, a copy of that
block with `color-scheme: dark`, which the test keeps equal to it. A new role is a new token in that file,
under Tailwind's namespace for it: a duration is `--transition-duration-*`,
or `duration-*` silently produces nothing. `src/styles/app.css` imports
Tailwind, the tokens and the fonts, and styles what has no class (`body`, `h1`, focus);
the root links it from `<head>`, so a page is styled before JavaScript runs.
The typefaces come only from `src/styles/fonts.css`, served by the app, never
by another host, with `font-display: optional`; `src/styles/fonts.ts`
preloads the same files from the root, and `test/fonts.test.ts` fails when the
two name different files. `public/_headers` caches `/assets/*` for a year:
never widen it to a file without a hash in its name.
Markup the deploy check or a test matches exactly (`<h1>`, `<dt>`, `<dd>`, `<p
role="alert">`) carries no class and is styled from its parent.

**Motion is CSS, with no animation library.** Hover, focus and a press are CSS
transitions from the tokens' durations and easings; a bare `transition` takes
the default ones, which the tokens set too. With `prefers-reduced-motion:
reduce` the duration tokens are zero, so a transition written from them stops
on its own. An animation is an `--animate-*` token with its `@keyframes` in
`tokens.css`, like the checkbox's `bounce` and `draw`: it takes its duration
from a duration token and fills `both`, and the element's own style is its
last frame, so with the durations at zero it shows that frame and doesn't
move. `test/tokens.test.ts` fails when an animation reads anything else, or a
duration token isn't zeroed for reduced motion. The passage between pages is
a cross-document view transition from `app.css` (`@view-transition`), lasting
`--transition-duration-page` (300 ms), switched off under reduced motion
there, since browsers run it regardless, and only a fade (no keyframes);
`test/tokens.test.ts` holds all three. The spinner's turn (`--animate-turn`)
is the one animation that loops: it can't fill, so under reduced motion its
element is hidden (`motion-reduce:invisible`) instead, and it shows only after
`--transition-duration-patience` (1 s). Springs and
gestures come with the screens that need them: the Web Animations API and a
small spring of our own.

**Every text a person sees is in `src/i18n/en.json` and `src/i18n/es.json`.**
`en.json` is the shape: a key missing from `es.json` fails `typecheck`. A
component gets its texts as `messages` from `messagesFor(lang)`.

**Configuration.** `src/config/config.ts` parses every variable the web app
reads. `src/server.ts` is the only file that imports from `cloudflare:*`: it
parses the config at module scope, so an invalid value stops the Worker from
starting, and passes it to every request as Start's request context. A server
function gets it, and the request's origin, through the `withConfig`
middleware. A new variable goes into `wrangler.jsonc`'s top level and into
every `env` block (an environment inherits neither `vars` nor `services`),
into `WebConfig` and its test, then `pnpm -C apps/web exec wrangler types`.
`INDEXING` (`src/indexing.ts`) sets `X-Robots-Tag: noindex` on every response;
keep it in step with `NOINDEX_ENVIRONMENTS` in `scripts/check-web.ts`.
`APP_ENV` names the environment, `development`, `preview` or `production`, as
`WebConfig.environment`; preview and production both block indexing, so code
that differs between them reads this.

**Environments are chosen at build time**, with `CLOUDFLARE_ENV`; `wrangler
deploy` deploys what the build wrote. `scripts/check-web.ts`, run by
`pnpm -C apps/web smoke`, is the check after each deploy: it reads rendered
markup only. Node runs the scripts directly, so `scripts/` uses `.ts`
imports and erasable syntax only.

**Generated files are never edited:** `src/routeTree.gen.ts` (the router
plugin rewrites it on `dev` and `build`) and `worker-configuration.d.ts`
(`wrangler types`). Both are committed, because CI's `Typecheck` job runs with
no build first, and both are excluded from Biome.

**Tests** are vitest on Node with `vitest.config.ts`, which loads no Vite
plugin, and browser tests, `browser/*.spec.ts`, which Playwright runs
(`playwright.config.ts`, `pnpm test:browser`). Code with behaviour gets a test
on Node first: logic goes in a pure module, with what it touches passed in
(`sign-in/code.ts`, `recipes/row-drag.ts`), and a view's markup is read from
`renderToString`. A browser test holds what Node can't see: the focus, pointer
events and touch, navigation, a page with no JavaScript, the routes' wiring,
and what CSS lets through (`pointer-events`). It runs the built app, served by
`vite preview` as it deploys, against the real API code on a database the run
throws away (`pnpm -C apps/api browser-api`); it finds things by role and
visible text, at 390 px in Spanish, and waits on what the page shows, never a
fixed time: `git grep waitForTimeout -- apps/web
':!apps/web/worker-configuration.d.ts'` prints nothing (the generated Workers
types name an option of Cloudflare's own). It waits
for the page to be ready before acting on what only the script answers
(`hydrated`, and `rowsReady` in the form), or it passes by luck. Each test
signs in an address of its own through the harness (`account`), so none reads
another's data; only `browser/sign-in.spec.ts` asks for a code through the
pages.
A page that asks any host but this machine fails its test (`onlyLocalhost`).
Nothing in `src/`, the Worker or `wrangler.jsonc` exists for a test. A browser
test is written after its code, so it is seen failing by breaking that code
once, and the pull request names the change.
