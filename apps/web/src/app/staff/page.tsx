"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api, fileUrl, uploadFile, withPeriode, getSelectedPeriodeId } from "@/lib/api";
import { downloadCsv } from "@/lib/export";
import { Icon } from "@/components/Icon";
import { Modal } from "@/components/Modal";
import { StaffRoleTables, type CourseStaffItem } from "@/components/StaffRoleTables";

const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

type Asisten = { id: string; nama: string; email: string; nim?: string | null };

type SesiRow = {
  instrukturId: string;
  instrukturNama: string;
  instrukturEmail: string;
  instrukturNim: string | null;
  courseId: string | null;
  dosenNama: string;
  dosenEmail: string;
  id: string;
  kode: string;
  nama: string;
  kelas: string;
  hari: number;
  jamMulai: string;
  jamSelesai: string;
  labKode: string;
  labNama: string;
  asisten: Asisten[];
  status: string;
};

const UNASSIGNED = "__belum_ditugaskan__";

export default function StaffPage() {
  const [schedules, setSchedules] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [me, setMe] = useState<any>(null);
  const [msg, setMsg] = useState<{ type: string; text: string } | null>(null);
  const [search, setSearch] = useState("");
  const [filterStaff, setFilterStaff] = useState("");
  const [editSesi, setEditSesi] = useState<SesiRow | null>(null);
  const [pengampuId, setPengampuId] = useState("");
  const [asistenIds, setAsistenIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  /* Edit user (instruktur / asisten) popup */
  const [editUserOpen, setEditUserOpen] = useState(false);
  const [editUser, setEditUser] = useState<any>(null);
  const [editUserForm, setEditUserForm] = useState<{ nama: string; email: string; nim: string }>({ nama: "", email: "", nim: "" });

  const isCoord = !!me && ["ADMIN_SYSTEM", "COORDINATOR"].includes(me.role);
  const isInstruktur = !!me && !isCoord && (me.role === "INSTRUKTUR" || me.subRoles?.includes("INSTRUKTUR"));
  const isKaprodi = !!me && me.role === "KAPRODI";
  const canManage = isCoord || isKaprodi;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const per = withPeriode({});
      const qs = new URLSearchParams(per as Record<string, string>).toString();
      const schedulesUrl = "/schedules" + (qs ? "?" + qs : "");
      const usersUrl = "/users?pageSize=100" + (qs ? "&" + qs : "");
      const meRes = await api<{ user: any }>("/auth/me");
      const meUser = meRes.user;
      let userRes: any[] = [];
      let schedRes: any[] = [];

      if (meUser?.role === "KAPRODI" && meUser?.prodiId) {
        // Kaprodi hanya melihat instruktur & asisten dari mata kuliah prodi miliknya.
        const [courses, schedules, users] = await Promise.all([
          api<any[]>(`/courses?prodiId=${meUser.prodiId}` + (qs ? "&" + qs : "")).catch(() => []),
          api<any[]>(schedulesUrl).catch(() => []),
          api<any[]>(usersUrl + `&prodiId=${meUser.prodiId}`).catch(() => []),
        ]);
        const courseIds = new Set(courses.map((c) => c.id));
        schedRes = schedules.filter((s: any) => courseIds.has(s.course?.id));
        userRes = users;
      } else {
        const [schedules, users] = await Promise.all([
          api<any[]>(schedulesUrl).catch(() => []),
          ["ADMIN_SYSTEM", "COORDINATOR"].includes(meUser?.role ?? "")
            ? api<any[]>(usersUrl).catch(() => [])
            : [],
        ]);
        schedRes = schedules;
        userRes = users;
      }

      setMe(meUser);
      setSchedules(schedRes);
      setUsers(userRes);
    } catch (e: any) {
      setMsg({ type: "danger", text: e.message });
    } finally {
      setLoading(false);
    }
  }, [getSelectedPeriodeId()]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const handler = () => load();
    window.addEventListener("labops:periode-changed", handler);
    return () => window.removeEventListener("labops:periode-changed", handler);
  }, [load]);

  /** Satu baris = satu sesi jadwal. Instruktur diambil dari mata kuliah
   * (kolom "Instruktur" pada data rekrutmen), dosen pengampu ditampilkan
   * sebagai informasi pendamping. */
  const flatRows = useMemo<SesiRow[]>(() => {
    const rows: SesiRow[] = [];
    for (const s of schedules) {
      const inst = s.course?.instruktur;
      const dosen = s.course?.dosen;
      rows.push({
        instrukturId: inst?.id ?? UNASSIGNED,
        instrukturNama: inst?.nama ?? "Belum ada instruktur",
        instrukturEmail: inst?.email ?? "",
        instrukturNim: inst?.nim ?? null,
        courseId: s.course?.id ?? s.mataKuliahId ?? null,
        dosenNama: dosen?.nama ?? (s.pengampu?.id !== inst?.id ? s.pengampu?.nama ?? "" : ""),
        dosenEmail: dosen?.email ?? "",
        id: s.id,
        kode: s.course?.kode || "-",
        nama: s.course?.nama || s.mataKuliah || "-",
        kelas: s.kelas || "-",
        hari: s.hari ?? 0,
        jamMulai: s.jamMulai || "--:--",
        jamSelesai: s.jamSelesai || "--:--",
        labKode: s.lab?.kode || "-",
        labNama: s.lab?.nama ? (s.lab.nama.includes(" - ") ? s.lab.nama.split(" - ").slice(1).join(" - ") : s.lab.nama) : "",
        asisten: (s.asisten || []).map((a: any) => ({
          id: a.id,
          nama: a.nama,
          email: a.email,
          nim: a.nim ?? null,
        })),
        status: s.status,
      });
    }
    return rows;
  }, [schedules]);

  /** Kelompokkan per mata kuliah, lalu filter sesuai akses. */
  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const map = new Map<string, { id: string; nama: string; kode: string; rows: SesiRow[] }>();

    for (const r of flatRows) {
      if (r.instrukturId === UNASSIGNED && !canManage) continue;
      // Instruktur hanya melihat sesi yang menjadi pengajarnya (lewat mata kuliah)
      if (isInstruktur && r.instrukturId !== me?.id) continue;
      if (filterStaff && r.instrukturId !== filterStaff) continue;
      if (q) {
        const hit =
          r.instrukturNama.toLowerCase().includes(q) ||
          r.instrukturEmail.toLowerCase().includes(q) ||
          (r.instrukturNim || "").toLowerCase().includes(q) ||
          r.nama.toLowerCase().includes(q) ||
          r.dosenNama.toLowerCase().includes(q) ||
          r.kode.toLowerCase().includes(q) ||
          r.kelas.toLowerCase().includes(q) ||
          r.labKode.toLowerCase().includes(q) ||
          r.asisten.some((a) => a.nama.toLowerCase().includes(q) || (a.nim || "").toLowerCase().includes(q));
        if (!hit) continue;
      }
      const key = r.kode;
      if (!map.has(key)) {
        map.set(key, { id: r.kode, nama: r.nama, kode: r.kode, rows: [] });
      }
      map.get(key)!.rows.push(r);
    }

    const list = [...map.values()];
    for (const g of list) {
      g.rows.sort((a, b) => a.hari - b.hari || a.jamMulai.localeCompare(b.jamMulai));
    }
    return list.sort((a, b) => a.nama.localeCompare(b.nama));
  }, [flatRows, search, filterStaff, isCoord]);

  const instrukturOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of flatRows) {
      if (r.instrukturId !== UNASSIGNED) map.set(r.instrukturId, r.instrukturNama);
    }
    return [...map.entries()]
      .map(([id, nama]) => ({ id, nama }))
      .sort((a, b) => a.nama.localeCompare(b.nama));
  }, [flatRows]);

  const uniqueInstruktur = new Set(flatRows.filter((r) => r.instrukturId !== UNASSIGNED).map((r) => r.instrukturId)).size;
  const totalSesi = flatRows.length;
  const totalAsisten = new Set(flatRows.flatMap((r) => r.asisten.map((a) => a.id))).size;
  const unassigned = flatRows.filter((r) => r.instrukturId === UNASSIGNED).length;
  const staffItems = useMemo<CourseStaffItem[]>(
    () =>
      groups.map((course) => {
        const first = course.rows[0];
        const asistenMap = new Map<string, Asisten>();
        for (const row of course.rows) {
          for (const asisten of row.asisten) asistenMap.set(asisten.id, asisten);
        }
        return {
          id: course.id,
          kode: course.kode,
          nama: course.nama,
          status: first?.status || null,
          instruktur:
            first && first.instrukturId !== UNASSIGNED
              ? { id: first.instrukturId, nama: first.instrukturNama, nim: first.instrukturNim }
              : null,
          dosen: first?.dosenNama ? { nama: first.dosenNama } : null,
          kelas: course.rows.map((row) => ({
            id: row.id,
            nama: row.kelas,
            hari: row.hari,
            jamMulai: row.jamMulai,
            jamSelesai: row.jamSelesai,
            lab: row.labKode,
          })),
          asisten: [...asistenMap.values()].map((asisten) => ({
            id: asisten.id,
            nama: asisten.nama,
            nim: asisten.nim,
          })),
        };
      }),
    [groups],
  );

  function openEditSesi(s: SesiRow) {
    setEditSesi(s);
    setPengampuId(s.instrukturId === UNASSIGNED ? "" : s.instrukturId);
    setAsistenIds(s.asisten.map((a) => a.id));
    setMsg(null);
  }

  function toggleAsisten(id: string) {
    setAsistenIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function saveSesi() {
    if (!editSesi) return;
    try {
      if (editSesi.courseId) {
        await api(`/courses/${editSesi.courseId}`, {
          method: "PUT",
          body: { instrukturId: pengampuId || null, asistenIds },
        });
        setMsg({ type: "success", text: "Tim pengajar mata kuliah disimpan untuk semua kelas." });
      } else {
        await api(`/schedules/${editSesi.id}`, {
          method: "PUT",
          body: { pengampuId: pengampuId || null, asistenIds },
        });
        setMsg({ type: "success", text: "Penugasan sesi disimpan." });
      }
      setEditSesi(null);
      load();
    } catch (err: any) {
      setMsg({ type: "danger", text: err.message });
    }
  }

  /* ---------- Export data ke Excel/CSV ---------- */

  function exportStaffData() {
    if (groups.length === 0) return;
    const rows = groups.flatMap((inst) =>
      inst.rows.map((r) => ({
        "Instruktur": r.instrukturId === UNASSIGNED ? "" : r.instrukturNama,
        "Mata Kuliah": r.nama,
        "Kode MK": r.kode,
        "Kelas": r.kelas,
        "Hari": HARI[r.hari] || "-",
        "Jam": `${r.jamMulai}-${r.jamSelesai}`,
        "Lab Kode": r.labKode,
        "Lab Nama": r.labNama || "",
        "Asisten": r.asisten.map((a) => a.nama).join(", ") || "-",
        "NIM Asisten": r.asisten.map((a) => a.nim).filter(Boolean).join(", ") || "-",
        "Dosen Pengampu": r.dosenNama || "",
        "Status": r.status || "",
      }))
    );
    downloadCsv("instruktur-dan-asisten.csv", rows);
    setMsg({ type: "success", text: "Data diekspor ke file CSV." });
  }

  /* ---------- Edit user (instruktur / asisten) via popup ---------- */

  function openEditUser(u: any) {
    setEditUser(u);
    setEditUserForm({ nama: u.nama || "", email: u.email || "", nim: u.nim || "" });
    setEditUserOpen(true);
  }

  async function saveEditUser() {
    if (!editUser) return;
    try {
      await api(`/users/${editUser.id}`, {
        method: "PUT",
        body: {
          nama: editUserForm.nama || undefined,
          email: editUserForm.email || undefined,
          nim: editUserForm.nim || null,
        },
      });
      setMsg({ type: "success", text: "Data pengguna disimpan." });
      setEditUserOpen(false);
      setEditUser(null);
      load();
    } catch (err: any) {
      setMsg({ type: "danger", text: err.message });
    }
  }

  const instructors = users.filter(
    (u) => u.subRoles?.includes("INSTRUKTUR") || u.role === "INSTRUKTUR" || ["COORDINATOR", "ADMIN_SYSTEM"].includes(u.role)
  );
  const assistants = users.filter(
    (u) =>
      u.subRoles?.includes("ASISTEN_DOSEN") ||
      u.role === "ASISTEN_DOSEN" ||
      u.subRoles?.includes("INSTRUKTUR") ||
      ["COORDINATOR", "ADMIN_SYSTEM"].includes(u.role)
  );

  return (
    <>
      {msg && (
        <div className={`alert alert-${msg.type}`} role="status">
          {msg.text}
        </div>
      )}

      {/* Section: Ringkasan */}
      <div className="staff-section-head reveal">
        <div>
          <h2 className="staff-section-title">Ringkasan Tim Pengajar</h2>
          <p className="staff-section-note">
            Jumlah instruktur, sesi jadwal, dan asisten dosen yang terdaftar pada periode aktif.
          </p>
        </div>
        <div className="staff-table-actions">
          {isCoord && (
            <Link href="/courses" className="btn btn-secondary btn-sm">
              <Icon name="book" size={14} /> Kelola mata kuliah
            </Link>
          )}
          {isCoord && (
            <Link href="/recruitment?tab=kelola" className="btn btn-sm">
              <Icon name="recruitment" size={14} /> Kelola rekrutmen
            </Link>
          )}
        </div>
      </div>

      <div className="staff-stats reveal reveal-2">
        <div className="staff-stat">
          <div className="staff-stat-icon bg-petrol-soft">
            <Icon name="staff" size={16} />
          </div>
          <div className="staff-stat-body">
            <span className="staff-stat-label">Instruktur</span>
            <span className="staff-stat-value">{uniqueInstruktur}</span>
            <span className="staff-stat-note">memegang sesi praktikum</span>
          </div>
        </div>
        <div className="staff-stat">
          <div className="staff-stat-icon bg-info-soft">
            <Icon name="calendar" size={16} />
          </div>
          <div className="staff-stat-body">
            <span className="staff-stat-label">Sesi jadwal</span>
            <span className="staff-stat-value">{totalSesi}</span>
            <span className="staff-stat-note">periode aktif</span>
          </div>
        </div>
        <div className="staff-stat">
          <div className="staff-stat-icon bg-signal-soft">
            <Icon name="users" size={16} />
          </div>
          <div className="staff-stat-body">
            <span className="staff-stat-label">Asisten dosen</span>
            <span className="staff-stat-value">{totalAsisten}</span>
            <span className="staff-stat-note">terdaftar pada jadwal</span>
          </div>
        </div>
        <div className={`staff-stat ${unassigned ? "is-alert" : ""}`}>
          <div className="staff-stat-icon bg-signal-soft">
            <Icon name="calendar" size={16} />
          </div>
          <div className="staff-stat-body">
            <span className="staff-stat-label">Tanpa instruktur</span>
            <span className="staff-stat-value">{unassigned}</span>
            <span className="staff-stat-note">{unassigned ? "perlu ditugaskan" : "semua terisi"}</span>
          </div>
        </div>
      </div>

      {/* Section: Tabel */}
      <div className="staff-section-head reveal reveal-3">
        <div>
          <h2 className="staff-section-title">Tim Pengajar &amp; Kelas per Mata Kuliah</h2>
          <p className="staff-section-note">
            Setiap mata kuliah tampil sekali, lengkap dengan pengampu, jadwal kelas, dan asisten dosen beserta NIM.
          </p>
        </div>
        <div className="staff-filter-row">
          <div className="staff-filter-field">
            <label className="staff-filter-label" htmlFor="staff-search">
              Cari
            </label>
            <input
              id="staff-search"
              className="input"
              placeholder="Instruktur, matkul, kelas, lab, NIM…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {canManage && (
            <div className="staff-filter-field">
              <label className="staff-filter-label" htmlFor="staff-filter">
                Instruktur
              </label>
              <select id="staff-filter" value={filterStaff} onChange={(e) => setFilterStaff(e.target.value)}>
                <option value="">Semua instruktur</option>
                {instrukturOptions.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.nama}
                  </option>
                ))}
              </select>
            </div>
          )}
          {canManage && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={exportStaffData}
              style={{ whiteSpace: "nowrap" }}
            >
              <Icon name="report" size={14} /> Export CSV
            </button>
          )}
        </div>
      </div>

      <div className="reveal reveal-4" style={{ marginBottom: 22 }}>
        {loading ? (
          <div style={{ padding: 24 }}>
            <div className="skeleton" style={{ height: 120 }} />
          </div>
        ) : (
          <StaffRoleTables
            items={staffItems}
            emptyTitle="Belum ada data instruktur & jadwal"
            emptyText="Setujui lamaran rekrutmen dan buat jadwal praktikum agar muncul di sini."
            renderInstructorAction={
              canManage
                ? (instruktur) => {
                    const source = flatRows.find((row) => row.instrukturId === instruktur.id);
                    return (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          openEditUser({
                            id: instruktur.id,
                            nama: instruktur.nama,
                            email: source?.instrukturEmail || "",
                            nim: instruktur.nim,
                            subRoles: ["INSTRUKTUR"],
                          })
                        }
                        aria-label={`Edit instruktur ${instruktur.nama}`}
                      >
                        <Icon name="edit" size={13} /> Edit
                      </button>
                    );
                  }
                : undefined
            }
            renderKelasAction={
              canManage
                ? (kelas) => {
                    const row = flatRows.find((item) => item.id === kelas.id);
                    return row ? (
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEditSesi(row)}>
                        Atur
                      </button>
                    ) : null;
                  }
                : undefined
            }
            renderAsistenAction={
              canManage
                ? (asisten) => {
                    const source = flatRows.flatMap((row) => row.asisten).find((item) => item.id === asisten.id);
                    return (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          openEditUser({
                            id: asisten.id,
                            nama: asisten.nama,
                            email: source?.email || "",
                            nim: asisten.nim,
                            subRoles: ["ASISTEN_DOSEN"],
                          })
                        }
                        aria-label={`Edit ${asisten.nama}`}
                      >
                        <Icon name="edit" size={13} /> Edit
                      </button>
                    );
                  }
                : undefined
            }
          />
        )}
      </div>

      {editSesi && canManage && (
        <Modal
          open
          onClose={() => setEditSesi(null)}
          title="Atur Penugasan"
          eyebrow="Penugasan sesi"
          subtitle={`${editSesi.nama} (${editSesi.kelas}) · ${editSesi.labKode} · ${HARI[editSesi.hari]} · ${editSesi.jamMulai}-${editSesi.jamSelesai}`}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setEditSesi(null)}>
                Batal
              </button>
              <button type="button" className="btn" onClick={saveSesi}>
                Simpan penugasan
              </button>
            </>
          }
        >
          <div className="ui-modal-section">
            <span className="ui-modal-section-title">Instruktur (Pengampu)</span>
            <div className="ui-modal-field">
              <label className="ui-modal-label" htmlFor="edit-pengampu">Pilih instruktur pengampu</label>
              <select
                id="edit-pengampu"
                data-autofocus
                className="ui-modal-input"
                value={pengampuId}
                onChange={(e) => setPengampuId(e.target.value)}
              >
                <option value="">Belum ditentukan</option>
                {instructors.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nama}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="ui-modal-section">
            <span className="ui-modal-section-title">Asisten Dosen</span>
            <div className="ui-modal-field">
              <span className="ui-modal-label">Pilih satu atau lebih asisten</span>
              <div className="chip-row" style={{ marginTop: 8 }}>
                {assistants.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    className={`chip ${asistenIds.includes(u.id) ? "is-active" : ""}`}
                    onClick={() => toggleAsisten(u.id)}
                    aria-pressed={asistenIds.includes(u.id)}
                  >
                    {asistenIds.includes(u.id) && <Icon name="check" size={12} />} {u.nama}
                  </button>
                ))}
                {assistants.length === 0 && (
                  <span className="ui-modal-hint">Belum ada akun dengan sub-peran asisten dosen.</span>
                )}
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Popup: edit data instruktur / asisten dosen */}
      {editUserOpen && editUser && (
        <Modal
          open
          onClose={() => setEditUserOpen(false)}
          title={`Edit Data ${editUser.subRoles?.includes("ASISTEN_DOSEN") ? "Asisten Dosen" : "Instruktur"}`}
          eyebrow="Data staf"
          subtitle={editUser.email}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setEditUserOpen(false)}>
                Batal
              </button>
              <button type="button" className="btn" onClick={saveEditUser}>
                Simpan
              </button>
            </>
          }
        >
          <div className="ui-modal-section">
            <span className="ui-modal-section-title">Data Diri</span>
            <div className="ui-modal-field">
              <label className="ui-modal-label" htmlFor="edit-nama">Nama Lengkap</label>
              <input
                id="edit-nama"
                data-autofocus
                className="ui-modal-input"
                value={editUserForm.nama}
                onChange={(e) => setEditUserForm({ ...editUserForm, nama: e.target.value })}
              />
            </div>
            <div className="ui-modal-field">
              <label className="ui-modal-label" htmlFor="edit-email">Email</label>
              <input
                id="edit-email"
                className="ui-modal-input"
                type="email"
                value={editUserForm.email}
                onChange={(e) => setEditUserForm({ ...editUserForm, email: e.target.value })}
              />
            </div>
          </div>
          {editUser.subRoles?.includes("ASISTEN_DOSEN") && (
            <div className="ui-modal-section">
              <span className="ui-modal-section-title">NIM Asisten</span>
              <div className="ui-modal-field">
                <label className="ui-modal-label" htmlFor="edit-nim">NIM (Nomor Induk Mahasiswa)</label>
                <input
                  id="edit-nim"
                  className="ui-modal-input"
                  placeholder="Contoh: 2306114"
                  value={editUserForm.nim}
                  onChange={(e) => setEditUserForm({ ...editUserForm, nim: e.target.value })}
                />
                <p className="ui-modal-hint">
                  NIM digunakan untuk identifikasi asisten dosen pada jadwal praktikum.
                </p>
              </div>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
