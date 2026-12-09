import type { KeyboardEvent, MouseEvent, ReactNode, Ref } from "react";

// A pill with a fill loses the fill when disabled and gets a dashed outline:
// its shape changes, not only its colour.
const filled =
  "h-control rounded-control px-6 disabled:border-2 disabled:border-dashed disabled:border-border-control disabled:bg-transparent";

const kinds = {
  main: `${filled} bg-main-button text-on-main-button enabled:not-aria-disabled:hover:bg-main-button-hover`,
  secondary: `${filled} bg-chip text-text enabled:not-aria-disabled:hover:bg-accent-middle`,
  // The one filled red action of a page, such as deleting the account.
  danger: `${filled} bg-danger-button text-on-danger-button enabled:not-aria-disabled:hover:bg-danger-button-hover`,
  // An action beside the main one: underlined accent text with no fill and no
  // border, still a touch target. Disabled, it loses the underline.
  text: "min-h-touch px-3 text-accent underline underline-offset-4 enabled:not-aria-disabled:hover:text-text disabled:no-underline",
  // A destructive action written as text, such as deleting a recipe: it reads
  // as one before its question.
  "danger-text":
    "min-h-touch px-3 text-danger underline underline-offset-4 enabled:not-aria-disabled:hover:text-text disabled:no-underline",
};

const shared = "inline-flex items-center justify-center font-bold text-body transition-colors";

// A button that waits for something typed first: aria-disabled, so it keeps
// the focus and still answers a press, with the disabled look (DESIGN.md,
// section 10). Its hover fill is off (not-aria-disabled: above).
const waitingLook =
  "aria-disabled:border-2 aria-disabled:border-dashed aria-disabled:border-border-control aria-disabled:bg-transparent aria-disabled:text-text-muted aria-disabled:cursor-not-allowed";

// A button. `type` has no default: HTML's is "submit", so a button written
// without one would submit its form by accident. `wide` makes it as wide as
// its column, for the one main action of a step. `size="bar"` is for a button
// fixed inside a floating bar: it takes the touch target's 48 px in place of
// the control's 54, which the bar's 56 couldn't hold, and fills what the bar
// leaves beside its other actions. With `href` it is a link
// that looks the same, for an action that opens a page: it works with no
// JavaScript. A link is never disabled, so its states drop `enabled:` and
// `disabled:`. `busy` is the working state of an action that waits on the
// server: the button keeps its place, width and fill, says those words over
// its own, shows a spinner after a second, and isn't disabled, which would
// turn it dashed; its step, made inert, is what stops a second press.
export function Button(
  props: { kind: keyof typeof kinds; wide?: boolean; size?: "bar"; children: ReactNode } & (
    | {
        type: "submit" | "button";
        disabled?: boolean;
        autoFocus?: boolean;
        busy?: string | undefined;
        // Waits for something typed first: aria-disabled, not disabled.
        waiting?: boolean;
        onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
        // For an item of a menu, such as a recipe row's: its role, its place
        // in the tab order, its keyboard and a ref to focus it.
        role?: "menuitem";
        tabIndex?: number;
        onKeyDown?: (event: KeyboardEvent<HTMLButtonElement>) => void;
        ref?: Ref<HTMLButtonElement>;
        href?: never;
      }
    | {
        href: string;
        onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
        type?: never;
        disabled?: never;
      }
  ),
) {
  const { kind, wide, size, children } = props;
  const look =
    size === "bar" ? `${kinds[kind].replace("h-control", "h-touch")} flex-1 min-w-0` : kinds[kind];
  const width = wide && size !== "bar" ? " w-full" : "";
  if (props.href !== undefined) {
    const link = look
      .split(" ")
      .filter((name) => !name.startsWith("disabled:"))
      .map((name) => name.replace(/^enabled:/, "").replace(/^not-aria-disabled:/, ""))
      .join(" ");
    return (
      <a
        href={props.href}
        onClick={props.onClick}
        className={`${shared} ${link}${width} cursor-pointer`}
      >
        {children}
      </a>
    );
  }
  return (
    <button
      type={props.type}
      disabled={props.disabled}
      // biome-ignore lint/a11y/noAutofocus: only a dialog's safe action asks for it, so showModal() focuses that one and never the first, the destructive one; a closed dialog isn't rendered, so the page's load moves no focus.
      autoFocus={props.autoFocus}
      aria-busy={props.busy ? true : undefined}
      aria-disabled={props.waiting ? true : undefined}
      onClick={props.onClick}
      role={props.role}
      tabIndex={props.tabIndex}
      onKeyDown={props.onKeyDown}
      ref={props.ref}
      className={`${shared} ${look}${width}${props.busy ? " relative" : ""} enabled:not-aria-disabled:cursor-pointer disabled:cursor-not-allowed disabled:text-text-muted ${waitingLook}`}
    >
      {props.busy === undefined ? (
        children
      ) : (
        <>
          {/* The resting words keep the button's width, unseen; the working
              words sit over them, centred, and the spinner hangs off their
              end: neither takes room, so the words never move. */}
          <span className="invisible">{children}</span>
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="relative whitespace-nowrap">
              {props.busy}
              <span
                aria-hidden="true"
                className="absolute top-1/2 left-full ms-spinner-gap -translate-y-1/2 animate-appear-late motion-reduce:invisible"
              >
                <span className="spinner animate-turn" />
              </span>
            </span>
          </span>
        </>
      )}
    </button>
  );
}
