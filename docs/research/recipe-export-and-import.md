# Is there a standard for moving recipes between apps?

A spike's report, for issue
[#118](https://github.com/julian-palomo/paste-and-taste/issues/118): which
formats exist for moving recipes between apps, which ones the apps people
already use say they write and read, and what Paste & Taste would export and
import if it does. Nothing was built, and no recipe was exported or imported:
everything here was read, on 30 November 2026, from the pages linked in each
section. The owner decides from it whether exporting and importing recipes
becomes a feature.

Words: **import**, alone, keeps the glossary's sense, making a recipe from a
source's link. Reading a file another app wrote is a **file import**, and
writing one is an **export**.

Where a format would help a user get a copy of their recipes, the report says
so as a reading of what the format holds. It is not legal advice.

## The short answer

- **There is a standard, and it is the one the import already reads.**
  schema.org's `Recipe`, written as JSON-LD, is the vocabulary recipe web pages
  publish, and the self-hosted recipe managers read lean on it: Nextcloud
  Cookbook keeps its recipes as schema.org JSON files, which Tandoor and
  Mealie both import, and Tandoor's page tells RecipeSage users to export "as
  JSON-LD (BEST)".
- **The other open formats are smaller.** Cooklang is a live, open plain-text
  format with a specification; Open Recipe Format, h-recipe and RecipeML are
  published but narrower or old.
- **Most apps' files are their own.** Mela documents its file. For Paprika,
  Pestle, Copy Me That and AnyList, no page of their own read here documents
  what their files hold.
- **What no format carries:** variants as a relation between recipes, the
  difference between a fixed tag and an own tag, a rating, and the versions a
  note keeps.
- **Recommendation:** export and file-import the same format, schema.org
  `Recipe` as JSON-LD, one file per recipe in a zip beside its photos; weighed
  against Cooklang.

## The formats

Each section starts with the page it was read from and its class, one of the
three the issue names: a published standard, a documented file format of one
product, or neither.

### schema.org `Recipe` (JSON-LD)

- **Source:** [Recipe - Schema.org Type](https://schema.org/Recipe), read 30 November 2026; [Recipe (Recipe, HowTo, ItemList) structured data](https://developers.google.com/search/docs/appearance/structured-data/recipe), Google Search Central, read 30 November 2026.
- **Class:** a published standard

- **Publisher:** schema.org, a shared vocabulary for structured data on the
  web. The page read is marked as the development version of schema.org.
  Google's page says which of its properties Google reads for recipe results.
- **Specification:** yes, as a vocabulary: types and properties. It defines no
  file or archive; JSON-LD is one way to write it.
- **Fields:** `name`; `recipeIngredient`, "free text or more structured values"
  (`Text`, `ItemList` or `PropertyValue`), though Google's page shows only
  text, one line per ingredient; `recipeInstructions`, text or an ordered list
  of `HowToStep` and `HowToSection`; `recipeYield`, text or a quantity, and
  Google asks for "just a number" for servings; `prepTime`, `cookTime` and
  `totalTime` as ISO 8601 durations; `image`, a URL or `ImageObject`;
  `keywords`, "Keywords or tags", comma-separated; `recipeCategory` and
  `recipeCuisine`; `inLanguage`, a BCP 47 code; `isBasedOn`, a work it was
  derived from; `author`, `description`, `nutrition`, `video`,
  `aggregateRating`.
- **Who writes or reads it:** recipe web pages publish it for search engines.
  Nextcloud Cookbook's README says it "uses JSON files following the
  schema.org recipe format", and Tandoor and Mealie read Nextcloud Cookbook's
  files (their sections below).

### Cooklang

- **Source:** [Cooklang Specification & Syntax Reference](https://cooklang.org/docs/spec/), read 30 November 2026; [Conventions](https://cooklang.org/docs/conventions/), read 30 November 2026.
- **Class:** a published standard

- **Publisher:** the Cooklang project, which also makes a command line tool and
  apps. Not a standards body; the specification is open and others implement
  it.
- **Specification:** yes, and maintained: the page links a public roadmap and
  says "not all latest language features" are in the apps yet.
- **Fields:** a `.cook` text file per recipe. Each paragraph is a step.
  Ingredients are marked **inside the steps**, `@name{quantity%unit}`, so the
  ingredient list is built from the steps; there is no separate list. Cookware
  (`#`), timers (`~`), notes (`>`), sections, optional ingredients and ranges.
  Metadata is YAML at the top; the conventions page names canonical keys:
  `title`, `source` and `source.url`, `author`, `servings`, `locale` (an ISO
  639 code with an optional `_` and country), `time`, `prep time`, `cook time`,
  `tags` and `image` (a URL or a list of URLs). Pictures can also be files
  named after the recipe in the same folder, with step pictures numbered.
- **Who writes or reads it:** the Cooklang tools and apps the page lists.
  Tandoor's page says it imports a `.cook` file, without pictures.

### Open Recipe Format

- **Source:** [Open Recipe Format Reference](https://openrecipeformat.readthedocs.io/latest/topics/reference/orf.html), read 30 November 2026; [README.rst](https://raw.githubusercontent.com/techhat/openrecipeformat/master/README.rst) of `techhat/openrecipeformat`, read 30 November 2026.
- **Class:** a published standard

- **Publisher:** the README says it was created by "a software engineer with a
  cooking degree"; the reference's footer shows © 2021 and its edit link points
  at a fork. Whether anyone maintains it now was not found.
- **Specification:** yes, a field reference, in YAML.
- **Fields:** `recipe_name`, `recipe_uuid`; `ingredients`, each with `amounts`
  (`amount` and `unit`), `processing`, `notes`, `substitutions` and `usda_num`;
  `steps`, each a `step` with optional HACCP points and notes; `yields`
  (`amount` and `unit`, "Generally servings"); `oven_temp`, `oven_time`,
  `oven_fan`; `source_url`, `source_authors`, `source_book`; `notes`; and
  `X-<field>` for anything not yet in the specification. No language, no
  pictures, no tags, and no time but the oven's.
- **Who writes or reads it:** none of the apps' pages read here names it.

### h-recipe (microformats)

- **Source:** [h-recipe](https://microformats.org/wiki/h-recipe), Microformats Wiki, read 30 November 2026.
- **Class:** a published standard

- **Publisher:** microformats.org, edited by Tantek Çelik; a "draft
  specification".
- **Specification:** yes, but it marks up a web page's HTML; it is not a file
  of its own.
- **Fields:** core: `p-name`, `p-ingredient` (text), `p-yield`,
  `e-instructions` (one block of HTML), `dt-duration`, `u-photo`.
  Experimental: `p-summary`, `p-author`, `dt-published`, `p-nutrition`,
  `p-category` ("categories/tags"). Proposed only: `u-remix-of`, the recipe it
  is based on. No language property in the list read.
- **Who writes or reads it:** none of the apps' pages read here names it.

### RecipeML

- **Source:** [RecipeML - Format for Online Recipes](http://www.formatdata.com/recipeml/), read 30 November 2026; [Recipe Markup Language (RecipeML), Working Draft 20 April 2002](http://www.formatdata.com/recipeml/spec/recipeml-spec-20020420.html), read 30 November 2026.
- **Class:** a published standard

- **Publisher:** FormatData, a company; the home page was last updated 8
  September 2006. Its licence says to use it unchanged and, for software, to
  "get permission first".
- **Specification:** a working draft that calls itself incomplete, with a DTD,
  in XML.
- **Fields:** `title`, `subtitle`, `version`, `source`, `categories` of `cat`,
  `preptime`, `yield`; `ingredients` of `ing`, each with `amt` (`qty` or a
  `range`, `size`, `unit`) and alternatives; `directions` of `step` and
  `substep`; `note`, `description`. `xml:lang` on most elements gives the
  language. A division (of ingredients or directions) can be typed
  `variation`, "a group of directions for high-altitude cooking". The draft
  never mentions a picture.
- **Who writes or reads it:** none of the apps' pages read here names it.

### Meal-Master

- **Source:** [Recipe Formats for Developers](https://cooklang.org/blog/41-recipe-formats-for-developers/), Cooklang's blog, updated 19 November 2026, read 30 November 2026 (a third party's description).
- **Class:** a documented file format of one product

- **Publisher:** the Meal-Master program, whose files the blog places in the
  recipe archives of 1990s bulletin boards. Its own description
  of the format was found by search on an archive of old discs, but did not
  open (under "What was not read"); the class rests on that listing.
- **Fields, as the blog describes them:** a header line naming Meal-Master,
  then `Title:`, `Categories:` and `Yield:`, then ingredients in fixed columns
  (quantity, a two-letter unit, the name), then the directions as text. The
  blog calls the fixed columns fragile and the format one to "convert to
  anything else as soon as possible". It is a competitor's blog, so its view
  is marked as such.
- **Who writes or reads it:** Tandoor's page says it imports MealMaster.

### Mela

- **Source:** [Mela File Format](https://mela.recipes/fileformat/), read 30 November 2026.
- **Class:** a documented file format of one product

- **Publisher:** Mela, an app for Apple's platforms.
- **Specification:** yes, a page of its own. A `.melarecipe` is "just a JSON
  file"; a `.melarecipes` is a zip of them.
- **Fields:** `id`, `title`, `text` (a description), `images` (an array of
  pictures encoded in base64, so the file carries them), `categories` (no
  commas in a name), `yield`, `prepTime`, `cookTime`, `totalTime` (all
  strings), `ingredients` (one string, a line per ingredient, `#` for group
  titles), `instructions` (one string, a line per step), `notes`,
  `nutrition`, `link` (the source, any string). `favorite`, `wantToCook` and
  `date` are written and ignored on import. No language.
- **Who writes or reads it:** Mela. Tandoor's page lists a Mela importer.

### Tandoor's own export

- **Source:** [Import/Export - Tandoor Recipes](https://docs.tandoor.dev/features/import_export/), read 30 November 2026.
- **Class:** neither

- **Publisher:** Tandoor, a self-hosted recipe manager. Its page calls the
  module work in progress.
- **Specification:** none on the page: its "Default" format is a zip, "the
  built-in (and preferred) way", "structured in a way that allows for easy
  machine readability". Its fields are not listed.
- **What the page says Tandoor reads and writes:** it lists 23 integrations
  and imports from 22 of them (importing PDF is not yet done), among them Nextcloud Cookbook, Mealie, Paprika, RecipeSage, Cooklang,
  Copy Me That, Mela, Pestle and MealMaster; it exports only its own format,
  Safron, RecipeSage and PDF. It says it puts importing "as many formats as
  possible" before exporting.
- **What it says of other apps' files:** a Paprika export holds an HTML copy
  and a `.paprikarecipes` file, "basically just a zip with gzipped contents";
  Copy Me That exports a zip of an HTML file and a folder of images; Pestle
  exports a `.pestle` file, from which Tandoor keeps the name, description,
  servings, times, category and keywords, ingredients, instructions,
  nutrition, image and source, and loses rating, author, notes, cuisine and
  video; a Nextcloud Cookbook zip holds a folder per recipe with `recipe.json`
  and `full.jpg`.

### Mealie's own export

- **Source:** [Features - Mealie](https://docs.mealie.io/documentation/getting-started/features/), read 30 November 2026.
- **Class:** neither

- **Publisher:** Mealie, a self-hosted recipe manager.
- **Specification:** none on the page. A recipe's JSON from a Mealie export is
  imported "with its full structure: ingredient foods and units, step titles
  and ingredient links, notes, tools, and tags and categories"; its fields are
  not documented there. Its backups are a database snapshot, and the page says
  they are "likely not" the way to move to another service.
- **What the page says Mealie reads:** structured HTML or JSON pasted in;
  files from Tandoor, Nextcloud Cookbooks, Paprika, Chowdown, Plan to Eat,
  Recipe Keeper, Copy Me That, My Recipe Box and DVO Cook'n X3. The same page
  says its AI import makes a recipe from a URL, "for a video URL (e.g., YouTube
  or Instagram)" by transcribing the audio, which is this app's own import, not
  a file import.

### Nextcloud Cookbook

- **Source:** [README.md](https://raw.githubusercontent.com/nextcloud/cookbook/master/README.md) of `nextcloud/cookbook`, read 30 November 2026.
- **Class:** neither

- **Publisher:** the Nextcloud Cookbook app, which keeps recipes in a user's
  Nextcloud files.
- **Format:** no file format of its own. The README says it "uses JSON files
  following the schema.org recipe format"; the folder layout, one folder per
  recipe with `recipe.json` and `full.jpg`, is described on Tandoor's page, not
  in this README.
- **Who reads its files:** Tandoor and Mealie, on their own pages.

### Paprika

- **Source:** [Importing Recipes from Paprika](https://help.anylist.com/articles/paprika-import/), AnyList Help, read 30 November 2026 (another app's page; Paprika's own help refused to open).
- **Class:** neither

- **Publisher:** Paprika, a recipe manager on several platforms.
- **What could be read:** AnyList's page has the user choose "Paprika Recipe
  Format" in Paprika's export and upload the `.paprikarecipes` file to AnyList.
  Tandoor's page describes the file as above. Paprika's own help, where it
  might document the file, could not be opened, so whether Paprika documents
  it is not known.
- **Who reads it, by their own pages:** AnyList, Tandoor and Mealie.

### AnyList

- **Source:** [Opening an AnyList Recipe File](https://help.anylist.com/articles/open-recipe-file/), AnyList Help, read 30 November 2026.
- **Class:** neither

- **Publisher:** AnyList, a shopping list and recipe app.
- **What could be read:** an "AnyList recipe file", sent by email or message,
  opens in AnyList to import the recipe. The page says nothing of its contents
  or of a whole-collection export. AnyList reads Paprika's file (above).

## Our recipe beside each format

Our fields are `RecipeInput` in `apps/api/src/recipes/recipe.ts` (title,
language, servings, time, ingredients as name, quantity and unit, steps,
source) and, from `docs/product.md`, what is required and not built yet:
photos, tags (a tip is a recipe with a tag), variants and a rating. "Out" is
what is lost when our recipe is written in that format; "back" is what is lost
when that file comes back in. Every loss is reasoned from the pages above; none
was seen on a real file.

| Our field | schema.org JSON-LD | Cooklang | Mela | Open Recipe Format | RecipeML | h-recipe |
| --- | --- | --- | --- | --- | --- | --- |
| Title | `name`: kept | `title`: kept | `title`: kept | `recipe_name`: kept | `title`: kept | `p-name`: kept |
| Language (BCP 47) | `inLanguage`, BCP 47: kept | `locale`, `es_ES` style: out, a tag with more than language and country loses the rest; back, `_` becomes `-` | none: out, lost; back, unknown | none, only an `X-` field: out, lost to other apps | `xml:lang`: kept | none: out, lost |
| Servings | `recipeYield`, text: kept | `servings`: kept | `yield`, text: kept | `yields`: out, needs a number and a unit | `yield`: kept | `p-yield`: kept |
| Time, as the source states it | `totalTime`, an ISO 8601 duration: out, a text such as "about an hour" must become a duration or be left out | `time`, text: kept | `totalTime`, text: kept | `oven_time` only: out, lost | `preptime`: out, our one time has no exact match | `dt-duration`: out, needs a duration |
| Ingredients: name, quantity, unit | `recipeIngredient`: out, as text one line each, so quantity and unit merge into the line; back, each line must be split again | inside the steps: out, each ingredient must be placed in a step's text, and one no step mentions has no place; back, kept | `ingredients`, one string: out, merged into lines; back, split again | `amounts` with `amount` and `unit`: kept | `amt` with `qty` and `unit`: kept | `p-ingredient`, text: merged, as schema.org |
| Steps | `recipeInstructions`, a list of `HowToStep`: kept | paragraphs: kept | `instructions`, a line each: kept while no step holds a line break | `steps`: kept | `directions` of `step`: kept | `e-instructions`, one HTML block: back, steps must be split out |
| Source | `isBasedOn` or `url`: kept (which of the two is our choice) | `source.url`: kept | `link`: kept | `source_url`: kept | `source`: kept | only the proposed `u-remix-of`: lost |
| Photos | `image`, URLs: out, the file holds links, so the photos must travel beside it | an `image` URL list, or files named after the recipe: kept with files beside it | `images`, inside the file: kept | none: lost | none: lost | `u-photo`, URLs: as schema.org |
| Tags | `keywords`: kept as words; fixed, own and pinned not told apart | `tags`: kept as words; the same distinction lost | `categories`: kept as words, no comma in one; the same distinction lost | none: lost | `categories`: kept as words | `p-category`: kept as words |
| A tip | a `Recipe` with a tip tag in `keywords`: the tag travels, nothing says it isn't a recipe | the same, in `tags` | the same, in `categories` | lost with the tags | the same, in `categories` | the same |
| Variants | no property for another form of a recipe: out, each variant can be its own `Recipe`, but the link between them is lost | none: lost the same way | none: lost the same way | none: lost the same way | a division typed `variation`, for part of one recipe: closest, not the same | none: lost the same way |
| Rating (wooden spoons) | `aggregateRating` is for reviews: lost | none: lost | none (`favorite` is ignored on import): lost | none: lost | none: lost | none: lost |

## Recommendation

**Export and file-import the same format: schema.org `Recipe` as JSON-LD,
one `recipe.json` per recipe in a zip, each in a folder with its photos.**

- It is the nearest thing to agreement in the pages read: recipe web pages
  publish it, Nextcloud Cookbook keeps its files in it, and Tandoor and Mealie
  import Nextcloud Cookbook's files. RecipeSage's export is JSON-LD by
  Tandoor's page, which doesn't name the vocabulary.
- The file import would reuse the reader phase 5 builds for web pages, which
  reads the same vocabulary from a page's JSON-LD.
- Of our fields it keeps title, language, servings, steps, source and tags
  as words, and photos when they travel in the zip. It loses the ingredients'
  structure on the way out (each becomes a line of text) and variants as a
  relation, the difference between fixed and own tags, and the rating.
- Laying the zip out as Tandoor describes Nextcloud Cookbook's, a folder per
  recipe with `recipe.json` and `full.jpg`, might let Tandoor's existing
  importer read it. That was not tried.

**Weighed against Cooklang.** It is open, maintained, readable as plain text
and keeps the time as text and the photos as files. It was not chosen because
its ingredients live inside the steps, while ours are a list of their own:
every ingredient would have to be found in a step's text on the way out, and
one that no step names has no place. Fewer of the apps read here import it
(Tandoor does, without pictures).

**Mela's format** keeps photos inside the file but has no language, and it is
one product's. Paprika's file is the one the most apps read (AnyList, Tandoor,
Mealie), but no page read documents it, so writing it would mean copying an
undocumented format.

**A whole copy of a user's recipe book**, with variants linked, tags told
apart, the rating and the versions a note keeps, fits none of these formats.
It would need fields of our own, for example extra properties beside
schema.org's in the same JSON-LD; whether other apps then ignore them cleanly
was not checked. That is a choice for the owner, and building it is outside
this issue.

## What it would cost

A first version would touch `apps/api` (an export route that writes the zip of
a user's recipes and photos, and a file import that reads an uploaded zip into
recipes, the second sharing phase 5's schema.org reader), `packages/api-client`
(the routes' generated types) and `apps/web` (a button that downloads the
export and a form that uploads a file), and later the native app. It needs
first: recipes kept per user with login (phase 3), photos stored (phase 7),
tags (phase 7), and phase 5's schema.org reader. A file import also needs a
size limit and a decision on how it counts against the import limit.

## What was not read, not tried or is not known

**Pages that could not be opened, and formats with no specification found:**

- Paprika's help: `paprikaapp.com/help/` answered 403 to `curl`; through a
  page-fetching tool it redirected to `paprikaapp.zendesk.com/hc/`, which
  answered 403.
- Meal-Master's own import document, found by search on
  `discmaster.textfiles.com`: the connection was reset to `curl`, and the
  page-fetching tool got 503 twice. A gopher mirror describing the format
  answered 403.
- MasterCook's MXP and MX2: no page of its publisher's was found; only file
  extension sites and blogs.
- `github.com` pages answer 403 to `curl` from here; GitHub files were read
  from `raw.githubusercontent.com` instead.
- Recipe Keeper, Crouton, Copy Me That, Samsung Food and Pestle: no page of
  their own describing an export was found. Their sites' home pages (Recipe
  Keeper's help, Crouton, Copy Me That, Pestle and Pestle's support) were
  opened and say nothing about exporting. `pestlehq.com` failed through the
  proxy (502).

**Formats known only from someone else's description:**

- Meal-Master, from Cooklang's blog, a competitor's.
- Paprika's `.paprikarecipes`, from Tandoor's page and AnyList's.
- Copy Me That's and Pestle's exports, from Tandoor's page.
- From search results only, not opened: Recipe Keeper's export as a zip of
  HTML and images, Crouton's `.crumb` files as JSON, Samsung Food having no
  bulk export, and Pestle exporting Markdown. None of these is used above.

**Pages read through a page-fetching tool, not as their own text:** none was
read that way; the two tried (Paprika's help and the Meal-Master document)
failed, above. Everything quoted here comes from the pages' own text through
`curl`.

**What an app's page says it writes or reads, with no file opened:** every
"writes", "reads" and "imports" above is what that app's page says. No export
was made and no file was opened.

**No round trip:** every loss in the table is reasoned from the
specifications. No recipe was exported, file-imported or taken out and back
in, by this app or any other.

**Not checked:** whether apps that read schema.org JSON-LD ignore extra
properties of our own; whether Tandoor's Nextcloud importer would read our
zip; how the apps behave with a recipe in a language other than English.
