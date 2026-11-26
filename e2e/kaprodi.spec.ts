import { expect, test, type Page } from "@playwright/test";
import { ACCOUNTS, assertNoHorizontalOverflow, login, logout, type Role } from "./helpers";

const KAPRODI: { role: Role; nama: string; prodi: string }[] = [
  { role: "kaprodiTif", nama: "Kaprodi Teknik Informatika", prodi: "Teknik Informatika" },
  { role: "kaprodiSis", nama: "Kaprodi Sistem Informasi", prodi: "Sistem Informasi" },
];

async function expectDashboard(page: Page, nama: string, prodi: string) {
  await expect(page).toHaveURL(/\/kaprodi$/);
  await expect(page.locator("h1.page-title")).toContainText(nama);
  await expect(page.locator(".page-subtitle")).toContainText(prodi);
  await expect(page.locator(".alert-danger")).toHaveCount(0);

  // Data prodi harus benar-benar termuat, bukan sekadar halaman kosong.
  const jumlahMk = Number(await page.locator(".ops-stat-value").first().innerText());
  expect(jumlahMk, "mata kuliah prodi harus termuat").toBeGreaterThan(0);
  await expect(page.locator("table tbody tr")).not.toHaveCount(0);

  // Ringkasan operasional dari /prodi kini hidup di satu dasbor ini.
  await expect(page.getByRole("heading", { name: "Pemanfaatan lab" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ringkasan mingguan" })).toBeVisible();
  await assertNoHorizontalOverflow(page);
}

test.describe("Dasbor kaprodi", () => {
  for (const { role, nama, prodi } of KAPRODI) {
    test(`${ACCOUNTS[role].email} dapat membuka dasbor prodi miliknya`, async ({ page }) => {
      const forbidden: string[] = [];
      page.on("response", (res) => {
        if (res.status() === 403) forbidden.push(new URL(res.url()).pathname);
      });

      await login(page, role);
      await expectDashboard(page, nama, prodi);

      // Menu yang dipakai kaprodi harus tampil dan tidak mengarah ke redirect loop.
      for (const href of ["/kaprodi", "/schedules", "/issues", "/attendance", "/courses"]) {
        await expect(page.locator(`.rail-link[href="${href}"]`)).toBeVisible();
      }
      await expect(page.locator('.rail-link[href="/prodi"]')).toHaveCount(0);
      await expect(page.locator('.page-actions a[href="/schedules"]')).toBeVisible();

      for (const href of ["/schedules", "/issues", "/attendance", "/courses"]) {
        await page.goto(href);
        await expect(page).toHaveURL(new RegExp(`${href}$`));
      }

      // Dasbor lama tidak lagi dipakai kaprodi; akses langsung ditolak ke /kaprodi.
      await page.goto("/prodi");
      await expect(page).toHaveURL(/\/kaprodi/);

      expect(forbidden, "tidak boleh ada endpoint yang ditolak untuk kaprodi").toEqual([]);
      await page.goto("/kaprodi");
      await logout(page);
    });
  }
});
