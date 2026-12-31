import { expect, test } from "@playwright/test";

test("STQHN history shows a question as soon as it is assessed", async ({
  page,
  request,
  context
}, testInfo) => {
  test.setTimeout(120_000);
  const register = await request.post("/api/auth/register", {
    data: {
      email: `e2e-stqhn-${testInfo.project.name}-${Date.now()}@example.com`,
      password: "e2e-password-123",
      name: "E2E"
    }
  });
  expect(register.ok()).toBe(true);
  const [nameValue] = register.headers()["set-cookie"].split(";");
  const separatorIndex = nameValue.indexOf("=");
  await context.addCookies([
    {
      name: nameValue.slice(0, separatorIndex),
      value: nameValue.slice(separatorIndex + 1),
      domain: "127.0.0.1",
      path: "/",
      httpOnly: true,
      sameSite: "Lax"
    }
  ]);

  const summary = await context.request.get("/api/stqhn/summary");
  expect(summary.ok()).toBe(true);
  test.skip(
    (await summary.json()).data.totalQuestions === 0,
    "The STQHN question bank is not imported in this database."
  );

  // The recording is not under test and would load from YouTube.
  await page.route(/youtube/, (route) => route.abort());
  await page.goto("/stqhn");
  await expect(page.getByText("Belum ada soal yang dinilai.")).toBeVisible();
  await page.getByRole("button", { name: "Mulai latihan" }).click();

  for (const order of [1, 2]) {
    await expect(
      page.getByTitle(`Rekaman soal STQHN nomor ${order}`)
    ).toBeVisible();
    await page.getByRole("button", { name: "Soal selesai dijawab" }).click();
    if (order === 2) {
      await page.getByRole("button", { name: "Tambah bel" }).click();
    }
    await page.getByRole("button", { name: "Simpan evaluasi" }).click();
    await expect(page.getByText(`${order}/4 soal dinilai`)).toBeVisible();
  }
  await expect(page.getByText("Belum ada soal yang dinilai.")).toHaveCount(0);
  // Both questions belong to one package, so there is one card, not two.
  await expect(page.getByText(/\/4 soal dinilai/)).toHaveCount(1);
  await expect(page.getByText("1 BEL", { exact: true })).toBeVisible();
});
