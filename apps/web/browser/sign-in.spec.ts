import { addressFor, codeFor, expect, test } from "./fixtures.ts";

// Signing in with the email code, through the pages, and signing out. The one
// test that asks for a code the way a person does.
test("signs in with the code sent by email, and signs out", async ({ page }, testInfo) => {
  const email = addressFor(testInfo.testId, testInfo.repeatEachIndex);
  await fetch("http://127.0.0.1:8790/invite", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email }),
  });

  await page.goto("/es/sign-in?next=/es/recipes");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByRole("button", { name: "Enviar código" }).click();
  await expect(page.getByRole("heading", { name: "Escribe el código" })).toBeVisible();

  await page.getByLabel("Código").fill(await codeFor(email));
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Mis recetas" })).toBeVisible();

  await page.goto("/es/account");
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page.getByRole("heading", { name: "Entrar" })).toBeVisible();
  await page.goto("/es/recipes");
  await expect(page).toHaveURL(/\/es\/sign-in/);
});

// With no page asked for, a code sign-in passes through the passkey offer and
// lands on Mis recetas; then the home and the sign-in page, opened signed in,
// take you there too.
test("lands on Mis recetas after signing in with no page asked for", async ({ page }, testInfo) => {
  const email = addressFor(testInfo.testId, testInfo.repeatEachIndex);
  await fetch("http://127.0.0.1:8790/invite", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email }),
  });

  await page.goto("/es/sign-in");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByRole("button", { name: "Enviar código" }).click();
  await expect(page.getByRole("heading", { name: "Escribe el código" })).toBeVisible();
  await page.getByLabel("Código").fill(await codeFor(email));
  await page.getByRole("button", { name: "Entrar", exact: true }).click();

  await expect(
    page.getByRole("heading", { name: "Entra más rápido la próxima vez" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Ahora no" }).click();
  await expect(page.getByRole("heading", { name: "Mis recetas" })).toBeVisible();

  await page.goto("/es");
  await expect(page).toHaveURL(/\/es\/recipes$/);
  await expect(page.getByRole("heading", { name: "Mis recetas" })).toBeVisible();

  await page.goto("/es/sign-in");
  await expect(page).toHaveURL(/\/es\/recipes$/);
  await expect(page.getByRole("heading", { name: "Mis recetas" })).toBeVisible();
});

// Signed in, an error on the sign-in page, such as a failed sign-out, keeps
// the page and shows it: a redirect to Mis recetas would hide it.
test("keeps an error on the signed-in page instead of moving on", async ({ page, account }) => {
  expect(account.email).toBeTruthy();
  await page.goto("/es/sign-in?error=unreachable");

  await expect(page).toHaveURL(/\/es\/sign-in\?error=unreachable$/);
  await expect(page.getByRole("heading", { name: "Has entrado" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveText(
    "Ahora no podemos dejarte entrar. Vuelve a probar en unos minutos.",
  );
});
