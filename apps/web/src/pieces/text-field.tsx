import { useId } from "react";

// A text field with its label inside it (DESIGN.md, section 10). The label
// rests where the text will be, muted, at the body size, and floats onto the
// top border at the left, at text-label, once the field has the focus, holds
// text (a value from the server too, from the first paint) or is filled by the
// browser. CSS alone moves it: the box is a group named field, so no group
// around the field can move its label; the placeholder is a single
// space, so :placeholder-shown tells an empty field, and the label's text is
// floated unless the field is empty, and floated again on :focus or
// :autofill, in that order, which Tailwind keeps. It is a real <label for>, so
// a tap on it reaches the field, and too long a label ends in an ellipsis.
//
// The floated label cuts the border with a background half the colour
// around the field and half the field's (surface-raised): the page's
// (surface), or a card's when the field sits on one (`raised`), as a recipe
// row does while it is dragged.
//
// The hint and the error sit under it. aria-describedby names, in this order,
// describedBy (an element outside the field, such as a notice), the suffix,
// the hint and the error, so a screen reader reads them out with the field.
// useId gives the same ids on the server and in the browser. React writes
// autoFocus into the server's HTML as autofocus, so a field given the focus
// has it before any JavaScript runs.
// A unit (`suffix`, such as "min") is written inside the field, after what
// is typed, and read out with it. It shows once the label floats: a half-width
// field has no room for its resting label and its unit side by side. With `row` the field is one of a row of
// fields in a fieldset: it takes the row's look, and is named by its label
// and then the row's legend, so each row's fields differ for a screen reader.
export function TextField({
  label,
  row,
  suffix,
  name,
  type,
  hint,
  error,
  autoComplete,
  inputMode,
  defaultValue,
  required,
  disabled,
  autoFocus,
  maxLength,
  describedBy,
  readOnly,
  shortCode,
  raised,
}: {
  label: string;
  // The id of the row's <legend>.
  row?: { legend: string };
  suffix?: string;
  name: string;
  type: "text" | "email";
  hint?: string | undefined;
  error?: string | undefined;
  autoComplete?: string;
  inputMode?: "text" | "email" | "numeric";
  defaultValue?: string | undefined;
  required?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  maxLength?: number;
  describedBy?: string | undefined;
  // While its step is working: can't be typed in, and looks it.
  readOnly?: boolean;
  // Its content is a short code of a fixed length, such as the six digits:
  // shown centred and a little spaced. Every other field reads from the left.
  // Its label still rests and floats at the left.
  shortCode?: boolean;
  // It sits on a card (surface-raised), not on the page.
  raised?: boolean;
}) {
  const id = useId();
  const labelId = `${id}-label`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const suffixId = `${id}-suffix`;
  const described = [describedBy, suffix && suffixId, hint && hintId, error && errorId]
    .filter(Boolean)
    .join(" ");
  // Floated, the label reads as the field's own text does: muted while it
  // can't be typed in, red with an error. The focus and the browser's fill
  // float it over the resting colour, so they set the floated one back too,
  // or an empty focused field shows it muted. Whole class names, which
  // Tailwind finds in the source.
  const floatedColour =
    readOnly || disabled
      ? "text-text-muted group-has-autofill/field:text-text-muted group-has-focus/field:text-text-muted"
      : error
        ? "text-danger group-has-autofill/field:text-danger group-has-focus/field:text-danger"
        : "text-text group-has-autofill/field:text-text group-has-focus/field:text-text";
  return (
    <div className="flex w-full flex-col gap-2">
      {/* A named group: a group around the field never moves its label. */}
      <div className="group/field relative">
        <input
          id={id}
          name={name}
          type={type}
          autoComplete={autoComplete}
          inputMode={inputMode}
          defaultValue={defaultValue}
          required={required}
          disabled={disabled}
          // biome-ignore lint/a11y/noAutofocus: a field is given the focus only after its form was sent, when it has an error or a notice to read out, so a screen reader reads the field with it.
          autoFocus={autoFocus}
          maxLength={maxLength}
          readOnly={readOnly}
          // A single space: never words in place of the label. It shows
          // nothing, and lets CSS tell an empty field.
          placeholder=" "
          aria-invalid={error ? true : undefined}
          aria-describedby={described || undefined}
          aria-labelledby={row ? `${labelId} ${row.legend}` : undefined}
          className={`h-control w-full border-2 border-border-control bg-surface-raised text-body text-text aria-invalid:border-danger${shortCode ? " text-center tracking-code" : ""} read-only:border-border read-only:text-text-muted disabled:cursor-not-allowed disabled:border-dashed disabled:text-text-muted ${row ? "rounded-row px-3" : "rounded-control px-5"}${suffix ? " pr-20" : ""}`}
        />
        {/* Inset by the field's 2 px border and its padding, less the
            text's own 4 px, so the text at rest starts where what is typed
            does: 22 px in a field, 14 px in a row's. */}
        <label
          id={labelId}
          htmlFor={id}
          className={`pointer-events-none absolute top-0 flex -translate-y-1/2 transition-all duration-base ease-standard group-has-placeholder-shown/field:top-1/2 group-has-autofill/field:top-0 group-has-focus/field:top-0 ${row ? "inset-x-2.5" : "inset-x-4.5"}`}
        >
          <span
            className={`min-w-0 truncate rounded-row bg-linear-to-b ${raised ? "from-surface-raised" : "from-surface"} from-50% to-surface-raised to-50% px-1 font-bold text-label ${floatedColour} transition-all duration-base ease-standard group-has-placeholder-shown/field:bg-none group-has-placeholder-shown/field:font-normal group-has-placeholder-shown/field:text-body ${readOnly || disabled || !error ? "group-has-placeholder-shown/field:text-text-muted" : ""} group-has-autofill/field:bg-linear-to-b group-has-autofill/field:font-bold group-has-autofill/field:text-label group-has-focus/field:bg-linear-to-b group-has-focus/field:font-bold group-has-focus/field:text-label`}
          >
            {label}
          </span>
        </label>
        {suffix && (
          <span
            id={suffixId}
            className="pointer-events-none absolute inset-y-0 right-5 flex items-center text-body text-text-muted group-has-placeholder-shown/field:invisible group-has-autofill/field:visible group-has-focus/field:visible"
          >
            {suffix}
          </span>
        )}
      </div>
      {hint && (
        <p id={hintId} className="text-small text-text-muted">
          {hint}
        </p>
      )}
      {error && <FieldError id={errorId} text={error} />}
    </div>
  );
}

// A field's error, under it (DESIGN.md, section 10): centred, on one line or
// on two. The label stays at the left. Every field's error is this, a text
// area's too, so all of them read the same.
export function FieldError({ id, text }: { id: string; text: string }) {
  return (
    <p id={id} className="text-center text-small text-danger">
      {text}
    </p>
  );
}
