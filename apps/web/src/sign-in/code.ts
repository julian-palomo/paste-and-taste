// The code step's button waits for the six digits (DESIGN.md, section 10).
// No DOM here: passkey.tsx's way, with the page's calls passed in, so tests
// run it on Node.

// Written: the six digits, typed, pasted or filled in by the browser.
export const codeWritten = (value: string) => /^\d{6}$/.test(value.trim());

type CodeField = {
  value: () => string;
  onInput: (run: () => void) => () => void;
  onPageShow: (run: () => void) => () => void;
};

// Says whether the code is written: at once, for a value the browser restored
// or filled before the script ran, then on every input (typing, pasting, the
// browser's one-time-code fill) and when the page comes back from the
// back/forward cache. Returns what unwires it.
export function watchCode(field: CodeField, written: (yes: boolean) => void): () => void {
  const report = () => written(codeWritten(field.value()));
  report();
  const offInput = field.onInput(report);
  const offPageShow = field.onPageShow(report);
  return () => {
    offInput();
    offPageShow();
  };
}

// On the button's click, which comes before the browser's own validation and
// before the form's submit: a press before the code sends nothing, starts no
// working state, and says why on the field.
export function pressBeforeCode(
  written: boolean,
  act: { stop: () => void; focusField: () => void; say: () => void },
): void {
  if (written) return;
  act.stop();
  act.focusField();
  act.say();
}
