"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { Icon } from "@/components/Icon";
import KaprodiAttendanceRecap from "@/components/KaprodiAttendanceRecap";
import { downloadCsv } from "@/lib/export";
import {
  fmtTanggal,
  loadKaprodiRecap,
  validasiBadge,
  type RecapData,
} from "@/lib/kaprodi-recap";
import { BarChart } from "@/components/charts/BarChart";
import { ChartCard } from "@/components/charts/ChartCard";
import { DonutGauge } from "@/components/charts/DonutGauge";
import { StackedBar } from "@/components/charts/StackedBar";
import {
  attendanceSegments,
  prodiCompositionStacks,
  prodiCourseBars,
  prodiRateBars,
} from "@/lib/dashboard-charts";

type ProdiRow = {
  id: string;
  kode: string;
  nama: string;
  status?: string;
  _count?: { mataKuliah?: number };
};

type ProdiRecap = { prodi: ProdiRow; recap: RecapData };

export default function DekanPage() {
  const router = useRouter();
  const [me, setMe] = useState<any>(null);
  const [rows, setRows] = useState<ProdiRecap[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setMsg(null);
    try {
      const meRes = await api<{ user: any }>("/auth/me");
      if (meRes.user?.role !== "DEKAN") {
        router.replace("/dashboard?denied=1");
        return;
      }
      setMe(meRes.user);

      const prodis = await api<ProdiRow[]>("/prodi");
      const collected = await Promise.all(
        prodis.map(async (prodi) => ({
          prodi,
          recap: await loadKaprodiRecap(prodi.id).catch(() => null),
        })),
      );
      const usable = collected.filter((row): row is ProdiRecap => !!row.recap);
      setRows(usable);
      // Pilihan dari URL dipertahankan saat kembali dari halaman detail kelas.
      setSelectedId((prev) => {
        const fromUrl = new URLSearchParams(window.location.search).get("prodiId") || "";
        const candidate = prev || fromUrl;
        return usable.some((row) => row.prodi.id === candidate) ? candidate : "";
      });
    } catch (e: any) {
      setMsg(e?.message || "Tidak dapat memuat dasbor dekan.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const handler = () => load();
    window.addEventListener("labops:periode-changed", handler);
    return () => window.removeEventListener("labops:periode-changed", handler);
  }, [load]);

  const totals = useMemo(
    () =>
      rows.reduce(
        (acc, row) => {
          const s = row.recap.summary;
          acc.mataKuliah += s.mataKuliah;
          acc.kelas += s.kelas;
          acc.kelasTercatat += s.kelasTercatat;
          acc.pertemuan += s.pertemuan;
          acc.total += s.total;
          acc.hadir += s.hadir;
          return acc;
        },
        { mataKuliah: 0, kelas: 0, kelasTercatat: 0, pertemuan: 0, total: 0, hadir: 0 },
      ),
    [rows],
  );
  const hadirRate = totals.total ? Math.round((totals.hadir / totals.total) * 100) : 0;
  const averageRate = rows.length
    ? Math.round(rows.reduce((sum, row) => sum + row.recap.summary.hadirRate, 0) / rows.length)
    : 0;
  const [sortDesc, setSortDesc] = useState(true);
  const sortedRows = useMemo(
    () =>
      [...rows].sort((a, b) =>
        sortDesc
          ? b.recap.summary.hadirRate - a.recap.summary.hadirRate
          : a.recap.summary.hadirRate - b.recap.summary.hadirRate,
      ),
    [rows, sortDesc],
  );
  const selected = rows.find((row) => row.prodi.id === selectedId) || null;
  const chartRows = selected ? [selected] : rows;

  const chartTotals = useMemo(
    () =>
      chartRows.reduce(
        (acc, row) => {
          const s = row.recap.summary;
          acc.total += s.total;
          acc.hadir += s.hadir;
          return acc;
        },
        { total: 0, hadir: 0 },
      ),
    [chartRows],
  );
  const totalSegments = useMemo(
    () =>
      attendanceSegments({
        hadir: chartTotals.hadir,
        tidakHadir: Math.max(0, chartTotals.total - chartTotals.hadir),
      }),
    [chartTotals],
  );
  const rateBars = useMemo(() => prodiRateBars(chartRows), [chartRows]);
  const compositionRows = useMemo(() => prodiCompositionStacks(chartRows), [chartRows]);
  const courseBars = useMemo(() => prodiCourseBars(chartRows), [chartRows]);

  const recentSessions = useMemo(() => {
    if (!selected) return [];
    return selected.recap.courses
      .flatMap((course) =>
        (course.classes || []).flatMap((kelas) =>
          (kelas.sessions || []).map((sesi) => ({ course, kelas, sesi })),
        ),
      )
      .filter((entry) => !!entry.sesi.tanggal)
      .sort((a, b) => String(b.sesi.tanggal).localeCompare(String(a.sesi.tanggal)))
      .slice(0, 6);
  }, [selected]);

  function exportRecap() {
    const flat = rows.flatMap((row) =>
      row.recap.courses.map((course) => ({
        "Program studi": row.prodi.nama,
        "Kode MK": course.kode,
        "Mata kuliah": course.nama,
        Instruktur: course.instruktur?.nama || "",
        "Kelas tercatat": `${course.kelasTercatat}/${course.kelasCount}`,
        Pertemuan: course.pertemuanCount,
        Hadir: course.hadir,
        "Tidak hadir": course.tidakHadir,
        "Tingkat kehadiran (%)": course.hadirRate,
      })),
    );
    downloadCsv(`rekap-dekan-${new Date().toISOString().slice(0, 10)}.csv`, flat);
  }

  function selectProdi(id: string) {
    setSelectedId(id);
    const url = new URL(window.location.href);
    url.searchParams.set("prodiId", id);
    window.history.replaceState({}, "", url);
  }

  return (
    <>
      <div className="page-header">
        <div>
          <p className="hero-eyebrow" style={{ marginBottom: 6 }}>
            Dasbor Dekan
          </p>
          <h1 className="page-title">Selamat datang, {me?.nama}</h1>
          <p className="page-subtitle">
            Ringkasan mata kuliah dan kehadiran tim pengajar di seluruh program studi Ilmu Komputer.
          </p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={exportRecap}
            disabled={rows.length === 0}
            title="Unduh rekap seluruh prodi sebagai CSV"
          >
            <Icon name="report" size={16} /> Ekspor CSV
          </button>
          {selected ? (
            <Link href={`/courses?prodiId=${encodeURIComponent(selected.prodi.id)}`} className="btn btn-secondary">
              <Icon name="book" size={16} /> Mata kuliah {selected.prodi.kode}
            </Link>
          ) : (
            <Link href="/courses" className="btn btn-secondary">
              <Icon name="book" size={16} /> Semua mata kuliah
            </Link>
          )}
        </div>
      </div>

      {msg && (
        <div className="alert alert-danger alert-retry" role="alert">
          <span>{msg}</span>
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => load()}>
            <Icon name="refresh" size={14} /> Coba lagi
          </button>
        </div>
      )}

      {loading && rows.length === 0 ? (
        <div className="ops-strip reveal">
          {[0, 1, 2, 3].map((i) => (
            <div className="ops-stat" key={i}>
              <div className="skeleton" style={{ width: "55%" }} />
              <div className="skeleton" style={{ width: "35%", height: 26, marginTop: 10 }} />
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="ops-strip reveal">
            <div className="ops-stat">
              <span className="ops-stat-label">
                <Icon name="prodi" size={14} /> Program Studi
              </span>
              <span className="ops-stat-value">{rows.length}</span>
              <span className="ops-stat-note">seluruh prodi Ilmu Komputer</span>
            </div>
            <div className="ops-stat">
              <span className="ops-stat-label">
                <Icon name="book" size={14} /> Mata Kuliah
              </span>
              <span className="ops-stat-value">{totals.mataKuliah}</span>
              <span className="ops-stat-note">tercatat di semua prodi</span>
            </div>
            <div className="ops-stat">
              <span className="ops-stat-label">
                <Icon name="staff" size={14} /> Kelas Tercatat
              </span>
              <span className="ops-stat-value">
                {totals.kelasTercatat}
                <span className="krec-stat-den">/{totals.kelas}</span>
              </span>
              <span className="ops-stat-note">{totals.pertemuan} pertemuan tercatat</span>
            </div>
            <div className="ops-stat">
              <span className="ops-stat-label">
                <Icon name="check" size={14} /> Tingkat Kehadiran
              </span>
              <span className="ops-stat-value">{hadirRate}%</span>
              <span className="ops-stat-note">
                {totals.hadir} hadir · {totals.total - totals.hadir} tidak hadir
              </span>
            </div>
          </div>

          <div className="chart-grid" aria-label="Ringkasan visual dekan">
            <ChartCard
              title="Kehadiran lintas prodi"
              note={selected ? `Fokus: ${selected.prodi.nama}` : "Seluruh program studi Ilmu Komputer."}
              legend={totalSegments.map((s) => ({ label: s.label, value: s.value, color: s.color }))}
            >
              <DonutGauge
                segments={totalSegments}
                label="Kehadiran lintas prodi"
                centerValue={String(chartTotals.total)}
                centerLabel="catatan"
              />
            </ChartCard>
            <ChartCard title="Tingkat kehadiran per prodi" note="Persentase hadir menurut program studi.">
              <BarChart items={rateBars} label="Tingkat kehadiran per prodi" max={100} />
            </ChartCard>
            <ChartCard
              title="Komposisi catatan per prodi"
              note="Hadir dan tidak hadir pada tiap program studi."
              legend={[
                { label: "Hadir", color: "var(--ok)" },
                { label: "Tidak hadir", color: "var(--danger)" },
              ]}
            >
              <StackedBar rows={compositionRows} label="Komposisi catatan per prodi" />
            </ChartCard>
            <ChartCard title="Mata kuliah per prodi" note="Jumlah mata kuliah yang tercatat.">
              <BarChart items={courseBars} label="Jumlah mata kuliah per prodi" />
            </ChartCard>
          </div>

          <div className="card reveal reveal-2">
            <div className="card-head">
              <div>
                <h2 className="card-title">Ringkasan per Program Studi</h2>
                <p className="card-note">
                  Rata-rata kehadiran {averageRate}%. Pilih prodi untuk membuka rekap mata kuliah, kelas, dan
                  kehadiran tim pengajar.
                </p>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={load} disabled={loading}>
                <Icon name="refresh" size={14} /> Muat ulang
              </button>
            </div>
            <div className="table-wrap" style={{ border: "none" }}>
              <table className="table" style={{ minWidth: 760 }}>
                <thead>
                  <tr>
                    <th>Program studi</th>
                    <th>Kode</th>
                    <th className="num">Mata kuliah</th>
                    <th className="num">Kelas tercatat</th>
                    <th className="num">Pertemuan</th>
                    <th>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setSortDesc((v) => !v)}
                        title="Urutkan berdasarkan tingkat kehadiran"
                      >
                        Kehadiran {sortDesc ? "↓" : "↑"}
                      </button>
                    </th>
                    <th>Catatan</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={8}>
                        <div className="empty" style={{ padding: 24 }}>
                          <Icon name="prodi" size={24} />
                          <p className="empty-title">Belum ada program studi</p>
                          <p className="empty-text">Data prodi belum tersedia untuk ditampilkan.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    sortedRows.map((row) => {
                      const s = row.recap.summary;
                      const selisih = s.hadirRate - averageRate;
                      const catatan =
                        s.total === 0
                          ? { label: "Belum ada catatan", className: "badge-muted" }
                          : selisih >= 10
                            ? { label: `${selisih} poin di atas rata-rata`, className: "badge-success" }
                            : selisih <= -10
                              ? { label: `${Math.abs(selisih)} poin di bawah rata-rata`, className: "badge-warning" }
                              : { label: "Sesuai rata-rata", className: "badge-plain" };
                      return (
                        <tr key={row.prodi.id}>
                          <td>
                            <strong>{row.prodi.nama}</strong>
                            <span className="krec-sub">
                              {row.prodi.status === "NONAKTIF" ? "Nonaktif" : "Aktif"}
                            </span>
                          </td>
                          <td className="num" style={{ fontFamily: "var(--font-mono)" }}>
                            {row.prodi.kode}
                          </td>
                          <td className="num">{s.mataKuliah}</td>
                          <td className="num">
                            {s.kelasTercatat}
                            <span className="krec-stat-den">/{s.kelas}</span>
                          </td>
                          <td className="num">{s.pertemuan}</td>
                          <td>
                            <div
                              className="krec-progress"
                              style={{ minWidth: 90 }}
                              role="progressbar"
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-valuenow={s.hadirRate}
                            >
                              <span style={{ width: `${s.hadirRate}%` }} />
                            </div>
                            <span className="krec-sub">{s.hadirRate}% hadir</span>
                          </td>
                          <td>
                            <span className={`badge ${catatan.className}`}>{catatan.label}</span>
                          </td>
                          <td>
                            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => selectProdi(row.prodi.id)}
                              >
                                Lihat rekap
                              </button>
                              <Link href={`/courses?prodiId=${row.prodi.id}`} className="btn btn-ghost btn-sm">
                                Mata kuliah
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {selected && (
            <div className="reveal" style={{ marginTop: 18 }}>
              <KaprodiAttendanceRecap
                prodiId={selected.prodi.id}
                eyebrow="Rekap Dekan"
                title={`Rekap ${selected.prodi.nama}`}
                titleAs="h2"
                backHref="/dekan"
                backLabel="Ke ringkasan prodi"
                detailQuery={`?prodiId=${encodeURIComponent(selected.prodi.id)}`}
              />

              <div className="card reveal" style={{ marginTop: 16 }}>
                <div className="card-head">
                  <div>
                    <h2 className="card-title">Jejak pencatatan terbaru</h2>
                    <p className="card-note">
                      Siapa mencatat pertemuan dan status validasinya di {selected.prodi.nama} bersifat baca-saja.
                    </p>
                  </div>
                  <span className="badge badge-plain">{recentSessions.length} entri</span>
                </div>
                <div className="table-wrap" style={{ border: "none" }}>
                  <table className="table" style={{ minWidth: 640 }}>
                    <thead>
                      <tr>
                        <th>Mata kuliah</th>
                        <th>Kelas</th>
                        <th>Tanggal</th>
                        <th>Dicatat oleh</th>
                        <th>Validasi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentSessions.length === 0 ? (
                        <tr>
                          <td colSpan={5}>
                            <div className="empty" style={{ padding: 24 }}>
                              <Icon name="attendance" size={24} />
                              <p className="empty-title">Belum ada pencatatan</p>
                              <p className="empty-text">Jejak akan tampil setelah instruktur mencatat pertemuan.</p>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        recentSessions.map(({ course, kelas, sesi }) => {
                          const validasi = validasiBadge(sesi.total, sesi.validated);
                          return (
                            <tr key={sesi.key}>
                              <td>
                                <strong style={{ fontFamily: "var(--font-mono)" }}>{course.kode}</strong> {course.nama}
                              </td>
                              <td>Kelas {kelas.kelas}</td>
                              <td className="num">{fmtTanggal(sesi.tanggal)}</td>
                              <td>{sesi.dicatatOleh || "-"}</td>
                              <td>
                                <span className={`badge ${validasi.className}`}>{validasi.label}</span>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
