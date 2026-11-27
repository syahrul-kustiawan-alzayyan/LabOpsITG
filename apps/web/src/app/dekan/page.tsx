"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { Icon } from "@/components/Icon";
import KaprodiAttendanceRecap from "@/components/KaprodiAttendanceRecap";
import { loadKaprodiRecap, type RecapData } from "@/lib/kaprodi-recap";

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
  const selected = rows.find((row) => row.prodi.id === selectedId) || null;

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
          <Link href="/courses" className="btn btn-secondary">
            <Icon name="book" size={16} /> Semua mata kuliah
          </Link>
        </div>
      </div>

      {msg && <div className="alert alert-danger">{msg}</div>}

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

          <div className="card reveal reveal-2">
            <div className="card-head">
              <div>
                <h2 className="card-title">Ringkasan per Program Studi</h2>
                <p className="card-note">
                  Pilih prodi untuk membuka rekap mata kuliah, kelas, dan kehadiran tim pengajar.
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
                    <th>Kehadiran</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={7}>
                        <div className="empty" style={{ padding: 24 }}>
                          <Icon name="prodi" size={24} />
                          <p className="empty-title">Belum ada program studi</p>
                          <p className="empty-text">Data prodi belum tersedia untuk ditampilkan.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    rows.map((row) => {
                      const s = row.recap.summary;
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
            </div>
          )}
        </>
      )}
    </>
  );
}
