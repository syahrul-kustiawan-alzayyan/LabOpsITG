import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test.describe("Detail jadwal", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, "admin");
    await page.goto("/schedules");
  });

  test("card pada tampilan grid membuka detail jadwal", async ({ page }) => {
    const card = page.locator("button.tt-block").first();
    await expect(card).toBeVisible();
    await card.click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute("aria-modal", "true");
    await expect(dialog).toContainText(/detail jadwal/i);
    await expect(dialog).toContainText(/lab/i);
    await expect(dialog).toContainText(/jam/i);
    await expect(dialog).toContainText(/pengampu/i);
    await expect(dialog).toContainText(/rentang tanggal/i);

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  });

  test("nama mata kuliah pada tampilan daftar membuka detail yang sama", async ({ page }) => {
    await page.getByRole("button", { name: "Daftar" }).click();

    const trigger = page.locator("button.schedule-course-btn").first();
    await expect(trigger).toBeVisible();
    await trigger.click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(/detail jadwal/i);
    await dialog.locator(".ui-modal-footer button").last().click();
    await expect(dialog).toHaveCount(0);
  });
});

test.describe("Detail jadwal publik", () => {
  test("card pada informasi jadwal membuka detail tanpa keluar halaman", async ({ page }) => {
    await page.goto("/informasi/jadwal");
    await expect(page.locator("#landing-lab")).toBeVisible();

    let card = page.locator("button.tt-block").first();
    for (let i = 0; i < 7; i++) {
      await page.locator(".chip").nth(i).click();
      if ((await page.locator("button.tt-block").count()) > 0) break;
    }
    card = page.locator("button.tt-block").first();
    await expect(card).toBeVisible();
    await card.click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute("aria-modal", "true");
    await expect(dialog).toContainText(/detail jadwal/i);
    await expect(dialog).toContainText(/rentang tanggal/i);
    await expect(page).toHaveURL(/\/informasi\/jadwal$/);

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  });
});
