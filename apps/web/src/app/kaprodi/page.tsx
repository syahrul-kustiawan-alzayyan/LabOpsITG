"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api, withPeriode } from "@/lib/api";
import { Icon } from "@/components/Icon";
import { labDisplayName } from "@/lib/lab-label";
import { loadKaprodiRecap, type RecapData } from "@/lib/kaprodi-recap";
import { BarChart } from "@/components/charts/BarChart";
import { ChartCard } from "@/components/charts/ChartCard";
import { DonutGauge } from "@/components/charts/DonutGauge";
import { ProgressTrack } from "@/components/charts/ProgressTrack";
import { StackedBar } from "@/components/charts/StackedBar";
import {
  attendanceSegments,
  courseAttendanceBars,
  labAttendanceStacks,
  recapValidationProgress,
} from "@/lib/dashboard-charts";

const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

const STATUS_LABEL: Record<string, string> = {
  BARU: "Baru",
  DIVERIFIKASI: "Diverifikasi",
  DALAM_PENANGANAN: "Ditangani",
  SELESAI: "Selesai",
  DITOLAK: "Ditolak",
};

const BADGE_ISSUE: Record<string, string> = {
  BARU: "badge-warning",
  DIVERIFIKASI: "badge-info",
  DALAM_PENANGANAN: "badge-info",
  SELESAI: "badge-success",
  DITOLAK: "badge-danger",
};

function fmtDate(value?: string | null) {
  if (!value) return "-";
  return new Date(value).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}

