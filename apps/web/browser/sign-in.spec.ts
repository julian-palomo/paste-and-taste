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
