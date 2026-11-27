"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { Modal } from "@/components/Modal";
import { api } from "@/lib/api";
import {
  STATUS_BADGE,
  STATUS_LABEL,
  fmtTanggal,
  initials,
  lastPertemuan,
  loadKaprodiRecap,
  prodiLabel,
  validasiBadge,
  type RecapClass,
} from "@/lib/kaprodi-recap";

export default function KaprodiCourseRecapDetail() {
  const params = useParams<{ courseId: string }>();
  const courseId = String(params.courseId || "");
  const pathname = usePathname();
  const router = useRouter();

  const [me, setMe] = useState<any>(null);
  const [checked, setChecked] = useState(false);
  const [data, setData] = useState<Awaited<ReturnType<typeof loadKaprodiRecap>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [activeKelas, setActiveKelas] = useState<RecapClass | null>(null);
  /** Dekan membuka detail dari dasbor lintas prodi dan mengirim prodiId di URL. */
  const [prodiId, setProdiId] = useState("");

  const reload = useCallback(() => setReloadKey((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    api<{ user: any }>("/auth/me")
      .then((d) => {
        if (!cancelled) {
          setMe(d.user);
          setProdiId(new URLSearchParams(window.location.search).get("prodiId") || "");
        }
      })
      .catch(() => {
        if (!cancelled) router.replace(`/login?next=${encodeURIComponent(pathname || "")}`);
      })
      .finally(() => {
        if (!cancelled) setChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [pathname, router]);

  useEffect(() => {
    if (checked && me && !["KAPRODI", "DEKAN"].includes(me.role)) {
      router.replace("/dashboard?denied=1");
    }
  }, [checked, me, router]);

  useEffect(() => {
    if (!checked || !me || !["KAPRODI", "DEKAN"].includes(me.role)) return;
    let cancelled = false;
    setLoading(true);
    setMsg(null);
    loadKaprodiRecap(me.role === "DEKAN" ? prodiId || undefined : undefined)
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((e: any) => {
        if (!cancelled) setMsg(e?.message || "Tidak dapat memuat rekap absensi.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [checked, me?.role, prodiId, reloadKey]);

  useEffect(() => {
    const handler = () => reload();
    window.addEventListener("labops:periode-changed", handler);
    return () => window.removeEventListener("labops:periode-changed", handler);
  }, [reload]);

  const course = useMemo(
    () => (data?.courses || []).find((c) => c.id === courseId) || null,
    [data, courseId],
  );
  const isDekan = me?.role === "DEKAN";
  const backHref = isDekan
    ? `/dekan${prodiId ? `?prodiId=${encodeURIComponent(prodiId)}` : ""}`
    : "/attendance";

  if (!checked || (loading && !data)) {
    return (
      <>
        <div className="page-header">
          <div>
            <div className="krec-crumb">Rekap Absensi</div>
            <h1 className="page-title">Memuat rekap mata kuliah…</h1>
          </div>
        </div>
        <div className="ops-strip reveal">
          {[0, 1, 2, 3].map((i) => (
            <div className="ops-stat" key={i}>
              <div className="skeleton" style={{ width: "55%" }} />
              <div className="skeleton" style={{ width: "35%", height: 26, marginTop: 10 }} />
            </div>
          ))}
        </div>
        <div className="krec-class-grid">
          {[0, 1, 2].map((i) => (
            <div className="skeleton" key={i} style={{ height: 150 }} />
          ))}
        </div>
      </>
    );
  }

  if (!course) {
    return (
      <>
        <div className="page-header">
          <div>
            <div className="krec-crumb">
              <Link href={backHref}>Rekap Absensi</Link> / Mata kuliah
            </div>
            <h1 className="page-title">Mata kuliah tidak ditemukan</h1>
            <p className="page-subtitle">
              Rekap hanya menampilkan mata kuliah yang dapat Anda lihat.
            </p>
          </div>
          <div className="page-actions">
            <Link href={backHref} className="btn btn-secondary">
              {isDekan ? "Kembali ke dasbor dekan" : "Kembali ke rekap"}
            </Link>
          </div>
        </div>
        {msg && <div className="alert alert-danger">{msg}</div>}
        <div className="card">
          <div className="empty" style={{ padding: 28 }}>
            <Icon name="book" size={24} />
            <p className="empty-title">Tidak ada data untuk mata kuliah ini</p>
            <p className="empty-text">Kembali ke daftar rekap untuk memilih mata kuliah prodi Anda.</p>
          </div>
        </div>
      </>
    );
  }

  const validasi = validasiBadge(course.total, course.validated);

  return (
    <>
      <div className="page-header">
        <div>
          <div className="krec-crumb">
            <Link href={backHref}>Rekap Absensi</Link> / {course.kode}
          </div>
          <h1 className="page-title">
            {course.kode} — {course.nama}
          </h1>
          <p className="page-subtitle">
            Detail kehadiran tim pengajar per kelas{prodiLabel(data?.prodi?.nama)}. Buka kelas untuk melihat rekap
            pertemuan dan anggota yang hadir.
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={reload} disabled={loading}>
            <Icon name="refresh" size={14} /> Muat ulang
          </button>
          <Link href={backHref} className="btn btn-secondary">
            {isDekan ? "Kembali ke dasbor dekan" : "Kembali ke rekap"}
          </Link>
        </div>
      </div>

      {msg && <div className="alert alert-danger">{msg}</div>}

      <div className="ops-strip reveal">
        <div className="ops-stat">
          <span className="ops-stat-label">
            <Icon name="staff" size={14} /> Kelas Tercatat
          </span>
          <span className="ops-stat-value">
            {course.kelasTercatat}
            <span className="krec-stat-den">/{course.kelasCount}</span>
          </span>
          <span className="ops-stat-note">dari total kelas mata kuliah</span>
        </div>
        <div className="ops-stat">
          <span className="ops-stat-label">
            <Icon name="calendar" size={14} /> Pertemuan
          </span>
          <span className="ops-stat-value">{course.pertemuanCount}</span>
          <span className="ops-stat-note">
            {course.lastTanggal ? `terakhir ${fmtTanggal(course.lastTanggal)}` : "belum ada catatan"}
          </span>
        </div>
        <div className="ops-stat">
          <span className="ops-stat-label">
            <Icon name="check" size={14} /> Tingkat Kehadiran
          </span>
          <span className="ops-stat-value">{course.hadirRate}%</span>
          <span className="ops-stat-note">
            {course.hadir} hadir · {course.tidakHadir} tidak hadir
          </span>
        </div>
        <div className="ops-stat">
          <span className="ops-stat-label">
            <Icon name="shield" size={14} /> Validasi KM
          </span>
          <span className="ops-stat-value">
            {course.validated}
            <span className="krec-stat-den">/{course.total}</span>
          </span>
          <span className="ops-stat-note">{validasi.label}</span>
        </div>
      </div>

      <div className="card reveal reveal-2">
        <div className="card-head">
          <div>
            <h2 className="card-title">Rekap per Kelas</h2>
            <p className="card-note">
              Pilih kelas untuk melihat setiap pertemuan, siapa yang hadir, dan status validasinya.
            </p>
          </div>
          <span className={`badge ${validasi.className}`}>{validasi.label}</span>
        </div>

        <div className="krec-detail-person">
          <div className="krec-person">
            <span className="krec-avatar" aria-hidden="true">
              {initials(course.instruktur?.nama || "—")}
            </span>
            <span>
              <strong>{course.instruktur?.nama || "Belum ada instruktur"}</strong>
              <span className="krec-sub">Instruktur pengampu</span>
            </span>
          </div>
          <div className="krec-person">
            <span className="krec-avatar" aria-hidden="true">
              {initials(course.asisten[0]?.nama || "—")}
            </span>
            <span>
              <strong>
                {course.asisten.length ? course.asisten.map((a) => a.nama).join(", ") : "Tanpa asisten dosen"}
              </strong>
              <span className="krec-sub">Asisten dosen</span>
            </span>
          </div>
        </div>

        <div className="krec-class-grid">
          {course.classes.map((kelas) => (
            <ClassCard key={kelas.key} kelas={kelas} onOpen={() => setActiveKelas(kelas)} />
          ))}
        </div>
      </div>

      <Modal
        open={!!activeKelas}
        onClose={() => setActiveKelas(null)}
        title={`${course.kode} — ${course.nama}`}
        subtitle={
          activeKelas
            ? `Kelas ${activeKelas.kelas} · ${activeKelas.pertemuanCount} pertemuan tercatat`
            : undefined
        }
        eyebrow="Rekap kelas"
        size="xl"
        footer={
          <button type="button" className="btn btn-secondary" onClick={() => setActiveKelas(null)}>
            Tutup
          </button>
        }
      >
        {activeKelas && <ClassDetail kelas={activeKelas} />}
      </Modal>
    </>
  );
}

function ClassCard({ kelas, onOpen }: { kelas: RecapClass; onOpen: () => void }) {
  const validasi = validasiBadge(kelas.total, kelas.validated);
  const last = lastPertemuan(kelas);

  return (
    <button type="button" className="krec-class-card" onClick={onOpen} aria-label={`Lihat rekap Kelas ${kelas.kelas}`}>
      <div className="krec-card-top">
        <span className="krec-class-name">Kelas {kelas.kelas}</span>
        <span className={`badge ${validasi.className}`}>{validasi.label}</span>
      </div>

      <div className="krec-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={kelas.hadirRate}>
        <span style={{ width: `${kelas.hadirRate}%` }} />
      </div>

      <div className="krec-card-stats">
        <div>
          <span>Pertemuan terakhir</span>
          <strong>{last ? `P${last}` : "—"}</strong>
        </div>
        <div>
          <span>Total pertemuan</span>
          <strong>{kelas.pertemuanCount}</strong>
        </div>
        <div>
          <span>Tingkat hadir</span>
          <strong>{kelas.hadirRate}%</strong>
        </div>
      </div>

      <div className="krec-class-foot">
        <span>{kelas.lastTanggal ? `Update ${fmtTanggal(kelas.lastTanggal)}` : "Belum ada catatan"}</span>
        <span className="krec-card-cta">
          Lihat rekap <Icon name="chevron" size={13} />
        </span>
      </div>
    </button>
  );
}

function ClassDetail({ kelas }: { kelas: RecapClass }) {
  const last = lastPertemuan(kelas);

  return (
    <>
      <div className="krec-modal-summary">
        <div>
          <span>Pertemuan tercapai</span>
          <strong>{last ? `P${last}` : "—"}</strong>
        </div>
        <div>
          <span>Total pertemuan</span>
          <strong>{kelas.pertemuanCount}</strong>
        </div>
        <div>
          <span>Hadir</span>
          <strong>{kelas.hadir}</strong>
        </div>
        <div>
          <span>Tidak hadir</span>
          <strong>{kelas.tidakHadir}</strong>
        </div>
      </div>

      {kelas.sessions.length === 0 ? (
        <div className="empty" style={{ padding: 28 }}>
          <Icon name="attendance" size={24} />
          <p className="empty-title">Belum ada catatan untuk kelas ini</p>
          <p className="empty-text">
            Rekap pertemuan dan daftar kehadiran tampil setelah instruktur mencatat absensi sesi.
          </p>
        </div>
      ) : (
        <div className="krec-timeline">
          {kelas.sessions.map((session) => {
            const validasi = validasiBadge(session.total, session.validated);
            return (
              <div className="krec-session" key={session.key}>
                <div className="krec-session-head">
                  <div className="krec-session-title">
                    <strong>{session.pertemuanKe ? `Pertemuan ke-${session.pertemuanKe}` : "Pertemuan"}</strong>
                    <span className="krec-sub">
                      {fmtTanggal(session.tanggal)} · {session.jamMulai}–{session.jamSelesai}
                    </span>
                    <span className="krec-sub">
                      {session.labKode ? `Lab ${session.labKode}` : "Lab —"} · {session.materi || "Materi belum diisi"}
                    </span>
                  </div>
                  <span className={`badge ${validasi.className}`}>{validasi.label}</span>
                </div>

                <div className="krec-session-meta">
                  Dicatat oleh {session.dicatatOleh} · {session.total} catatan · {session.hadir} hadir ·{" "}
                  {session.tidakHadir} tidak hadir
                </div>

                <div className="krec-members">
                  {session.members.map((member) => (
                    <div className="krec-member" key={member.id}>
                      <span className="krec-avatar" aria-hidden="true">
                        {initials(member.nama)}
                      </span>
                      <span>
                        <span className="krec-member-name">{member.nama}</span>
                        <span className="krec-sub">{member.peran}</span>
                      </span>
                      <span className={`badge ${STATUS_BADGE[member.status] || "badge-muted"}`}>
                        {STATUS_LABEL[member.status] || member.status || "Belum dicatat"}
                      </span>
                      {member.validated && (
                        <span className="krec-valid" title="Sudah divalidasi KM">
                          <Icon name="check" size={12} /> KM
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
