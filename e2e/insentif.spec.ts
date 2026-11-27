import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { ACCOUNTS, assertNoHorizontalOverflow, login } from "./helpers";

const API_URL = process.env.E2E_API_URL || "http://localhost:4000";
const MARKER = "E2E insentif";
const TIF_PRODI_ID = "cmwsxavle0000hbfct0o7fm0f";
const SIS_PRODI_ID = "cmwsxavml0001hbfc7m4efzwa";
const INSTRUKTUR_ID = "cmwsxb32t0009ys3x90x3euco";
const ASISTEN_ID = "cmwsxb4990011ys3xgr9zzoog";
const GILANG_ID = "cmwsxb2qy0001ys3xz93fnomy";

const prisma = new PrismaClient();

async function hapusDataUji() {
  await prisma.attendance.deleteMany({ where: { materi: { contains: MARKER } } });
  await prisma.incentiveRate.deleteMany({});
  await prisma.auditLog.deleteMany({ where: { objectType: "IncentiveRate" } });
}

async function sesiTif() {
  const schedule = await prisma.schedule.findFirst({
    where: { deletedAt: null, status: "AKTIF", prodiId: TIF_PRODI_ID, mataKuliahId: { not: null } },
    include: { course: { select: { id: true, kode: true } } },
  });
  expect(schedule, "harus ada jadwal praktikum TIF untuk pengujian").toBeTruthy();
  return schedule!;
}

async function catatPertemuan(args: {
  sesiId: string;
  labId: string;
  userId: string;
  prodiId: string;
  periodeId: string;
  jumlah: number;
  offset: number;
  status?: "HADIR" | "TIDAK_HADIR";
  divalidasi?: boolean;
}) {
  const { sesiId, labId, userId, prodiId, periodeId, jumlah, offset } = args;
  const status = args.status ?? "HADIR";
  const divalidasi = args.divalidasi ?? true;
  for (let i = 0; i < jumlah; i += 1) {
    await prisma.attendance.create({
      data: {
        sesiId,
        labId,
        userId,
        prodiId,
        periodeId,
        tanggal: new Date(Date.UTC(2026, 10, 2 + offset + i)),
        pertemuanKe: 60 + offset + i,
        materi: `${MARKER} ${offset + i}`,
        status,
        qrTokenScanned: "INSTRUKTUR_SESSION",
        validatedBy: divalidasi ? "cmwsxavxb0005hbfc7mz6rg9p" : null,
        validatedAt: divalidasi ? new Date(Date.UTC(2026, 10, 3 + offset + i)) : null,
      },
    });
  }
}

