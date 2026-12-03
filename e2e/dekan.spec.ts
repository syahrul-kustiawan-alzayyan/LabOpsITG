import { expect, test } from "@playwright/test";
import { ACCOUNTS, assertNoHorizontalOverflow, login } from "./helpers";

const API_URL = process.env.E2E_API_URL || "http://localhost:4000";

test.describe("Dasbor dekan", () => {
  test("dekan melihat seluruh prodi dan membuka rekap lintas prodi", async ({ page }) => {
    test.setTimeout(90_000);
    const forbidden: string[] = [];
    page.on("response", (res) => {
      if (res.status() === 403) forbidden.push(new URL(res.url()).pathname);
    });

    await login(page, "dekan");
    await expect(page).toHaveURL(/\/dekan$/);
    await expect(page.locator("h1.page-title")).toContainText("Dekan Ilmu Komputer");
    await expect(page.locator(".alert-danger")).toHaveCount(0);

    // Ringkasan menampilkan kedua prodi sekaligus, bukan satu prodi saja.
    const rows = page.locator("table tbody tr");
    await expect(rows.first()).toBeVisible();
    expect(await rows.count()).toBeGreaterThanOrEqual(2);
    await expect(page.locator("table")).toContainText("Teknik Informatika");
    await expect(page.locator("table")).toContainText("Sistem Informasi");

    // Perbandingan antar prodi dan ekspor baca-saja tersedia di ringkasan.
    await expect(page.locator(".card-note", { hasText: "Rata-rata kehadiran" })).toBeVisible();
    const sortButton = page.getByRole("button", { name: /^Kehadiran/ });
    await expect(sortButton).toContainText("↓");
    await sortButton.click();
    await expect(sortButton).toContainText("↑");
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: /ekspor csv/i }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^rekap-dekan-.+\.csv$/);

    // Menu dekan dibatasi pada dasbor, mata kuliah, dan rekap.
    await expect(page.locator('.rail-link[href="/dekan"]')).toContainText("Dasbor Dekan");
    await expect(page.locator('.rail-link[href="/courses"]')).toBeVisible();
    await expect(page.locator('.rail-link[href="/attendance"]')).toContainText("Rekap Absensi");
    await expect(page.locator('.rail-link[href="/users"]')).toHaveCount(0);
    await expect(page.locator('.rail-link[href="/kaprodi"]')).toHaveCount(0);
    await assertNoHorizontalOverflow(page);

    await rows
      .filter({ hasText: "Teknik Informatika" })
      .getByRole("button", { name: /lihat rekap/i })
      .click();
    await expect(page.getByRole("heading", { name: /Rekap Teknik Informatika/ })).toBeVisible();
    await expect(page.locator(".krec-course-card").first()).toBeVisible();
    const codes = (await page.locator(".krec-card-kode").allInnerTexts()).map((s) => s.trim());
    expect(codes).toContain("GK");
    expect(codes).not.toContain("TLKD");
    await expect(page.getByRole("heading", { name: "Jejak pencatatan terbaru" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Mata kuliah TIF/ })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Kartu mata kuliah membawa prodiId agar detail tetap berada pada prodi yang dipilih.
    const card = page.locator(".krec-course-card").first();
    expect(await card.getAttribute("href")).toContain("prodiId=");
    await card.click();
    await expect(page).toHaveURL(/\/attendance\/rekap\//);
    await expect(page.locator(".krec-class-card").first()).toBeVisible();
    await page.locator(".krec-class-card").first().click();
    await expect(page.locator(".ui-modal")).toBeVisible();
    await expect(page.locator(".ui-modal-sub")).toContainText("seluruh");
    await expect(page.getByRole("button", { name: /validasi pertemuan/i })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /kembali ke dasbor dekan/i })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Daftar mata kuliah dapat di-filter ke prodi mana pun.
    await page.goto("/courses");
    await expect(page).toHaveURL(/\/courses$/);
    const prodiSelect = page.locator("select").filter({ hasText: "Semua prodi" });
    await prodiSelect.selectOption({ label: "TIF - Teknik Informatika" });
    let courseCodes = (await page.locator(".course-kode-badge").allInnerTexts()).map((s) => s.trim());
    expect(courseCodes).toContain("GK");
    expect(courseCodes).not.toContain("TLKD");
    await prodiSelect.selectOption({ label: "SIS - Sistem Informasi" });
    courseCodes = (await page.locator(".course-kode-badge").allInnerTexts()).map((s) => s.trim());
    expect(courseCodes).toContain("TLKD");
    expect(courseCodes).not.toContain("GK");
    await assertNoHorizontalOverflow(page);

    expect(forbidden, "tidak boleh ada endpoint yang ditolak untuk dekan").toEqual([]);
  });

  test("API dekan membaca semua prodi tetapi tidak dapat menulis", async ({ browser }) => {
    test.setTimeout(60_000);
    const ctx = await browser.newContext();
    try {
      const loginRes = await ctx.request.post(`${API_URL}/auth/login`, { data: ACCOUNTS.dekan });
      expect(loginRes.ok(), "login dekan gagal").toBeTruthy();

      const me = (await (await ctx.request.get(`${API_URL}/auth/me`)).json()).user;
      expect(me.role).toBe("DEKAN");
      expect(me.prodiId).toBeFalsy();

      const prodis = await (await ctx.request.get(`${API_URL}/prodi`)).json();
      expect(prodis.length).toBeGreaterThanOrEqual(2);
      const tif = prodis.find((p: any) => p.kode === "TIF");
      const sis = prodis.find((p: any) => p.kode === "SIS");
      expect(tif).toBeTruthy();
      expect(sis).toBeTruthy();

      const [tifRes, sisRes] = await Promise.all([
        ctx.request.get(`${API_URL}/attendance/kaprodi/recap?prodiId=${tif.id}`),
        ctx.request.get(`${API_URL}/attendance/kaprodi/recap?prodiId=${sis.id}`),
      ]);
      expect(tifRes.ok()).toBeTruthy();
      expect(sisRes.ok()).toBeTruthy();
      const tifRecap = await tifRes.json();
      const sisRecap = await sisRes.json();
      expect(tifRecap.prodi.nama).toBe("Teknik Informatika");
      expect(sisRecap.prodi.nama).toBe("Sistem Informasi");
      const tifCodes = tifRecap.courses.map((c: any) => c.kode);
      const sisCodes = sisRecap.courses.map((c: any) => c.kode);
      expect(tifCodes).toContain("GK");
      expect(tifCodes).not.toContain("TLKD");
      expect(sisCodes).toContain("TLKD");
      expect(sisCodes).not.toContain("GK");

      const allCourses = await (await ctx.request.get(`${API_URL}/courses`)).json();
      const allCodes = allCourses.map((c: any) => c.kode);
      expect(allCodes).toContain("GK");
      expect(allCodes).toContain("TLKD");

      // Tanpa prodiId, dekan tidak jadi mengakses rekap kaprodi.
      const noProdi = await ctx.request.get(`${API_URL}/attendance/kaprodi/recap`);
      expect(noProdi.status()).toBe(403);

      // Peran dekan bersifat baca-saja: semua endpoint tulis tetap ditolak.
      const createCourse = await ctx.request.post(`${API_URL}/courses`, {
        data: { kode: "E2EDEK", nama: "Mata kuliah uji dekan" },
      });
      expect(createCourse.status()).toBe(403);
      const createProdi = await ctx.request.post(`${API_URL}/prodi`, {
        data: { kode: "E2EDEK", nama: "Prodi uji dekan" },
      });
      expect(createProdi.status()).toBe(403);
    } finally {
      await ctx.close();
    }
  });
});
