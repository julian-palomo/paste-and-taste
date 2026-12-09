# Web page prototype

Throwaway code for one spike (#160): how much of a recipe a web page already
gives in a form a program can read, schema.org's `Recipe`, and what is left
for a model. `measure` fetches the owner's sample of pages once and measures
them; `lines` turns what they give into the app's servings, time and
ingredients; `marks` counts the owner's blind marks of the split ingredient
lines. Nothing in `apps/` or `packages/` imports it, and it is deleted when
the real import replaces it. What stays is the report,
`docs/research/reading-a-recipe-from-a-web-page.md`.

It is exempt from "test first" (`AGENTS.md`, section 2). It has no
dependency beyond TypeScript: JSON-LD is parsed whole, and microdata and RDFa
are read by a small scanner whose misses are counted.

## The sample

The list of pages is the owner's and stays outside the repo: its path is the
script's argument, and nothing the scripts print holds a link, a host or a
page's text. One page per line, with an optional kind and language:

```text
# blank lines and lines starting with # are skipped
<link> recipe es
<link> several-recipes en
<link> long-post
<link> not-a-recipe
<link> walled
```

A page is named by its line number in the file, so commenting a line out
keeps the others' numbers. Without a language, the page's `inLanguage`, then
its `<html lang>`, is used.

## Running it

```bash
pnpm -C prototypes/web-page measure /absolute/path/to/sample.txt --out /absolute/folder
pnpm -C prototypes/web-page lines /absolute/folder [--seed <number>]
pnpm -C prototypes/web-page marks /absolute/folder
```

`pnpm -C` runs the script from this folder, so the paths must be absolute,
and `--out` must be outside the repo: it receives `pages.json`, the readable
text of each page a model would take, `lines.json`, and the sheet.

- **`measure` sends requests.** One per page and one `robots.txt` per host,
  one at a time, 5 seconds apart and 30 seconds apart on the same host, with
  the `User-Agent` the output prints and no cookies. A page whose path
  `robots.txt` disallows is still fetched once, by the owner's choice, and
  counted as disallowed. At most 5 MB and 20 seconds a page.
- **`lines` and `marks` send nothing.** `lines` writes `marks.csv`, a random
  100 lines with their split, for the owner to mark `right` or `wrong` in its
  last column, and `marks-key.csv` with what the sheet hides; open the key
  only after marking. The seed it prints draws the same lines again.
- **No paid call.** The cost of what is left for a model is estimated from
  each provider's published prices, which `src/prices.ts` cites.
