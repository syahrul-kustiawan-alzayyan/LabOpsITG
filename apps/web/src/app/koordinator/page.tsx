"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api, withPeriode, getSelectedPeriodeId } from "@/lib/api";
import { Icon, IconName } from "@/components/Icon";
import { labDisplayName, labRoom } from "@/lib/lab-label";
import { BarChart } from "@/components/charts/BarChart";
import { ChartCard } from "@/components/charts/ChartCard";
import { DonutGauge } from "@/components/charts/DonutGauge";
import { StackedBar } from "@/components/charts/StackedBar";
import {
  applicationStatusSegments,
  assetConditionSegments,
  bookingStatusSegments,
} from "@/lib/dashboard-charts";

const STATUS_ISSUE: Record<string, string> = {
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

function fmtShort(value?: string | null) {
  if (!value) return "-";
  return new Date(value).toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
}

const HARI_NAMA = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

export default function KoordinatorPage() {
  const [me, setMe] = useState<any>(null);
  const [today, setToday] = useState<any>(null);
  const [dashboard, setDashboard] = useState<any>(null);
  const [labs, setLabs] = useState<any[]>([]);
  const [courses, setCourses] = useState<any[]>([]);
  const [assetSummary, setAssetSummary] = useState<any[]>([]);
  const [periods, setPeriods] = useState<any[]>([]);
  const [applications, setApplications] = useState<any[]>([]);
  const [pending, setPending] = useState<any[]>([]);
  const [issues, setIssues] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [schedules, setSchedules] = useState<any[]>([]);

  const load = useCallback(async () => {
    let alive = true;
    try {
      const meRes = await api<{ user: any }>("/auth/me");
      if (!alive) return;
      setMe(meRes.user);

      const per = withPeriode({});
      const params = new URLSearchParams(per as Record<string, string>);
      const todayUrl = "/reports/today?" + params.toString();
      const dashUrl = "/reports/dashboard?" + params.toString();
      const coursesUrl = "/courses?" + params.toString();
      const schedulesUrl = "/schedules?" + params.toString();
      const [t, d, l, c, inv, p, apps, pendingBookings, issueList, schedList] = await Promise.all([
        api<any>(todayUrl),
        api<any>(dashUrl),
        api<any[]>("/labs?" + params.toString()),
        api<any[]>(coursesUrl),
        api<any[]>("/inventory/summary?" + params.toString()).catch(() => []),
        api<any[]>("/recruitment/periods?" + params.toString()).catch(() => []),
        api<any[]>("/recruitment/applications?" + params.toString()).catch(() => []),
        api<any[]>("/bookings?" + params.toString() + "&status=DIAJUKAN&limit=5").catch(() => []),
        api<any[]>("/issues?limit=8&" + params.toString()).catch(() => []),
        api<any[]>(schedulesUrl).catch(() => []),
      ]);
      if (!alive) return;

      setToday(t);
      setDashboard(d);
      setLabs(l);
      setCourses(c);
      setAssetSummary(inv);
      setPeriods(p);
      setApplications(apps);
      setPending(pendingBookings);
      setIssues(issueList.filter((i) => !["SELESAI", "DITOLAK"].includes(i.status)));
      setSchedules(schedList);
    } catch (e: any) {
      if (alive) setError(e?.message || "Tidak dapat memuat dasbor koordinator.");
    } finally {
      if (alive) setLoading(false);
    }
  }, [getSelectedPeriodeId()]);

  useEffect(() => {
    load();
  }, [load]);

  // Muat ulang data saat periode diganti dari sidebar
  useEffect(() => {
    const handler = () => load();
    window.addEventListener("labops:periode-changed", handler);
    return () => window.removeEventListener("labops:periode-changed", handler);
  }, [load]);

  const activeCourses = useMemo(
    () => courses.filter((c) => c.status === "AKTIF"),
    [courses],
  );

  const openPeriods = useMemo(() => {
    const now = new Date(new Date().toDateString());
    return periods
      .filter((p) => p.status === "DIBUKA" && new Date(p.tenggat) >= now)
      .sort((a, b) => new Date(a.tenggat).getTime() - new Date(b.tenggat).getTime());
  }, [periods]);

  const pendingApplications = useMemo(
    () => applications.filter((a) => a.status === "PROSES"),
    [applications],
  );

  const rooms = useMemo(() => {
    const map = new Map<string, any>();
    for (const lab of labs) {
      map.set(lab.id, { total: 0, BAIK: 0, PERLU_PERAWATAN: 0, RUSAK: 0, DIHAPUSKAN: 0 });
    }
    for (const row of assetSummary) {
      const entry = map.get(row.labId);
      if (!entry) continue;
      const count = row._count?._all || 0;
      entry.total += count;
      if (row.kondisi in entry) (entry as any)[row.kondisi] += count;
    }
    return labs
      .map((lab) => ({ lab, ...(map.get(lab.id) || { total: 0, BAIK: 0, PERLU_PERAWATAN: 0, RUSAK: 0, DIHAPUSKAN: 0 }) }))
      .sort((a, b) => (a.lab.kode || "").localeCompare(b.lab.kode || ""));
  }, [labs, assetSummary]);

  const totalAssets = useMemo(() => rooms.reduce((sum, r) => sum + r.total, 0), [rooms]);
  const needAttention = useMemo(
    () => rooms.reduce((sum, r) => sum + r.PERLU_PERAWATAN + r.RUSAK, 0),
    [rooms],
  );

  const bookingSegments = useMemo(() => bookingStatusSegments(dashboard?.bookings || {}), [dashboard]);
  const applicationSegments = useMemo(() => applicationStatusSegments(applications), [applications]);
  const assetRows = useMemo(
    () =>
      rooms.slice(0, 8).map((room) => ({
        key: room.lab.id,
        label: room.lab.kode || "Lab",
        segments: assetConditionSegments(room),
      })),
    [rooms],
  );

  /** Gabungkan instruktur/asisten dengan mata kuliah yang diampu dan sesi jadwal mereka. */
  const staffWithSchedule = useMemo(() => {
    const map = new Map<string, any>();

    const addPerson = (id: string, nama: string, role: string, email?: string) => {
      if (!id || !nama) return;
      if (!map.has(id)) map.set(id, { id, nama, role, email, courses: new Set<string>(), sessions: [] as any[] });
    };

    // Dari schedules: pengampu + asisten
    for (const s of schedules) {
      if (s.pengampu?.id) {
        addPerson(s.pengampu.id, s.pengampu.nama, "Instruktur", s.pengampu.email);
        const p = map.get(s.pengampu.id);
        if (s.course?.nama) p.courses.add(s.course.nama);
        p.sessions.push(s);
      }
      for (const a of (s.asisten || [])) {
        addPerson(a.id, a.nama, "Asisten Dosen", a.email);
        const p = map.get(a.id);
        if (s.course?.nama) p.courses.add(s.course.nama);
        p.sessions.push(s);
      }
    }

    // Dari courses: instruktur mata kuliah
    for (const c of courses) {
      if (c.instruktur?.id) {
        addPerson(c.instruktur.id, c.instruktur.nama, "Instruktur", c.instruktur.email);
        const p = map.get(c.instruktur.id);
        if (c.nama) p.courses.add(c.nama);
      }
    }

    return Array.from(map.values()).map((p) => ({
      ...p,
      courses: Array.from(p.courses),
      sessionCount: p.sessions.length,
    })).sort((a, b) => a.nama.localeCompare(b.nama));
  }, [schedules, courses]);

  const greeting = me?.nama ? me.nama.split(" ")[0] : "Rekan";
  const sessionsToday = today?.sessions || [];

  const MENU: {
    href: string;
    label: string;
    desc: string;
    icon: IconName;
    meta: string;
    accent?: boolean;
  }[] = [
    {
      href: "/courses",
      label: "Mata kuliah",
      desc: "Kelola mata kuliah praktikum, tim pengajar, dan kelas yang terdaftar.",
      icon: "book",
      meta: `${activeCourses.length} aktif · ${courses.length} terdaftar`,
    },
    {
      href: "/schedules",
      label: "Jadwal",
      desc: "Atur jadwal praktikum, ruangan, dan bentrok antar sesi.",
      icon: "calendar",
      meta: `${dashboard?.schedules ?? 0} jadwal aktif · ${sessionsToday.length} sesi hari ini`,
    },
    {
      href: "/bookings",
      label: "Peminjaman lab",
      desc: "Tinjau pengajuan pemakaian lab di luar jadwal praktikum.",
      icon: "booking",
      meta: `${today?.pendingBookings ?? 0} menunggu · ${today?.approvedToday ?? 0} disetujui hari ini`,
      accent: (today?.pendingBookings ?? 0) > 0,
    },
    {
      href: "/issues",
      label: "Kendala",
      desc: "Verifikasi laporan kerusakan dan tetapkan penanggung jawab.",
      icon: "issue",
      meta: `${today?.openIssues ?? 0} terbuka · ${today?.overdueIssues ?? 0} lewat tenggat`,
      accent: (today?.overdueIssues ?? 0) > 0,
    },
    {
      href: "/inventory",
      label: "Inventaris aset per ruangan",
      desc: "Pantau kondisi aset tiap laboratorium dan mutasi antar-ruang.",
      icon: "inventory",
      meta: `${totalAssets} aset · ${needAttention} perlu perhatian`,
      accent: needAttention > 0,
    },
    {
      href: "/recruitment?tab=kelola",
      label: "Buat lowongan instruktur/asdos",
      desc: "Buka periode rekrutmen dan kelola lamaran instruktur maupun asisten dosen.",
      icon: "recruitment",
      meta: `${openPeriods.length} lowongan dibuka · ${pendingApplications.length} lamaran diproses`,
    },
    {
      href: "/labs",
      label: "Lab",
      desc: "Kelola data laboratorium, kapasitas, lokasi, status, dan fasilitas di dalamnya.",
      icon: "lab",
      meta: `${labs.length} ruangan · ${totalAssets} aset tercatat`,
    },
  ];

  return (
    <>
      <div className="page-header">
        <div>
          <p className="hero-eyebrow" style={{ marginBottom: 6 }}>
            Dasbor koordinator laboratorium
          </p>
          <h1 className="page-title">Selamat datang, {greeting}</h1>
          <p className="page-subtitle">
            Kendali operasional laboratorium: mata kuliah, jadwal, peminjaman, kendala, aset ruangan,
            dan rekrutmen instruktur/asisten dosen.
          </p>
        </div>
        <div className="page-actions">
          <Link href="/recruitment?tab=kelola" className="btn btn-secondary">
            <Icon name="plus" size={16} /> Buat lowongan
          </Link>
          <Link href="/schedules" className="btn">
            <Icon name="calendar" size={16} /> Kelola jadwal
          </Link>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger alert-retry" role="alert" style={{ marginBottom: 16 }}>
          <span>{error}</span>
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => load()}>
            <Icon name="refresh" size={14} /> Coba lagi
          </button>
        </div>
      )}

      {loading ? (
        <div className="ops-strip">
          {[0, 1, 2, 3].map((i) => (
            <div className="ops-stat" key={i}>
              <div className="skeleton" style={{ width: "55%" }} />
              <div className="skeleton" style={{ width: "35%", height: 26, marginTop: 10 }} />
            </div>
          ))}
        </div>
      ) : (
        <div className="ops-strip reveal">
          <Link href="/bookings?status=DIAJUKAN" className={`ops-stat ${today?.pendingBookings ? "is-alert" : ""}`}>
            <span className="ops-stat-label">
              <Icon name="clock" size={14} /> Menunggu persetujuan
            </span>
            <span className="ops-stat-value">{today?.pendingBookings ?? 0}</span>
            <span className="ops-stat-note">pengajuan peminjaman lab</span>
          </Link>
          <Link href="/issues" className={`ops-stat ${today?.overdueIssues ? "is-danger" : ""}`}>
            <span className="ops-stat-label">
              <Icon name="issue" size={14} /> Kendala terbuka
            </span>
            <span className="ops-stat-value">{today?.openIssues ?? 0}</span>
            <span className="ops-stat-note">
              {today?.overdueIssues ? `${today.overdueIssues} melewati tenggat` : "semua dalam tenggat"}
            </span>
          </Link>
          <Link href="/inventory" className={`ops-stat ${needAttention ? "is-alert" : ""}`}>
            <span className="ops-stat-label">
              <Icon name="inventory" size={14} /> Aset perlu perhatian
            </span>
            <span className="ops-stat-value">{needAttention}</span>
            <span className="ops-stat-note">dari {totalAssets} aset di {rooms.length} ruangan</span>
          </Link>
          <Link href="/recruitment?tab=kelola" className="ops-stat">
            <span className="ops-stat-label">
              <Icon name="recruitment" size={14} /> Lowongan dibuka
            </span>
            <span className="ops-stat-value">{openPeriods.length}</span>
            <span className="ops-stat-note">{pendingApplications.length} lamaran belum final</span>
          </Link>
        </div>
      )}

      <div className="chart-grid" aria-label="Ringkasan visual koordinator">
        {loading ? (
          [0, 1, 2].map((i) => (
            <section className="chart-card" key={i}>
              <div className="skeleton" style={{ width: "45%", height: 18 }} />
              <div className="skeleton" style={{ width: "75%", height: 130, margin: "18px 0" }} />
              <div className="skeleton" style={{ width: "60%", height: 12 }} />
            </section>
          ))
        ) : (
          <>
            <ChartCard
              title="Kondisi aset per lab"
              note="Komposisi aset inventaris pada tiap ruangan."
              legend={[
                { label: "Baik", color: "var(--ok)" },
                { label: "Perlu perawatan", color: "var(--signal)" },
                { label: "Rusak", color: "var(--danger)" },
                { label: "Dihapuskan", color: "var(--chart-muted)" },
              ]}
            >
              <StackedBar rows={assetRows} label="Kondisi aset per lab" />
            </ChartCard>
            <ChartCard
              title="Status peminjaman"
              note="Seluruh peminjaman pada periode aktif."
              legend={bookingSegments.map((s) => ({ label: s.label, value: s.value, color: s.color }))}
            >
              <DonutGauge
                segments={bookingSegments}
                label="Status peminjaman"
                centerValue={String(bookingSegments.reduce((sum, s) => sum + s.value, 0))}
                centerLabel="total"
              />
            </ChartCard>
            <ChartCard
              title="Status lamaran rekrutmen"
              note="Lamaran pada periode rekrutmen yang dimuat."
              legend={applicationSegments.map((s) => ({ label: s.label, value: s.value, color: s.color }))}
            >
              <BarChart
                items={applicationSegments.map((s) => ({
                  key: s.key,
                  label: s.label,
                  value: s.value,
                  color: s.color,
                }))}
                label="Status lamaran rekrutmen"
              />
            </ChartCard>
          </>
        )}
      </div>

      <div className="card-head" style={{ marginBottom: 10 }}>
        <div>
          <h2 className="card-title">Menu utama koordinator</h2>
          <p className="card-note">Enam area kerja yang paling sering Anda tangani.</p>
        </div>
      </div>

      <div className="coord-grid" style={{ marginBottom: 22 }}>
        {MENU.map((item) => (
          <Link key={item.href} href={item.href} className="coord-menu-card">
            <div className="coord-menu-top">
              <span className="coord-menu-icon">
                <Icon name={item.icon} size={19} />
              </span>
              <span className={`coord-menu-count ${item.accent ? "is-alert" : ""}`}>{item.meta}</span>
            </div>
            <h3>{item.label}</h3>
            <p>{item.desc}</p>
            <span className="coord-menu-foot">
              Buka menu <Icon name="chevron" size={13} />
            </span>
          </Link>
        ))}
      </div>

      <div className="coord-split">
        <div className="card card-flush">
          <div className="card-head">
            <div>
              <h2 className="card-title">Antrean persetujuan peminjaman</h2>
              <p className="card-note">Pengajuan terbaru yang menunggu keputusan.</p>
            </div>
            <Link href="/bookings?status=DIAJUKAN" className="btn btn-secondary btn-sm">
              Kelola <Icon name="chevron" size={13} />
            </Link>
          </div>
          <div className="popover-list" style={{ maxHeight: 320 }}>
            {pending.length === 0 ? (
              <div className="empty">
                <Icon name="check" size={22} />
                <p className="empty-title">Antrean bersih</p>
                <p className="empty-text">Tidak ada pengajuan peminjaman yang menunggu.</p>
              </div>
            ) : (
              pending.slice(0, 5).map((b) => (
                <Link key={b.id} href="/bookings?status=DIAJUKAN" className="notif is-unread">
                  <strong>{b.keperluan}</strong>
                  <span className="notif-meta">
                    <span>
                      {b.lab?.kode} · {fmtShort(b.tanggal)} · {b.jamMulai}–{b.jamSelesai}
                    </span>
                    <span>{b.peminjam?.nama || b.namaPeminjam || "Publik"}</span>
                  </span>
                </Link>
              ))
            )}
          </div>
        </div>

        <div className="card card-flush">
          <div className="card-head">
            <div>
              <h2 className="card-title">Kendala perlu ditangani</h2>
              <p className="card-note">Laporan aktif beserta tenggat penanganannya.</p>
            </div>
            <Link href="/issues" className="btn btn-secondary btn-sm">
              Kelola <Icon name="chevron" size={13} />
            </Link>
          </div>
          <div className="popover-list" style={{ maxHeight: 320 }}>
            {issues.length === 0 ? (
              <div className="empty">
                <Icon name="check" size={22} />
                <p className="empty-title">Tidak ada kendala terbuka</p>
                <p className="empty-text">Semua laporan sudah selesai atau ditolak.</p>
              </div>
            ) : (
              issues.slice(0, 5).map((i) => (
                <Link key={i.id} href="/issues" className="notif">
                  <strong>{i.nomorTiket} · {i.deskripsi}</strong>
                  <span className="notif-meta">
                    <span>
                      {i.lab?.kode} · {i.kategori} · tenggat {fmtDate(i.dueAt)}
                    </span>
                    <span className={`badge ${BADGE_ISSUE[i.status] || "badge-muted"}`}>
                      {STATUS_ISSUE[i.status] || i.status}
                    </span>
                  </span>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="coord-split" style={{ marginTop: 16 }}>
        <div className="card">
          <div className="card-head">
            <div>
              <h2 className="card-title">Aset per ruangan</h2>
              <p className="card-note">Ringkasan kondisi inventaris tiap laboratorium.</p>
            </div>
            <Link href="/inventory" className="btn btn-secondary btn-sm">
              Inventaris <Icon name="chevron" size={13} />
            </Link>
          </div>
          {rooms.length === 0 ? (
            <div className="empty" style={{ padding: "24px 0" }}>
              <Icon name="lab" size={20} />
              <p className="empty-title">Belum ada ruangan</p>
              <p className="empty-text">Tambahkan lab untuk mulai mencatat aset.</p>
            </div>
          ) : (
            <div className="room-list">
              {rooms.slice(0, 5).map((r) => (
                <div className="room-row" key={r.lab.id}>
                  <div>
                    <Link href={`/inventory?labId=${r.lab.id}`} className="room-name room-link">
                      {labDisplayName(r.lab.nama, r.lab.kode)}
                    </Link>
                    <div className="room-sub">
                      {r.lab.kode} · {labRoom(r.lab.nama, r.lab.lokasi)} · {r.total} aset
                    </div>
                  </div>
                  <div className="room-cond">
                    <span className="badge badge-success">{r.BAIK} baik</span>
                    <span className={`badge ${r.PERLU_PERAWATAN ? "badge-warning" : "badge-muted"}`}>
                      {r.PERLU_PERAWATAN} perawatan
                    </span>
                    <span className={`badge ${r.RUSAK ? "badge-danger" : "badge-muted"}`}>
                      {r.RUSAK} rusak
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card" style={{ marginTop: 16 }}>
          <div className="card-head">
            <div>
              <h2 className="card-title">Tenaga Pengajar &amp; Jadwal</h2>
              <p className="card-note">
                Instruktur & asisten dosen, mata kuliah yang diampu, dan sesi jadwal praktikum.
              </p>
            </div>
            <Link href="/schedules" className="btn btn-secondary btn-sm">
              Kelola Jadwal <Icon name="chevron" size={13} />
            </Link>
          </div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 110 }}>
              <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--ink-soft)" }}>Instruktur</span>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 20, fontWeight: 700, color: "var(--ink)" }}>
                {staffWithSchedule.filter((s) => s.role === "Instruktur").length}
              </span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 110 }}>
              <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--ink-soft)" }}>Asisten Dosen</span>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 20, fontWeight: 700, color: "var(--ink)" }}>
                {staffWithSchedule.filter((s) => s.role === "Asisten Dosen").length}
              </span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 110 }}>
              <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--ink-soft)" }}>Total Sesi</span>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 20, fontWeight: 700, color: "var(--ink)" }}>
                {staffWithSchedule.reduce((sum, s) => sum + s.sessionCount, 0)}
              </span>
            </div>
          </div>
          {staffWithSchedule.length === 0 ? (
            <div className="empty" style={{ padding: "24px 0" }}>
              <Icon name="users" size={20} />
              <p className="empty-title">Belum ada tenaga pengajar</p>
              <p className="empty-text">Tambahkan jadwal atau buka rekrutmen instruktur/asisten dosen.</p>
              <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                <Link href="/recruitment?tab=kelola" className="btn btn-sm">
                  <Icon name="plus" size={14} /> Buat Lowongan
                </Link>
                <Link href="/schedules" className="btn btn-secondary btn-sm">
                  <Icon name="calendar" size={14} /> Buat Jadwal
                </Link>
              </div>
            </div>
          ) : (
            <div className="room-list">
              {staffWithSchedule.slice(0, 5).map((p) => {
                const roleBadge = p.role === "Instruktur" ? "badge-info" : "badge-muted";
                const upcoming = p.sessions.slice(0, 3);
                return (
                  <div className="room-row" key={p.id}>
                    <div>
                      <div className="room-name">
                        <span style={{ fontWeight: 600, color: "var(--ink)" }}>{p.nama}</span>
                        <span className={`badge ${roleBadge} ${p.role === "Instruktur" ? "badge-info" : "badge-muted"}`} style={{ marginLeft: 8, fontSize: 10.5 }}>
                          {p.role}
                        </span>
                      </div>
                      <div className="room-sub">
                        {p.courses.length > 0
                          ? `Mengampu: ${p.courses.slice(0, 2).join(p.courses.length > 2 ? ", …" : "")}`
                          : "Belum ada mata kuliah"}
                        {p.sessionCount > 0 ? ` · ${p.sessionCount} sesi jadwal` : ""}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {upcoming.map((s) => (
                        <span
                          key={s.id}
                          className="badge badge-muted"
                          style={{ fontSize: 10.5, whiteSpace: "nowrap" }}
                        >
                          {HARI_NAMA[s.hari ?? 0]} {s.jamMulai}–{s.jamSelesai}
                        </span>
                      ))}
                      {p.sessionCount > 3 && (
                        <span className="badge badge-muted" style={{ fontSize: 10.5 }}>
                          +{p.sessionCount - 3} lainnya
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
