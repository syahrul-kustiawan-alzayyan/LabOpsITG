"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api, withPeriode } from "@/lib/api";
import { Icon } from "@/components/Icon";
import { Modal } from "@/components/Modal";

const STATUS_LABEL: Record<string, string> = {
  HADIR: "Hadir",
  TERLAMBAT: "Terlambat",
  IZIN: "Izin",
  SAKIT: "Sakit",
  TIDAK_HADIR: "Tidak hadir",
};

const STATUS_BADGE: Record<string, string> = {
  HADIR: "badge-success",
  TERLAMBAT: "badge-warning",
  IZIN: "badge-info",
  SAKIT: "badge-info",
  TIDAK_HADIR: "badge-danger",
};

type RecapSession = {
  key: string;
  tanggal: string | null;
  pertemuanKe: number | null;
  kelas: string;
  labKode: string | null;
  jamMulai: string;
  jamSelesai: string;
  materi: string | null;
  dicatatOleh: string;
  total: number;
  hadir: number;
  terlambat: number;
  validated: number;
  members: Array<{ id: string; nama: string; peran: string; status: string; validated: boolean }>;
};

type RecapClass = {
  key: string;
  kelas: string;
  total: number;
  hadir: number;
  terlambat: number;
  izin: number;
  sakit: number;
  tidakHadir: number;
  validated: number;
  lastTanggal: string | null;
  pertemuanCount: number;
  hadirRate: number;
  sessions: RecapSession[];
};

type RecapCourse = {
  id: string;
  kode: string;
  nama: string;
  instruktur: { id: string; nama: string } | null;
  asisten: Array<{ id: string; nama: string }>;
  total: number;
  hadir: number;
  terlambat: number;
  tidakHadir: number;
  validated: number;
  classes: RecapClass[];
  kelasCount: number;
  kelasTercatat: number;
  pertemuanCount: number;
};

type RecapRow = RecapClass & { course: RecapCourse };

type RecapData = {
  prodi: { id: string; nama: string } | null;
  summary: {
    mataKuliah: number;
    mataKuliahTercatat: number;
    kelas: number;
    kelasTercatat: number;
    pertemuan: number;
    total: number;
    hadir: number;
    terlambat: number;
    tidakHadir: number;
    hadirRate: number;
  };
  courses: RecapCourse[];
};

function fmtTanggal(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
}

