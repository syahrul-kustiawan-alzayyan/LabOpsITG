import { expect, test } from "@playwright/test";
import { assertNoHorizontalOverflow, login } from "./helpers";

test.describe("Tampilan responsif", () => {
  test("landing page muat di layar ponsel", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /Laboratorium Ilmu Komputer Institut Teknologi Garut/i }),
    ).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });

  test("formulir login tetap terbaca di layar ponsel", async ({ page }) => {
    await page.goto("/login");
    await expect(page.locator("#email")).toBeVisible();
    await expect(page.locator("#password")).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });

  test("navigasi bawah tampil untuk pengguna masuk", async ({ page }) => {
    await login(page, "mahasiswa");
    const mobileNav = page.locator(".mobile-nav");
    await expect(mobileNav).toBeVisible();
    // Rail menjadi drawer off-screen (bukan display: none) agar sidebar tetap berfungsi.
    const railBox = await page.locator(".rail").boundingBox();
    expect(railBox!.x + railBox!.width).toBeLessThanOrEqual(0);
    await expect(mobileNav.locator(".mobile-link")).toHaveCount(5);
    await assertNoHorizontalOverflow(page);

    await mobileNav.getByRole("link", { name: "Jadwal" }).click();
    await expect(page).toHaveURL(/\/schedules/);
    await expect(page.locator("h1.page-title")).toBeVisible();
  });

  test("tabel data dapat digulir tanpa melebarkan halaman", async ({ page }) => {
    await login(page, "koordinator");
    await page.goto("/issues");
    await expect(page.locator("table tbody tr").first()).toBeVisible();
    await assertNoHorizontalOverflow(page);

    const wrap = page.locator(".table-wrap").first();
    await expect(wrap).toBeVisible();
    const overflowX = await wrap.evaluate((el) => getComputedStyle(el).overflowX);
    expect(["auto", "scroll"]).toContain(overflowX);
  });

  test("halaman kelas absensi instruktur tetap satu kolom di ponsel", async ({ page }) => {
    await login(page, "instruktur");
    await page.goto("/attendance");
    await expect(page.locator(".class-card").first()).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await Promise.all([
      page.waitForURL(/\/attendance\/class\//),
      page.locator(".class-card").first().click(),
    ]);
    await expect(page.locator("#instruktur-materi")).toBeVisible();
    await assertNoHorizontalOverflow(page);

    const columns = await page
      .locator(".class-workspace")
      .evaluate((el) => getComputedStyle(el).gridTemplateColumns);
    expect(columns.trim().split(/\s+/), "formulir dan riwayat harus satu kolom").toHaveLength(1);
  });

  test("kartu ringkasan dan formulir dua kolom tidak bertumpuk", async ({ page }) => {
    await login(page, "koordinator");

    // Tunggu skeleton KPI berganti menjadi kartu berisi nilai sebelum diukur.
    await expect(page.locator(".ops-strip .ops-stat-value").first()).toBeVisible();
    const stats = page.locator(".ops-stat");
    await expect(stats.first()).toBeVisible();
    const positions = await stats.first().evaluate((el) => {
      const value = el.querySelector(".ops-stat-value");
      const note = el.querySelector(".ops-stat-note");
      if (!value || !note) return null;
      const v = value.getBoundingClientRect();
      const n = note.getBoundingClientRect();
      return { valueBottom: v.bottom, noteTop: n.top };
    });
    expect(positions, "setiap kartu harus punya nilai dan keterangan").not.toBeNull();
    expect(positions!.noteTop, "keterangan harus berada di bawah nilai").toBeGreaterThanOrEqual(
      positions!.valueBottom - 1,
    );

    await page.goto("/bookings");
    const columns = await page
      .locator(".split")
      .first()
      .evaluate((el) => getComputedStyle(el).gridTemplateColumns);
    expect(columns.trim().split(/\s+/), "formulir harus satu kolom di ponsel").toHaveLength(1);
    await assertNoHorizontalOverflow(page);
  });
});
