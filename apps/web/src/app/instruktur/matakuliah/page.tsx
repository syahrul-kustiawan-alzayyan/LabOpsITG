"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { Icon } from "@/components/Icon";

type Course = {
  id: string;
  kode: string;
  nama: string;
  instrukturId: string | null;
  asistenIds: string[];
  kelas: string[];
  jadwalHariIni: Array<{
    kelas: string;
    jamMulai: string;
    jamSelesai: string;
    labKode: string | null;
  }>;
  asistenCount: number;
  team: Array<{
    id: string;
    nama: string;
    email: string;
    subRoles: string[];
    peran: string;
  }>;
};

type SessionGroup = {
  key: string;
  sesiId: string;
  mataKuliahId: string;
  mataKuliah: string;
  kelas: string;
  labKode: string | null;
  jamMulai: string;
  jamSelesai: string;
  tanggal: string | null;
  pertemuanKe: number;
  materi: string | null;
  total: number;
  hadir: number;
  validated: number;
  members: Array<{ id: string; nama: string; status: string; validated: boolean }>;
};

function fmtDateIndo(dateStr?: string | null) {
  if (!dateStr) return "-";
  return new Date(dateStr).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function attendanceBadge(total: number, pct: number) {
  if (!total) return "badge-muted";
  if (pct >= 80) return "badge-success";
  if (pct >= 50) return "badge-warning";
  return "badge-danger";
}

export default function MatakuliahSayaPage() {
  const [me, setMe] = useState<any>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [sessions, setSessions] = useState<SessionGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ type: string; text: string } | null>(null);
  const [search, setSearch] = useState("");
  const router = useRouter();

  const load = useCallback(async () => {
    setLoading(true);
    setMsg(null);
    try {
      const [meRes, courseRes, sessionRes] = await Promise.all([
        api<{ user: any }>("/auth/me"),
        api<Course[]>("/attendance/instruktur/courses"),
        api<SessionGroup[]>("/attendance/instruktur/sessions"),
      ]);
      setMe(meRes.user);
      setCourses(courseRes);
      setSessions(sessionRes);
    } catch (e: any) {
      setMsg({ type: "danger", text: e?.message || "Gagal memuat data mata kuliah." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const isInstruktur = me && ["INSTRUKTUR", "ASISTEN_DOSEN"].includes(me.role);
  const isAsdos = me && me.role === "ASISTEN_DOSEN";
  const myId = me?.id;

  // Mahasiswa (USER tanpa role INSTRUKTUR/ASISTEN_DOSEN) tidak boleh mengakses halaman ini
  useEffect(() => {
    if (me && me.role === "USER" && !isInstruktur) {
      router.replace("/dashboard?denied=1");
    }
  }, [me, isInstruktur, router]);

  const sessionStats = useMemo(() => {
    const map = new Map<string, { total: number; hadir: number; validated: number; lastTanggal: string | null }>();
    for (const s of sessions) {
      if (!map.has(s.mataKuliahId)) {
        map.set(s.mataKuliahId, { total: 0, hadir: 0, validated: 0, lastTanggal: null });
      }
      const st = map.get(s.mataKuliahId)!;
      st.total += s.total;
      st.hadir += s.hadir;
      st.validated += s.validated;
      if (s.tanggal && (!st.lastTanggal || s.tanggal > st.lastTanggal)) {
        st.lastTanggal = s.tanggal;
      }
    }
    return map;
  }, [sessions]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return courses;
    return courses.filter(
      (c) =>
        c.kode?.toLowerCase().includes(q) ||
        c.nama?.toLowerCase().includes(q) ||
        c.kelas.some((k) => k.toLowerCase().includes(q)),
    );
  }, [courses, search]);

  const asInstruktur = courses.filter((c) => c.instrukturId === myId).length;
  const asAsisten = Math.max(0, courses.length - asInstruktur);
  const totalSesi = sessions.length;
  const totalHadir = sessions.reduce((sum, s) => sum + s.hadir, 0);
  const totalCatatan = sessions.reduce((sum, s) => sum + s.total, 0);
  const rataHadir = totalCatatan ? Math.round((totalHadir / totalCatatan) * 100) : 0;

  return (
    <div className="instr-page">
      <div className="page-header instr-header">
        <div>
          <p className="hero-eyebrow" style={{ marginBottom: 6 }}>
            Panel {isAsdos ? "asisten dosen" : "instruktur"} · Data pengajaran
          </p>
          <h1 className="page-title">Mata kuliah saya</h1>
          <p className="page-subtitle">
            Daftar mata kuliah yang Anda ampu atau asisteni, lengkap dengan jadwal, tim pengajar,
            dan ringkasan absensi per mata kuliah.
          </p>
        </div>
        <div className="page-actions">
          {isInstruktur && (
            <Link href="/attendance" className="btn">
              <Icon name="qr" size={16} /> Buat sesi absensi
            </Link>
          )}
        </div>
      </div>

      {msg && (
        <div className={`alert alert-${msg.type}`} role="alert" style={{ marginBottom: 16 }}>
          {msg.text}
        </div>
      )}

      {loading ? (
        <div className="ops-strip instr-strip">
          {[0, 1, 2, 3].map((i) => (
            <div className="ops-stat" key={i}>
              <div className="skeleton" style={{ width: "55%" }} />
              <div className="skeleton" style={{ width: "35%", height: 26, marginTop: 10 }} />
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="ops-strip instr-strip">
            <div className="ops-stat">
              <span className="ops-stat-label">
                <Icon name="book" size={14} /> Total mata kuliah
              </span>
              <span className="ops-stat-value">{courses.length}</span>
              <span className="ops-stat-note">mata kuliah aktif</span>
            </div>
            <div className="ops-stat">
              <span className="ops-stat-label">
                <Icon name="staff" size={14} /> Sebagai instruktur
              </span>
              <span className="ops-stat-value">{asInstruktur}</span>
              <span className="ops-stat-note">pengampu langsung</span>
            </div>
            <div className="ops-stat">
              <span className="ops-stat-label">
                <Icon name="users" size={14} /> Sebagai asisten
              </span>
              <span className="ops-stat-value">{asAsisten}</span>
              <span className="ops-stat-note">mendampingi pengampu</span>
            </div>
            <div className="ops-stat">
              <span className="ops-stat-label">
                <Icon name="attendance" size={14} /> Kehadiran
              </span>
              <span className="ops-stat-value">{rataHadir}%</span>
              <span className="ops-stat-note">
                {totalHadir}/{totalCatatan} dari {totalSesi} sesi
              </span>
            </div>
          </div>

          <div className="instr-toolbar">
            <div className="rec-search">
              <Icon name="search" size={15} />
              <input
                id="mk-search"
                placeholder="Cari kode, nama mata kuliah, atau kelas…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Cari mata kuliah"
              />
            </div>
            <div className="instr-toolbar-meta">
              <span className="rec-toolbar-count instr-toolbar-count">
                Menampilkan {visible.length} dari {courses.length} mata kuliah
              </span>
              {search && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSearch("")}>
                  Reset
                </button>
              )}
            </div>
          </div>
        </>
      )}

      <section className="card card-flush instr-card">
        <div className="card-head">
          <div>
            <h2 className="card-title">Daftar mata kuliah</h2>
            <p className="card-note">Baris dapat diperiksa untuk persiapan kelas dan absensi.</p>
          </div>
        </div>
        <div className="instr-card-body">
          {loading ? (
            <div className="instr-empty">
              <div className="skeleton" style={{ width: "100%", height: 42 }} />
              <div className="skeleton" style={{ width: "80%", height: 42, marginTop: 8 }} />
            </div>
          ) : courses.length === 0 ? (
            <div className="empty instr-empty">
              <Icon name="book" size={28} />
              <p className="empty-title">Belum ada mata kuliah</p>
              <p className="empty-text">
                Anda belum tercatat sebagai instruktur atau asisten dosen pada mata kuliah aktif.
              </p>
            </div>
          ) : visible.length === 0 ? (
            <div className="empty instr-empty">
              <Icon name="search" size={26} />
              <p className="empty-title">Tidak ada hasil</p>
              <p className="empty-text">Tidak ada mata kuliah yang cocok dengan pencarian Anda.</p>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSearch("")}>
                Hapus pencarian
              </button>
            </div>
          ) : (
            <div className="instr-table-wrap">
              <table className="instr-table instr-table-teach">
                <thead>
                  <tr>
                    <th>Mata kuliah</th>
                    <th>Peran</th>
                    <th>Jadwal hari ini</th>
                    <th>Kelas</th>
                    <th>Kehadiran</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((course) => {
                    const stats = sessionStats.get(course.id);
                    const hadirPct = stats?.total ? Math.round((stats.hadir / stats.total) * 100) : 0;
                    const myTeam = course.team.find((t) => t.id === myId);
                    const myRole = myTeam?.peran ?? (isInstruktur ? "INSTRUKTUR" : "ASISTEN_DOSEN");
                    const peranLabel = myRole === "INSTRUKTUR" ? "Instruktur" : "Asisten dosen";
                    return (
                      <tr key={course.id}>
                        <td>
                          <div className="instr-row-title">
                            {course.kode} · {course.nama}
                          </div>
                          <div className="instr-sub">
                            Tim: {course.team.map((t) => `${t.nama} (${t.peran})${t.id === myId ? " · Anda" : ""}`).join(" · ") || "-"}
                          </div>
                        </td>
                        <td>
                          <span className={`badge ${myRole === "INSTRUKTUR" ? "badge-info" : "badge-muted"}`}>
                            {peranLabel}
                          </span>
                        </td>
                        <td>
                          {course.jadwalHariIni.length === 0 ? (
                            <span className="instr-sub">Tidak ada jadwal hari ini</span>
                          ) : (
                            <div className="instr-slot-list">
                              {course.jadwalHariIni.map((j, idx) => (
                                <span key={idx} className="instr-slot">
                                  {j.kelas} · {j.jamMulai}–{j.jamSelesai}
                                  {j.labKode ? ` · ${j.labKode}` : ""}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td>
                          <div className="instr-chip-list">
                            {course.kelas.map((k) => (
                              <span key={k} className="badge badge-plain">
                                {k}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td>
                          <span className={`badge ${attendanceBadge(stats?.total || 0, hadirPct)}`}>
                            {stats?.total ? `${hadirPct}%` : "Belum ada sesi"}
                          </span>
                          <div className="instr-sub">
                            {stats?.total
                              ? `${stats.hadir}/${stats.total} · ${fmtDateIndo(stats.lastTanggal)}`
                              : "—"}
                          </div>
                        </td>
                        <td>
                          <div className="instr-row-actions">
                            {isInstruktur && (
                              <Link href="/attendance" className="btn btn-secondary btn-sm">
                                <Icon name="qr" size={13} /> Sesi
                              </Link>
                            )}
                            <Link href="/schedules" className="btn btn-ghost btn-sm">
                              <Icon name="calendar" size={13} /> Jadwal
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
