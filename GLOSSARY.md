# Glossary

One word for each of the app's own concepts. Issues, plans, tests, code names
and docs use these words, so the same thing is never called two names. A new
concept, or a sharper word for one, is added here in the same pull request
that brings it. Older docs and the decision records keep the words they were
written with.

Each entry gives the term, the Spanish word the app shows where the design or
the owner has decided it, what the concept is, and the words not to use for
it. A word still undecided is marked open.

## Recipes

**Recipe** (receta): A dish's ingredients and steps in the app's one format,
which a user keeps, edits and cooks from.\
_Avoid_: post, entry.

**Source**: Where a recipe came from: an Instagram post, a YouTube video or a
web page, kept as its link.\
_Avoid_: origin.

**Import**: Making a recipe from a source's link. It runs in the background.
The app's button says "Guardar receta".\
_Avoid_: scrape, parse (as names for the whole step).

**Import limit**: How many imports a user may make.\
_Avoid_: quota.

**Tip**: What a post teaches that isn't a recipe. It is saved like one and
marked with a tag. Spanish word: open.\
_Avoid_: hack, trick.

**Variant**: Another form of a recipe that lives beside it, with
ingredients changed or added or the steps in another order.\
_Avoid_: version (see Note).

**Note**: What a user writes to change their recipe; a model rewrites the
recipe with it, and the earlier **version** is kept.\
_Avoid_: comment, annotation; and "note" for the text sent with a recipe,
which is the conversation's first message.

**Servings**: How many people a recipe is for, a whole number. A recipe's
page can show it for another number, with its quantities scaled, which is
never saved (`?servings=`).\
_Avoid_: portions, yield.

**Ingredient** (ingrediente): What a recipe uses, with its quantity and unit
when the source gives them.

**Step** (paso): One instruction of a recipe, in its order.\
_Avoid_: instruction (as the name for one), direction.

**Cooking mode** (modo cocinar): A recipe followed one step per screen, in
large type, with the ingredients one tap away and the screen kept on, from
"Cocinar paso a paso" on its page. The button the app shows is "Cocinar paso
a paso", and the mode's screens are "Antes de empezar", a step, and "¡A
probar!".\
_Avoid_: cook view, kitchen mode, step mode.

**Time** (tiempo): How long a recipe takes, in whole minutes.\
_Avoid_: duration, cook time (for the whole).

**Icon**: The food drawing that stands for a recipe in the lists: the one the
user chose, or the one guessed from its ingredients (**Automático** on the
form); **plate** when none fits. It sits on a tile of its own colour.\
_Avoid_: image, picture, thumbnail (a picture of the dish is a photo).

