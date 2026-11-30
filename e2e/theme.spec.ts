import { expect, test } from "@playwright/test";
import { assertNoHorizontalOverflow, login, logout } from "./helpers";

test.describe("Tema SIOLIK", () => {
  test("halaman publik memakai identitas SIOLIK", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByText("SIOLIK").first()).toBeVisible();
    await expect(page.locator('img[src*="siolik-full"]')).toBeVisible();
    await expect(page.locator('img[src*="siolik-icon"]')).toBeVisible();
    await expect(page.getByText("LabOps", { exact: true })).toHaveCount(0);
    await assertNoHorizontalOverflow(page);
  });

  test("halaman login memakai logo lengkap dan judul SIOLIK", async ({ page }) => {
    await page.goto("/login");

    await expect(page.getByRole("heading", { name: "Masuk ke SIOLIK" })).toBeVisible();
    await expect(page.locator(".brand-full-login img")).toBeVisible();
    await expect(page.getByText("LabOps", { exact: true })).toHaveCount(0);
    await assertNoHorizontalOverflow(page);
  });

  test("manifest dan metadata memakai nama SIOLIK", async ({ page }) => {
    const manifest = await page.request.get("/manifest.webmanifest");
    expect(manifest.ok()).toBeTruthy();
    const data = await manifest.json();
    expect(data.name).toContain("SIOLIK");
    expect(data.short_name).toBe("SIOLIK");
    expect(data.theme_color).toBe("#071F4D");
    expect(data.icons.some((icon: any) => icon.purpose === "maskable")).toBeTruthy();
  });

  test("rail aplikasi menampilkan brand SIOLIK", async ({ page }) => {
    await login(page, "admin");

    await expect(page.locator(".rail-brand")).toContainText("SIOLIK");
    await expect(page.locator(".rail-brand img")).toBeVisible();
    await expect(page.locator(".rail-brand")).toHaveAttribute("aria-label", "SIOLIK — Beranda");
    await logout(page);
  });

  test("tampilan tetap rapi pada lebar 390px", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/login");
    await assertNoHorizontalOverflow(page);

    await login(page, "admin");
    await assertNoHorizontalOverflow(page);
  });
});
