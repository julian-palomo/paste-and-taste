import { type ReactNode, useEffect, useId, useState } from "react";
import type { Language, Messages } from "../i18n/i18n.ts";
import { Button } from "../pieces/button.tsx";
import { Card } from "../pieces/card.tsx";
import { Checkbox } from "../pieces/checkbox.tsx";
import { TextField } from "../pieces/text-field.tsx";
import { useWorking } from "../pieces/working.tsx";
import { pressBeforeCode, watchCode } from "./code.ts";
import { EnvelopeSent } from "./notice-drawing.tsx";
import { OrDivider } from "./passkey-view.tsx";
import type { Pending, SignInErrorKind } from "./relay.ts";
import type { Session } from "./sign-in.ts";

// Where each form posts: a server function's address. The forms work with
// no JavaScript, and each answers with a redirect back to this page.
type Actions = { sendCode: string; signIn: string; changeAddress: string; signOut: string };

type Props = {
  lang: Language;
  messages: Messages;
  session: Session;
  pending: Pending | undefined;
  error: SignInErrorKind | undefined;
  step: "passkey" | "passkey-added" | "email" | undefined;
  // The page to go back to after signing in, sent back by every form.
  next: string | undefined;
  // Only invited addresses get a code: the address step says so.
  byInvitation: boolean;
  actions: Actions;
  // The passkey buttons, which need JavaScript; null when rendered without.
  passkeySignIn: ReactNode;
  passkeyRegister: ReactNode;
  // The mark that a passkey was used in this browser, and passkey-first's
  // button (passkey.tsx), rendered on the server too.
  passkeyUsed: boolean;
  passkeyFirst: ReactNode;
  // Whether the code is written, as the code step's script last saw it;
  // undefined on the server, where the button is active. Tests set it.
  codeWritten?: boolean | undefined;
  // Whether a press came before the six digits; tests set it.
  codeMissing?: boolean | undefined;
};

function errorText(messages: Messages, kind: SignInErrorKind): string {
  return {
    "invalid-email": messages.signInErrorInvalidEmail,
    "too-many-codes": messages.signInErrorTooManyCodes,
    "wrong-code": messages.signInErrorWrongCode,
    "too-many": messages.signInErrorTooMany,
    unreachable: messages.signInErrorUnreachable,
    "too-soon": messages.signInErrorTooSoon,
    "start-again": messages.signInErrorStartAgain,
    "passkey-failed": messages.signInErrorPasskeyFailed,
    "passkey-not-created": messages.signInErrorPasskeyNotCreated,
    "code-not-sent": messages.signInErrorCodeNotSent,
  }[kind];
}

// Each step shows only the errors that come back to it, on its field. An
// address can carry another step's (a reload, or going back once the cookie
// is gone or changed); that step shows nothing for it. The passkey's errors
// belong to the passkey; "too-soon" is the code step's own line, not a field's.
const ADDRESS_FIELD_KINDS: readonly SignInErrorKind[] = [
  "invalid-email",
  "too-many-codes",
  "too-many",
  "unreachable",
  "start-again",
  "code-not-sent",
];
const CODE_FIELD_KINDS: readonly SignInErrorKind[] = ["wrong-code", "too-many", "unreachable"];
// What a passkey sign-in can come back with, shown under passkey-first's button.
const PASSKEY_FIRST_KINDS: readonly SignInErrorKind[] = [
  "passkey-failed",
  "too-many",
  "unreachable",
];
const fieldErrorOf = (error: SignInErrorKind | undefined, kinds: readonly SignInErrorKind[]) =>
  error && kinds.includes(error) ? error : undefined;

// <h1> and <p role="alert"> carry no class: tests match them exactly.
export function SignInView(props: Props) {
  if (props.session.kind === "signed-in")
    return <SignedIn {...props} user={props.session.user} hasPasskey={props.session.hasPasskey} />;
  if (props.pending?.sentAt !== undefined)
    return <CodeStep {...props} email={props.pending.email} />;
  // With the mark, the passkey first; an address being signed in with, or the
  // email asked for, is the email step's.
  if (props.passkeyUsed && props.step !== "email" && props.pending === undefined)
    return <PasskeyFirstStep {...props} />;
  return <AddressStep {...props} />;
}

