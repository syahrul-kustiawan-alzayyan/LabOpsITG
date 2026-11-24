"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api, fileUrl, uploadFile, withPeriode, getSelectedPeriodeId } from "@/lib/api";
import { downloadCsv } from "@/lib/export";
import { Icon } from "@/components/Icon";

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

function initials(nama: string) {
  return nama
    .split(" ")
    .map((p) => p[0]?.toUpperCase())
    .filter(Boolean)
    .slice(0, 2)
    .join("");
}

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

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const per = withPeriode({});
      const qs = new URLSearchParams(per as Record<string, string>).toString();
      const schedulesUrl = "/schedules" + (qs ? "?" + qs : "");
      const usersUrl = "/users?pageSize=100" + (qs ? "&" + qs : "");
      const [meRes, schedRes] = await Promise.all([
        api<{ user: any }>("/auth/me"),
        api<any[]>(schedulesUrl).catch(() => []),
      ]);
      const meUser = meRes.user;
      let userRes: any[] = [];
      if (["ADMIN_SYSTEM", "COORDINATOR"].includes(meUser?.role ?? "")) {
        userRes = await api<any[]>(usersUrl).catch(() => []);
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

  /** Kelompokkan per instruktur, lalu filter sesuai akses. */
  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const map = new Map<string, { id: string; nama: string; email: string; nim: string | null; rows: SesiRow[] }>();

    for (const r of flatRows) {
      if (r.instrukturId === UNASSIGNED && !isCoord) continue;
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
      const key = r.instrukturId;
      if (!map.has(key)) {
        map.set(key, { id: r.instrukturId, nama: r.instrukturNama, email: r.instrukturEmail, nim: r.instrukturNim, rows: [] });
      }
      map.get(key)!.rows.push(r);
    }

    const list = [...map.values()];
    for (const g of list) {
      g.rows.sort((a, b) => a.hari - b.hari || a.jamMulai.localeCompare(b.jamMulai));
    }
    return list.sort((a, b) => {
      if (a.id === UNASSIGNED) return 1;
      if (b.id === UNASSIGNED) return -1;
      return a.nama.localeCompare(b.nama);
    });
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
        "Instruktur": inst.nama,
        "Email Instruktur": inst.email || "",
        "NIM Instruktur": inst.nim || "",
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
          <h2 className="staff-section-title">Instruktur &amp; Jadwal Praktikum</h2>
          <p className="staff-section-note">
            Satu baris per sesi jadwal, dikelompokkan menurut instruktur mata kuliah.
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
          {isCoord && (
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
          {isCoord && (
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

      <div className="card card-flush reveal reveal-4" style={{ marginBottom: 22 }}>
        <div className="table-wrap" style={{ border: "none", borderRadius: 0, overflow: "visible" }}>
          <table className="table">
            <thead>
              <tr>
                <th>Mata kuliah</th>
                <th>Kelas</th>
                <th>Hari &amp; jam</th>
                <th>Lab</th>
                <th>Asisten dosen</th>
                <th>NIM asisten</th>
                {isCoord && <th style={{ width: 90 }}>Aksi</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} style={{ padding: 40 }}>
                    <div className="skeleton" style={{ height: 40 }} />
                  </td>
                </tr>
              ) : groups.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <div className="staff-empty">
                      <div className="staff-empty-icon">
                        <Icon name="users" size={28} />
                      </div>
                      <p className="staff-empty-title">Belum ada data instruktur &amp; jadwal</p>
                      <p className="staff-empty-text">
                        Setujui lamaran rekrutmen dan buat jadwal praktikum agar muncul di sini.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                groups.map((inst) => (
                  <Fragment key={inst.id}>
                    {/* Instructor group header */}
                    <tr className="staff-inst-head">
                      <td colSpan={7}>
                        <div className="staff-inst-meta">
                          <div className="staff-inst-avatar">{initials(inst.nama)}</div>
                          <div className="staff-inst-info">
                            <span className="staff-inst-name">{inst.nama}</span>
                            {inst.email && <span className="staff-inst-email">{inst.email}</span>}
                            {inst.nim && <span className="staff-inst-nim">NIM: {inst.nim}</span>}
                          </div>
                          <span className="staff-inst-count">{inst.rows.length} sesi</span>
                          {isCoord && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() =>
                                openEditUser({
                                  id: inst.id,
                                  nama: inst.nama,
                                  email: inst.email,
                                  nim: inst.nim,
                                  subRoles: [],
                                })
                              }
                            >
                              Edit
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {/* Session rows */}
                    {inst.rows.map((r) => (
                      <tr key={r.id} className="staff-sesi-row">
                        <td>
                          <div style={{ fontWeight: 600 }}>{r.nama}</div>
                          <div style={{ fontSize: 11.5, color: "var(--ink-soft)", marginTop: 2, fontFamily: "var(--font-mono)" }}>
                            {r.kode}
                          </div>
                          {r.dosenNama && (
                            <div style={{ fontSize: 11.5, color: "var(--ink-soft)", marginTop: 2 }}>
                              <span style={{ fontWeight: 500, fontFamily: "var(--font-mono)" }}>Dosen:</span>{" "}
                              {r.dosenNama}
                            </div>
                          )}
                        </td>
                        <td>
                          <span className="badge badge-plain">{r.kelas}</span>
                        </td>
                        <td>
                          <div style={{ fontFamily: "var(--font-mono)", fontSize: 12.5, fontWeight: 600, color: "var(--ink)" }}>
                            {r.jamMulai}-{r.jamSelesai}
                          </div>
                          <div style={{ fontSize: 11.5, color: "var(--ink-soft)", marginTop: 1 }}>{HARI[r.hari] ?? "-"}</div>
                        </td>
                        <td>
                          <div style={{ fontFamily: "var(--font-mono)", fontSize: 12.5, fontWeight: 600, color: "var(--ink)" }}>
                            {r.labKode}
                          </div>
                          {r.labNama && (
                            <div style={{ fontSize: 11.5, color: "var(--ink-soft)", marginTop: 1 }}>{r.labNama}</div>
                          )}
                        </td>
                        <td>
                          {r.asisten.length > 0 ? (
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                              {r.asisten.map((a) => (
                                <Fragment key={a.id}>
                                  <span className="staff-asisten">
                                    {a.nama}
                                    <span className="staff-asisten-nim">{a.nim || "—"}</span>
                                  </span>
                                  {isCoord && (
                                    <button
                                      type="button"
                                      className="staff-asisten-edit"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openEditUser({
                                          id: a.id,
                                          nama: a.nama,
                                          email: a.email,
                                          nim: a.nim,
                                          subRoles: ["ASISTEN_DOSEN"],
                                        });
                                      }}
                                      aria-label={`Edit ${a.nama}`}
                                    >
                                      ✎
                                    </button>
                                  )}
                                </Fragment>
                              ))}
                            </div>
                          ) : (
                            <span style={{ color: "var(--ink-soft)", fontSize: 12.5 }}>Belum ada</span>
                          )}
                        </td>
                        <td>
                          {r.asisten.length > 0 ? (
                            r.asisten.map((a) => (
                              <span key={a.id} style={{ display: "block", fontSize: 11, color: "var(--ink-soft)", marginTop: 2 }}>
                                {a.nim || "—"}
                              </span>
                            ))
                          ) : (
                            <span style={{ color: "var(--ink-soft)", fontSize: 12.5 }}>{"—"}</span>
                          )}
                        </td>
                        {isCoord && (
                          <td>
                            <button className="btn btn-secondary btn-sm" onClick={() => openEditSesi(r)}>
                              Atur
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editSesi && isCoord && (
        <div className="staff-modal-backdrop" onClick={() => setEditSesi(null)}>
          <div className="staff-modal" onClick={(e) => e.stopPropagation()}>
            <div className="staff-modal-head">
              <div>
                <h3 className="staff-modal-title">Atur Penugasan</h3>
                <p className="staff-modal-sub">
                  {editSesi.nama} ({editSesi.kelas}) &middot; {editSesi.labKode} &middot; {HARI[editSesi.hari]} &middot; {editSesi.jamMulai}-{editSesi.jamSelesai}
                </p>
              </div>
              <button
                className="staff-modal-close"
                onClick={() => setEditSesi(null)}
                aria-label="Tutup"
              >
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="staff-modal-body">
              <div className="staff-modal-section">
                <span className="staff-modal-section-title">Instruktur (Pengampu)</span>
                <div className="staff-modal-field">
                  <select
                    id="edit-pengampu"
                    className="staff-modal-input"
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
              <div className="staff-modal-section">
                <span className="staff-modal-section-title">Asisten Dosen</span>
                <div className="staff-modal-field">
                  <label className="staff-modal-label">Pilih satu atau lebih asisten</label>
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
                      <span className="field-hint">Belum ada akun dengan sub-peran asisten dosen.</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
            <div className="staff-modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setEditSesi(null)}
              >
                Batal
              </button>
              <button type="button" className="btn" onClick={saveSesi}>
                Simpan penugasan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popup: edit data instruktur / asisten dosen */}
      {editUserOpen && editUser && (
        <div className="staff-modal-backdrop" onClick={() => setEditUserOpen(false)}>
          <div className="staff-modal" onClick={(e) => e.stopPropagation()}>
            <div className="staff-modal-head">
              <div>
                <h3 className="staff-modal-title">
                  Edit Data {editUser.subRoles?.includes("ASISTEN_DOSEN") ? "Asisten Dosen" : "Instruktur"}
                </h3>
                <p className="staff-modal-sub">{editUser.email}</p>
              </div>
              <button
                className="staff-modal-close"
                onClick={() => setEditUserOpen(false)}
                aria-label="Tutup"
              >
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="staff-modal-body">
              <div className="staff-modal-section">
                <span className="staff-modal-section-title">
                  Data Diri
                </span>
                <div className="staff-modal-field">
                  <label className="staff-modal-label" htmlFor="edit-nama">
                    Nama Lengkap
                  </label>
                  <input
                    id="edit-nama"
                    className="staff-modal-input"
                    value={editUserForm.nama}
                    onChange={(e) => setEditUserForm({ ...editUserForm, nama: e.target.value })}
                  />
                </div>
                <div className="staff-modal-field">
                  <label className="staff-modal-label" htmlFor="edit-email">
                    Email
                  </label>
                  <input
                    id="edit-email"
                    className="staff-modal-input"
                    type="email"
                    value={editUserForm.email}
                    onChange={(e) => setEditUserForm({ ...editUserForm, email: e.target.value })}
                  />
                </div>
              </div>
              {editUser.subRoles?.includes("ASISTEN_DOSEN") && (
                <div className="staff-modal-section">
                  <span className="staff-modal-section-title">
                    NIM Asisten
                  </span>
                  <div className="staff-modal-field">
                    <label className="staff-modal-label" htmlFor="edit-nim">
                      NIM (Nomor Induk Mahasiswa)
                    </label>
                    <input
                      id="edit-nim"
                      className="staff-modal-input"
                      placeholder="Contoh: 2306114"
                      value={editUserForm.nim}
                      onChange={(e) => setEditUserForm({ ...editUserForm, nim: e.target.value })}
                    />
                    <p className="staff-modal-hint">
                      NIM digunakan untuk identifikasi asisten dosen pada jadwal praktikum.
                    </p>
                  </div>
                </div>
              )}
            </div>
            <div className="staff-modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setEditUserOpen(false)}
              >
                Batal
              </button>
              <button type="submit" className="btn" onClick={(e) => { e.preventDefault(); saveEditUser(); }}>
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