**Photo**: A picture on a recipe, from its source or added by a user.\
_Avoid_: image (kept for the app's own drawings).

**Tag** (etiqueta): A word on a recipe that groups it with others. A **fixed
tag** comes with the app and is the same for everyone; an **own tag** is one a
user adds; a **pinned tag** shows at the top of a user's recipes.\
_Avoid_: folder, category, label.

**Rating**: Wooden spoons on a recipe. What it means is open.\
_Avoid_: score, stars.

**Recipe book** (recetario): All the recipes a user keeps.\
_Avoid_: library, collection, cookbook.

## People

**User**: A person with an account.\
_Avoid_: member, customer.

**Account** (cuenta): A user's name, email address, sign-in and avatar photo.
Better Auth's own table of that name is `auth_account` in the database and
`authAccount` in code, and is never shown.

**Account page** (Tu cuenta): The page with the address a user signs in
with, signing out and deleting the account, opened from the avatar.

**Bottom navigation**: The bar floating at the bottom of a signed-in app
screen with the places that exist, each an icon over its label: today "Mis
recetas" and "Añadir".\
_Avoid_: tab bar, bottom bar, menu.

**Save bar**: The bar floating at the bottom of the recipe form, in place of
the bottom navigation: "Cancelar" as text and "Guardar receta", the form's
submit.\
_Avoid_: action bar, footer, toolbar.

**Avatar**: The round tile at the top right of every signed-in screen that
opens the account page: the initial of the user's email address on a soft
tint, until a photo can be chosen.\
_Avoid_: profile picture, user icon.

**Sign-in code** (código): The six digits sent to a user's email address to
sign in. It lasts 5 minutes and allows 3 tries.\
_Avoid_: OTP, token, PIN (in the app's words; OTP stays in Better Auth's own
names).

**Passkey** (llave de acceso): A key a user's device keeps, offered after
signing in with a code, to sign in the next times without one. The Spanish
word is the one Google's Spanish help uses.\
_Avoid_: biometrics, fingerprint login.

**Session** (sesión): A user signed in on one device, kept by a cookie. It
lasts while the app is open, or 90 days from its last use with **Mantener la
sesión iniciada** ticked, the box at sign-in.\
_Avoid_: login (for the session itself).

**Recent sign-in**: A session that started within the last day. Deleting an
account needs one; with an older session, the user signs in again first.\
_Avoid_: fresh session (Better Auth's name for it, which stays in its code).

**Friend** (amigo, amiga): A user joined to another by a mutual friendship.\
_Avoid_: follower, contact, connection.

**Friend request**: One user asking another to be friends.

**Invited address**: An address the owner has let in before launch, while
sign-up is by invitation. It can get a sign-in code before it has an account.\
_Avoid_: allowlist, whitelist, and "invitation", which is a friend's.

**Invitation link**: A link that brings someone without an account into the
app, sent by WhatsApp or any other way.\
_Avoid_: invite code.

**Group invitation** (invitación): An invitation, inside the app, for a friend
to join a group.

**Group** (grupo): Users who share recipes; it may hold people who aren't each
other's friends.\
_Avoid_: channel, circle, community.

**People tab**: The tab with friends, groups and what has arrived. Its Spanish
word is open ("Mi gente" is drawn as a trial).

## Passing recipes

**Send** (enviar): Pass a recipe to a friend.\
_Avoid_: share (for friends).

**Share** (compartir): Put a recipe in a group.\
_Avoid_: post, publish.

**Shared link**: A recipe's link that anyone can read without an account.\
_Avoid_: public link.

**Copy** (copia): The recipe a user keeps from one sent or shared, theirs to
change, with their own tags.\
_Avoid_: clone, fork, duplicate.

**Copy owner**: The user a copy belongs to. Kept in the data to know who may
change or delete it, and never shown.\
_Avoid_: author, creator, and a bare "owner", which in these docs means the
repo owner.

**Passed by**: The user who sent or shared the recipe a copy was made from.\
_Avoid_: author, from.

## Talking about a recipe

**Conversation** (conversación): All the messages that hang from one recipe.
There is no free chat.\
_Avoid_: chat, thread, channel.

**Message** (mensaje): One thing a user writes in a conversation. What a user
writes when sending or sharing a recipe is its conversation's first message.
The app's buttons say "Comentar" in a group and "Responder" between friends.\
_Avoid_: comment, note (as names for it).

## Building the interface

**Piece**: A button, text field, checkbox, card or sheet that screens are made of,
in the look `DESIGN.md` describes. A screen arranges pieces and picks no
colour or size of its own.\
_Avoid_: widget, primitive.

**Screen rules**: The rules every screen follows, in `DESIGN.md` section 10:
one centred column, long text from the left, one main button per step, every
other action a text action, no line that says what the screen shows.\
_Avoid_: guidelines, style rules.

**Floated label**: A field's label, inside the field where the text will be
until the field has the focus or holds text, then on its top border, cutting
the line. The app never shows the term, so it has no Spanish word.\
_Avoid_: placeholder (a placeholder disappears; the label never does).

**Handle**: The six dots at the left of a row of the recipe form, with
JavaScript: dragged, it moves the row; tapped or from the keyboard, it opens
the row's menu ("Subir", "Bajar", "Quitar"). The app never shows the term, so
it has no Spanish word.\
_Avoid_: grip, drag icon.

**Main button**: A step's one filled button, as wide as the column: "Enviar
código", "Entrar". A step has at most one.\
_Avoid_: primary button, CTA.

**Text action**: Any other action: bold, underlined accent text with no fill
and no border, centred, a button or a link: "Enviar otro código", "Ahora no".
The button piece draws it as its `text` kind.\
_Avoid_: link button, secondary button (the piece's filled kind, which a step
doesn't show).

**Sheet**: What rises from the bottom over a page, with JavaScript, to
confirm a destructive action or to show something without leaving the page,
such as a cooking step's ingredients; without it, the same content is a page
of its own.\
_Avoid_: modal, dialog, popup.

**Passkey autofill**: The browser offering a user's passkey among the email
field's suggestions on the sign-in page, only where the device has one;
choosing it signs in.\
_Avoid_: conditional UI, conditional mediation (WebAuthn's names, not the
app's).

**Passkey mark**: The web app's cookie that says only that a passkey was used
in this browser, with no address and no id, so the sign-in opens with the
passkey. Named on the privacy page.\
_Avoid_: remember-device cookie, trusted device.

**Passkey-first sign-in**: The sign-in step a browser with the passkey mark
gets: one main button, "Entrar con tu llave de acceso", and "Usar mi correo
electrónico" one tap away.\
_Avoid_: passkey login page, quick sign-in.

**Working state**: What an action that waits on the server shows from the
moment it starts until the next page: its words in the gerund ("Entrando…"),
the step inert and its fields read-only, and the spinner after a second
(`DESIGN.md`, section 10).\
_Avoid_: loading, busy, wait (a wait is `DESIGN.md` section 8's longer
kitchen wait).

**Spinner**: The ring that turns beside a working button's words once a
server action has taken more than a second; it takes no room, and under
reduced motion it isn't shown.\
_Avoid_: loader (the kitchen waits of `DESIGN.md` section 8), throbber.

**Notice**: A short line on a page that says an action worked, shown when the
page comes back from a form: "Has pedido otro código." It is not an alert,
which reports an error.\
_Avoid_: message (what a user writes in a conversation), toast, flash.

**Showcase page**: The page that shows every piece in every state, for the
owner to look at. It answers in development and preview, never in
production.\
_Avoid_: style guide, storybook.

## Running the app

**Backup** (copia de seguridad): An encrypted copy of a database, made once a
day and kept 30 days, to bring the database back after a mistake. Only the
owner's key reads one.\
_Avoid_: copy (a recipe a user keeps), snapshot (Neon's own), dump (the file
`pg_dump` writes, before it is encrypted).

**Browser test**: A test that runs the web app in a real browser,
Playwright's Chromium, built as it deploys, against the real API code on a
database the run throws away, for what a test on Node can't see: the focus,
pointer events, navigation, a page with no JavaScript, the routes' wiring.
`pnpm test:browser` runs them, and CI's `Browser tests`.\
_Avoid_: e2e (said only in passing), UI test.

**Building page**: Production's home while the app isn't open: what the app
is, and that it is being built. No form, and nothing about a visitor kept.\
_Avoid_: coming soon, landing page (the landing page is `DESIGN.md`'s Portada).

**Health page**: The web page that shows whether the API answers, and in which
environment, at `/en/health` and `/es/health`. The deploy's smoke reads it.\
_Avoid_: status page.

**Privacy page** (página de privacidad): The page that says what the app keeps
about a person, why, for how long, who processes it and how to have it
deleted, at `/en/privacy` and `/es/privacy`, in every environment.\
_Avoid_: privacy policy, legal notice.

**Wake request**: The cheap request an app sends when it or any of its pages
opens, so the database, which sleeps when idle, is awake by the time the user
acts. The API answers it at `/wake`. Never shown in the app.\
_Avoid_: ping, warm-up, keep-alive.
