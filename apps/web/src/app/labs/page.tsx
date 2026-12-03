"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, uploadFile, fileUrl, withPeriode, getSelectedPeriodeId } from "@/lib/api";
import { Icon } from "@/components/Icon";
import { Modal, useConfirm } from "@/components/Modal";
import { labDisplayName, labRoom } from "@/lib/lab-label";

const EMPTY = { kode: "", nama: "", kapasitas: 30, lokasi: "", foto: "" };

export default function LabsPage() {
  const [labs, setLabs] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [inventory, setInventory] = useState<any[]>([]);
  const [me, setMe] = useState<any>(null);
  const [form, setForm] = useState<any>(EMPTY);
  const [showForm, setShowForm] = useState(false);
  const [msg, setMsg] = useState<{ type: string; text: string } | null>(null);
  const [editLab, setEditLab] = useState<any>(null);
  const [editForm, setEditForm] = useState<any>({});
  const [editMsg, setEditMsg] = useState<{ type: string; text: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const { confirm, dialog: confirmDialog } = useConfirm();

  const isAdmin = me?.role === "ADMIN_SYSTEM";
  const canManageLab = ["ADMIN_SYSTEM", "COORDINATOR"].includes(me?.role);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const per = withPeriode({});
      const labsUrl = "/labs" + (Object.keys(per).length ? "?" + new URLSearchParams(per as Record<string, string>).toString() : "");
      const [labList, sched, meRes] = await Promise.all([
        api<any[]>(labsUrl),
        api<any[]>("/schedules").catch(() => []),
        api<{ user: any }>("/auth/me"),
      ]);
      setLabs(labList);
      setSchedules(sched);
      setMe(meRes.user);
      if (["ADMIN_SYSTEM", "COORDINATOR"].includes(meRes.user.role)) {
        setInventory(await api<any[]>("/inventory").catch(() => []));
      }
    } catch (e: any) {
      setMsg({ type: "danger", text: e.message });
    } finally {
      setLoading(false);
    }
  }, [getSelectedPeriodeId()]);

  useEffect(() => {
    load();
  }, [load]);

  // Muat ulang lab saat periode diganti dari sidebar
  useEffect(() => {
    const handler = () => load();
    window.addEventListener("labops:periode-changed", handler);
    return () => window.removeEventListener("labops:periode-changed", handler);
  }, [load]);

  const stats = useMemo(() => {
    const map: Record<string, { sessions: number; assets: number; broken: number }> = {};
    for (const l of labs) map[l.id] = { sessions: 0, assets: 0, broken: 0 };
    for (const s of schedules) if (map[s.labId]) map[s.labId].sessions += 1;
    for (const it of inventory) {
      if (!map[it.labId]) continue;
      map[it.labId].assets += 1;
      if (it.kondisi === "RUSAK" || it.kondisi === "PERLU_PERAWATAN") map[it.labId].broken += 1;
    }
    return map;
  }, [labs, schedules, inventory]);

  async function uploadPhoto(file: File) {
    const data = await uploadFile(file);
    return data.url;
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      let fotoUrl = form.foto;
      if (form._fotoFile) {
        fotoUrl = await uploadPhoto(form._fotoFile);
      }
      await api("/labs", { method: "POST", body: { ...form, foto: fotoUrl || undefined, kapasitas: Number(form.kapasitas) } });
      setForm(EMPTY);
      setShowForm(false);
      load();
    } catch (err: any) {
      setMsg({ type: "danger", text: err.message });
    }
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editLab) return;
    setEditMsg(null);
    try {
      let fotoUrl = editForm.foto;
      if (editForm._fotoFile) {
        fotoUrl = await uploadPhoto(editForm._fotoFile);
      }
      const body: any = {
        kode: editForm.kode,
        nama: editForm.nama,
        kapasitas: Number(editForm.kapasitas),
        lokasi: editForm.lokasi,
        status: editForm.status,
      };
      if (fotoUrl) body.foto = fotoUrl;
      await api(`/labs/${editLab.id}`, { method: "PUT", body });
      setEditMsg({ type: "success", text: `Data ${editLab.kode} diperbarui.` });
      // Tunggu sebentar agar pesan sukses terbaca sebelum tutup modal
      setTimeout(() => {
        setEditLab(null);
        load();
      }, 800);
    } catch (err: any) {
      setEditMsg({ type: "danger", text: err?.message || "Gagal menyimpan perubahan." });
    }
  }

  async function remove(lab: any) {
    const ok = await confirm({
      title: "Nonaktifkan lab",
      message: `Nonaktifkan ${lab.kode}? Riwayat jadwal dan aset tetap tersimpan.`,
      confirmLabel: "Nonaktifkan",
    });
    if (!ok) return;
    try {
      await api(`/labs/${lab.id}`, { method: "DELETE" });
      setMsg({ type: "success", text: `${lab.kode} dinonaktifkan.` });
      load();
    } catch (err: any) {
      setMsg({ type: "danger", text: err.message });
    }
  }

  const totalKapasitas = labs.reduce((sum, l) => sum + (l.kapasitas || 0), 0);
  const totalSesi = schedules.length;
  const totalAset = inventory.length;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Manajemen Lab</h1>
          <p className="page-subtitle">Kapasitas, lokasi, dan status setiap laboratorium.</p>
        </div>
        {canManageLab && (
          <div className="page-actions">
            <button className="btn" onClick={() => setShowForm((v) => !v)}>
              <Icon name={showForm ? "close" : "plus"} size={16} /> {showForm ? "Tutup form" : "Tambah lab"}
            </button>
          </div>
        )}
      </div>

      {msg && (
        <div className={`alert alert-${msg.type}`} role="status">
          {msg.text}
        </div>
      )}

      <div className="ops-strip reveal">
        <div className="ops-stat">
          <span className="ops-stat-label">
            <Icon name="lab" size={14} /> Lab aktif
          </span>
          <span className="ops-stat-value">{labs.filter((l) => l.status === "AKTIF").length}</span>
          <span className="ops-stat-note">dari {labs.length} lab terdaftar</span>
        </div>
        <div className="ops-stat">
          <span className="ops-stat-label">
            <Icon name="users" size={14} /> Total kapasitas
          </span>
          <span className="ops-stat-value">{totalKapasitas}</span>
          <span className="ops-stat-note">kursi praktikum</span>
        </div>
        <div className="ops-stat">
          <span className="ops-stat-label">
            <Icon name="calendar" size={14} /> Sesi terjadwal
          </span>
          <span className="ops-stat-value">{totalSesi}</span>
          <span className="ops-stat-note">semester aktif</span>
        </div>
        <div className="ops-stat">
          <span className="ops-stat-label">
            <Icon name="inventory" size={14} /> Aset tercatat
          </span>
          <span className="ops-stat-value">{totalAset}</span>
          <span className="ops-stat-note">inventaris aktif</span>
        </div>
      </div>

      {showForm && canManageLab && (
        <div className="card reveal" style={{ marginBottom: 16 }}>
          <div className="card-head">
            <div>
              <h2 className="card-title">Lab baru</h2>
              <p className="card-note">Isi data laboratorium untuk dikelola.</p>
            </div>
          </div>
          <form onSubmit={create} className="form-row">
            <div className="field">
              <label htmlFor="lab-kode">Kode</label>
              <input id="lab-kode" className="input" placeholder="C301" value={form.kode} onChange={(e) => setForm({ ...form, kode: e.target.value })} required />
            </div>
            <div className="field">
              <label htmlFor="lab-nama">Nama lab</label>
              <input id="lab-nama" className="input" placeholder="Lab Pemrograman" value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} required />
            </div>
            <div className="field">
              <label htmlFor="lab-kapasitas">Kapasitas</label>
              <input id="lab-kapasitas" className="input" type="number" min={1} value={form.kapasitas} onChange={(e) => setForm({ ...form, kapasitas: Number(e.target.value) })} required />
            </div>
            <div className="field">
              <label htmlFor="lab-lokasi">Lokasi</label>
              <input id="lab-lokasi" className="input" placeholder="Gedung C, lantai 3" value={form.lokasi} onChange={(e) => setForm({ ...form, lokasi: e.target.value })} required />
            </div>
            <div className="field">
              <label htmlFor="lab-foto">Foto lab</label>
              <input id="lab-foto" type="file" accept="image/*" onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) setForm({ ...form, _fotoFile: file });
              }} />
              {form._fotoFile && (
                <p className="field-hint" style={{ marginTop: 4 }}>{form._fotoFile.name} · {(form._fotoFile.size / 1024).toFixed(1)} KB</p>
              )}
            </div>
            <div className="field" style={{ justifyContent: "flex-end" }}>
              <button className="btn" type="submit">
                Simpan lab
              </button>
            </div>
          </form>
        </div>
      )}

      {loading ? (
        <div className="stat-grid">
          {[0, 1, 2].map((i) => (
            <div key={i} className="stat-card">
              <div className="skeleton" style={{ width: "40%" }} />
              <div className="skeleton" style={{ width: "70%", height: 22, marginTop: 12 }} />
            </div>
          ))}
        </div>
      ) : (
        <div className="lab-grid">
          {labs.length === 0 ? (
            <div className="lab-card-empty">
              <Icon name="lab" size={26} />
              <p className="lab-card-empty-title">Belum ada lab terdaftar</p>
              <p className="lab-card-empty-text">
                {canManageLab
                  ? "Tambahkan ruang praktikum pertama agar jadwal dan inventaris dapat dikelola."
                  : "Hubungi koordinator untuk menambahkan ruang praktikum."}
              </p>
            </div>
          ) : (
            labs.map((lab) => {
              const st = stats[lab.id] || { sessions: 0, assets: 0, broken: 0 };
              const namaLab = labDisplayName(lab.nama, lab.kode);
              const ruangLab = labRoom(lab.nama, lab.lokasi);
              return (
                <article className={`lab-card-enhanced ${lab.status === "NONAKTIF" ? "status-nonaktif" : ""}`} key={lab.id}>
                  <div className="lab-card-header">
                    <div className="lab-card-identity">
                      <span className="lab-card-kode">{lab.kode}</span>
                      <h2 className="lab-card-name">{namaLab}</h2>
                      <p className="lab-card-subtitle">{ruangLab}</p>
                    </div>
                    <span className={`badge ${lab.status === "AKTIF" ? "badge-success" : "badge-muted"}`}>
                      {lab.status === "AKTIF" ? "Aktif" : "Nonaktif"}
                    </span>
                  </div>

                  {lab.foto ? (
                    <img
                      src={fileUrl(lab.foto)}
                      alt={`Foto ${namaLab} - ${ruangLab}`}
                      className="lab-card-image"
                    />
                  ) : (
                    <div className="lab-card-image lab-card-image-fallback" role="img" aria-label={`Placeholder ${lab.kode}`}>
                      <Icon name="lab" size={28} />
                      <span>{lab.kode}</span>
                    </div>
                  )}

                  <div className="lab-card-body">
                    <div className="lab-card-meta">
                      <span>
                        <Icon name="lab" size={12} className="icon-inline" />
                        {ruangLab}
                      </span>
                      <span className="meta-divider"></span>
                      <span>{lab.kapasitas} kursi</span>
                      <span className="meta-divider"></span>
                      <span>{st.sessions} sesi</span>
                    </div>

                    <div className="lab-card-stats">
                      <div>
                        <span className="lab-card-stat-label">Aset tercatat</span>
                        <strong className="num">{st.assets}</strong>
                      </div>
                      <div>
                        <span className="lab-card-stat-label">Bermasalah</span>
                        <strong className={`num ${st.broken ? "is-alert" : ""}`}>{st.broken}</strong>
                      </div>
                    </div>

                    {canManageLab && (
                      <div className="lab-card-actions">
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setEditMsg(null);
                            setEditLab(lab);
                            setEditForm({ kode: lab.kode, nama: lab.nama, kapasitas: lab.kapasitas, lokasi: lab.lokasi, status: lab.status, foto: lab.foto || "" });
                          }}
                        >
                          Ubah
                        </button>
                        <button className="btn btn-danger btn-sm" onClick={() => remove(lab)}>
                          Nonaktifkan
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {editLab && (
        <Modal
          open
          onClose={() => setEditLab(null)}
          title={`Ubah ${editLab.kode}`}
          eyebrow="Data lab"
          subtitle="Kode lab dapat diubah, namun pastikan kode baru belum digunakan oleh lab lain."
          footer={
            <button type="submit" form="lab-edit-form" className="btn">
              Simpan perubahan
            </button>
          }
        >
          {editMsg && (
            <div className={`alert alert-${editMsg.type}`} role="status" style={{ marginBottom: 12 }}>
              {editMsg.text}
            </div>
          )}
          <form id="lab-edit-form" onSubmit={saveEdit} className="form-row">
            <div className="field">
              <label htmlFor="edit-kode">Kode lab</label>
              <input id="edit-kode" data-autofocus className="input" value={editForm.kode} onChange={(e) => setEditForm({ ...editForm, kode: e.target.value })} required />
            </div>
            <div className="field">
              <label htmlFor="edit-nama">Nama</label>
              <input id="edit-nama" className="input" value={editForm.nama} onChange={(e) => setEditForm({ ...editForm, nama: e.target.value })} required />
            </div>
            <div className="field">
              <label htmlFor="edit-kapasitas">Kapasitas</label>
              <input id="edit-kapasitas" className="input" type="number" min={1} value={editForm.kapasitas} onChange={(e) => setEditForm({ ...editForm, kapasitas: e.target.value })} required />
            </div>
            <div className="field">
              <label htmlFor="edit-lokasi">Lokasi</label>
              <input id="edit-lokasi" className="input" value={editForm.lokasi} onChange={(e) => setEditForm({ ...editForm, lokasi: e.target.value })} required />
            </div>
            <div className="field">
              <label htmlFor="edit-foto">Foto lab</label>
              <input id="edit-foto" type="file" accept="image/*" onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) setEditForm({ ...editForm, _fotoFile: file });
              }} />
              {editForm._fotoFile && (
                <p className="field-hint" style={{ marginTop: 4 }}>{editForm._fotoFile.name} · {(editForm._fotoFile.size / 1024).toFixed(1)} KB</p>
              )}
            </div>
            <div className="field">
              <label htmlFor="edit-status">Status</label>
              <select id="edit-status" value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}>
                <option value="AKTIF">Aktif</option>
                <option value="NONAKTIF">Nonaktif</option>
              </select>
            </div>
          </form>
        </Modal>
      )}
      {confirmDialog}
    </>
  );
}
