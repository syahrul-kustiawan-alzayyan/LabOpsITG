import { expect, test } from "@playwright/test";
import { futureDate, unique } from "./helpers";

/**
 * Alur untuk pengunjung umum: peminjaman dan pelaporan kendala tidak memerlukan akun.
 */
test.describe("Layanan publik tanpa login", () => {
  test("pengunjung dapat mengajukan peminjaman dan memeriksa status", async ({ page }) => {
    const keperluan = unique("E2E publik pinjam");
    const email = `publik-${Date.now()}@example.com`;
    const tanggal = futureDate(260);

    await page.goto("/informasi/peminjaman");
    await page.locator("#p-lab").selectOption({ index: 1 });
    await page.locator("#p-tanggal").fill(tanggal);
    await page.locator("#p-mulai").fill("16:00");
    await page.locator("#p-selesai").fill("17:30");
    await page.locator("#p-keperluan").fill(keperluan);
    await page.locator("#p-peserta").fill("12");
    await page.locator("#p-nama").fill("Pemohon Publik");
    await page.locator("#p-nim").fill("20269901");
    await page.locator("#p-email").fill(email);
    await page.locator("#p-wa").fill("081200000001");

    await expect(page.getByText(/slot tersedia/i).first()).toBeVisible({ timeout: 15_000 });
    await page.getByRole("button", { name: /kirim pengajuan/i }).click();

    const kode = page.locator(".code-value").first();
    await expect(kode).toHaveText(/^PJM-/);
    const kodePengajuan = (await kode.innerText()).trim();

    await expect(page.locator("#s-email")).toHaveCount(0);
    await page.getByRole("button", { name: /cek status pengajuan/i }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.locator("#s-email").fill(email);
    await dialog.getByRole("button", { name: /^Cek status$/ }).click();
    const status = dialog.locator(".status-card");
    await expect(status.first()).toBeVisible();
    await expect(status.first()).toContainText(kodePengajuan);
    await expect(status.first()).toContainText(/menunggu peninjauan/i);
    await expect(status.first()).toContainText(keperluan);
    await dialog.locator(".ui-modal-footer").getByRole("button", { name: "Tutup" }).click();
    await expect(page.locator("#s-email")).toHaveCount(0);
  });

  test("formulir rekrutmen mengunci jenis dan mata kuliah sesuai lowongan", async ({ page }) => {
    await page.goto("/informasi/rekrutmen");

    const lowongan = page.locator(".rec-card").first();
    await expect(lowongan).toBeVisible();
    const posisi = (await lowongan.locator(".card-title").innerText()).trim();
    const mataKuliah = (await lowongan.locator(".card-note").first().innerText()).trim();

    await lowongan.getByRole("button", { name: /lamar posisi ini/i }).click();

    const tipe = page.locator("#lamar-tipe");
    const mk = page.locator("#lamar-mk");
    await expect(tipe).toBeDisabled();
    await expect(mk).toBeDisabled();
    await expect(tipe).toHaveValue(posisi);
    await expect(mk).toHaveValue(mataKuliah);

    // Template surat lamaran bisa diunduh sebelum mengisi berkas.
    const templat = page.locator(".rec-template-link");
    await expect(templat).toHaveCount(2);
    const templateAsisten = templat.filter({ hasText: "Asisten Praktikum" });
    const templateInstruktur = templat.filter({ hasText: "Instruktur Praktikum" });
    await expect(templateAsisten).toHaveAttribute(
      "href",
      "/templates/format-surat-lamaran-asisten-praktikum.docx",
    );
    await expect(templateInstruktur).toHaveAttribute(
      "href",
      "/templates/format-surat-lamaran-instruktur-praktikum.docx",
    );
    await expect(posisi === "Instruktur" ? templateInstruktur : templateAsisten).toHaveClass(/is-active/);

    for (const href of [
      "/templates/format-surat-lamaran-asisten-praktikum.docx",
      "/templates/format-surat-lamaran-instruktur-praktikum.docx",
    ]) {
      const response = await page.request.get(href);
      expect(response.ok()).toBeTruthy();
      expect(response.headers()["content-type"]).toContain("wordprocessingml.document");
    }

    // Satu-satunya cara mengubah keduanya adalah memilih lowongan lain.
    await page.getByRole("button", { name: /ganti lowongan/i }).click();
    await expect(page.locator(".rec-card").first()).toBeVisible();
  });

  test("cek status lamaran dibuka lewat pop up dari tombol", async ({ page }) => {
    await page.goto("/informasi/rekrutmen");

    // Formulir status tidak tampil sebelum tombol ditekan.
    await expect(page.locator("#lr-identitas")).toHaveCount(0);

    await page.getByRole("button", { name: /cek status lamaran/i }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(/cek status lamaran/i);
    await expect(dialog.locator("#lr-identitas")).toBeVisible();

    await dialog.locator("#lr-identitas").fill("tidak-ada-pelamar@example.com");
    await dialog.getByRole("button", { name: /^Cek status$/ }).click();
    await expect(dialog.locator(".empty-title")).toHaveText("Lamaran tidak ditemukan");

    await dialog.locator(".ui-modal-footer").getByRole("button", { name: "Tutup" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator("#lr-identitas")).toHaveCount(0);
  });

  test("pengunjung dapat melaporkan kendala tanpa akun", async ({ page }) => {
    const deskripsi = unique("E2E publik kendala");

    await page.goto("/informasi/kendala");
    await page.locator("#k-lab").selectOption({ index: 1 });
    await page.locator("#k-kategori").selectOption("JARINGAN");
    await page.locator("#k-deskripsi").fill(deskripsi);
    await page.locator("#k-nama").fill("Pelapor Publik");
    await page.locator("#k-nim").fill("20269902");
    await page.locator("#k-email").fill(`publik-${Date.now()}@example.com`);

    await page.getByRole("button", { name: /kirim laporan/i }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(/laporan anda sudah masuk/i);
    const tiket = dialog.locator(".code-value");
    await expect(tiket).toHaveText(/^KDL-/);
    const nomorTiket = (await tiket.innerText()).trim();
    await expect(dialog).toContainText(/waktu pelaporan tercatat otomatis/i);
    await dialog.locator(".ui-modal-footer button").click();
    await expect(dialog).toHaveCount(0);

    // Status kendala juga dibuka lewat pop up dari tombol.
    await expect(page.locator("#ks-identitas")).toHaveCount(0);
    await page.getByRole("button", { name: /cek status kendala/i }).click();
    const statusDialog = page.getByRole("dialog");
    await expect(statusDialog).toBeVisible();
    await statusDialog.locator("#ks-identitas").fill("20269902");
    await statusDialog.getByRole("button", { name: /^Cek status$/ }).click();
    await expect(statusDialog.locator(".status-card").first()).toContainText(nomorTiket);
    await expect(statusDialog.locator(".status-card").first()).toContainText(deskripsi);
    await statusDialog.locator(".ui-modal-footer").getByRole("button", { name: "Tutup" }).click();
    await expect(statusDialog).toHaveCount(0);
    await expect(page.locator("#ks-identitas")).toHaveCount(0);
  });
});