// A form that posts to a server function, with the page's language, which
// the redirect goes back to.
// `working` is what its button says while the page waits on the server: the
// submit starts the working state and the browser still posts the form, whose
// values it has taken before React renders again.
function PostForm({
  action,
  lang,
  next,
  working,
  waitsForCode,
  children,
}: {
  action: string;
  lang: Language;
  next?: string | undefined;
  working: string;
  // The code's form: app.css gives its button the waiting look, from the
  // first frame, while the code field is empty and scripts run.
  waitsForCode?: boolean;
  children: ReactNode;
}) {
  const { dispatch } = useWorking();
  return (
    <form
      action={action}
      method="post"
      encType="multipart/form-data"
      className="flex flex-col items-start gap-4"
      data-waits-for-code={waitsForCode ? "" : undefined}
      onSubmit={() => dispatch({ type: "started", label: working, on: action })}
    >
      <input type="hidden" name="lang" value={lang} />
      {next && <input type="hidden" name="next" value={next} />}
      {children}
    </form>
  );
}

// An error under what it is about: centred while it fits on one line, and
// read from the left edge once it wraps, as the width it fills is the column's.
function Alert({ text }: { text: string }) {
  return (
    <div className="mx-auto w-fit text-left text-body text-danger">
      <p role="alert">{text}</p>
    </div>
  );
}

// A notice: an action worked. Not an alert, which reports an error, and not
// told by colour alone: the envelope, hidden from screen readers, and the
// words, whose id a field names in aria-describedby. A soft card that arrives
// once with the page; with reduced motion it is simply there.
function Notice({ id, text }: { id: string; text: string }) {
  return (
    <div className="flex animate-arrive items-center justify-center gap-3 rounded-row bg-accent-soft px-4 py-3">
      <EnvelopeSent />
      <span id={id} className="font-bold text-body text-text">
        {text}
      </span>
    </div>
  );
}

// Every state of the sign-in: one centred column, as narrow as a phone's at
// every width, with its heading and the lines under it centred.
const column = "mx-auto flex w-full max-w-sm flex-col gap-8";

// One step of the sign-in. While it works it is inert, so nothing on it can be
// pressed or focused, links included, and a status line after it, outside
// what is inert (which screen readers skip), says the same words.
function Step({ children }: { children: ReactNode }) {
  const { working } = useWorking();
  return (
    <>
      <section
        className={column}
        inert={working !== null || undefined}
        aria-busy={working !== null || undefined}
      >
        {children}
      </section>
      <p role="status" className="sr-only">
        {working?.label ?? ""}
      </p>
    </>
  );
}

// What a button says while its step works: the words, when the action is its
// own, or when the browser started one and it is the step's main button.
function useBusy() {
  const { working } = useWorking();
  return (on: string, main = false) =>
    working && (working.on === on || (main && working.on === "main")) ? working.label : undefined;
}

// What the app keeps about whoever signs in: the last thing in each step's
// column, small and centred. A plain <a>, so it works with no JavaScript.
function PrivacyLink({ lang, messages }: { lang: Language; messages: Messages }) {
  return (
    <a
      href={`/${lang}/privacy`}
      className="self-center text-small text-text-muted underline underline-offset-4 transition-colors hover:text-text"
    >
      {messages.signInPrivacy}
    </a>
  );
}

// A link drawn as a text action: bold accent text, underlined, a touch tall.
const textActionLink =
  "inline-flex min-h-touch items-center px-3 font-bold text-body text-accent underline underline-offset-4 transition-colors hover:text-text";

function PasskeyFirstStep({ lang, messages, error, next, passkeyFirst }: Props) {
  const shownError = fieldErrorOf(error, PASSKEY_FIRST_KINDS);
  const emailStep = `/${lang}/sign-in?${new URLSearchParams({ step: "email", ...(next ? { next } : {}) })}`;
  return (
    <Step>
      <div className="flex flex-col gap-2 text-center">
        <h1>{messages.signInHeading}</h1>
      </div>
      {/* The box changes what the button does, so it comes first, as on the
          email step; outside the button's form, since the passkey reads it by
          its name and a press with no JavaScript would drop it. */}
      <div className="flex flex-col gap-4">
        <div className="flex w-full justify-center">
          <Checkbox label={messages.signInRemember} name="remember" value="on" />
        </div>
        {passkeyFirst}
        {shownError && <Alert text={errorText(messages, shownError)} />}
      </div>
      {/* The email is the second way in, after the divider. */}
      <div className="flex flex-col items-center gap-4">
        <OrDivider messages={messages} />
        <a href={emailStep} className={textActionLink}>
          {messages.signInUseEmail}
        </a>
      </div>
      <PrivacyLink lang={lang} messages={messages} />
    </Step>
  );
}