test.describe("Insentif instruktur dan asisten", () => {
  test.beforeEach(async () => {
    await hapusDataUji();
  });

  test.afterAll(async () => {
    await hapusDataUji();
    await prisma.$disconnect();
  });

  test("kaprodi mengatur tarif dan rekap hanya memakai pertemuan hadir tervalidasi", async ({ page }) => {
    test.setTimeout(120_000);
    const sesi = await sesiTif();
    expect(sesi.periodeId).toBeTruthy();

    await catatPertemuan({
      sesiId: sesi.id,
      labId: sesi.labId,
      userId: INSTRUKTUR_ID,
      prodiId: TIF_PRODI_ID,
      periodeId: sesi.periodeId!,
      jumlah: 3,
      offset: 0,
    });
    await catatPertemuan({
      sesiId: sesi.id,
      labId: sesi.labId,
      userId: ASISTEN_ID,
      prodiId: TIF_PRODI_ID,
      periodeId: sesi.periodeId!,
      jumlah: 2,
      offset: 10,
    });
    // Dua catatan ini tidak boleh masuk hitungan.
    await catatPertemuan({
      sesiId: sesi.id,
      labId: sesi.labId,
      userId: INSTRUKTUR_ID,
      prodiId: TIF_PRODI_ID,
      periodeId: sesi.periodeId!,
      jumlah: 1,
      offset: 20,
      status: "TIDAK_HADIR",
    });
    await catatPertemuan({
      sesiId: sesi.id,
      labId: sesi.labId,
      userId: INSTRUKTUR_ID,
      prodiId: TIF_PRODI_ID,
      periodeId: sesi.periodeId!,
      jumlah: 1,
      offset: 30,
      divalidasi: false,
    });

    await login(page, "kaprodiTif");
    await page.goto("/insentif");
    await expect(page.locator("h1.page-title")).toContainText("Insentif Instruktur");
    await expect(page.locator("#insentif-tab-tarif")).toHaveAttribute("aria-selected", "true");

    await page.locator("#rate-default-INSTRUKTUR").fill("50000");
    await page.locator("#rate-save-INSTRUKTUR").click();
    await expect(page.locator(".alert-success")).toContainText(/disimpan/i);
    await page.locator("#rate-default-ASISTEN_DOSEN").fill("35000");
    await page.locator("#rate-save-ASISTEN_DOSEN").click();

    // Override per mata kuliah mengalahkan tarif default.
    await page.getByRole("button", { name: /atur tarif/i }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toHaveAttribute("aria-modal", "true");
    await dialog.locator("#insentif-editor-mk").selectOption(sesi.mataKuliahId!);
    await dialog.locator("#insentif-editor-peran").selectOption("INSTRUKTUR");
    await dialog.locator("#insentif-editor-nominal").fill("60000");
    await dialog.getByRole("button", { name: /simpan tarif/i }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator("table")).toContainText(sesi.course.kode);

    await page.locator("#insentif-tab-rekap").click();
    await expect(page.locator("#insentif-tab-rekap")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".ops-stat", { hasText: "Pertemuan tervalidasi" })).toContainText("5");
    const tabel = page.locator("table").first();
    await expect(tabel).toContainText("Siti Saadah");
    await expect(tabel).toContainText("180.000");
    await expect(tabel).toContainText("70.000");
    await expect(tabel).not.toContainText("210.000");

    // Rincian pertemuan hanya berisi catatan hadir yang sudah divalidasi.
    const baris = tabel.locator("tbody tr").filter({ hasText: "Siti Saadah" });
    await baris.getByRole("button", { name: "Detail" }).click();
    const detail = page.getByRole("dialog");
    await expect(detail).toContainText("Rincian pertemuan");
    expect(await detail.locator("tbody tr").count()).toBe(3);
    await detail.locator(".ui-modal-footer").getByRole("button", { name: "Tutup" }).click();

    const unduhan = page.waitForEvent("download");
    await page.getByRole("button", { name: /ekspor csv/i }).click();
    expect((await unduhan).suggestedFilename()).toMatch(/^insentif-.+\.csv$/);
    await assertNoHorizontalOverflow(page);

    // Kaprodi tidak boleh mengatur tarif untuk mata kuliah prodi lain.
    const asing = await prisma.mataKuliah.findFirst({
      where: { prodiId: SIS_PRODI_ID, deletedAt: null },
      select: { id: true },
    });
    expect(asing).toBeTruthy();
    const respons = await page.request.put(`${API_URL}/insentif/rates`, {
      data: {
        periodeId: sesi.periodeId,
        mataKuliahId: asing!.id,
        peran: "INSTRUKTUR",
        nominalPerPertemuan: 99000,
      },
    });
    expect(respons.status(), "MK prodi lain harus ditolak").toBe(404);
  });

  test("dekan melihat rekap insentif lintas prodi secara baca-saja", async ({ page }) => {
    test.setTimeout(90_000);
    await login(page, "dekan");
    await page.goto(`/insentif?prodiId=${TIF_PRODI_ID}&tab=tarif`);
    await expect(page.locator("h1.page-title")).toContainText("Insentif Instruktur");
    await expect(page.locator("#insentif-tab-rekap")).toHaveAttribute("aria-selected", "false");
    await expect(page.locator("#rate-save-INSTRUKTUR")).toBeDisabled();
    await expect(page.getByRole("button", { name: /atur tarif/i })).toBeDisabled();

    const tulis = await page.request.put(`${API_URL}/insentif/rates`, {
      data: { peran: "INSTRUKTUR", nominalPerPertemuan: 1000 },
    });
    expect(tulis.status(), "dekan tidak boleh menulis tarif").toBe(403);

    const sesi = await sesiTif();
    const baca = await page.request.get(`${API_URL}/insentif/rates?prodiId=${SIS_PRODI_ID}`);
    expect(baca.ok()).toBeTruthy();
    const isi = await baca.json();
    expect(isi.prodiId).toBe(SIS_PRODI_ID);
    expect(isi.canWrite).toBe(false);
    expect(isi.mataKuliah.map((m: any) => m.kode)).not.toContain(sesi.course.kode);
    await assertNoHorizontalOverflow(page);
  });

  test("instruktur melihat nominal insentifnya sendiri", async ({ page }) => {
    test.setTimeout(90_000);
    const sesi = await sesiTif();
    await catatPertemuan({
      sesiId: sesi.id,
      labId: sesi.labId,
      userId: GILANG_ID,
      prodiId: TIF_PRODI_ID,
      periodeId: sesi.periodeId!,
      jumlah: 2,
      offset: 40,
    });
    await prisma.incentiveRate.create({
      data: {
        prodiId: TIF_PRODI_ID,
        mataKuliahId: null,
        periodeId: sesi.periodeId!,
        peran: "INSTRUKTUR",
        nominalPerPertemuan: 40000,
        scopeKey: `${TIF_PRODI_ID}|*|${sesi.periodeId}|INSTRUKTUR`,
      },
    });

    await login(page, "instruktur");
    await page.goto("/insentif");
    await expect(page.locator("h1.page-title")).toContainText("Insentif Instruktur");
    await expect(page.locator("#insentif-tab-tarif")).toHaveCount(0);
    const tabel = page.locator("table").first();
    await expect(tabel).toContainText("Gilang Ramadhan");
    await expect(tabel).toContainText("80.000");

    const rekap = await page.request.get(`${API_URL}/insentif/rekap`);
    expect(rekap.ok()).toBeTruthy();
    const isi = await rekap.json();
    expect(isi.rows.length).toBeGreaterThan(0);
    expect(isi.rows.every((r: any) => r.user.id === GILANG_ID)).toBeTruthy();
    await assertNoHorizontalOverflow(page);
  });
});