function initials(name: string) {
  return name
    .replace(/[^\p{L}\s]/gu, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export default function KaprodiAttendanceRecap() {
  const [data, setData] = useState<RecapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [cari, setCari] = useState("");
  const [courseFilter, setCourseFilter] = useState("");
  const [kelasFilter, setKelasFilter] = useState("");
  const [hanyaTercatat, setHanyaTercatat] = useState(false);
  const [selected, setSelected] = useState<RecapRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setMsg(null);
    try {
      const per = withPeriode({});
      const query = Object.keys(per).length ? "?" + new URLSearchParams(per as Record<string, string>).toString() : "";
      const res = await api<RecapData>(`/attendance/kaprodi/recap${query}`);
      setData(res);
    } catch (e: any) {
      setMsg(e?.message || "Tidak dapat memuat rekap absensi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const handler = () => load();
    window.addEventListener("labops:periode-changed", handler);
    return () => window.removeEventListener("labops:periode-changed", handler);
  }, [load]);

  const allRows = useMemo<RecapRow[]>(
    () =>
      (data?.courses || []).reduce<RecapRow[]>((rows, course) => {
        for (const kelas of course.classes || []) rows.push({ ...kelas, course });
        return rows;
      }, []),
    [data],
  );

  const classOptions = useMemo(() => {
    const names = new Set<string>();
    allRows.forEach((row) => names.add(row.kelas));
    return [...names].sort((a, b) => a.localeCompare(b, "id", { numeric: true }));
  }, [allRows]);

  const rows = useMemo(() => {
    const term = cari.trim().toLowerCase();
    return allRows.filter((row) => {
      if (courseFilter && row.course.id !== courseFilter) return false;
      if (kelasFilter && row.kelas !== kelasFilter) return false;
      if (hanyaTercatat && !row.pertemuanCount) return false;
      if (!term) return true;
      const haystack = [
        row.course.kode,
        row.course.nama,
        row.kelas,
        row.course.instruktur?.nama || "",
        row.course.asisten.map((a) => a.nama).join(" "),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(term);
    });
  }, [allRows, cari, courseFilter, kelasFilter, hanyaTercatat]);

  const summary = data?.summary;

  return (
    <>
      <div className="page-header">
        <div>
          <p className="hero-eyebrow" style={{ marginBottom: 6 }}>
            Rekap Kepala Prodi
          </p>
          <h1 className="page-title">Rekap Absensi Instruktur</h1>
          <p className="page-subtitle">
            Kehadiran tim pengajar yang dicatat instruktur per mata kuliah dan kelas{prodiLabel(data?.prodi?.nama)}.
          </p>
        </div>
        <div className="page-actions">
          <Link href="/kaprodi" className="btn btn-secondary">
            <span style={{ display: "inline-flex", alignItems: "center", transform: "rotate(-90deg)" }}>
              <Icon name="chevron" size={14} />
            </span>{" "}
            Dasbor prodi
          </Link>
        </div>
      </div>

      {msg && <div className="alert alert-danger">{msg}</div>}

      {loading && !data ? (
        <div className="ops-strip reveal">
          {[0, 1, 2, 3].map((i) => (
            <div className="ops-stat" key={i}>
              <div className="skeleton" style={{ width: "55%" }} />
              <div className="skeleton" style={{ width: "35%", height: 26, marginTop: 10 }} />
            </div>
          ))}
        </div>
      ) : (
        data && (
          <>
            <div className="ops-strip reveal">
              <div className="ops-stat">
                <span className="ops-stat-label">
                  <Icon name="book" size={14} /> Mata Kuliah Tercatat
                </span>
                <span className="ops-stat-value">
                  {summary?.mataKuliahTercatat || 0}
                  <span className="krec-stat-den">/{summary?.mataKuliah || 0}</span>
                </span>
                <span className="ops-stat-note">dari total mata kuliah prodi</span>
              </div>
              <div className="ops-stat">
                <span className="ops-stat-label">
                  <Icon name="staff" size={14} /> Kelas Tercatat
                </span>
                <span className="ops-stat-value">
                  {summary?.kelasTercatat || 0}
                  <span className="krec-stat-den">/{summary?.kelas || 0}</span>
                </span>
                <span className="ops-stat-note">dari total kelas prodi</span>
              </div>
              <div className="ops-stat">
                <span className="ops-stat-label">
                  <Icon name="attendance" size={14} /> Pertemuan Tercatat
                </span>
                <span className="ops-stat-value">{summary?.pertemuan || 0}</span>
                <span className="ops-stat-note">sesi absensi instruktur</span>
              </div>
              <div className="ops-stat">
                <span className="ops-stat-label">
                  <Icon name="check" size={14} /> Tingkat Kehadiran
                </span>
                <span className="ops-stat-value">{summary?.hadirRate || 0}%</span>
                <span className="ops-stat-note">
                  {summary?.hadir || 0} hadir · {summary?.terlambat || 0} terlambat · {summary?.tidakHadir || 0} tidak
                  hadir
                </span>
              </div>
            </div>

            <div className="card reveal reveal-2">
              <div className="card-head">
                <div>
                  <h2 className="card-title">Rekap per Mata Kuliah &amp; Kelas</h2>
                  <p className="card-note">
                    Hanya catatan berupa sesi absensi instruktur yang dihitung. Buka detail untuk melihat kehadiran per
                    pertemuan pada kelas tersebut.
                  </p>
                </div>
                <button type="button" className="btn btn-ghost btn-sm" onClick={load} disabled={loading}>
                  <Icon name="refresh" size={14} /> Muat ulang
                </button>
              </div>

              <div className="krec-tools">
                <div className="field krec-search">
                  <label htmlFor="krec-cari">Cari mata kuliah atau pengajar</label>
                  <input
                    id="krec-cari"
                    className="input"
                    value={cari}
                    onChange={(e) => setCari(e.target.value)}
                    placeholder="Kode, nama, instruktur, asisten"
                  />
                </div>
                <div className="field krec-filter">
                  <label htmlFor="krec-mk">Mata kuliah</label>
                  <select
                    id="krec-mk"
                    className="input"
                    value={courseFilter}
                    onChange={(e) => {
                      setCourseFilter(e.target.value);
                      setKelasFilter("");
                    }}
                  >
                    <option value="">Semua mata kuliah prodi</option>
                    {(data.courses || []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.kode} — {c.nama}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field krec-filter">
                  <label htmlFor="krec-kelas">Kelas</label>
                  <select id="krec-kelas" className="input" value={kelasFilter} onChange={(e) => setKelasFilter(e.target.value)}>
                    <option value="">Semua kelas</option>
                    {classOptions.map((kelas) => (
                      <option key={kelas} value={kelas}>
                        Kelas {kelas}
                      </option>
                    ))}
                  </select>
                </div>
                <label className="check-row" htmlFor="krec-tercatat">
                  <input
                    id="krec-tercatat"
                    type="checkbox"
                    checked={hanyaTercatat}
                    onChange={(e) => setHanyaTercatat(e.target.checked)}
                  />
                  <span>Hanya yang sudah ada catatan</span>
                </label>
                <span className="krec-filter-note" style={{ marginTop: "auto" }}>
                  Menampilkan {rows.length} dari {allRows.length} kelas
                </span>
              </div>

              <div className="table-wrap" style={{ border: "none" }}>
                <table className="table" style={{ minWidth: 860 }}>
                  <thead>
                    <tr>
                      <th>Mata Kuliah</th>
                      <th>Kelas</th>
                      <th>Pengajar</th>
                      <th>Pertemuan</th>
                      <th>Catatan</th>
                      <th>Hadir</th>
                      <th>Terlambat</th>
                      <th>Tidak hadir</th>
                      <th>Terakhir</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 ? (
                      <tr>
                        <td colSpan={10}>
                          <div className="empty" style={{ padding: 28 }}>
                            <Icon name="attendance" size={24} />
                            <p className="empty-title">
                              {allRows.length === 0 ? "Belum ada mata kuliah prodi" : "Tidak ada yang cocok"}
                            </p>
                            <p className="empty-text">
                              {allRows.length === 0
                                ? "Tambahkan mata kuliah untuk prodi ini agar rekap absensi dapat tampil."
                                : "Ubah kata kunci, mata kuliah, atau kelas yang dipilih."}
                            </p>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      rows.map((row) => (
                        <tr key={row.key}>
                          <td>
                            <div className="krec-course-kode">{row.course.kode}</div>
                            <div>{row.course.nama}</div>
                          </td>
                          <td>
                            <span className="krec-kelas">Kelas {row.kelas}</span>
                          </td>
                          <td>
                            <div className="krec-person">
                              <span className="krec-avatar" aria-hidden="true">
                                {initials(row.course.instruktur?.nama || "—")}
                              </span>
                              <span>
                                <strong>{row.course.instruktur?.nama || "Belum ada instruktur"}</strong>
                                {row.course.asisten.length > 0 && (
                                  <span className="krec-sub">+{row.course.asisten.length} asisten dosen</span>
                                )}
                              </span>
                            </div>
                          </td>
                          <td>{row.pertemuanCount}</td>
                          <td>{row.total}</td>
                          <td>
                            <span className="badge badge-success">{row.hadir}</span>
                            <span className="krec-sub">{row.hadirRate}%</span>
                          </td>
                          <td>{row.terlambat}</td>
                          <td>{row.tidakHadir}</td>
                          <td>{fmtTanggal(row.lastTanggal)}</td>
                          <td>
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelected(row)}>
                              Detail <Icon name="chevron" size={13} />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )
      )}

      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.course.kode} — ${selected.course.nama} · Kelas ${selected.kelas}` : "Detail rekap"}
        subtitle="Kehadiran tim pengajar yang dicatat instruktur untuk kelas ini, dikelompokkan per pertemuan."
        eyebrow="Rekap absensi"
        size="lg"
        footer={
          <button type="button" className="btn btn-secondary" onClick={() => setSelected(null)}>
            Tutup
          </button>
        }
      >
        {selected && (
          <>
            <div className="krec-mini">
              <div className="krec-mini-item">
                <span>Pertemuan</span>
                <strong>{selected.pertemuanCount}</strong>
              </div>
              <div className="krec-mini-item">
                <span>Hadir</span>
                <strong>
                  {selected.hadir}/{selected.total}
                </strong>
              </div>
              <div className="krec-mini-item">
                <span>Terlambat</span>
                <strong>{selected.terlambat}</strong>
              </div>
              <div className="krec-mini-item">
                <span>Tidak hadir</span>
                <strong>{selected.tidakHadir}</strong>
              </div>
            </div>

            <p className="section-note" style={{ margin: "14px 0 8px" }}>
              Instruktur pengampu: {selected.course.instruktur?.nama || "—"} · Asisten dosen:{" "}
              {selected.course.asisten.length ? selected.course.asisten.map((a) => a.nama).join(", ") : "—"}
            </p>

            {selected.sessions.length === 0 ? (
              <div className="empty" style={{ padding: 24 }}>
                <Icon name="attendance" size={22} />
                <p className="empty-title">Belum ada catatan absensi</p>
                <p className="empty-text">Instruktur belum membuat sesi absensi untuk kelas ini.</p>
              </div>
            ) : (
              selected.sessions.map((s) => (
                <div className="krec-session" key={s.key}>
                  <div className="krec-session-head">
                    <div>
                      <strong>
                        {fmtTanggal(s.tanggal)} · Pertemuan {s.pertemuanKe ?? "—"}
                      </strong>
                      <span className="krec-sub">
                        {s.kelas} · {s.labKode || "Lab —"} · {s.jamMulai}–{s.jamSelesai}
                      </span>
                    </div>
                    <span className="badge badge-plain">Dicatat {s.dicatatOleh}</span>
                  </div>
                  {s.materi && <p className="card-note" style={{ marginTop: 8 }}>Materi: {s.materi}</p>}
                  <div className="krec-members">
                    {s.members.map((m) => (
                      <span className="krec-member" key={m.id}>
                        <span className="krec-member-name">{m.nama}</span>
                        <span className={`badge ${STATUS_BADGE[m.status] || "badge-muted"}`}>
                          {STATUS_LABEL[m.status] || m.status}
                        </span>
                        <span className="krec-sub">{m.peran}</span>
                        {m.validated && <Icon name="check" size={12} />}
                      </span>
                    ))}
                  </div>
                </div>
              ))
            )}
          </>
        )}
      </Modal>
    </>
  );
}

function prodiLabel(nama?: string) {
  return nama ? ` prodi ${nama}` : "";
}