export default function KaprodiPage() {
  const [me, setMe] = useState<any>(null);
  const [prodi, setProdi] = useState<any>(null);
  const [courses, setCourses] = useState<any[]>([]);
  const [staff, setStaff] = useState<any[]>([]);
  const [allIssues, setAllIssues] = useState<any[]>([]);
  const [recap, setRecap] = useState<RecapData | null>(null);
  const [labs, setLabs] = useState<any[]>([]);
  const [today, setToday] = useState<any>(null);
  const [dash, setDash] = useState<any>(null);
  const [weekly, setWeekly] = useState<any>(null);
  const [weekStart, setWeekStart] = useState(() => {
    const fromUrl =
      typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("weekStart") : null;
    if (fromUrl && /^\d{4}-\d{2}-\d{2}$/.test(fromUrl)) return fromUrl;
    const d = new Date();
    const day = d.getDay();
    d.setDate(d.getDate() - (day === 0 ? 6 : day - 1));
    return d.toISOString().slice(0, 10);
  });
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const meRes = await api<{ user: any }>("/auth/me");
      if (!meRes.user) return;
      setMe(meRes.user);

      const prodiId = meRes.user.prodiId;
      if (!prodiId) {
        setMsg("Akun Anda belum terhubung dengan prodi apa pun. Hubungi admin sistem.");
        setLoading(false);
        return;
      }

      const per = withPeriode({});
      const coursesUrl = `/courses?prodiId=${prodiId}` + (Object.keys(per).length ? "&" + new URLSearchParams(per as Record<string, string>).toString() : "");
      const [p, cs, st, iss, rec, lb, tod, ds] = await Promise.all([
        api<any>(`/prodi/${prodiId}`),
        api<any[]>(coursesUrl).catch(() => []),
        api<any[]>(`/users?role=KAPRODI&prodiId=${prodiId}`).catch(() => []),
        api<any[]>("/issues").catch(() => []),
        loadKaprodiRecap().catch(() => null),
        api<any[]>("/labs").catch(() => []),
        api<any>("/reports/today").catch(() => null),
        api<any>("/reports/dashboard").catch(() => null),
      ]);
      setProdi(p);
      setCourses(cs);
      setStaff(st);
      setAllIssues(iss);
      setRecap(rec);
      setLabs(lb);
      setToday(tod);
      setDash(ds);
    } catch (e: any) {
      setMsg(e?.message || "Tidak dapat memuat dasbor kaprodi.");
    } finally {
      setLoading(false);
    }
  }, [me]);

  useEffect(() => {
    load();
  }, [load]);

  // Muat ulang data saat periode diganti dari sidebar
  useEffect(() => {
    const handler = () => load();
    window.addEventListener("labops:periode-changed", handler);
    return () => window.removeEventListener("labops:periode-changed", handler);
  }, [load]);

  useEffect(() => {
    let alive = true;
    api<any>(`/reports/weekly?weekStart=${weekStart}`)
      .then((d) => {
        if (alive) setWeekly(d);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [weekStart]);

  // Lab yang dipakai mata kuliah prodi ini dipakai untuk ringkasan pemanfaatan lab.
  // Tiket sudah di-scope server-side untuk kaprodi, jadi tidak difilter ulang di sini.
  const courseLabIds = useMemo(() => {
    const ids = new Set<string>();
    for (const c of courses) {
      for (const s of (c.kelas || [])) {
        if (s.labId) ids.add(s.labId);
      }
    }
    return ids;
  }, [courses]);

  const courseLabs = useMemo(() => labs.filter((l: any) => courseLabIds.has(l.id)), [labs, courseLabIds]);

  const issues = allIssues;
  const openIssues = issues.filter((i: any) => !["SELESAI", "DITOLAK"].includes(i.status));
  const overdueIssues = openIssues.filter((i: any) => i.dueAt && new Date(i.dueAt) < new Date(new Date().toDateString()));

  const totalSks = courses.reduce((sum, c: any) => sum + (c.sks || 0), 0);
  const totalKelas = courses.reduce((sum, c: any) => sum + (c.kelas?.length || 0), 0);
  const instructors = staff.filter((s: any) => s.role === "INSTRUKTUR");
  const asistens = staff.filter((s: any) => s.role === "ASISTEN_DOSEN");

  // Satu sumber angka: rekap tim pengajar (INSTRUKTUR_SESSION), bukan seluruh
  // catatan absensi dari endpoint /attendance.
  const summary = recap?.summary;
  const attendanceTotal = summary?.total || 0;
  const attendanceHadir = summary?.hadir || 0;
  const attendanceRate = summary?.hadirRate || 0;

  const attByLab = useMemo(() => {
    const map = new Map<string, { total: number; hadir: number }>();
    for (const c of recap?.courses || []) {
      for (const k of c.classes || []) {
        for (const s of k.sessions || []) {
          if (!s.labKode) continue;
          const entry = map.get(s.labKode) || { total: 0, hadir: 0 };
          entry.total += s.total || 0;
          entry.hadir += s.hadir || 0;
          map.set(s.labKode, entry);
        }
      }
    }
    return map;
  }, [recap]);

  const attendanceSegmentsData = useMemo(
    () => attendanceSegments(summary || { hadir: 0, tidakHadir: 0 }),
    [summary],
  );
  const courseBars = useMemo(() => courseAttendanceBars(recap?.courses || []), [recap]);
  const labStacks = useMemo(() => labAttendanceStacks(attByLab), [attByLab]);
  const validationProgress = useMemo(() => recapValidationProgress(recap), [recap]);

  const issueByLab = useMemo(() => {
    const map: Record<string, { open: number; total: number }> = {};
    for (const i of issues) {
      const kode = i.lab?.kode || "—";
      if (!map[kode]) map[kode] = { open: 0, total: 0 };
      map[kode].total += 1;
      if (!["SELESAI", "DITOLAK"].includes(i.status)) map[kode].open += 1;
    }
    return map;
  }, [issues]);

  const unrecordedClasses = useMemo(
    () =>
      (recap?.courses || []).flatMap((c) =>
        (c.classes || [])
          .filter((k) => !k.pertemuanCount)
          .map((k) => ({ courseId: c.id, kode: c.kode, kelas: k.kelas })),
      ),
    [recap],
  );
  const lowAttendanceCourses = useMemo(
    () => (recap?.courses || []).filter((c) => c.total > 0 && c.hadirRate < 80),
    [recap],
  );
  const unrecordedThisWeek = Math.max(0, (weekly?.sessionsScheduled || 0) - (weekly?.sessionsWithAttendance || 0));
  const attentionCount =
    unrecordedClasses.length + overdueIssues.length + (unrecordedThisWeek ? 1 : 0) + lowAttendanceCourses.length;

  return (
    <>
      <div className="page-header">
        <div>
          <p className="hero-eyebrow" style={{ marginBottom: 6 }}>
            Dasbor Kepala Prodi
          </p>
          <h1 className="page-title">Selamat datang, {me?.nama}</h1>
          <p className="page-subtitle">
            Pantau mata kuliah, jadwal praktikum, rekap absensi, dan kendala untuk prodi {prodi?.nama}.
          </p>
        </div>
        <div className="page-actions">
          <Link href="/schedules" className="btn btn-secondary">
            <Icon name="calendar" size={16} /> Jadwal lab
          </Link>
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

      {!prodi && loading ? (
        <div className="ops-strip reveal">
          {[0, 1, 2, 3].map((i) => (
            <div className="ops-stat" key={i}>
              <div className="skeleton" style={{ width: "55%" }} />
              <div className="skeleton" style={{ width: "35%", height: 26, marginTop: 10 }} />
            </div>
          ))}
        </div>
      ) : prodi ? (
        <>
          <div className="ops-strip reveal">
            <div className="ops-stat">
              <span className="ops-stat-label">
                <Icon name="book" size={14} /> Mata Kuliah
              </span>
              <span className="ops-stat-value">{courses.length}</span>
              <span className="ops-stat-note">{totalKelas} kelas · {totalSks} SKS</span>
            </div>
            <div className="ops-stat">
              <span className="ops-stat-label">
                <Icon name="users" size={14} /> Instruktur & Asdos
              </span>
              <span className="ops-stat-value">{instructors.length + asistens.length}</span>
              <span className="ops-stat-note">{instructors.length} instruktur · {asistens.length} asdos</span>
            </div>
            <div className={`ops-stat ${openIssues.length ? "is-alert" : ""}`}>
              <span className="ops-stat-label">
                <Icon name="issue" size={14} /> Kendala Terbuka
              </span>
              <span className="ops-stat-value">{openIssues.length}</span>
              <span className="ops-stat-note">{overdueIssues.length} melewati tenggat</span>
            </div>
            <div className="ops-stat">
              <span className="ops-stat-label">
                <Icon name="attendance" size={14} /> Tingkat Kehadiran
              </span>
              <span className="ops-stat-value">{attendanceRate}%</span>
              <span className="ops-stat-note">{attendanceHadir} dari {attendanceTotal} catatan instruktur</span>
            </div>
          </div>

          <div className="chart-grid" aria-label="Ringkasan visual kaprodi">
            <ChartCard
              title="Kehadiran tim pengajar"
              note="Catatan absensi instruktur dan asisten pada prodi ini."
              legend={attendanceSegmentsData.map((s) => ({ label: s.label, value: s.value, color: s.color }))}
            >
              <DonutGauge
                segments={attendanceSegmentsData}
                label="Kehadiran tim pengajar"
                centerValue={`${attendanceRate}%`}
                centerLabel="hadir"
              />
            </ChartCard>
            <ChartCard
              title="Kehadiran per mata kuliah"
              note="Lima mata kuliah dengan tingkat kehadiran terendah."
            >
              <BarChart items={courseBars} label="Kehadiran per mata kuliah" max={100} />
            </ChartCard>
            <ChartCard
              title="Kehadiran per lab"
              note="Perbandingan hadir dan tidak hadir pada tiap ruangan."
              legend={[
                { label: "Hadir", color: "var(--ok)" },
                { label: "Tidak hadir", color: "var(--danger)" },
              ]}
            >
              <StackedBar rows={labStacks} label="Kehadiran per lab" />
            </ChartCard>
            <ChartCard title="Catatan dan validasi" note="Kelas tercatat serta catatan yang divalidasi KM.">
              <ProgressTrack
                label="Kelas tercatat"
                value={summary?.kelasTercatat || 0}
                total={summary?.kelas || 0}
                note={`${summary?.pertemuan || 0} pertemuan tercatat`}
              />
              <ProgressTrack
                label="Validasi KM"
                value={validationProgress.value}
                total={validationProgress.total}
                note={validationProgress.note}
                color="var(--brand-cyan)"
              />
            </ChartCard>
          </div>

          <div className="card reveal reveal-2" style={{ marginTop: 16 }}>
            <div className="card-head">
              <div>
                <h2 className="card-title">Perlu perhatian hari ini</h2>
                <p className="card-note">
                  Prioritas dari rekap tim pengajar dan tiket prodi {prodi.nama}, bukan sekadar daftar data.
                </p>
              </div>
              <span className={`badge ${attentionCount ? "badge-warning" : "badge-success"}`}>
                {attentionCount ? `${attentionCount} item` : "Bersih"}
              </span>
            </div>
            <div className="popover-list">
              {attentionCount === 0 ? (
                <div className="empty" style={{ padding: 20 }}>
                  <Icon name="check" size={22} />
                  <p className="empty-title">Tidak ada yang perlu ditindaklanjuti</p>
                  <p className="empty-text">Seluruh kelas tercatat dan tiket dalam tenggat.</p>
                </div>
              ) : (
                <>
                  {unrecordedClasses.length > 0 && (
                    <Link href={`/attendance/rekap/${unrecordedClasses[0].courseId}`} className="notif">
                      <strong>{unrecordedClasses.length} kelas belum ada catatan pertemuan</strong>
                      <span className="notif-meta">
                        <span>
                          {unrecordedClasses[0].kode} · Kelas {unrecordedClasses[0].kelas}
                        </span>
                        <span>Buka rekap</span>
                      </span>
                    </Link>
                  )}
                  {overdueIssues.length > 0 && (
                    <Link href="/issues" className="notif">
                      <strong>{overdueIssues.length} tiket kendala melewati tenggat</strong>
                      <span className="notif-meta">
                        <span>{overdueIssues[0].nomorTiket} · {overdueIssues[0].lab?.kode}</span>
                        <span>Kelola tiket</span>
                      </span>
                    </Link>
                  )}
                  {unrecordedThisWeek > 0 && (
                    <Link href="/schedules" className="notif">
                      <strong>{unrecordedThisWeek} sesi pekan ini belum tercatat</strong>
                      <span className="notif-meta">
                        <span>Pekan {weekStart}</span>
                        <span>Lihat jadwal</span>
                      </span>
                    </Link>
                  )}
                  {lowAttendanceCourses.length > 0 && (
                    <Link href={`/attendance/rekap/${lowAttendanceCourses[0].id}`} className="notif">
                      <strong>{lowAttendanceCourses.length} mata kuliah di bawah 80% kehadiran</strong>
                      <span className="notif-meta">
                        <span>
                          {lowAttendanceCourses[0].kode} · {lowAttendanceCourses[0].hadirRate}%
                        </span>
                        <span>Periksa detail</span>
                      </span>
                    </Link>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="split-narrow">
            <div className="card reveal reveal-2">
              <div className="card-head">
                <div>
                  <h2 className="card-title">Mata Kuliah {prodi.nama}</h2>
                  <p className="card-note">Daftar mata kuliah yang dikelola dalam prodi ini.</p>
                </div>
                <Link href="/courses" className="btn btn-secondary btn-sm">
                  Semua <Icon name="chevron" size={13} />
                </Link>
              </div>
              <div className="table-wrap" style={{ border: "none" }}>
                <table className="table" style={{ minWidth: 520 }}>
                  <thead>
                    <tr>
                      <th>Kode</th>
                      <th>Nama</th>
                      <th>SKS</th>
                      <th>Kelas</th>
                      <th>Instruktur</th>
                      <th>Asisten</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {courses.length === 0 ? (
                      <tr>
                        <td colSpan={7}>
                          <div className="empty" style={{ padding: 24 }}>
                            <Icon name="book" size={24} />
                            <p className="empty-title">Belum ada mata kuliah</p>
                            <p className="empty-text">Tambahkan mata kuliah untuk prodi ini.</p>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      courses.map((c: any) => (
                        <tr key={c.id}>
                          <td className="num" style={{ fontWeight: 600, fontFamily: "var(--font-mono)" }}>
                            {c.kode}
                          </td>
                          <td>{c.nama}</td>
                          <td className="num">{c.sks}</td>
                          <td className="num">{c.kelas?.length || 0}</td>
                          <td>{c.instruktur?.nama || "—"}</td>
                          <td className="num">{c.asisten?.length || 0}</td>
                          <td>
                            <span className={`badge ${c.status === "AKTIF" ? "badge-success" : "badge-muted"}`}>
                              {c.status === "AKTIF" ? "Aktif" : "Nonaktif"}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card reveal reveal-2">
              <div className="card-head">
                <div>
                  <h2 className="card-title">Instruktur & Asisten Dosen</h2>
                  <p className="card-note">Tim pengajar yang tergabung dalam prodi ini.</p>
                </div>
              </div>
              <div className="table-wrap" style={{ border: "none" }}>
                <table className="table" style={{ minWidth: 520 }}>
                  <thead>
                    <tr>
                      <th>Nama</th>
                      <th>Email</th>
                      <th>Peran</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {staff.length === 0 ? (
                      <tr>
                        <td colSpan={4}>
                          <div className="empty" style={{ padding: 24 }}>
                            <Icon name="staff" size={24} />
                            <p className="empty-title">Belum ada pengajar</p>
                            <p className="empty-text">Tidak ada instruktur atau asisten dosen pada prodi ini.</p>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      staff.map((s: any) => (
                        <tr key={s.id}>
                          <td>{s.nama}</td>
                          <td className="num" style={{ fontSize: 13, color: "var(--ink-soft)" }}>{s.email}</td>
                          <td>
                            <span className={`badge ${s.role === "INSTRUKTUR" ? "badge-info" : "badge-plain"}`}>
                              {s.role === "INSTRUKTUR" ? "Instruktur" : "Asisten Dosen"}
                            </span>
                          </td>
                          <td>
                            <span className={`badge ${s.status === "ACTIVE" ? "badge-success" : "badge-muted"}`}>
                              {s.status === "ACTIVE" ? "Aktif" : "Nonaktif"}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="card reveal" style={{ marginTop: 16 }}>
            <div className="card-head">
              <div>
                <h2 className="card-title">Kendala Perlu Ditangani</h2>
                <p className="card-note">Laporan kendala terkait praktikum di prodi Anda.</p>
              </div>
              <Link href="/issues" className="btn btn-secondary btn-sm">
                Kelola <Icon name="chevron" size={13} />
              </Link>
            </div>
            <div className="popover-list" style={{ maxHeight: 340 }}>
              {openIssues.length === 0 ? (
                <div className="empty" style={{ padding: 24 }}>
                  <Icon name="check" size={22} />
                  <p className="empty-title">Tidak ada kendala terbuka</p>
                  <p className="empty-text">Seluruh tiket sudah selesai atau ditolak.</p>
                </div>
              ) : (
                openIssues
                  .slice()
                  .sort((a: any, b: any) => new Date(a.dueAt || 0).getTime() - new Date(b.dueAt || 0).getTime())
                  .slice(0, 6)
                  .map((i: any) => {
                    const overdue = i.dueAt && new Date(i.dueAt) < new Date(new Date().toDateString());
                    return (
                      <div key={i.id} className="notif" style={{ cursor: "default" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                          <strong style={{ fontFamily: "var(--font-mono)", fontSize: 14 }}>{i.nomorTiket}</strong>
                          <span className={`badge ${i.urgensi === "TINGGI" ? "badge-danger" : i.urgensi === "SEDANG" ? "badge-warning" : "badge-muted"}`}>
                            {i.urgensi.toLowerCase()}
                          </span>
                        </div>
                        <div style={{ marginTop: 2 }}>{i.deskripsi}</div>
                        <span className="notif-meta">
                          <span>{i.lab?.kode} · {STATUS_LABEL[i.status] || i.status}</span>
                          <span style={{ color: overdue ? "var(--danger)" : undefined }}>{overdue ? "lewat tenggat" : "dalam tenggat"}</span>
                        </span>
                      </div>
                    );
                  })
              )}
              <div className="popover-foot">
                <span>{openIssues.length} tiket terbuka</span>
                <Link href="/issues">Buka daftar kendala</Link>
              </div>
            </div>
          </div>

          <div className="card reveal" style={{ marginTop: 16 }}>
            <div className="card-head">
              <div>
                <h2 className="card-title">Pemanfaatan lab</h2>
                <p className="card-note">
                  Kehadiran dan kendala per laboratorium · {today?.sessionsToday ?? 0} sesi hari ini ·{" "}
                  {dash?.avgIssueHandlingHours ?? 0} jam rata-rata penanganan tiket.
                </p>
              </div>
              <span className="badge badge-plain">{labs.length} lab</span>
            </div>
            <div className="table-wrap" style={{ border: "none" }}>
              <table className="table" style={{ minWidth: 520 }}>
                <thead>
                  <tr>
                    <th>Lab</th>
                    <th>Kehadiran</th>
                    <th>Kendala terbuka</th>
                    <th>Total tiket</th>
                  </tr>
                </thead>
                <tbody>
                  {labs.length === 0 ? (
                    <tr>
                      <td colSpan={4}>
                        <div className="empty" style={{ padding: 24 }}>
                          <Icon name="lab" size={24} />
                          <p className="empty-title">Belum ada lab</p>
                          <p className="empty-text">Data pemanfaatan lab akan muncul setelah lab ditambahkan.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    labs.map((lab: any) => {
                      const att = attByLab.get(lab.kode);
                      const iss = issueByLab[lab.kode] || { open: 0, total: 0 };
                      const rate = att && att.total ? Math.round((att.hadir / att.total) * 100) : null;
                      return (
                        <tr key={lab.id}>
                          <td>
                            <div className="num" style={{ fontWeight: 600 }}>
                              {lab.kode}
                            </div>
                            <div style={{ fontSize: 14, color: "var(--ink-soft)" }}>
                              {labDisplayName(lab.nama, lab.kode)}
                            </div>
                          </td>
                          <td>
                            {rate === null ? (
                              <span style={{ color: "var(--ink-soft)", fontSize: 14.5 }}>belum ada data</span>
                            ) : (
                              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                <div style={{ width: 70, height: 6, background: "var(--surface-2)", borderRadius: 999, overflow: "hidden" }}>
                                  <div style={{ width: `${rate}%`, height: "100%", background: rate >= 80 ? "var(--ok)" : "var(--signal)" }} />
                                </div>
                                <span className="num" style={{ fontSize: 14.5 }}>{rate}%</span>
                                <span style={{ fontSize: 13.5, color: "var(--ink-soft)" }}>({att!.hadir}/{att!.total})</span>
                              </div>
                            )}
                          </td>
                          <td>
                            <span className={`badge ${iss.open ? "badge-warning" : "badge-success"}`}>{iss.open}</span>
                          </td>
                          <td className="num">{iss.total}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card reveal" style={{ marginTop: 16 }}>
            <div className="card-head">
              <div>
                <h2 className="card-title">Ringkasan mingguan</h2>
                <p className="card-note">Aktivitas praktikum dan kendala pada pekan terpilih.</p>
              </div>
              <div className="field" style={{ minWidth: 170 }}>
                <label htmlFor="kaprodi-week">Awal minggu</label>
                <input
                  id="kaprodi-week"
                  className="input"
                  type="date"
                  value={weekStart}
                  onChange={(e) => {
                    const value = e.target.value;
                    setWeekStart(value);
                    const url = new URL(window.location.href);
                    url.searchParams.set("weekStart", value);
                    window.history.replaceState({}, "", url);
                  }}
                />
              </div>
            </div>
            <div className="stat-grid">
              <div className="stat-card">
                <div className="stat-label">Sesi terjadwal</div>
                <div className="stat-value">{weekly?.sessionsScheduled ?? 0}</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Sesi dengan absensi</div>
                <div className="stat-value">{weekly?.sessionsWithAttendance ?? 0}</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Peminjaman dibatalkan</div>
                <div className="stat-value">{weekly?.cancelledBookings ?? 0}</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Kendala baru</div>
                <div className="stat-value">{weekly?.issuesCreated ?? 0}</div>
              </div>
            </div>
            {weekly && (
              <p className="field-hint" style={{ marginTop: 10 }}>
                Periode {weekly.weekStart} sampai {weekly.weekEnd}. Data diambil langsung dari catatan absensi dan tiket kendala.
              </p>
            )}
          </div>
        </>
      ) : null}
    </>
  );
}