function AddressStep({
  lang,
  messages,
  pending,
  error,
  byInvitation,
  actions,
  passkeySignIn,
  next,
}: Props) {
  // A failed passkey is said next to the passkey; creating one happens only
  // from the offer, so passkey-not-created shows nothing here.
  const fieldError = fieldErrorOf(error, ADDRESS_FIELD_KINDS);
  const busy = useBusy();
  const { working } = useWorking();
  return (
    <Step>
      <div className="flex flex-col gap-2 text-center">
        <h1>{messages.signInHeading}</h1>
        {byInvitation && <p className="text-body text-text-muted">{messages.signInInvitedOnly}</p>}
      </div>
      <PostForm action={actions.sendCode} lang={lang} next={next} working={messages.workingSending}>
        <TextField
          label={messages.signInEmail}
          name="email"
          type="email"
          // webauthn last: with JavaScript, passkey.tsx keeps a conditional
          // request waiting, and the browser offers the passkey here.
          autoComplete="email webauthn"
          required
          defaultValue={pending?.email}
          error={fieldError && errorText(messages, fieldError)}
          autoFocus={fieldError !== undefined}
          readOnly={working !== null}
        />
        {/* The page's only remember box, for both ways in: the code step
            sends it on, and the passkey reads this box (passkey.tsx). */}
        <div className="flex w-full justify-center">
          <Checkbox
            label={messages.signInRemember}
            name="remember"
            value="on"
            defaultChecked={pending?.remember === true}
          />
        </div>
        <Button kind="main" type="submit" wide busy={busy(actions.sendCode, true)}>
          {messages.signInSendCode}
        </Button>
      </PostForm>
      <div className="flex flex-col gap-4">
        {passkeySignIn}
        {error === "passkey-failed" && <Alert text={errorText(messages, error)} />}
      </div>
      <PrivacyLink lang={lang} messages={messages} />
    </Step>
  );
}

function CodeStep({
  lang,
  messages,
  pending,
  error,
  byInvitation,
  actions,
  email,
  next,
  codeWritten,
  codeMissing,
}: Props & { email: string }) {
  // The button waits for the six digits: what the script sees in the field,
  // from hydration on, and whether a press came before them.
  const [written, setWritten] = useState(codeWritten);
  const [missing, setMissing] = useState(codeMissing ?? false);
  useEffect(() => {
    const field = document.querySelector<HTMLInputElement>('input[name="code"]');
    if (!field) return;
    return watchCode(
      {
        value: () => field.value,
        onInput: (run) => {
          field.addEventListener("input", run);
          return () => field.removeEventListener("input", run);
        },
        onPageShow: (run) => {
          window.addEventListener("pageshow", run);
          return () => window.removeEventListener("pageshow", run);
        },
      },
      (yes) => {
        setWritten(yes);
        if (yes) setMissing(false);
      },
    );
  }, []);
  const fieldError = fieldErrorOf(error, CODE_FIELD_KINDS);
  // Another code went out, and nothing failed since: say so, and give the
  // field the focus so a screen reader reads it out with the field.
  const resent = pending?.resent === true && error === undefined;
  // Asked again within the minute: a line of its own where the notice goes,
  // read out the same way, with the field neither red nor marked invalid.
  const tooSoon = error === "too-soon";
  const noticeId = useId();
  // Ticked on the email step: sent on with the code, and with another code.
  const remember = pending?.remember && <input type="hidden" name="remember" value="on" />;
  const busy = useBusy();
  const { working } = useWorking();
  return (
    <Step>
      <div className="flex flex-col gap-2 text-center">
        <h1>{messages.signInCodeHeading}</h1>
        <p className="text-body">
          {byInvitation ? messages.signInCodeSentToIfInvited : messages.signInCodeSentTo}{" "}
          <strong>{email}</strong>
        </p>
        <p className="text-body text-text-muted">{messages.signInSpam}</p>
      </div>
      {resent && (
        <Notice
          id={noticeId}
          text={byInvitation ? messages.signInCodeResentIfInvited : messages.signInCodeResent}
        />
      )}
      {tooSoon && (
        <p id={noticeId} className="text-center text-body text-text">
          {errorText(messages, "too-soon")}
        </p>
      )}
      <PostForm
        action={actions.signIn}
        lang={lang}
        next={next}
        working={messages.workingSigningIn}
        waitsForCode
      >
        <TextField
          label={messages.signInCode}
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          required
          error={
            missing ? messages.signInCodeMissing : fieldError && errorText(messages, fieldError)
          }
          shortCode
          autoFocus={fieldError !== undefined || resent || tooSoon}
          describedBy={resent || tooSoon ? noticeId : undefined}
          readOnly={working !== null}
        />
        {remember}
        <Button
          kind="main"
          type="submit"
          wide
          busy={busy(actions.signIn, true)}
          waiting={written === false}
          onClick={(event) =>
            pressBeforeCode(written !== false, {
              stop: () => event.preventDefault(),
              focusField: () =>
                document.querySelector<HTMLInputElement>('input[name="code"]')?.focus(),
              say: () => setMissing(true),
            })
          }
        >
          {messages.signInEnter}
        </Button>
      </PostForm>
      {/* Side by side and centred, two lines when the column is too narrow;
          each still its own form, sent with no JavaScript. */}
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
        <PostForm
          action={actions.sendCode}
          lang={lang}
          next={next}
          working={messages.workingSending}
        >
          <input type="hidden" name="email" value={email} />
          {remember}
          <Button kind="text" type="submit" busy={busy(actions.sendCode)}>
            {messages.signInResend}
          </Button>
        </PostForm>
        <PostForm
          action={actions.changeAddress}
          lang={lang}
          next={next}
          working={messages.workingMoment}
        >
          <Button kind="text" type="submit" busy={busy(actions.changeAddress)}>
            {messages.signInChangeAddress}
          </Button>
        </PostForm>
      </div>
      <PrivacyLink lang={lang} messages={messages} />
    </Step>
  );
}

