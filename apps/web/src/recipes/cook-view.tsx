import { type MouseEvent, useEffect, useRef } from "react";
import woodenSpoon from "../drawings/utensils/wooden-spoon.svg?no-inline";
import type { Language, Messages } from "../i18n/i18n.ts";
import { Button } from "../pieces/button.tsx";
import { Card } from "../pieces/card.tsx";
import { Checkbox } from "../pieces/checkbox.tsx";
import { Sheet } from "../pieces/sheet.tsx";
import {
  type CookAt,
  type CookLink,
  type CookScreen,
  cookActions,
  cookHref,
  cookScreen,
  isLongStep,
} from "./cook-screens.ts";
import type { Recipe } from "./recipes.ts";
import { scaledIngredients } from "./scale.ts";

const link = "text-body text-accent underline underline-offset-4 transition-colors hover:text-text";

// The cooking mode (DESIGN.md, section 10, "Cocinar"; "Large type at arm's
// length"): one screen at a time, dark in both modes, the actions at the
// bottom in the same place. Every action is a link to the next address, so
// it works with no JavaScript; with it, `onGo` takes a plain click and changes
// the screen in place. `servings` is the number the address asks for, already
// checked (servingsShown), and every quantity follows it.
export function CookView({
  lang,
  messages,
  recipe,
  servings,
  screen,
  onGo,
}: {
  lang: Language;
  messages: Messages;
  recipe: Recipe;
  servings: number | null;
  screen: CookScreen;
  onGo?: (at: CookAt) => void;
}) {
  const content = recipe.language;
  const actions = cookActions(lang, recipe, screen, servings);
  const { ingredients, unchanged } = scaledIngredients(
    recipe.ingredients,
    recipe.servings,
    servings,
    content,
  );
  const root = useRef<HTMLDivElement>(null);
  const key = screen.kind === "step" ? `step-${screen.n}` : screen.kind;
  const first = useRef(true);
  // After a change in place, the focus stays on the action pressed when the
  // new screen still has it ("Siguiente", "Anterior"); when it is gone
  // ("Empezar", "Terminar"), the browser drops it on the page, and it moves to
  // the new screen's heading instead. Never on the page's load.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const focused = document.activeElement;
    if (focused && focused !== document.body && root.current?.contains(focused)) return;
    const heading = root.current?.querySelector("h1");
    heading?.setAttribute("tabindex", "-1");
    heading?.focus();
  }, [key]);
  // A plain click only: one with a modifier, or another button, opens the
  // link as the browser does.
  const go = (to: CookLink | undefined) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (!onGo || to?.at === undefined || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onGo(to.at);
  };
  const nextWords =
    screen.kind === "before"
      ? messages.cookBegin
      : actions.finish
        ? messages.cookFinish
        : messages.cookNext;
  const total = recipe.steps.length;
  const filled = screen.kind === "step" ? screen.n : screen.kind === "end" ? total : 0;
  return (
    <div ref={root} className="flex flex-1 flex-col">
      <div className="flex min-h-touch items-center">
        {actions.leave && (
          <a href={actions.leave.href} className={link}>
            {messages.cookLeave}
          </a>
        )}
      </div>
      {screen.kind !== "before" && (
        // Drawing only: "Paso 2 de 6" says it in words.
        <div aria-hidden="true" className="flex gap-2 pt-2">
          {recipe.steps.map((step, i) => (
            <span
              key={`${i}-${step.slice(0, 12)}`}
              className={`h-1.5 flex-1 rounded-control transition-colors ${i < filled ? "bg-accent" : "bg-accent-middle"}`}
            />
          ))}
        </div>
      )}
      {screen.kind === "before" && (
        <div className="flex flex-col gap-6 pt-4 pb-8">
          <div className="flex flex-col items-center gap-1 text-center">
            <h1>{messages.cookBeforeHeading}</h1>
            <BeforeLine messages={messages} recipe={recipe} servings={servings} />
          </div>
          <Card>
            <ul lang={content} className="flex flex-col divide-y divide-border">
              {ingredients.map((ingredient, i) => (
                <li key={`${i}-${ingredient.name}`}>
                  <Checkbox name="ingredient" label={<Amount ingredient={ingredient} />} />
                </li>
              ))}
            </ul>
          </Card>
          {unchanged && (
            <p className="text-small text-text-muted">{messages.recipeQuantitiesUnchanged}</p>
          )}
        </div>
      )}
      {screen.kind === "step" && (
        <div className="flex flex-1 flex-col justify-center py-8">
          <div aria-live="polite" className="flex flex-col gap-3">
            <p className="text-small font-bold text-accent">
              {messages.cookStepOf
                .replace("{n}", String(screen.n))
                .replace("{total}", String(total))}
            </p>
            {/* The <h1> carries no class (app.css): its one parent sets its
                size, and a word too long for the column wraps. */}
            <div
              className={`*:font-display *:font-semibold *:wrap-break-word ${isLongStep(recipe.steps[screen.n - 1] ?? "") ? "*:text-step-long" : "*:text-step"}`}
            >
              <h1 lang={content}>{recipe.steps[screen.n - 1]}</h1>
            </div>
          </div>
        </div>
      )}
      {screen.kind === "end" && (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 py-8 text-center">
          <img src={woodenSpoon} alt="" className="size-28" />
          <h1>{messages.cookDoneHeading}</h1>
          <p className="text-body text-text-muted">{messages.cookDoneLine}</p>
        </div>
      )}
      {/* At the bottom of the screen, in the same place on every step; over a
          long step they stay in view, and their room in the flow keeps the
          text's last line above them once scrolled. */}
      <div className="sticky bottom-0 mt-auto flex flex-col gap-2 bg-surface pt-4 pb-page">
        {(actions.previous || actions.ingredients) && (
          <div className="flex flex-wrap justify-center gap-x-8">
            {actions.previous && (
              <Button kind="text" href={actions.previous.href} onClick={go(actions.previous)}>
                {messages.cookPrevious}
              </Button>
            )}
            {actions.ingredients && (
              <Sheet
                trigger={{
                  href: actions.ingredients.href,
                  text: messages.cookIngredients,
                  kind: "text",
                }}
                label={messages.cookIngredients}
              >
                <CookIngredients
                  messages={messages}
                  recipe={recipe}
                  servings={servings}
                  heading="h2"
                />
                <form method="dialog" className="mt-6 flex justify-center">
                  <Button kind="text" type="submit" autoFocus>
                    {messages.cookClose}
                  </Button>
                </form>
              </Sheet>
            )}
          </div>
        )}
        {/* Keyed by its words: "Empezar", "Siguiente", "Terminar" and "Volver
            a la receta" are different actions, so a change of words is a new
            element, which drops the focus onto the new screen's heading;
            "Siguiente" to "Siguiente" keeps it. */}
        {actions.next && (
          <Button
            key={nextWords}
            kind="main"
            wide
            href={actions.next.href}
            onClick={go(actions.next)}
          >
            {nextWords}
          </Button>
        )}
        {actions.back && (
          <Button key={messages.cookBack} kind="main" wide href={actions.back.href}>
            {messages.cookBack}
          </Button>
        )}
      </div>
    </div>
  );
}

