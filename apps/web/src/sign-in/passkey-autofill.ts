import type { Options, Result } from "./passkey-flow.ts";

// Passkey autofill: while the email step is open, one conditional WebAuthn
// request waits, so the browser offers this site's passkeys among the email
// field's suggestions, and only where the device has one. No DOM and no
// server import here, so tests run it on Node; passkey.tsx passes the
// browser's calls in.
//
// Each options request sets the passkey's challenge cookie, which the next
// replaces, and counts against the API's login limit per IP, shared with
// code sign-ins. So:
// - one request at a time: every start opens a generation, and whatever an
//   older generation gets back, options or a passkey, is dropped;
// - stop() settles once the options request in flight is back, so the
//   button's own options, asked for after it, set the cookie that counts;
// - options are renewed before the challenge's 5 minutes run out, from one
//   budget per page load that renewals, restarts and failures all share;
// - a request that ends with no passkey soon after it started is a browser
//   that can't keep one waiting: it waits for the next start, or it would
//   spend the budget in a second.

export type AutofillSteps = {
  available: () => Promise<boolean>;
  getOptions: () => Promise<Options>;
  // The conditional request: the passkey's JSON, null for none, or a rejection.
  get: (optionsJson: string, signal: AbortSignal) => Promise<string | null>;
  // The browser handed a passkey over: the page shows it is signing in.
  handedOver: () => void;
  signIn: (responseJson: string) => Promise<Result>;
  done: (result: Result) => void;
  now: () => number;
  timer: { set: (run: () => void, ms: number) => unknown; clear: (handle: unknown) => void };
};

export type PasskeyAutofill = { start(): void; stop(): Promise<void> };

// The challenge lasts 300 s in Better Auth's passkey plugin: a minute is
// left to choose a passkey and to verify it.
export const RENEW_AFTER_MS = 240_000;
// Options requests per page load: about 16 minutes of a page left open.
export const MAX_OPTIONS = 4;
// A person never ends a conditional request, which waits until they pick a
// passkey; a browser's own timeout comes after 60 s or more (Chrome kept one
// 240 s). An end within 10 s is a request the browser couldn't keep.
export const EARLY_END_MS = 10_000;

export function createPasskeyAutofill(
  steps: AutofillSteps,
  limits: { renewAfterMs: number; maxOptions: number; earlyEndMs: number },
): PasskeyAutofill {
  let generation = 0;
  let running = false;
  let used = 0;
  let available: Promise<boolean> | undefined;
  let controller: AbortController | undefined;
  let timer: unknown;
  let inFlight: Promise<unknown> = Promise.resolve();

  function halt() {
    if (timer !== undefined) steps.timer.clear(timer);
    timer = undefined;
    controller?.abort();
    controller = undefined;
  }

  // Ends this generation and opens the next, from the budget.
  function again(current: number) {
    if (current !== generation) return;
    halt();
    generation += 1;
    void run(generation);
  }

  async function run(current: number) {
    available ??= steps.available().catch(() => false);
    if (!(await available) || used >= limits.maxOptions) {
      if (current === generation) running = false;
      return;
    }
    // A stopped generation's options may still be out, after a quick hide and
    // show: this one waits for them, so its own cookie is the last to land.
    await inFlight;
    if (current !== generation) return;
    used += 1;
    const request = steps.getOptions().catch((): Options => ({ ok: false, error: "unreachable" }));
    inFlight = request;
    const options = await request;
    if (current !== generation) return;
    // No options, no autofill: the field, the code and the button still work.
    if (!options.ok) {
      running = false;
      return;
    }
    controller = new AbortController();
    const { signal } = controller;
    timer = steps.timer.set(() => again(current), limits.renewAfterMs);
    const started = steps.now();
    let response: string | null;
    try {
      response = await steps.get(options.optionsJson, signal);
    } catch {
      response = null;
    }
    // Stopped or renewed: an aborted request may still complete, against a
    // challenge that was replaced, so its passkey would only fail.
    if (current !== generation) return;
    if (response === null) {
      // Ended at once: left for the next start, from the same budget.
      if (steps.now() - started < limits.earlyEndMs) {
        halt();
        running = false;
        return;
      }
      // Ended later, as on a timeout: a fresh request.
      return again(current);
    }
    halt();
    generation += 1;
    running = false;
    steps.handedOver();
    // A call that rejects (no connection) still ends in a page: its error.
    steps.done(
      await steps.signIn(response).catch((): Result => ({ ok: false, error: "unreachable" })),
    );
  }

  return {
    start() {
      if (running) return;
      running = true;
      generation += 1;
      void run(generation);
    },
    async stop() {
      generation += 1;
      running = false;
      halt();
      await inFlight;
    },
  };
}

// What the autofill needs from the page: whether it is shown, and when the
// email field gets the focus.
// `onEmailTouched` is what the person does in the email field: a tap
// (pointerdown) or a key (keydown). A focus the page gave isn't one.
export type AutofillPage = {
  visible: () => boolean;
  onVisibility: (run: () => void) => () => void;
  onEmailTouched: (run: () => void) => () => void;
};

// Nothing starts by itself: a sheet on load would ask someone with no
// passkey, or someone who just signed out, for what they didn't ask, and so
// would the focus the page gives the field after an error, for someone who
// only mistyped an address. The person starts it with a tap in the email
// field or its first key; a hidden tab stops it, and showing the tab again
// resumes it only if a touch had started it. Returns what unwires it.
export function wireAutofill(autofill: PasskeyAutofill, page: AutofillPage): () => void {
  let wanted = false;
  const offTouch = page.onEmailTouched(() => {
    wanted = true;
    autofill.start();
  });
  const offVisibility = page.onVisibility(() => {
    if (!page.visible()) void autofill.stop();
    else if (wanted) autofill.start();
  });
  return () => {
    offTouch();
    offVisibility();
    void autofill.stop();
  };
}

// The "Entrar con una llave de acceso" button: the autofill's request ends,
// and its options are back, before the button asks for its own.
export async function passkeyButton(
  autofill: PasskeyAutofill,
  run: () => Promise<Result>,
): Promise<Result> {
  await autofill.stop();
  return run();
}
