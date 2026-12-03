-- Written by hand, from `db:generate --custom`; never edited after it ships.
-- Clears the IP address and the browser of every session: the app never reads
-- them, and a session made since keeps neither (src/login/auth.ts). It runs
-- after the deploy that stops writing them, so none is left behind
-- (docs/deploying-the-api.md). test/session-privacy.test.ts runs it.
UPDATE "session" SET "ip_address" = NULL, "user_agent" = NULL;
