# A recipe's time and servings are whole numbers, and its icon is guessed on read

- **Status:** Accepted
- **Date:** 2026-12-02

## Context

A recipe kept its time and servings as text, as its source stated them
([`2026-11-25-ingredients-and-steps-as-jsonb.md`](2026-11-25-ingredients-and-steps-as-jsonb.md),
Context). On design round 15 the owner chose time in minutes, and asked for
the main ingredient as an icon on "Mis recetas", guessed by the app and
changeable by the user ([#133](https://github.com/julian-palomo/paste-and-taste/issues/133)).
`docs/product.md` asks for servings that can be changed, which scales
quantities by a number. The icons are the food drawings of `docs/design/food/`.

## Decision

Time is a whole number of minutes and servings a whole number, each 1 or more,
or null. A recipe stores only the icon its user chose; when there is none, the
API guesses it from the ingredients each time the recipe is read, and answers
`iconChosen` beside `icon`, so a client that edits the recipe sends the icon
back only when it was chosen.

## Alternatives considered

- **Servings as text**, which keeps "4-6" as the source says it: no number to
  scale quantities by.
- **Storing the guessed icon beside a "chosen" flag**: the guess would go
  stale when the word table grows, and the migration would need the word
  table a second time, in SQL.
- **Guessing only when the stored icon is null, with nothing in the answer to
  tell them apart**: a client would send back the guess it was shown on the
  first edit, and the recipe would keep it from then on.
- **The icon as a Postgres enum**: a migration for every new drawing.

## Consequences

- A time or servings that the migration couldn't read, such as "4-6" or
  "unos 40 min", became null, and can't be entered any more.
- Every read of a recipe or the list runs the guess over its ingredients:
  cheap at a few recipes per user, to watch if the list grows long.
- A better word table improves every guessed icon at once, with no migration.
- A drawing removed from the list turns a chosen icon into the guess.
