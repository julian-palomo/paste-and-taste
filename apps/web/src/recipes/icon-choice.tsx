import { useState } from "react";
import type { Messages } from "../i18n/i18n.ts";
import { iconSummary, RECIPE_ICONS, type RecipeIconName } from "./recipe-icon.ts";
import { iconName, RecipeIcon } from "./recipe-icon-view.tsx";

// The recipe's icon on the form: a line with the icon it will have, and
// "Cambiar", a <details> of radio tiles, "Automático" first. With no
// JavaScript it is a plain radio group, posted with the form, and the line is
// the saved one; with JavaScript the line follows the tile picked (the
// owner's rule: the experience comes first, and JavaScript is never required).
export function IconChoice({
  messages,
  initial,
  recipe,
}: {
  messages: Messages;
  initial: RecipeIconName | "";
  recipe: { icon: RecipeIconName; iconChosen: boolean } | undefined;
}) {
  const [picked, setPicked] = useState(initial);
  const summary = iconSummary(picked, recipe);
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-2 font-bold text-body">{messages.recipeFormIcon}</legend>
      <div className="flex items-center gap-4">
        {summary.kind === "auto" ? (
          <AutoTile text={messages.recipeFormIconAutoTile} />
        ) : (
          <RecipeIcon icon={summary.icon} size="row" />
        )}
        <div className="flex flex-col">
          <span className="font-bold text-body">
            {summary.kind === "chosen"
              ? iconName(summary.icon, messages)
              : messages.recipeFormIconAuto}
          </span>
          <span className="text-small text-text-muted">
            {summary.kind === "auto"
              ? messages.recipeFormIconAutoHint
              : summary.kind === "guessed"
                ? messages.recipeFormIconGuessed.replace("{icon}", iconName(summary.icon, messages))
                : messages.recipeFormIconChosen}
          </span>
        </div>
      </div>
      <details className="group">
        <summary className="inline-flex min-h-touch cursor-pointer list-none items-center font-bold text-body text-accent underline underline-offset-4">
          <span className="group-open:hidden">{messages.recipeFormIconChange}</span>
          <span className="hidden group-open:inline">{messages.recipeFormIconClose}</span>
        </summary>
        <div className="grid grid-cols-4 gap-3 pt-3">
          {(["", ...RECIPE_ICONS] as const).map((icon) => (
            <label
              key={icon || "auto"}
              className="flex cursor-pointer flex-col items-center gap-1 text-center text-small"
            >
              <input
                type="radio"
                name="icon"
                value={icon}
                defaultChecked={icon === initial}
                onChange={() => setPicked(icon)}
                className="peer sr-only"
              />
              <span className="w-full rounded-row border-4 border-transparent peer-checked:border-accent peer-focus-visible:outline-2 peer-focus-visible:outline-focus">
                {icon === "" ? (
                  <AutoTile text={messages.recipeFormIconAutoTile} wide />
                ) : (
                  <RecipeIcon icon={icon} size="choice" />
                )}
              </span>
              {icon === "" ? messages.recipeFormIconAuto : iconName(icon, messages)}
            </label>
          ))}
        </div>
      </details>
    </fieldset>
  );
}

// Automático's tile: dashed, with no drawing, since the API picks it.
function AutoTile({ text, wide = false }: { text: string; wide?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-row border-2 border-dashed border-border-control font-bold text-small text-accent ${wide ? "aspect-square w-full" : "size-14"}`}
    >
      {text}
    </span>
  );
}
