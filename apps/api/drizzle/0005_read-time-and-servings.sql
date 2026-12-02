-- Written by hand, from `db:generate --custom`; never edited after it ships.
-- Reads each recipe's time and servings, text as the source stated them, into
-- the integer columns: "45 min", "1 h 20 min" and "1 hora" become minutes, and
-- "4", "4 personas" and "serves 4" a number of servings. Anything else, and 0,
-- becomes null; test/recipe-numbers-migration.test.ts runs every case. A number
-- is read only up to 4 digits, so no cast can overflow integer and stop the
-- migration.
UPDATE "recipe" SET
  "time_minutes" = NULLIF(
    CASE
      WHEN "read"."minutes" IS NOT NULL THEN "read"."minutes"[1]::integer
      WHEN "read"."hours" IS NOT NULL
        THEN "read"."hours"[1]::integer * 60 + coalesce("read"."hours"[2]::integer, 0)
    END,
    0
  ),
  "servings_count" = NULLIF("read"."people"[1]::integer, 0)
FROM (
  SELECT
    "id",
    regexp_match(
      lower(btrim("time")),
      '^(\d{1,4}) ?(?:min|mins|minuto|minutos|minute|minutes)?$'
    ) AS "minutes",
    regexp_match(
      lower(btrim("time")),
      '^(\d{1,4}) ?(?:h|hora|horas|hour|hours)(?: ?(?:y|and)? ?(\d{1,4}) ?(?:min|mins|minuto|minutos|minute|minutes))?$'
    ) AS "hours",
    regexp_match(
      lower(btrim("servings")),
      '^(?:para |serves )?(\d{1,4})(?: (?:personas|raciones|porciones|servings|people))?$'
    ) AS "people"
  FROM "recipe"
) AS "read"
WHERE "recipe"."id" = "read"."id";