// The ingredients for the servings chosen, from the left, a line between
// rows: in the step's sheet, and on their own page with no JavaScript.
function CookIngredients({
  messages,
  recipe,
  servings,
  heading,
}: {
  messages: Messages;
  recipe: Recipe;
  servings: number | null;
  heading: "h1" | "h2";
}) {
  const content = recipe.language;
  const { ingredients } = scaledIngredients(recipe.ingredients, recipe.servings, servings, content);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-center gap-1 text-center">
        {heading === "h1" ? (
          <h1>{messages.cookIngredients}</h1>
        ) : (
          <h2 className="font-display text-xl font-bold">{messages.cookIngredients}</h2>
        )}
        {servings !== null && (
          <p className="text-small text-text-muted">
            {servings === 1
              ? messages.cookForServingsOne
              : messages.cookForServings.replace("{n}", String(servings))}
          </p>
        )}
      </div>
      <ul lang={content} className="flex flex-col divide-y divide-border text-body">
        {ingredients.map((ingredient, i) => (
          <li key={`${i}-${ingredient.name}`} className="flex min-h-touch items-center">
            <span>
              <Amount ingredient={ingredient} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// The ingredients as a page of their own, with no JavaScript: "Cerrar" goes
// back to the step they were opened from.
export function CookIngredientsPage({
  lang,
  messages,
  recipe,
  servings,
  step,
}: {
  lang: Language;
  messages: Messages;
  recipe: Recipe;
  servings: number | null;
  step: number | "end" | undefined;
}) {
  const screen = cookScreen(recipe, step);
  const at: CookAt = screen?.kind === "step" ? screen.n : screen?.kind === "end" ? "end" : "before";
  return (
    <div className="flex flex-1 flex-col">
      <div className="flex-1 pt-4 pb-8">
        <CookIngredients messages={messages} recipe={recipe} servings={servings} heading="h1" />
      </div>
      <div className="sticky bottom-0 mt-auto flex justify-center bg-surface pt-4 pb-page">
        <Button kind="text" href={cookHref(lang, recipe.id, at, servings, recipe.servings)}>
          {messages.cookClose}
        </Button>
      </div>
    </div>
  );
}

// "Tortilla de patatas, para 4 raciones", the title in the recipe's own
// language inside the interface's words; the title alone with no servings.
function BeforeLine({
  messages,
  recipe,
  servings,
}: {
  messages: Messages;
  recipe: Recipe;
  servings: number | null;
}) {
  const words =
    servings === null
      ? "{title}"
      : servings === 1
        ? messages.cookBeforeForOne
        : messages.cookBeforeFor.replace("{n}", String(servings));
  const [lead = "", tail = ""] = words.split("{title}");
  return (
    <p className="text-small text-text-muted">
      {lead}
      <span lang={recipe.language}>{recipe.title}</span>
      {tail}
    </p>
  );
}

// "500 g patatas": the quantity and unit in bold before the name, as the
// recipe's page writes them.
function Amount({ ingredient }: { ingredient: Recipe["ingredients"][number] }) {
  const amount = [ingredient.quantity, ingredient.unit].filter(Boolean).join(" ");
  return (
    <>
      {amount && <strong>{amount}</strong>}
      {amount ? ` ${ingredient.name}` : ingredient.name}
    </>
  );
}
