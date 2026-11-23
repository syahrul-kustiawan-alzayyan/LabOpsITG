"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, withPeriode } from "@/lib/api";
import { Icon } from "@/components/Icon";
import { labDisplayName } from "@/lib/lab-label";

const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

type KelasForm = {
  nama: string;
  labId: string;
  hari: number;
  jamMulai: string;
  jamSelesai: string;
  tanggalMulai: string;
  tanggalSelesai: string;
  semester: string;
};

type Team = { dosenId: string; instrukturId: string; asistenIds: string[] };

function currentTerm() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  if (month >= 9) return `${year}/${year + 1} Ganjil`;
  if (month >= 2) return `${year - 1}/${year} Genap`;
  return `${year - 1}/${year} Ganjil`;
}

function termRange(term: string) {
  const year = Number(term.slice(0, 4)) || new Date().getFullYear();
  if (/genap/i.test(term)) return { mulai: `${year}-02-01`, selesai: `${year}-06-30` };
  return { mulai: `${year}-09-01`, selesai: `${year + 1}-01-31` };
}

function emptyKelas(nama = "A"): KelasForm {
  const term = currentTerm();
  const range = termRange(term);
  return {
    nama,
    labId: "",
    hari: 1,
    jamMulai: "08:00",
    jamSelesai: "10:50",
    tanggalMulai: range.mulai,
    tanggalSelesai: range.selesai,
    semester: term,
  };
}

/** Nama kelas berikutnya yang belum dipakai (A, B, C, ...). */
function nextKelasName(existing: string[]): string {
  const used = new Set(existing.map((n) => String(n || "").trim().toUpperCase()));
  for (let i = 0; i < 26; i++) {
    const letter = String.fromCharCode(65 + i);
    if (!used.has(letter)) return letter;
  }
  let i = 1;
  while (used.has(`K${i}`)) i += 1;
  return `K${i}`;
}

const EMPTY_FORM = {
  kode: "",
  nama: "",
  sks: 3,
  semester: 1,
  deskripsi: "",
  prodiId: "",
  dosenId: "",
  instrukturId: "",
  asistenIds: [] as string[],
};

