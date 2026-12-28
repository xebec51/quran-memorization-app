import { expect, test } from "@playwright/test";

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
  if (mobile) {
    const more = nav.getByRole("button", { name: "Lainnya" });
    await more.click();
    await expect(nav.getByRole("link", { name: "Riwayat" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(nav.getByRole("link", { name: "Riwayat" })).toHaveCount(0);
    await more.click();
  }
  await nav.getByRole("link", { name: "Riwayat" }).click();
  await expect(page).toHaveURL(/\/history$/);
});
