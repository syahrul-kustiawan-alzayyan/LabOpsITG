"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api, withPeriode, getSelectedPeriodeId } from "@/lib/api";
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
  const colCount = isCoord ? 7 : 6;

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

  const greeting = me?.nama ? me.nama.split(" ")[0] : "Rekan";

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
      <div className="page-header">
        <div>
          <p className="hero-eyebrow" style={{ marginBottom: 6 }}>
            Data instruktur &amp; asisten dosen
          </p>
          <h1 className="page-title">Selamat datang, {greeting}</h1>
          <p className="page-subtitle">
            Daftar instruktur, dosen pengampu, dan asisten dosen per praktikum beserta detail jadwal:
            kelas, hari, jam, dan lab. NIM ditampilkan untuk asisten dosen.
          </p>
        </div>
        <div className="page-actions">
          {isCoord && (
            <Link href="/courses" className="btn btn-secondary">
              <Icon name="book" size={16} /> Kelola mata kuliah
            </Link>
          )}
          {isCoord && (
            <Link href="/recruitment?tab=kelola" className="btn">
              <Icon name="recruitment" size={16} /> Kelola rekrutmen
            </Link>
          )}
        </div>
      </div>

      {msg && (
        <div className={`alert alert-${msg.type}`} role="status">
          {msg.text}
        </div>
      )}

      <div className="ops-strip reveal">
        <div className="ops-stat">
          <span className="ops-stat-label">
            <Icon name="staff" size={14} /> Instruktur pengampu
          </span>
          <span className="ops-stat-value">{uniqueInstruktur}</span>
          <span className="ops-stat-note">memegang sesi praktikum</span>
        </div>
        <div className="ops-stat">
          <span className="ops-stat-label">
            <Icon name="calendar" size={14} /> Total sesi jadwal
          </span>
          <span className="ops-stat-value">{totalSesi}</span>
          <span className="ops-stat-note">periode aktif</span>
        </div>
        <div className="ops-stat">
          <span className="ops-stat-label">
            <Icon name="users" size={14} /> Asisten dosen
          </span>
          <span className="ops-stat-value">{totalAsisten}</span>
          <span className="ops-stat-note">terdaftar pada jadwal</span>
        </div>
        <div className={`ops-stat ${unassigned ? "is-alert" : ""}`}>
          <span className="ops-stat-label">
            <Icon name="calendar" size={14} /> Sesi tanpa instruktur
          </span>
          <span className="ops-stat-value">{unassigned}</span>
          <span className="ops-stat-note">{unassigned ? "perlu ditugaskan" : "semua terisi"}</span>
        </div>
      </div>

      <div className="card card-flush reveal reveal-2" style={{ marginBottom: 22 }}>
        <div className="card-head">
          <div>
            <h2 className="card-title">Instruktur &amp; Jadwal Praktikum</h2>
            <p className="card-note">Satu baris per sesi jadwal, dikelompokkan menurut instruktur mata kuliah.</p>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginLeft: "auto", alignItems: "flex-end" }}>
            <div className="field" style={{ minWidth: 230 }}>
              <label htmlFor="staff-search">Cari</label>
              <input
                id="staff-search"
                className="input"
                placeholder="Instruktur, matkul, kelas, lab, NIM..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            {isCoord && (
              <div className="field" style={{ minWidth: 200 }}>
                <label htmlFor="staff-filter">Instruktur</label>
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
          </div>
        </div>

        <div className="table-wrap" style={{ border: "none", borderRadius: 0 }}>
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
                  <td colSpan={colCount}>
                    <div className="skeleton" style={{ height: 40 }} />
                  </td>
                </tr>
              ) : groups.length === 0 ? (
                <tr>
                  <td colSpan={colCount}>
                    <div className="empty" style={{ padding: 24 }}>
                      <Icon name="users" size={24} />
                      <p className="empty-title">Belum ada data instruktur &amp; jadwal</p>
                      <p className="empty-text">Setujui lamaran rekrutmen dan buat jadwal praktikum agar muncul di sini.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                groups.map((inst) => (
                  <Fragment key={inst.id}>
                    <tr style={{ background: "var(--petrol-050)", borderTop: "2px solid var(--petrol-600)" }}>
                      <td colSpan={colCount} style={{ padding: "9px 16px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                          <span
                            style={{
                              fontWeight: 700,
                              color: "var(--petrol-600)",
                              fontSize: 13,
                              letterSpacing: "0.02em",
                              textTransform: "uppercase",
                            }}
                          >
                            {inst.nama}
                          </span>
                          {inst.email && (
                            <span style={{ fontSize: 11.5, color: "var(--ink-soft)" }}>{inst.email}</span>
                          )}
                          {inst.nim && (
                            <span style={{ fontSize: 11.5, color: "var(--ink-soft)" }}>NIM: {inst.nim}</span>
                          )}
                          <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 600, color: "var(--ink-soft)" }}>
                            {inst.rows.length} sesi
                          </span>
                          {isCoord && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => openEditUser({ id: inst.id, nama: inst.nama, email: inst.email, nim: inst.nim, subRoles: [] })}
                            >
                              Edit
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {inst.rows.map((r) => (
                      <tr key={r.id} style={{ verticalAlign: "top" }}>
                        <td>
                          <div style={{ fontWeight: 550 }}>{r.nama}</div>
                          <div style={{ fontSize: 11.5, color: "var(--ink-soft)", marginTop: 2, fontFamily: "var(--font-mono)" }}>
                            {r.kode}
                          </div>
                          {r.dosenNama && (
                            <div style={{ fontSize: 11.5, color: "var(--ink-soft)", marginTop: 2 }}>
                              Dosen: {r.dosenNama}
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
                                  <span
                                    className="badge badge-plain"
                                    style={{ fontSize: 11.5, display: "inline-flex", alignItems: "center", gap: 4 }}
                                  >
                                    {a.nama}
                                  </span>
                                  {a.nim && (
                                    <span style={{ fontSize: 10.5, color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>
                                      {a.nim}
                                    </span>
                                  )}
                                  {isCoord && (
                                    <button
                                      type="button"
                                      className="btn btn-secondary btn-sm"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openEditUser({ id: a.id, nama: a.nama, email: a.email, nim: a.nim, subRoles: ["ASISTEN_DOSEN"] });
                                      }}
                                      style={{ marginLeft: 4 }}
                                    >
                                      Edit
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
        <div className="panel reveal">
          <div className="card-head">
            <div>
              <h3 className="panel-title" style={{ margin: 0 }}>
                Atur penugasan &middot; {editSesi.nama} ({editSesi.kelas})
              </h3>
              <p className="card-note">
                {editSesi.labKode} &middot; {HARI[editSesi.hari]} &middot; {editSesi.jamMulai}-{editSesi.jamSelesai}
              </p>
            </div>
            <button className="icon-btn" onClick={() => setEditSesi(null)} aria-label="Tutup">
              <Icon name="close" size={16} />
            </button>
          </div>

          <div className="form-row">
            <div className="field">
              <label htmlFor="edit-pengampu">Instruktur (pengampu)</label>
              <select id="edit-pengampu" value={pengampuId} onChange={(e) => setPengampuId(e.target.value)}>
                <option value="">Belum ditentukan</option>
                {instructors.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nama}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field" style={{ marginTop: 12 }}>
            <label>Asisten dosen (bisa lebih dari satu)</label>
            <div className="chip-row">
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
              {assistants.length === 0 && <span className="field-hint">Belum ada akun dengan sub-peran asisten dosen.</span>}
            </div>
          </div>

          <div style={{ marginTop: 14, display: "flex", gap: 8 }}>
            <button className="btn" onClick={saveSesi}>
              Simpan penugasan
            </button>
            <button className="btn btn-secondary" onClick={() => setEditSesi(null)}>
              Batal
            </button>
          </div>
        </div>
      )}

      {/* Popup: edit data instruktur / asisten dosen */}
      {editUserOpen && editUser && (
        <div
          className="modal-overlay"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 50,
          }}
          onClick={() => setEditUserOpen(false)}
        >
          <div
            className="modal"
            style={{
              background: "#fff",
              borderRadius: 8,
              padding: 20,
              minWidth: 360,
              maxWidth: 520,
              boxShadow: "0 10px 30px rgba(0,0,0,0.25)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>Edit Data Pengajar</h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setEditUserOpen(false)}
                aria-label="Tutup"
                style={{ padding: 4 }}
              >
                <Icon name="close" size={16} />
              </button>
            </div>
            <p style={{ fontSize: 12.5, color: "var(--ink-soft)", marginBottom: 16 }}>
              {editUser.subRoles?.includes("ASISTEN_DOSEN") ? "Asisten Dosen" : "Instruktur"} • {editUser.email}
            </p>
            <form onSubmit={(e) => { e.preventDefault(); saveEditUser(); }}>
              <div className="field" style={{ marginBottom: 12 }}>
                <label htmlFor="edit-nama">Nama Lengkap</label>
                <input
                  id="edit-nama"
                  className="input"
                  value={editUserForm.nama}
                  onChange={(e) => setEditUserForm({ ...editUserForm, nama: e.target.value })}
                />
              </div>
              <div className="field" style={{ marginBottom: 12 }}>
                <label htmlFor="edit-email">Email</label>
                <input
                  id="edit-email"
                  className="input"
                  type="email"
                  value={editUserForm.email}
                  onChange={(e) => setEditUserForm({ ...editUserForm, email: e.target.value })}
                />
              </div>
              <div className="field" style={{ marginBottom: 16 }}>
                <label htmlFor="edit-nim">NIM (asisten dosen)</label>
                <input
                  id="edit-nim"
                  className="input"
                  placeholder="Kosongkan jika bukan asisten"
                  value={editUserForm.nim}
                  onChange={(e) => setEditUserForm({ ...editUserForm, nim: e.target.value })}
                />
              </div>
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditUserOpen(false)}
                >
                  Batal
                </button>
                <button type="submit" className="btn">
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