export default function CoursesPage() {
  const [courses, setCourses] = useState<any[]>([]);
  const [labs, setLabs] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [prodis, setProdis] = useState<any[]>([]);
  const [me, setMe] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ type: string; text: string } | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [prodiFilter, setProdiFilter] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<any>(EMPTY_FORM);
  const [formKelas, setFormKelas] = useState<KelasForm[]>([emptyKelas()]);

  const [editCourse, setEditCourse] = useState<any>(null);
  const [editForm, setEditForm] = useState<any>(EMPTY_FORM);
  const [editStatus, setEditStatus] = useState("AKTIF");

  const [detailCourse, setDetailCourse] = useState<any>(null);

  const [kelasEditor, setKelasEditor] = useState<
    null | { mode: "create"; course: any } | { mode: "edit"; course: any; scheduleId: string; form: KelasForm }
  >(null);
  const [kelasForm, setKelasForm] = useState<KelasForm>(emptyKelas());
  const [saving, setSaving] = useState(false);
  const [bulkProdi, setBulkProdi] = useState("");
  const [bulkSaving, setBulkSaving] = useState(false);

  const canManage = me && ["ADMIN_SYSTEM", "COORDINATOR"].includes(me.role);

  useEffect(() => {
    if (!detailCourse && !kelasEditor && !editCourse) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Tutup lapisan paling atas lebih dulu
      if (kelasEditor) {
        setKelasEditor(null);
        return;
      }
      if (editCourse) {
        setEditCourse(null);
        return;
      }
      if (detailCourse) setDetailCourse(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [detailCourse, kelasEditor, editCourse]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const meRes = await api<{ user: any }>("/auth/me");
      setMe(meRes.user);
      const courseUrl = "/courses" + (Object.keys(withPeriode({})).length ? "?" + new URLSearchParams(withPeriode({}) as Record<string, string>).toString() : "");
      // Fetch independen: satu gagal tidak boleh membatalkan data lain
      const courseList = await api<any[]>(courseUrl).catch(() => []);
      const labList = await api<any[]>("/labs").catch(() => []);
      const prodiList = await api<any[]>("/prodi").catch(() => []);
      setCourses(courseList);
      setLabs(labList);
      setProdis(Array.isArray(prodiList) ? prodiList : []);
      // Jaga modal detail tetap sinkron setelah data dimuat ulang
      setDetailCourse((prev: any) => {
        if (!prev) return prev;
        return courseList.find((c) => c.id === prev.id) || null;
      });
      if (["ADMIN_SYSTEM", "COORDINATOR"].includes(meRes.user.role)) {
        setUsers(await api<any[]>("/users?pageSize=100").catch(() => []));
      }
    } catch (e: any) {
      setMsg({ type: "danger", text: e.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Muat ulang data saat periode diganti dari sidebar
  useEffect(() => {
    const handler = () => load();
    window.addEventListener("labops:periode-changed", handler);
    return () => window.removeEventListener("labops:periode-changed", handler);
  }, [load]);

  const NO_PRODI = "__none__";

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return courses.filter((c) => {
      if (statusFilter && c.status !== statusFilter) return false;
      if (prodiFilter === NO_PRODI) {
        if (c.prodiId) return false;
      } else if (prodiFilter && c.prodiId !== prodiFilter) {
        return false;
      }
      if (!q) return true;
      return (
        c.kode?.toLowerCase().includes(q) ||
        c.nama?.toLowerCase().includes(q) ||
        c.dosen?.nama?.toLowerCase().includes(q) ||
        c.instruktur?.nama?.toLowerCase().includes(q) ||
        c.prodi?.nama?.toLowerCase().includes(q) ||
        c.prodi?.kode?.toLowerCase().includes(q) ||
        (c.asisten || []).some((a: any) => a.nama?.toLowerCase().includes(q)) ||
        (c.kelas || []).some((k: any) => `${k.nama || k.kelas || ""} ${k.lab?.kode || ""}`.toLowerCase().includes(q))
      );
    });
  }, [courses, search, statusFilter, prodiFilter]);

  const stats = useMemo(() => {
    const totalKelas = courses.reduce((sum, c) => sum + (c.kelas?.length || 0), 0);
    const lengkap = courses.filter(
      (c) => c.dosen && c.instruktur && (c.asisten?.length || 0) > 0 && (c.kelas?.length || 0) > 0,
    ).length;
    const labIds = new Set<string>();
    for (const c of courses) for (const k of c.kelas || []) if (k.labId) labIds.add(k.labId);
    return { totalKelas, lengkap, labTerpakai: labIds.size };
  }, [courses]);

  function teamFrom(source: any): Team {
    return {
      dosenId: source.dosenId || "",
      instrukturId: source.instrukturId || "",
      asistenIds: source.asistenIds || [],
    };
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      await api("/courses", {
        method: "POST",
        body: {
          ...form,
          prodiId: form.prodiId || undefined,
          sks: Number(form.sks),
          semester: Number(form.semester),
          kelas: formKelas,
        },
      });
      setMsg({ type: "success", text: `Mata kuliah ${form.nama} beserta ${formKelas.length} kelas dibuat.` });
      setForm(EMPTY_FORM);
      setFormKelas([emptyKelas()]);
      setShowForm(false);
      load();
    } catch (err: any) {
      setMsg({ type: "danger", text: err.message });
    } finally {
      setSaving(false);
    }
  }

  function openEdit(course: any) {
    setEditCourse(course);
    setEditForm({
      ...teamFrom(course),
      kode: course.kode,
      nama: course.nama,
      sks: course.sks,
      semester: course.semester,
      deskripsi: course.deskripsi || "",
      prodiId: course.prodiId || "",
    });
    setEditStatus(course.status);
    setShowForm(false);
    setKelasEditor(null);
    setMsg(null);
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editCourse) return;
    setSaving(true);
    setMsg(null);
    try {
      await api(`/courses/${editCourse.id}`, {
        method: "PUT",
        body: {
          ...editForm,
          prodiId: editForm.prodiId || undefined,
          sks: Number(editForm.sks),
          semester: Number(editForm.semester),
          status: editStatus,
        },
      });
      setMsg({ type: "success", text: `Mata kuliah ${editForm.nama} diperbarui.` });
      setEditCourse(null);
      setDetailCourse(null);
      load();
    } catch (err: any) {
      setMsg({ type: "danger", text: err.message });
    } finally {
      setSaving(false);
    }
  }

  async function quickSetProdi(course: any, prodiId: string) {
    try {
      await api(`/courses/${course.id}`, { method: "PUT", body: { prodiId: prodiId || null } });
      const prodi = prodis.find((p) => p.id === prodiId) || null;
      setDetailCourse((prev: any) =>
        prev && prev.id === course.id ? { ...prev, prodiId: prodiId || null, prodi } : prev,
      );
      setMsg({
        type: "success",
        text: prodi ? `${course.nama} → ${prodi.kode} — ${prodi.nama}` : `Prodi ${course.nama} dikosongkan.`,
      });
      load();
    } catch (err: any) {
      setMsg({ type: "danger", text: err.message });
    }
  }

  async function applyBulkProdi() {
    if (!bulkProdi) {
      setMsg({ type: "danger", text: "Pilih program studi terlebih dahulu." });
      return;
    }
    const targets = visible.filter((c) => c.prodiId !== bulkProdi);
    if (!targets.length) {
      setMsg({ type: "success", text: "Semua mata kuliah yang tampil sudah memakai prodi ini." });
      return;
    }
    const prodi = prodis.find((p) => p.id === bulkProdi);
    if (
      !window.confirm(
        `Terapkan prodi ${prodi ? `${prodi.kode} — ${prodi.nama}` : ""} ke ${targets.length} mata kuliah yang tampil?`,
      )
    ) {
      return;
    }
    setBulkSaving(true);
    setMsg(null);
    let done = 0;
    try {
      for (const course of targets) {
        await api(`/courses/${course.id}`, { method: "PUT", body: { prodiId: bulkProdi } });
        done += 1;
      }
      setMsg({ type: "success", text: `Program studi diperbarui untuk ${done} mata kuliah.` });
      await load();
    } catch (err: any) {
      setMsg({
        type: "danger",
        text: `Berhasil ${done} dari ${targets.length}. ${err.message}`,
      });
      await load();
    } finally {
      setBulkSaving(false);
    }
  }

  async function toggleStatus(course: any) {
    const next = course.status === "AKTIF" ? "NONAKTIF" : "AKTIF";
    if (!window.confirm(`${next === "AKTIF" ? "Aktifkan" : "Nonaktifkan"} ${course.nama}?`)) return;
    try {
      await api(`/courses/${course.id}`, { method: "PUT", body: { status: next } });
      setMsg({
        type: "success",
        text: `${course.nama} ${next === "AKTIF" ? "diaktifkan" : "dinonaktifkan"}.`,
      });
      load();
    } catch (err: any) {
      setMsg({ type: "danger", text: err.message });
    }
  }

  async function remove(course: any) {
    if (!window.confirm(`Hapus ${course.nama}? Seluruh kelas dan jadwalnya ikut dibatalkan.`)) return;
    try {
      await api(`/courses/${course.id}`, { method: "DELETE" });
      setMsg({ type: "success", text: `${course.nama} dihapus.` });
      setEditCourse(null);
      load();
    } catch (err: any) {
      setMsg({ type: "danger", text: err.message });
    }
  }

  function openCreateKelas(course: any) {
    const nextName = nextKelasName((course.kelas || []).map((k: any) => k.kelas));
    const row = emptyKelas(nextName);
    setKelasForm(row);
    setKelasEditor({ mode: "create", course });
    setEditCourse(null);
    setMsg(null);
  }

  function openEditKelas(course: any, kelas: any) {
    setKelasForm({
      nama: kelas.kelas,
      labId: kelas.labId,
      hari: kelas.hari,
      jamMulai: kelas.jamMulai,
      jamSelesai: kelas.jamSelesai,
      tanggalMulai: String(kelas.tanggalMulai).slice(0, 10),
      tanggalSelesai: String(kelas.tanggalSelesai).slice(0, 10),
      semester: kelas.semester,
    });
    setKelasEditor({ mode: "edit", course, scheduleId: kelas.id, form: kelasForm });
    setEditCourse(null);
    setMsg(null);
  }

  async function saveKelas(e: React.FormEvent) {
    e.preventDefault();
    if (!kelasEditor) return;
    setSaving(true);
    setMsg(null);
    try {
      if (kelasEditor.mode === "create") {
        await api(`/courses/${kelasEditor.course.id}/kelas`, { method: "POST", body: kelasForm });
        setMsg({ type: "success", text: `Kelas ${kelasForm.nama} ditambahkan.` });
      } else {
        await api(`/courses/${kelasEditor.course.id}/kelas/${kelasEditor.scheduleId}`, {
          method: "PUT",
          body: kelasForm,
        });
        setMsg({ type: "success", text: `Kelas ${kelasForm.nama} diperbarui.` });
      }
      setKelasEditor(null);
      load();
    } catch (err: any) {
      setMsg({ type: "danger", text: err.message });
    } finally {
      setSaving(false);
    }
  }

  async function removeKelas(course: any, kelas: any) {
    if (!window.confirm(`Hapus kelas ${kelas.kelas} dari ${course.nama}?`)) return;
    try {
      await api(`/courses/${course.id}/kelas/${kelas.id}`, { method: "DELETE" });
      setMsg({ type: "success", text: `Kelas ${kelas.kelas} dihapus.` });
      if (kelasEditor?.mode === "edit" && kelasEditor.scheduleId === kelas.id) setKelasEditor(null);
      load();
    } catch (err: any) {
      setMsg({ type: "danger", text: err.message });
    }
  }

  function addKelasRow() {
    setFormKelas((rows) => [...rows, emptyKelas(nextKelasName(rows.map((r) => r.nama)))]);
  }

  function updateKelasRow(index: number, patch: Partial<KelasForm>) {
    setFormKelas((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  return (
    <>
      {/* ================= HEADER ================= */}
      <div className="mk-header">
        <div className="mk-header-body">
          <div>
            <h1 className="mk-page-title">Mata Kuliah</h1>
            <p className="mk-page-sub">
              Kelola mata kuliah praktikum, dosen pengampu, instruktur, asisten dosen, dan jadwal kelasnya.
            </p>
          </div>
          {canManage && (
            <div className="mk-header-actions">
              <button
                className="mk-btn-primary"
                onClick={() => {
                  setShowForm((v) => !v);
                  setEditCourse(null);
                  setKelasEditor(null);
                }}
              >
                <Icon name={showForm ? "close" : "plus"} size={15} />{" "}
                {showForm ? "Tutup form" : "Tambah mata kuliah"}
              </button>
            </div>
          )}
        </div>
      </div>

      {msg && (
        <div className={`mk-alert mk-alert-${msg.type}`} role="status">
          {msg.text}
        </div>
      )}

      {/* ================= STATS ================= */}
      <div className="mk-stats">
        <div className="mk-stat-card">
          <div className="mk-stat-icon bg-petrol-soft">
            <Icon name="book" size={16} />
          </div>
          <div className="mk-stat-body">
            <span className="mk-stat-label">Mata kuliah</span>
            <span className="mk-stat-value">{courses.length}</span>
            <span className="mk-stat-note">praktikum terdaftar</span>
          </div>
        </div>
        <div className="mk-stat-card">
          <div className="mk-stat-icon bg-signal-soft">
            <Icon name="calendar" size={16} />
          </div>
          <div className="mk-stat-body">
            <span className="mk-stat-label">Kelas terjadwal</span>
            <span className="mk-stat-value">{stats.totalKelas}</span>
            <span className="mk-stat-note">sesi praktikum rutin</span>
          </div>
        </div>
        <div className="mk-stat-card">
          <div className="mk-stat-icon bg-petrol-soft">
            <Icon name="staff" size={16} />
          </div>
          <div className="mk-stat-body">
            <span className="mk-stat-label">Tim lengkap</span>
            <span className="mk-stat-value">{stats.lengkap}</span>
            <span className="mk-stat-note">dosen, instruktur, asisten</span>
          </div>
        </div>
        <div className="mk-stat-card">
          <div className="mk-stat-icon bg-info-soft">
            <Icon name="lab" size={16} />
          </div>
          <div className="mk-stat-body">
            <span className="mk-stat-label">Lab terpakai</span>
            <span className="mk-stat-value">{stats.labTerpakai}</span>
            <span className="mk-stat-note">ruang praktikum</span>
          </div>
        </div>
      </div>

      {/* ================= CREATE FORM (card) ================= */}
      {showForm && canManage && (
        <div className="mk-card mk-create-card" style={{ marginTop: 16 }}>
          <div className="mk-card-head">
            <div className="mk-card-title-row">
              <span className="mk-badge mk-badge-petrol">Baru</span>
              <h2 className="mk-card-title">Mata kuliah praktikum baru</h2>
            </div>
            <p className="mk-card-note">
              Isi data mata kuliah, tentukan tim pengajar, lalu tambahkan kelas beserta jadwalnya.
            </p>
          </div>

          <form onSubmit={create}>
            <div className="mk-form-grid">
              <div className="mk-field">
                <label className="mk-field-label">Kode</label>
                <input
                  className="mk-input"
                  placeholder="IF2101"
                  value={form.kode}
                  onChange={(e) => setForm({ ...form, kode: e.target.value })}
                  required
                />
              </div>
              <div className="mk-field">
                <label className="mk-field-label">Nama mata kuliah</label>
                <input
                  className="mk-input"
                  placeholder="Praktikum Basis Data"
                  value={form.nama}
                  onChange={(e) => setForm({ ...form, nama: e.target.value })}
                  required
                />
              </div>
              <div className="mk-field">
                <label className="mk-field-label">SKS</label>
                <input
                  className="mk-input"
                  type="number"
                  min={1}
                  max={12}
                  value={form.sks}
                  onChange={(e) => setForm({ ...form, sks: e.target.value })}
                  required
                />
              </div>
              <div className="mk-field">
                <label className="mk-field-label">Semester kurikulum</label>
                <input
                  className="mk-input"
                  type="number"
                  min={1}
                  max={14}
                  value={form.semester}
                  onChange={(e) => setForm({ ...form, semester: e.target.value })}
                  required
                />
              </div>
              <div className="mk-field">
                <label className="mk-field-label">Program studi</label>
                <select
                  className="mk-input"
                  value={form.prodiId}
                  onChange={(e) => setForm({ ...form, prodiId: e.target.value })}
                  required
                >
                  <option value="">Pilih program studi</option>
                  {prodis.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.kode} — {p.nama}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mk-field" style={{ marginTop: 14 }}>
              <label className="mk-field-label">Deskripsi singkat</label>
              <input
                className="mk-input"
                placeholder="Topik praktikum dan catatan pelaksanaan"
                value={form.deskripsi}
                onChange={(e) => setForm({ ...form, deskripsi: e.target.value })}
              />
            </div>

            <TeamFields
              team={teamFrom(form)}
              users={users}
              onChange={(patch) => setForm({ ...form, ...patch })}
              onUsersChange={(next) => setUsers(next)}
            />

            <div className="mk-section-head" style={{ marginTop: 22 }}>
              <div className="mk-section-title-row">
                <h3 className="mk-panel-title" style={{ margin: 0 }}>
                  Kelas &amp; jadwal praktikum
                </h3>
                <p className="mk-card-note">
                  Satu kelas berisi satu sesi praktikum rutin pada lab dan jam tertentu.
                </p>
              </div>
              <button type="button" className="mk-btn-secondary mk-btn-sm" onClick={addKelasRow}>
                <Icon name="plus" size={14} /> Tambah kelas
              </button>
            </div>

            <div style={{ display: "grid", gap: 12 }}>
              {formKelas.map((row, index) => (
                <div className="mk-kelas-box" key={index}>
                  <div className="mk-kelas-head">
                    <span className="mk-badge mk-badge-plain">Kelas {index + 1}</span>
                    {formKelas.length > 1 && (
                      <button
                        type="button"
                        className="mk-btn-ghost mk-btn-sm"
                        onClick={() => setFormKelas((rows) => rows.filter((_, i) => i !== index))}
                      >
                        Hapus baris
                      </button>
                    )}
                  </div>
                  <KelasFields
                    value={row}
                    labs={labs}
                    idPrefix={`new-${index}`}
                    onChange={(patch) => updateKelasRow(index, patch)}
                  />
                </div>
              ))}
            </div>

            <div className="mk-form-actions" style={{ marginTop: 18 }}>
              <button className="mk-btn-primary" type="submit" disabled={saving}>
                {saving ? "Menyimpan..." : "Simpan mata kuliah"}
              </button>
              <p className="mk-field-hint">
                Sistem menolak kelas yang bentrok dengan jadwal praktikum atau peminjaman lain pada lab dan jam yang
                sama.
              </p>
            </div>
          </form>
        </div>
      )}

      {/* ================= KELAS EDITOR MODAL ================= */}
      {kelasEditor && canManage && (
        <div
          className="mk-backdrop"
          style={{ zIndex: 80 }}
          onClick={() => setKelasEditor(null)}
        >
          <div
            className="mk-modal"
            role="dialog"
            aria-modal="true"
            aria-label={kelasEditor.mode === "create" ? "Tambah kelas" : "Ubah kelas"}
            style={{ maxWidth: 720, width: "100%", maxHeight: "92vh", overflow: "auto" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mk-card-head" style={{ padding: "18px 22px 0" }}>
              <div>
                <h3 className="mk-panel-title" style={{ margin: 0 }}>
                  {kelasEditor.mode === "create" ? "Tambah kelas" : "Ubah kelas"} — {kelasEditor.course.nama}
                </h3>
                <p className="mk-card-note">
                  Kelas otomatis memakai dosen dan asisten dari mata kuliah. Perubahan jadwal dicek bentroknya.
                </p>
              </div>
              <button className="mk-icon-btn" onClick={() => setKelasEditor(null)} aria-label="Tutup">
                <Icon name="close" size={15} />
              </button>
            </div>

            <form onSubmit={saveKelas} style={{ padding: "4px 22px 22px" }}>
              <KelasFields
                value={kelasForm}
                labs={labs}
                idPrefix="kelas-edit"
                onChange={(patch) => setKelasForm({ ...kelasForm, ...patch })}
              />
              <div className="mk-form-actions" style={{ marginTop: 18 }}>
                <button className="mk-btn-primary" type="submit" disabled={saving}>
                  {saving ? "Menyimpan..." : "Simpan kelas"}
                </button>
                <button type="button" className="mk-btn-secondary" onClick={() => setKelasEditor(null)}>
                  Batal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= FILTERS ================= */}
      <div className="mk-card mk-filter-card" style={{ marginTop: 16, padding: "14px 16px" }}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
          <div className="mk-field" style={{ flex: "1 1 260px", maxWidth: 420 }}>
            <label className="mk-field-label">Cari</label>
            <input
              className="mk-input"
              placeholder="Kode, nama, dosen, atau kelas"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="mk-field" style={{ flex: "0 0 180px" }}>
            <label className="mk-field-label">Status</label>
            <select className="mk-input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">Semua status</option>
              <option value="AKTIF">Aktif</option>
              <option value="NONAKTIF">Nonaktif</option>
            </select>
          </div>
          <div className="mk-field" style={{ flex: "0 0 220px" }}>
            <label className="mk-field-label">Program studi</label>
            <select className="mk-input" value={prodiFilter} onChange={(e) => setProdiFilter(e.target.value)}>
              <option value="">Semua prodi</option>
              {prodis.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.kode} — {p.nama}
                </option>
              ))}
              <option value={NO_PRODI}>Tanpa prodi</option>
            </select>
          </div>
          <span className="mk-badge mk-badge-muted" style={{ marginLeft: "auto", marginBottom: 10 }}>
            {visible.length} dari {courses.length} mata kuliah
          </span>
        </div>

        {canManage && prodis.length > 0 && (
          <div className="mk-bulk-bar">
            <div className="mk-field">
              <label className="mk-field-label">Atur prodi cepat</label>
              <select
                className="mk-input"
                value={bulkProdi}
                onChange={(e) => setBulkProdi(e.target.value)}
                disabled={bulkSaving}
              >
                <option value="">Pilih program studi…</option>
                {prodis.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.kode} — {p.nama}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              className="mk-btn-primary mk-btn-sm"
              onClick={applyBulkProdi}
              disabled={bulkSaving || !bulkProdi}
            >
              {bulkSaving ? "Menyimpan…" : `Terapkan ke ${visible.length} mata kuliah`}
            </button>
            <span className="mk-bulk-note">
              Berlaku untuk mata kuliah yang sedang tampil (sesuai filter).
            </span>
          </div>
        )}
      </div>

      {/* ================= CARDS GRID ================= */}
      {loading ? (
        <div className="mk-course-grid" style={{ marginTop: 16 }}>
          {[0, 1, 2].map((i) => (
            <div className="mk-skeleton-card" key={i}>
              <div className="mk-skeleton" style={{ width: "40%", height: 10 }} />
              <div className="mk-skeleton" style={{ width: "75%", height: 24, marginTop: 14 }} />
              <div className="mk-skeleton" style={{ height: 96, marginTop: 16 }} />
            </div>
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="mk-card mk-empty-card" style={{ marginTop: 16 }}>
          <div className="mk-empty">
            <div className="mk-empty-icon">
              <Icon name="book" size={30} />
            </div>
            <p className="mk-empty-title">Belum ada mata kuliah yang cocok</p>
            <p className="mk-empty-text">
              {courses.length === 0
                ? "Tambahkan mata kuliah praktikum beserta dosen, instruktur, asisten, dan kelas jadwalnya."
                : "Ubah kata kunci atau filter status untuk melihat mata kuliah lain."}
            </p>
          </div>
        </div>
      ) : (
        <div className="mk-course-grid" style={{ marginTop: 16 }}>
          {visible.map((course) => {
            const asistenCount = (course.asisten || []).length;
            const dosenNama = course.dosen?.nama || "Belum ditentukan";
            const isAktif = course.status === "AKTIF";
            return (
              <article
                className={`mk-course-card ${isAktif ? "" : "mk-course-card-nonaktif"}`}
                key={course.id}
                onClick={() => setDetailCourse(course)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setDetailCourse(course);
                  }
                }}
              >
                <div className="mk-course-head">
                  <div className="mk-course-top">
                    <span className="mk-course-kode">{course.kode}</span>
                    <span className={`mk-badge ${isAktif ? "mk-badge-success" : "mk-badge-muted"}`}>
                      {isAktif ? "Aktif" : "Nonaktif"}
                    </span>
                  </div>
                  <h2 className="mk-course-name">{course.nama}</h2>
                  <div className="mk-course-chips">
                    <span className={`mk-course-prodi ${course.prodi ? "" : "mk-course-prodi-empty"}`}>
                      <Icon name="prodi" size={12} />
                      {course.prodi ? `${course.prodi.kode} · ${course.prodi.nama}` : "Prodi belum diatur"}
                    </span>
                    <span className="mk-course-meta">
                      {course.sks} SKS · Semester {course.semester}
                    </span>
                  </div>
                  <div className="mk-course-team">
                    <span className="mk-team-role">Dosen</span>
                    <span className="mk-team-nama">{dosenNama}</span>
                    {asistenCount > 0 && (
                      <span className="mk-team-asisten">+{asistenCount} asisten</span>
                    )}
                  </div>
                  <div className="mk-course-bottom">
                    <span className="mk-course-kelas-count">
                      {(course.kelas?.length || 0)} kelas
                    </span>
                    <span className="mk-course-open">
                      <Icon name="chevron" size={13} /> Detail
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* ================= DETAIL MODAL ================= */}
      {detailCourse && (
        <>
          <div
            className="mk-backdrop"
            onClick={() => setDetailCourse(null)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setDetailCourse(null);
            }}
            tabIndex={-1}
          >
            <div
              className="mk-modal"
              style={{
                maxWidth: 900,
                width: "100%",
                padding: 0,
                position: "relative",
                maxHeight: "92vh",
                overflow: "hidden",
                display: "flex",
                flexDirection: "column",
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal header */}
              <div
                className="mk-modal-head"
                style={{
                  background: `linear-gradient(135deg, var(--petrol), var(--petrol-600))`,
                  color: "#fff",
                  padding: "20px 24px 16px",
                  borderRadius: "20px 20px 0 0",
                  position: "relative",
                  overflow: "hidden",
                }}
              >
                <div
                  className="mk-modal-head-glow"
                  style={{
                    position: "absolute",
                    top: -40,
                    right: -40,
                    width: 120,
                    height: 120,
                    background: "rgba(255,255,255,0.12)",
                    borderRadius: "50%",
                    filter: "blur(24px)",
                    pointerEvents: "none",
                  }}
                />
                <button
                  className="mk-modal-close"
                  onClick={() => setDetailCourse(null)}
                  aria-label="Tutup"
                  style={{
                    position: "absolute",
                    top: 12,
                    right: 16,
                    zIndex: 5,
                    width: 32,
                    height: 32,
                    borderRadius: "8px",
                    background: "rgba(255,255,255,0.15)",
                    border: "1px solid rgba(255,255,255,0.25)",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                    backdropFilter: "blur(4px)",
                  }}
                >
                  <Icon name="close" size={16} />
                </button>
                <div style={{ zIndex: 5, position: "relative" }}>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 4 }}>
                    <span className="mk-badge mk-badge-light" style={{ color: "var(--petrol-600)", background: "rgba(255,255,255,0.2)" }}>
                      {detailCourse.kode}
                    </span>
                    <span
                      className={`mk-badge ${detailCourse.status === "AKTIF" ? "mk-badge-success-light" : "mk-badge-muted-light"}`}
                      style={{
                        color:
                          detailCourse.status === "AKTIF"
                            ? "#a7f3d0"
                            : "rgba(255,255,255,0.7)",
                        background: detailCourse.status === "AKTIF"
                          ? "rgba(34,197,94,0.2)"
                          : "rgba(255,255,255,0.15)",
                      }}
                    >
                      {detailCourse.status === "AKTIF" ? "Aktif" : "Nonaktif"}
                    </span>
                  </div>
                  <h2 className="mk-modal-title" style={{ margin: 0, fontSize: 24, letterSpacing: "-0.02em" }}>
                    {detailCourse.nama}
                  </h2>
                  <p className="mk-modal-sub">
                    {detailCourse.sks} SKS · Semester {detailCourse.semester}
                    {detailCourse.prodi && (
                      <>
                        ·{" "}
                        <span style={{ color: "var(--petrol-600)", fontWeight: 600 }}>
                          {detailCourse.prodi.kode} — {detailCourse.prodi.nama}
                        </span>
                      </>
                    )}
                  </p>
                </div>
              </div>

              {/* Modal body */}
              <div className="mk-modal-body" style={{ padding: "20px 24px", overflowY: "auto", flex: 1 }}>
                <div className="mk-section" style={{ marginBottom: 18 }}>
                  <div className="mk-section-title">Program studi</div>
                  {canManage ? (
                    <select
                      className="mk-input"
                      style={{ maxWidth: 380 }}
                      value={detailCourse.prodiId || ""}
                      onChange={(e) => quickSetProdi(detailCourse, e.target.value)}
                    >
                      <option value="">Belum diatur</option>
                      {prodis.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.kode} — {p.nama}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="mk-desc">
                      {detailCourse.prodi
                        ? `${detailCourse.prodi.kode} — ${detailCourse.prodi.nama}`
                        : "Belum diatur"}
                    </p>
                  )}
                  <p className="mk-field-hint" style={{ marginTop: 6 }}>
                    Perubahan prodi langsung tersimpan.
                  </p>
                </div>

                {detailCourse.deskripsi && (
                  <div className="mk-section" style={{ marginBottom: 18 }}>
                    <div className="mk-section-title">Deskripsi</div>
                    <p
                      className="mk-desc"
                      style={{ fontSize: 14, color: "var(--ink-soft)", whiteSpace: "pre-wrap", lineHeight: 1.6 }}
                    >
                      {detailCourse.deskripsi}
                    </p>
                  </div>
                )}

                <div className="mk-section" style={{ marginBottom: 18 }}>
                  <div className="mk-section-title">Tim pengajar</div>
                  <div className="mk-team-grid">
                    <div className="mk-team-card">
                      <div className="mk-team-avatar petrol">D</div>
                      <div className="mk-team-info">
                        <div className="mk-team-label">Dosen pengampu</div>
                        <div className="mk-team-value">{detailCourse.dosen?.nama || "Belum ditentukan"}</div>
                      </div>
                    </div>
                    <div className="mk-team-card">
                      <div className="mk-team-avatar signal">I</div>
                      <div className="mk-team-info">
                        <div className="mk-team-label">Instruktur</div>
                        <div className="mk-team-value">{detailCourse.instruktur?.nama || "Belum ditentukan"}</div>
                      </div>
                    </div>
                  </div>
                  {(detailCourse.asisten || []).length > 0 && (
                    <div className="mk-team-asisten-row" style={{ marginTop: 10 }}>
                      <div className="mk-team-label" style={{ fontSize: 12, marginBottom: 6 }}>
                        Asisten dosen
                      </div>
                      <div className="mk-chip-row">
                        {(detailCourse.asisten || []).map((a: any) => (
                          <span key={a.id} className="mk-chip">
                            {a.nama}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {(canManage || (detailCourse.kelas || []).length > 0) && (
                  <div className="mk-section" style={{ marginBottom: 18 }}>
                    <div className="mk-section-head" style={{ marginBottom: 8 }}>
                      <div className="mk-section-title" style={{ margin: 0 }}>
                        Kelas &amp; jadwal
                      </div>
                      {canManage && (
                        <button
                          type="button"
                          className="mk-btn-secondary mk-btn-sm"
                          onClick={() => openCreateKelas(detailCourse)}
                        >
                          <Icon name="plus" size={13} /> Tambah kelas
                        </button>
                      )}
                    </div>
                    {(detailCourse.kelas || []).length === 0 ? (
                      <p className="mk-field-hint" style={{ margin: 0 }}>
                        Belum ada kelas. Tambahkan kelas beserta lab dan jadwalnya.
                      </p>
                    ) : (
                      <div className="mk-kelas-list">
                        {(detailCourse.kelas || []).map((kelas: any) => (
                          <div key={kelas.id} className="mk-kelas-row">
                            <div className="mk-kelas-info">
                              <div style={{ fontWeight: 600, color: "var(--ink)" }}>Kelas {kelas.kelas}</div>
                              <div
                                style={{
                                  fontSize: 12.5,
                                  color: "var(--ink-soft)",
                                  marginTop: 2,
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 6,
                                }}
                              >
                                <span>{HARI[kelas.hari]} · {kelas.jamMulai}–{kelas.jamSelesai}</span>
                                <span className="mk-dot">·</span>
                                <span>{kelas.lab?.kode || "Lab"}</span>
                                <span className="mk-dot">·</span>
                                <span>{kelas.semester}</span>
                              </div>
                            </div>
                            <div className="mk-kelas-range">
                              {new Date(kelas.tanggalMulai).toLocaleDateString("id-ID", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })} –{" "}
                              {new Date(kelas.tanggalSelesai).toLocaleDateString("id-ID", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })}
                            </div>
                            {canManage && (
                              <div className="mk-kelas-actions">
                                <button
                                  type="button"
                                  className="mk-btn-ghost mk-btn-sm"
                                  onClick={() => openEditKelas(detailCourse, kelas)}
                                >
                                  Ubah
                                </button>
                                <button
                                  type="button"
                                  className="mk-btn-danger mk-btn-sm"
                                  onClick={() => removeKelas(detailCourse, kelas)}
                                >
                                  Hapus
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {canManage && (
                  <>
                    <div
                      className="mk-section"
                      style={{
                        marginTop: 16,
                        borderTop: "1px solid var(--line)",
                        paddingTop: 14,
                        marginBottom: 0,
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                        <h4 style={{ margin: 0, fontSize: 15, color: "var(--ink)" }}>Edit data mata kuliah</h4>
                        <button
                          type="button"
                          className="mk-btn-ghost mk-btn-sm"
                          onClick={() => openEdit(detailCourse)}
                        >
                          <Icon name="chevron" size={13} /> Form edit
                        </button>
                      </div>

                      {editCourse?.id === detailCourse.id && (
                        <div style={{ marginTop: 10 }}>
                          <form onSubmit={saveEdit}>
                            <div className="mk-form-grid" style={{ gap: 10 }}>
                              <div className="mk-field">
                                <label className="mk-field-label">Kode</label>
                                <input
                                  className="mk-input"
                                  value={editForm.kode}
                                  onChange={(e) => setEditForm({ ...editForm, kode: e.target.value })}
                                  required
                                />
                              </div>
                              <div className="mk-field">
                                <label className="mk-field-label">Nama mata kuliah</label>
                                <input
                                  className="mk-input"
                                  value={editForm.nama}
                                  onChange={(e) => setEditForm({ ...editForm, nama: e.target.value })}
                                  required
                                />
                              </div>
                              <div className="mk-field">
                                <label className="mk-field-label">Program studi</label>
                                <select
                                  className="mk-input"
                                  value={editForm.prodiId}
                                  onChange={(e) => setEditForm({ ...editForm, prodiId: e.target.value })}
                                  required
                                >
                                  <option value="">Pilih program studi</option>
                                  {prodis.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.kode} — {p.nama}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                            <div className="mk-form-grid" style={{ gap: 10, marginTop: 10 }}>
                              <div className="mk-field">
                                <label className="mk-field-label">SKS</label>
                                <input
                                  className="mk-input"
                                  type="number"
                                  min={1}
                                  max={12}
                                  value={editForm.sks}
                                  onChange={(e) => setEditForm({ ...editForm, sks: e.target.value })}
                                  required
                                />
                              </div>
                              <div className="mk-field">
                                <label className="mk-field-label">Semester kurikulum</label>
                                <input
                                  className="mk-input"
                                  type="number"
                                  min={1}
                                  max={14}
                                  value={editForm.semester}
                                  onChange={(e) => setEditForm({ ...editForm, semester: e.target.value })}
                                  required
                                />
                              </div>
                            </div>
                            <div className="mk-field" style={{ marginTop: 10 }}>
                              <label className="mk-field-label">Deskripsi singkat</label>
                              <input
                                className="mk-input"
                                value={editForm.deskripsi}
                                onChange={(e) => setEditForm({ ...editForm, deskripsi: e.target.value })}
                              />
                            </div>
                            <div className="mk-field" style={{ marginTop: 10 }}>
                              <label className="mk-field-label">Status</label>
                              <select
                                className="mk-input"
                                value={editStatus}
                                onChange={(e) => setEditStatus(e.target.value)}
                              >
                                <option value="AKTIF">Aktif</option>
                                <option value="NONAKTIF">Nonaktif</option>
                              </select>
                            </div>
                            <div className="mk-field" style={{ marginTop: 10 }}>
                              <TeamFields
                                team={teamFrom(editForm)}
                                users={users}
                                onChange={(patch) => setEditForm({ ...editForm, ...patch })}
                                onUsersChange={(next) => setUsers(next)}
                              />
                            </div>
                            <div className="mk-form-actions" style={{ marginTop: 14, display: "flex", gap: 8, justifyContent: "flex-end" }}>
                              <button type="button" className="mk-btn-ghost mk-btn-sm" onClick={() => setEditCourse(null)}>
                                Batal
                              </button>
                              <button className="mk-btn-primary" type="submit" disabled={saving}>
                                {saving ? "Menyimpan…" : "Simpan perubahan"}
                              </button>
                              <button
                                type="button"
                                className="mk-btn-danger mk-btn-sm"
                                onClick={() => { remove(detailCourse); setDetailCourse(null); }}
                              >
                                Hapus
                              </button>
                            </div>
                          </form>
                        </div>
                      )}
                    </div>
                  </>
                )}

                <div style={{ marginTop: 16, display: "flex", justifyContent: "flex-end" }}>
                  <button
                    type="button"
                    className="mk-btn-secondary"
                    onClick={() => setDetailCourse(null)}
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}

/* --------------------------------------------------------------- subkomponen */

function initials(name?: string) {
  if (!name) return "?";
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
}

function TeamFields({
  team,
  users,
  onChange,
  onUsersChange,
}: {
  team: Team;
  users: any[];
  onChange: (patch: Partial<Team>) => void;
  onUsersChange: (next: any[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [tipe, setTipe] = useState("DOSEN");
  const [nama, setNama] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const dosen = users.filter(
    (u) => u.subRoles?.includes("DOSEN") || ["COORDINATOR", "ADMIN_SYSTEM"].includes(u.role),
  );
  const instruktur = users.filter(
    (u) => u.role === "INSTRUKTUR" || u.subRoles?.includes("INSTRUKTUR"),
  );
  const asisten = users.filter(
    (u) => u.role === "ASISTEN_DOSEN" || u.subRoles?.includes("ASISTEN_DOSEN"),
  );

  function toggleAsisten(id: string) {
    onChange({
      asistenIds: team.asistenIds.includes(id)
        ? team.asistenIds.filter((x) => x !== id)
        : [...team.asistenIds, id],
    });
  }

  async function addPersonel(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const user = await api<any>("/courses/personel", {
        method: "POST",
        body: { nama, email, tipe },
      });
      onUsersChange([user, ...users]);
      if (tipe === "DOSEN") onChange({ dosenId: user.id });
      else if (tipe === "INSTRUKTUR") onChange({ instrukturId: user.id });
      else onChange({ asistenIds: [...team.asistenIds, user.id] });
      setNama("");
      setEmail("");
      setNote(`${user.nama} ditambahkan dengan kata sandi awal Labops123.`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mk-team-fields">
      <div className="mk-form-row" style={{ marginTop: 16 }}>
        <div className="mk-field">
          <label className="mk-field-label">Dosen pengampu</label>
          <select className="mk-input" value={team.dosenId} onChange={(e) => onChange({ dosenId: e.target.value })}>
            <option value="">Belum ditentukan</option>
            {dosen.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nama}
              </option>
            ))}
          </select>
        </div>
        <div className="mk-field">
          <label className="mk-field-label">Instruktur</label>
          <select
            className="mk-input"
            value={team.instrukturId}
            onChange={(e) => onChange({ instrukturId: e.target.value })}
          >
            <option value="">Belum ditentukan</option>
            {instruktur.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nama}
              </option>
            ))}
          </select>
          {instruktur.length === 0 && <span className="mk-field-hint">Belum ada instruktur terdaftar.</span>}
        </div>
      </div>

      <div className="mk-field" style={{ marginTop: 16 }}>
        <label className="mk-field-label">Asisten dosen</label>
        {asisten.length === 0 ? (
          <span className="mk-field-hint">Belum ada asisten dosen terdaftar.</span>
        ) : (
          <div className="mk-chip-row">
            {asisten.map((u) => (
              <button
                type="button"
                key={u.id}
                className={`mk-chip ${team.asistenIds.includes(u.id) ? "mk-chip-active" : ""}`}
                onClick={() => toggleAsisten(u.id)}
                aria-pressed={team.asistenIds.includes(u.id)}
              >
                {u.nama}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mk-personel-box">
        <button type="button" className="mk-btn-secondary mk-btn-sm" onClick={() => setOpen((v) => !v)}>
          <Icon name={open ? "close" : "plus"} size={14} /> {open ? "Tutup personel baru" : "Tambah personel baru"}
        </button>
        {open && (
          <form className="mk-personel-form" onSubmit={addPersonel}>
            <div className="mk-field">
              <label className="mk-field-label">Tipe</label>
              <select className="mk-input" value={tipe} onChange={(e) => setTipe(e.target.value)}>
                <option value="DOSEN">Dosen</option>
                <option value="INSTRUKTUR">Instruktur</option>
                <option value="ASISTEN_DOSEN">Asisten dosen</option>
              </select>
            </div>
            <div className="mk-field">
              <label className="mk-field-label">Nama</label>
              <input
                className="mk-input"
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                required
              />
            </div>
            <div className="mk-field">
              <label className="mk-field-label">Email</label>
              <input
                className="mk-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="mk-field" style={{ marginTop: 8 }}>
              <button className="mk-btn-primary" type="submit" disabled={busy}>
                {busy ? "Menyimpan..." : "Simpan personel"}
              </button>
            </div>
          </form>
        )}
        <p className="mk-field-hint">
          Personel baru dibuat sebagai akun pengguna dengan sub-peran sesuai tipe dan kata sandi awal Labops123.
        </p>
        {note && <p className="mk-field-hint mk-field-note">{note}</p>}
        {error && <p className="mk-field-error">{error}</p>}
      </div>
    </div>
  );
}

function KelasFields({
  value,
  onChange,
  labs,
  idPrefix,
}: {
  value: KelasForm;
  onChange: (patch: Partial<KelasForm>) => void;
  labs: any[];
  idPrefix: string;
}) {
  return (
    <div className="mk-kelas-fields">
      <div className="mk-form-row">
        <div className="mk-field">
          <label className="mk-field-label" htmlFor={`${idPrefix}-nama`}>
            Kelas
          </label>
          <input
            id={`${idPrefix}-nama`}
            className="mk-input"
            placeholder="A"
            value={value.nama}
            onChange={(e) => onChange({ nama: e.target.value })}
            required
          />
        </div>
        <div className="mk-field">
          <label className="mk-field-label" htmlFor={`${idPrefix}-lab`}>
            Lab
          </label>
          <select
            id={`${idPrefix}-lab`}
            className="mk-input"
            value={value.labId}
            onChange={(e) => onChange({ labId: e.target.value })}
          >
            <option value="">Pilih lab</option>
            {labs.map((lab) => (
              <option key={lab.id} value={lab.id}>
                {lab.kode} — {labDisplayName(lab.nama, lab.kode)}
              </option>
            ))}
          </select>
        </div>
        <div className="mk-field">
          <label className="mk-field-label" htmlFor={`${idPrefix}-hari`}>
            Hari
          </label>
          <select
            id={`${idPrefix}-hari`}
            className="mk-input"
            value={value.hari}
            onChange={(e) => onChange({ hari: Number(e.target.value) })}
          >
            {HARI.map((hari, index) => (
              <option key={hari} value={index}>
                {hari}
              </option>
            ))}
          </select>
        </div>
        <div className="mk-field">
          <label className="mk-field-label" htmlFor={`${idPrefix}-mulai`}>
            Jam mulai
          </label>
          <input
            id={`${idPrefix}-mulai`}
            className="mk-input"
            type="time"
            value={value.jamMulai}
            onChange={(e) => onChange({ jamMulai: e.target.value })}
            required
          />
        </div>
        <div className="mk-field">
          <label className="mk-field-label" htmlFor={`${idPrefix}-selesai`}>
            Jam selesai
          </label>
          <input
            id={`${idPrefix}-selesai`}
            className="mk-input"
            type="time"
            value={value.jamSelesai}
            onChange={(e) => onChange({ jamSelesai: e.target.value })}
            required
          />
        </div>
        <div className="mk-field">
          <label className="mk-field-label" htmlFor={`${idPrefix}-tanggal-mulai`}>
            Tanggal mulai
          </label>
          <input
            id={`${idPrefix}-tanggal-mulai`}
            className="mk-input"
            type="date"
            value={value.tanggalMulai}
            onChange={(e) => onChange({ tanggalMulai: e.target.value })}
            required
          />
        </div>
        <div className="mk-field">
          <label className="mk-field-label" htmlFor={`${idPrefix}-tanggal-selesai`}>
            Tanggal selesai
          </label>
          <input
            id={`${idPrefix}-tanggal-selesai`}
            className="mk-input"
            type="date"
            value={value.tanggalSelesai}
            onChange={(e) => onChange({ tanggalSelesai: e.target.value })}
            required
          />
        </div>
        <div className="mk-field">
          <label className="mk-field-label" htmlFor={`${idPrefix}-semester`}>
            Semester akademik
          </label>
          <input
            id={`${idPrefix}-semester`}
            className="mk-input"
            placeholder="2026/2027 Ganjil"
            value={value.semester}
            onChange={(e) => onChange({ semester: e.target.value })}
            required
          />
        </div>
      </div>
    </div>
  );
}
