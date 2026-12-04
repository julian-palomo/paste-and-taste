import { useId } from "react";

// A text field with its label always above it, never a placeholder in its
// place. The hint and the error sit under it. aria-describedby names, in this
// order, describedBy (an element outside the field, such as a notice), the
// suffix, the hint and the error, so a screen reader reads them out with the
// field. useId
// gives the same ids on the server and in the browser. React writes autoFocus
// into the server's HTML as autofocus, so a field given the focus has it
// before any JavaScript runs.
// A unit (`suffix`, such as "min") is written inside the field, after what
// is typed, and read out with it. With `labelledBy` the field has no label of
// its own and is named by those ids, for a row of fields under column
// headings.
export function TextField({
  label,
  labelledBy,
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
  placeholder,
  shortCode,
}: ({ label: string; labelledBy?: never } | { label?: never; labelledBy: string }) & {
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
  // Only a space, never words in place of the label: it lets CSS tell an
  // empty field (:placeholder-shown), and shows nothing.
  placeholder?: " ";
  // Its content is a short code of a fixed length, such as the six digits:
  // shown centred and a little spaced. Every other field reads from the left.
  shortCode?: boolean;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const suffixId = `${id}-suffix`;
  const described = [describedBy, suffix && suffixId, hint && hintId, error && errorId]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="flex w-full flex-col gap-2">
      {label !== undefined && (
        <label htmlFor={id} className="font-bold text-body">
          {label}
        </label>
      )}
      <div className="relative">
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
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={described || undefined}
          aria-labelledby={labelledBy}
          className={`h-control w-full border-2 border-border-control bg-surface-raised text-body text-text aria-invalid:border-danger${shortCode ? " text-center tracking-code" : ""} read-only:border-border read-only:text-text-muted disabled:cursor-not-allowed disabled:border-dashed disabled:text-text-muted ${labelledBy ? "rounded-row px-2" : "rounded-control px-5"}${suffix ? " pr-20" : ""}`}
        />
        {suffix && (
          <span
            id={suffixId}
            className="pointer-events-none absolute inset-y-0 right-5 flex items-center text-body text-text-muted"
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

// A field's error, under it (DESIGN.md, section 10): centred while it fits on
// one line, and read from the left edge once it wraps, as the width it fills
// is the field's. The label above stays at the left. Every field's error is
// this, a text area's too, so all of them read the same.
export function FieldError({ id, text }: { id: string; text: string }) {
  return (
    <p id={id} className="mx-auto w-fit text-left text-small text-danger">
      {text}
    </p>
  );
}
