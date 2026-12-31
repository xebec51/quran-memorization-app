import { expect, test } from "@playwright/test";

test("every page has its own tab title", async ({ page }) => {
  for (const [path, title] of [
    ["/memorization", "Latihan"],
    ["/evaluation", "Evaluasi"],
    ["/stqhn", "STQHN 2025"],
    ["/reader", "Mushaf"],
    ["/progress", "Progres"],
    ["/progress/history", "Riwayat Latihan"],
    ["/login", "Masuk"],
    ["/register", "Buat Akun"]
  ]) {
    await page.goto(path);
    await expect(page).toHaveTitle(`${title} · Tasmiq`);
  }
});

test("mushaf explains missing text without technical instructions", async ({
  page
}) => {
  await page.route("**/api/reader?*", (route) =>
    route.fulfill({ json: { data: { mode: "page", value: 1, verses: [] } } })
  );
  await page.goto("/reader");
  await expect(
    page.getByText("Bacaan ini belum bisa ditampilkan. Coba lagi nanti.")
  ).toBeVisible();
});

test("mushaf opens on the last page read and steps between pages", async ({
  page
}) => {
  await page.goto("/reader");
  await expect(page.locator("[data-ayah='1:1']")).toBeVisible();

  await page.getByRole("button", { name: "Berikutnya: Halaman 2" }).click();
  await expect(page.locator("[data-ayah='2:1']")).toBeVisible();

  await page.reload();
  await expect(page.locator("[data-ayah='2:1']")).toBeVisible();

  await page.getByLabel("Menurut").selectOption("surah");
  await page.getByLabel("Nama surah").selectOption("112");
  await page.getByRole("button", { name: "Buka" }).click();
  await expect(page.locator("[data-ayah='112:4']")).toBeVisible();
});

test("mushaf opens a linked page, then remembers where reading continued", async ({
  page
}) => {
  await page.goto("/reader?page=604");
  await expect(page.locator("[data-ayah='112:1']")).toBeVisible();
  await expect(page).toHaveURL(/\/reader$/);

  await page.getByRole("button", { name: "Sebelumnya: Halaman 603" }).click();
  await expect(page.locator("[data-ayah='111:1']")).toBeVisible();
  await page.reload();
  await expect(page.locator("[data-ayah='111:1']")).toBeVisible();

  // An impossible page falls back to the last one read.
  await page.goto("/reader?page=999");
  await expect(page.locator("[data-ayah='111:1']")).toBeVisible();
});

test("mushaf rejects a page number outside the mushaf", async ({ page }) => {
  await page.goto("/reader");
  await expect(page.locator("[data-ayah='1:1']")).toBeVisible();
  await page.getByLabel("Nomor").fill("605");
  await page.getByRole("button", { name: "Buka" }).click();
  // The browser's own range check stops the submit, so page 1 stays open.
  await expect(page.locator("[data-ayah='1:1']")).toBeVisible();
  expect(
    await page
      .getByLabel("Nomor")
      .evaluate((input: HTMLInputElement) => input.validity.rangeOverflow)
  ).toBe(true);
});

test("navigation marks the current page and reaches every section", async ({
  page
}, testInfo) => {
  await page.goto("/reader");
  const mobile = testInfo.project.name === "mobile";
  const nav = page.getByRole("navigation", {
    name: mobile ? "Navigasi bawah" : "Navigasi utama"
  });
  await expect(nav.getByRole("link", { name: "Mushaf" })).toHaveAttribute(
    "aria-current",
    "page"
  );
  await nav.getByRole("link", { name: "Progres" }).click();
  await expect(page).toHaveURL(/\/progress$/);
  await expect(nav.getByRole("link", { name: "Progres" })).toHaveAttribute(
    "aria-current",
    "page"
  );

  // A guest signs in from the header, on any screen size.
  await page.getByRole("banner").getByRole("link", { name: "Masuk" }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("the former analytics and history addresses still work", async ({
  page
}) => {
  await page.goto("/analytics");
  await expect(page).toHaveURL(/\/progress$/);
  await page.goto("/history?cursor=abc");
  await expect(page).toHaveURL(/\/progress\/history\?cursor=abc$/);
});