function SignedIn({
  lang,
  messages,
  error,
  step,
  actions,
  passkeyRegister,
  user,
  hasPasskey,
}: Props & { user: { email: string }; hasPasskey: boolean }) {
  // A code that couldn't be sent belongs to the email step only.
  const shownError = error === "code-not-sent" ? undefined : error;
  // An account that has a passkey isn't offered another.
  const offered = step === "passkey" && !hasPasskey;
  const busy = useBusy();
  return (
    <Step>
      <div className="flex flex-col gap-2 text-center">
        <h1>{messages.signInSignedInHeading}</h1>
        <p className="text-body">
          {messages.signInSignedInAs} <strong>{user.email}</strong>
        </p>
      </div>
      {offered && (
        <Card>
          {/* Everything centred; the main button spans the card, and "not
              now" is text. */}
          <div className="flex flex-col gap-4">
            <h2 className="text-center font-display text-xl font-bold">
              {messages.signInPasskeyOfferHeading}
            </h2>
            {/* Two short lines, so centred; the second, muted, is for whoever
                distrusts a passkey (docs/product.md). */}
            <div className="flex flex-col gap-2">
              <p className="text-center text-body">{messages.signInPasskeyOfferBody}</p>
              <p className="text-center text-small text-text-muted">
                {messages.signInPasskeyOfferReassurance}
              </p>
            </div>
            {passkeyRegister}
            {shownError && <Alert text={errorText(messages, shownError)} />}
            <div className="flex justify-center">
              {/* A link, since it only goes on to Mis recetas, drawn as the
                  text button. */}
              <a href={`/${lang}/recipes`} className={textActionLink}>
                {messages.signInNotNow}
              </a>
            </div>
          </div>
        </Card>
      )}
      {step === "passkey-added" && (
        <>
          <p className="text-center text-body">{messages.signInPasskeyAdded}</p>
          {/* The step's one main action: on to Mis recetas. */}
          <Button kind="main" href={`/${lang}/recipes`} wide>
            {messages.signInGoToRecipes}
          </Button>
        </>
      )}
      {!offered && shownError && <Alert text={errorText(messages, shownError)} />}
      <div className="flex justify-center">
        <PostForm action={actions.signOut} lang={lang} working={messages.workingSigningOut}>
          <Button kind="text" type="submit" busy={busy(actions.signOut)}>
            {messages.signInSignOut}
          </Button>
        </PostForm>
      </div>
      <PrivacyLink lang={lang} messages={messages} />
    </Step>
  );
}
