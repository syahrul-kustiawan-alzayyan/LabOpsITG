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
      test.setTimeout(90_000);
      const forbidden: string[] = [];
      page.on("response", (res) => {
        if (res.status() === 403) forbidden.push(new URL(res.url()).pathname);
      });

      await login(page, role);
      await expectDashboard(page, nama, prodi);

      // Menu yang dipakai kaprodi harus tampil dan tidak mengarah ke redirect loop.
      await expect(
        page.locator(
          '.rail-link[href="/kaprodi"], .rail-link[href="/schedules"], .rail-link[href="/issues"], .rail-link[href="/attendance"], .rail-link[href="/courses"]',
        ),
      ).toHaveCount(5);
      await expect(page.locator('.rail-link[href="/prodi"]')).toHaveCount(0);
      await expect(page.locator('.rail-link[href="/attendance"]')).toContainText("Rekap Absensi");

      // Fokus verifikasi dua halaman yang berubah: rekap absensi dan mata kuliah prodi.
      for (const href of ["/attendance", "/courses"]) {
        await page.goto(href);
        await expect(page).toHaveURL(new RegExp(`${href}$`));
        if (href === "/attendance") {
          // Absensi kaprodi adalah rekap sesi instruktur, bukan form scan QR.
          await expect(page.getByRole("heading", { name: "Rekap Absensi Instruktur" })).toBeVisible();
          await expect(page.getByRole("heading", { name: /Rekap per Mata Kuliah/ })).toBeVisible();
          await expect(page.locator(".krec-tools")).toBeVisible();
          await expect(page.locator("#krec-mk")).toBeVisible();
          await expect(page.locator("#krec-kelas")).toBeVisible();
          await expect(page.locator("#qr")).toHaveCount(0);
          await expect(page.locator(".alert-danger")).toHaveCount(0);

          // Baris dan detail hanya boleh menampilkan mata kuliah prodi sendiri.
          const kodeSendiri = role === "kaprodiTif" ? "GK" : "TLKD";
          const kodeProdiLain = role === "kaprodiTif" ? "TLKD" : "GK";
          const kodeCells = page.locator("tbody .krec-course-kode");
          const kodeSendiriCell = kodeCells.filter({ hasText: new RegExp(`^${kodeSendiri}$`) });
          expect(await kodeSendiriCell.count(), "mata kuliah prodi sendiri harus tampil").toBeGreaterThan(0);
          await expect(kodeCells.filter({ hasText: new RegExp(`^${kodeProdiLain}$`) })).toHaveCount(0);

          // Filter kelas benar-benar menyusutkan rekap.
          const baris = kodeSendiriCell.first().locator("xpath=ancestor::tr");
          const kelas = (await baris.locator(".krec-kelas").innerText()).replace(/^Kelas\s+/, "").trim();
          await page.locator("#krec-kelas").selectOption(kelas);
          const kelasTerlihat = (await page.locator("tbody .krec-kelas").allInnerTexts()).map((s) => s.trim());
          expect(kelasTerlihat.length).toBeGreaterThan(0);
          expect(kelasTerlihat.every((s) => s === `Kelas ${kelas}`)).toBe(true);
          await page.locator("#krec-kelas").selectOption("");

          await baris.getByRole("button", { name: /detail/i }).click();
          await expect(page.locator(".ui-modal")).toContainText(`Kelas ${kelas}`);
          await page.locator(".ui-modal-footer button").click();
          await expect(page.locator(".ui-modal")).toHaveCount(0);
        }

        if (href === "/courses") {
          // Daftar mata kuliah untuk kaprodi hanya berisi prodi sendiri.
          await expect(page.getByRole("heading", { name: "Mata Kuliah Prodi" })).toBeVisible();
          await expect(page.locator(".course-card-enhanced:not(.is-skeleton)").first()).toBeVisible();
          await expect(page.getByText("Program studi", { exact: true })).toHaveCount(0);
          const codes = (await page.locator(".course-kode-badge").allInnerTexts()).map((s) => s.trim());
          const ownCodes =
            role === "kaprodiTif"
              ? ["ADBO", "DP", "GK", "JK", "PW", "SM", "STI"]
              : ["AP", "APSI", "KISE", "MPS", "RABD", "TLKD"];
          const foreignCodes =
            role === "kaprodiTif"
              ? ["AP", "APSI", "KISE", "MPS", "RABD", "TLKD"]
              : ["ADBO", "DP", "GK", "JK", "PW", "SM", "STI"];
          expect(codes.length, "mata kuliah prodi harus tampil").toBeGreaterThan(0);
          for (const code of codes) expect(ownCodes, `kode asing ${code} tidak boleh tampil`).toContain(code);
          for (const code of foreignCodes) expect(codes).not.toContain(code);
        }
      }

      // Dasbor lama tidak lagi dipakai kaprodi; akses langsung ditolak ke /kaprodi.
      await page.goto("/prodi");
      await expect(page).toHaveURL(/\/kaprodi/);

      expect(forbidden, "tidak boleh ada endpoint yang ditolak untuk kaprodi").toEqual([]);
      await page.goto("/kaprodi");
      await logout(page);
    });
  }

  test("API kaprodi hanya membaca mata kuliah prodi sendiri", async ({ browser }) => {
    test.setTimeout(60_000);
    const api = process.env.E2E_API_URL || "http://localhost:4000";
    const ownContext = await browser.newContext();
    const otherContext = await browser.newContext();
    try {
      // Masuk lewat API agar pengujian scoping tidak bergantung pada kecepatan UI login.
      for (const [context, role] of [
        [ownContext, "kaprodiTif"],
        [otherContext, "kaprodiSis"],
      ] as const) {
        const res = await context.request.post(`${api}/auth/login`, { data: ACCOUNTS[role] });
        expect(res.ok(), `login ${ACCOUNTS[role].email} gagal`).toBeTruthy();
      }

      const ownRes = await ownContext.request.get(`${api}/auth/me`);
      const ownCoursesRes = await ownContext.request.get(`${api}/courses`);
      const ownRecapRes = await ownContext.request.get(`${api}/attendance/kaprodi/recap`);
      const otherRes = await otherContext.request.get(`${api}/auth/me`);
      const otherCoursesRes = await otherContext.request.get(`${api}/courses`);
      for (const res of [ownRes, ownCoursesRes, ownRecapRes, otherRes, otherCoursesRes]) {
        expect(res.ok()).toBeTruthy();
      }
      const ownMe = (await ownRes.json()).user;
      const ownCourses = await ownCoursesRes.json();
      const ownRecap = await ownRecapRes.json();
      const otherMe = (await otherRes.json()).user;
      const otherCourses = await otherCoursesRes.json();

      const tifCodes = ["ADBO", "DP", "GK", "JK", "PW", "SM", "STI"];
      const sisCodes = ["AP", "APSI", "KISE", "MPS", "RABD", "TLKD"];
      expect(ownMe.prodiId).not.toBe(otherMe.prodiId);
      expect(ownCourses.length).toBeGreaterThan(0);
      expect(otherCourses.length).toBeGreaterThan(0);
      for (const course of ownCourses) expect(tifCodes).toContain(course.kode);
      for (const course of otherCourses) expect(sisCodes).toContain(course.kode);
      for (const course of ownRecap.courses) expect(tifCodes).toContain(course.kode);

      // Memaksa prodi lain lewat query tidak boleh membuka data prodi tersebut.
      const forcedRes = await ownContext.request.get(`${api}/courses?prodiId=${encodeURIComponent(otherMe.prodiId)}`);
      expect(forcedRes.status()).toBe(200);
      for (const course of await forcedRes.json()) expect(tifCodes).toContain(course.kode);

      // ID mata kuliah prodi lain juga tidak boleh dibaca lewat endpoint detail.
      const detailRes = await ownContext.request.get(`${api}/courses/${otherCourses[0].id}`);
      expect(detailRes.status(), "detail prodi lain harus ditolak").toBe(404);
    } finally {
      await otherContext.close();
      await ownContext.close();
    }
  });
});
