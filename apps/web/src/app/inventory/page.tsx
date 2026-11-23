"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, withPeriode } from "@/lib/api";
import { Icon } from "@/components/Icon";
import { downloadCsv } from "@/lib/export";

const KONDISI = ["BAIK", "PERLU_PERAWATAN", "RUSAK", "DIHAPUSKAN"];

const KONDISI_LABEL: Record<string, string> = {
  BAIK: "Baik",
  PERLU_PERAWATAN: "Perlu perawatan",
  RUSAK: "Rusak",
  DIHAPUSKAN: "Dihapuskan",
};

const KONDISI_BADGE: Record<string, string> = {
  BAIK: "mk-badge-success",
  PERLU_PERAWATAN: "mk-badge-warning",
  RUSAK: "mk-badge-danger",
  DIHAPUSKAN: "mk-badge-muted",
};

const KATEGORI = ["PC", "JARINGAN", "PERIFERAL", "PERANGKAT_PENDUKUNG"];

const KATEGORI_LABEL: Record<string, string> = {
  PC: "PC",
  JARINGAN: "Jaringan",
  PERIFERAL: "Periferal",
  PERANGKAT_PENDUKUNG: "Perangkat Pendukung",
};

export default function InventoryPage() {
  const [items, setItems] = useState<any[]>([]);
  const [labs, setLabs] = useState<any[]>([]);
  const [me, setMe] = useState<any>(null);
  const [filterLab, setFilterLab] = useState("");
  const [filterKondisi, setFilterKondisi] = useState("");
  const [filterKategori, setFilterKategori] = useState("");
  const [search, setSearch] = useState("");
  const [msg, setMsg] = useState<{ type: string; text: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [detailItem, setDetailItem] = useState<any>(null);

  const isAdmin = me?.role === "ADMIN_SYSTEM";
  const canManageInventory = ["ADMIN_SYSTEM", "COORDINATOR"].includes(me?.role);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const per = withPeriode({});
      const params = new URLSearchParams(per as Record<string, string>);
      if (filterLab) params.set("labId", filterLab);
      if (filterKondisi) params.set("kondisi", filterKondisi);
      if (filterKategori) params.set("kategori", filterKategori);
      const [list, labList, meRes] = await Promise.all([
        api<any[]>(`/inventory?${params.toString()}`),
        api<any[]>("/labs"),
        api<{ user: any }>("/auth/me"),
      ]);
      setItems(list);
      setLabs(labList);
      setMe(meRes.user);
    } catch (e: any) {
      setMsg({ type: "danger", text: e.message });
    } finally {
      setLoading(false);
    }
  }, [filterLab, filterKondisi, filterKategori]);

  useEffect(() => {
    const labId = new URLSearchParams(window.location.search).get("labId");
    if (labId) setFilterLab(labId);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const handler = () => load();
    window.addEventListener("labops:periode-changed", handler);
    return () => window.removeEventListener("labops:periode-changed", handler);
  }, [load]);

  // Filtered & searched items
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (filterLab && it.labId !== filterLab) return false;
      if (filterKondisi && it.kondisi !== filterKondisi) return false;
      if (filterKategori && it.kategori !== filterKategori) return false;
      if (!q) return true;
      return (
        it.kodeAset?.toLowerCase().includes(q) ||
        it.nama?.toLowerCase().includes(q) ||
        it.lab?.kode?.toLowerCase().includes(q) ||
        (it.catatan || "").toLowerCase().includes(q)
      );
    });
  }, [items, search, filterLab, filterKondisi, filterKategori]);

  // Group items by lab for grid view
  const itemsByLab = useMemo(() => {
    const grouped: Record<string, any[]> = {};
    for (const it of visible) {
      const key = it.labId || "no-lab";
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(it);
    }
    return grouped;
  }, [visible]);

  const counts = useMemo(() => {
    const base: Record<string, number> = { BAIK: 0, PERLU_PERAWATAN: 0, RUSAK: 0, DIHAPUSKAN: 0 };
    for (const it of items) base[it.kondisi] = (base[it.kondisi] || 0) + 1;
    return base;
  }, [items]);

  const labCounts = useMemo(() => {
    const map: Record<string, { total: number; baik: number; rusak: number }> = {};
    for (const it of items) {
      if (!map[it.labId]) map[it.labId] = { total: 0, baik: 0, rusak: 0 };
      map[it.labId].total++;
      if (it.kondisi === "BAIK") map[it.labId].baik++;
      if (it.kondisi === "RUSAK") map[it.labId].rusak++;
    }
    return map;
  }, [items]);

  async function updateKondisi(id: string, kondisi: string) {
    try {
      await api(`/inventory/${id}`, { method: "PUT", body: { kondisi } });
      setMsg({ type: "success", text: "Kondisi aset diperbarui." });
      load();
    } catch (err: any) {
      setMsg({ type: "danger", text: err.message });
    }
  }

  async function remove(item: any) {
    if (!window.confirm(`Hapus ${item.kodeAset} — ${item.nama} dari inventaris?`)) return;
    try {
      await api(`/inventory/${item.id}`, { method: "DELETE" });
      setMsg({ type: "success", text: "Item dihapus dari daftar aktif." });
      load();
    } catch (err: any) {
      setMsg({ type: "danger", text: err.message });
    }
  }

  const kondisiStyle = (k: string) => {
    switch (k) {
      case "BAIK": return { backgroundColor: "#f0fdf4", borderColor: "#86efac", color: "#15803d" };
      case "PERLU_PERAWATAN": return { backgroundColor: "#fffbeb", borderColor: "#fcd34d", color: "#d97706" };
      case "RUSAK": return { backgroundColor: "#fff1f2", borderColor: "#fda4af", color: "#e11d48" };
      case "DIHAPUSKAN": return { backgroundColor: "#f8fafc", borderColor: "#cbd5e1", color: "#475569" };
      default: return { backgroundColor: "#f1f5f9", borderColor: "#cbd5e1", color: "#64748b" };
    }
  };

  const kategoriIcon = (k: string) => {
    switch (k) {
      case "PC": return "lab";
      case "JARINGAN": return "lab";
      case "PERIFERAL": return "lab";
      default: return "lab";
    }
  };

  return (
    <>
      {/* HEADER */}
      <div className="mk-header">
        <div className="mk-header-body">
          <div>
            <h1 className="mk-page-title">Inventaris Lab</h1>
            <p className="mk-page-sub">
              Kelola aset per laboratorium, kondisi perangkat, dan mutasi antar-ruang.
            </p>
          </div>
          <div className="mk-header-actions">
            <button
              className="mk-btn-ghost mk-btn-sm"
              onClick={() => setViewMode("grid")}
              aria-label="Tampilan kartu"
            >
              <Icon name="dashboard" size={14} /> Kartu
            </button>
            <button
              className="mk-btn-ghost mk-btn-sm"
              onClick={() => setViewMode("table")}
              aria-label="Tampilan tabel"
            >
              <Icon name="menu" size={14} /> Tabel
            </button>
            <button
              className="mk-btn-ghost mk-btn-sm"
              onClick={() =>
                downloadCsv(
                  "inventaris-lab.csv",
                  visible.map((it) => ({
                    kodeAset: it.kodeAset,
                    nama: it.nama,
                    kategori: KATEGORI_LABEL[it.kategori] || it.kategori,
                    lab: it.lab?.kode,
                    kondisi: KONDISI_LABEL[it.kondisi] || it.kondisi,
                    jumlah: (it.catatan || "").match(/Jumlah: ([^|]+)/)?.[1]?.trim() || "",
                    catatan: it.catatan || "",
                  }))
                )
              }
            >
              <Icon name="report" size={16} /> Ekspor CSV
            </button>
            {canManageInventory && (
              <button className="mk-btn-primary mk-btn-sm" onClick={() => setDetailItem("NEW")}>
                <Icon name="plus" size={14} /> Tambah aset
              </button>
            )}
          </div>
        </div>
      </div>

      {msg && (
        <div className={`mk-alert mk-alert-${msg.type === "danger" ? "danger" : "success"}`} role="status">
          {msg.text}
        </div>
      )}

      {/* STATS CARDS */}
      <div className="mk-stats" style={{ marginBottom: 24 }}>
        <div className="mk-stat-card">
          <div className="mk-stat-icon bg-petrol-soft">
            <Icon name="inventory" size={20} />
          </div>
          <div className="mk-stat-body">
            <span className="mk-stat-label">Total aset</span>
            <span className="mk-stat-value">{items.length}</span>
            <span className="mk-stat-note">{filterLab ? "pada lab terpilih" : "seluruh lab"}</span>
          </div>
        </div>
        <div className="mk-stat-card">
          <div className="mk-stat-icon bg-emerald-soft">
            <Icon name="check" size={20} />
          </div>
          <div className="mk-stat-body">
            <span className="mk-stat-label">Kondisi baik</span>
            <span className="mk-stat-value">{counts.BAIK}</span>
            <span className="mk-stat-note">siap digunakan</span>
          </div>
        </div>
        <div className={`mk-stat-card ${counts.PERLU_PERAWATAN > 0 ? "is-alert" : ""}`}>
          <div className="mk-stat-icon bg-amber-soft">
            <Icon name="refresh" size={20} />
          </div>
          <div className="mk-stat-body">
            <span className="mk-stat-label">Perlu perawatan</span>
            <span className="mk-stat-value">{counts.PERLU_PERAWATAN}</span>
            <span className="mk-stat-note">jadwalkan pemeriksaan</span>
          </div>
        </div>
        <div className={`mk-stat-card ${counts.RUSAK > 0 ? "is-danger" : ""}`}>
          <div className="mk-stat-icon bg-rose-soft">
            <Icon name="alert" size={20} />
          </div>
          <div className="mk-stat-body">
            <span className="mk-stat-label">Rusak</span>
            <span className="mk-stat-value">{counts.RUSAK}</span>
            <span className="mk-stat-note">perlu perbaikan atau penggantian</span>
          </div>
        </div>
      </div>

      {/* FILTERS */}
      <div className="mk-card mk-filter-card" style={{ marginBottom: 24, padding: "16px 20px" }}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
          <div className="mk-field" style={{ flex: "1 1 260px", minWidth: 200 }}>
            <label className="mk-field-label">Cari aset</label>
            <div style={{ position: "relative" }}>
              <input
                className="mk-input"
                placeholder="Kode aset, nama, lab, catatan…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ paddingLeft: 34 }}
              />
              <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--ink-soft)" }}>
                <Icon name="search" size={15} />
              </span>
            </div>
          </div>
          <div className="mk-field" style={{ minWidth: 180 }}>
            <label className="mk-field-label">Lab</label>
            <select className="mk-input" value={filterLab} onChange={(e) => setFilterLab(e.target.value)}>
              <option value="">Semua lab</option>
              {labs.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.kode}
                </option>
              ))}
            </select>
          </div>
          <div className="mk-field" style={{ minWidth: 180 }}>
            <label className="mk-field-label">Kategori</label>
            <select className="mk-input" value={filterKategori} onChange={(e) => setFilterKategori(e.target.value)}>
              <option value="">Semua kategori</option>
              {KATEGORI.map((k) => (
                <option key={k} value={k}>
                  {KATEGORI_LABEL[k]}
                </option>
              ))}
            </select>
          </div>
          <div className="mk-field" style={{ minWidth: 180 }}>
            <label className="mk-field-label">Kondisi</label>
            <select className="mk-input" value={filterKondisi} onChange={(e) => setFilterKondisi(e.target.value)}>
              <option value="">Semua kondisi</option>
              {KONDISI.map((k) => (
                <option key={k} value={k}>
                  {KONDISI_LABEL[k]}
                </option>
              ))}
            </select>
          </div>
          <div style={{ display: "flex", gap: 8, marginLeft: "auto" }}>
            <button
              type="button"
              className={`mk-btn-ghost mk-btn-sm ${viewMode === "grid" ? "bg-petrol-soft text-petrol-700" : ""}`}
              onClick={() => setViewMode("grid")}
            >
              <Icon name="layout" size={14} /> Kartu
            </button>
            <button
              type="button"
              className={`mk-btn-ghost mk-btn-sm ${viewMode === "table" ? "bg-petrol-soft text-petrol-700" : ""}`}
              onClick={() => setViewMode("table")}
            >
              <Icon name="list" size={14} /> Tabel
            </button>
          </div>
        </div>
      </div>

      {/* EMPTY STATE */}
      {loading ? (
        <div className="mk-empty-card" style={{ textAlign: "center", padding: "60px 20px" }}>
          <div className="mk-skeleton" style={{ width: 48, height: 48, margin: "0 auto 12px", borderRadius: "12px" }} />
          <p className="mk-empty-title">Memuat inventaris…</p>
        </div>
      ) : visible.length === 0 ? (
        <div className="mk-empty-card" style={{ textAlign: "center", padding: "60px 20px" }}>
          <Icon name="inventory" size={48} style={{ opacity: 0.3 }} />
          <p className="mk-empty-title">Tidak ada aset yang ditemukan</p>
          <p className="mk-empty-text">
            Coba ubah filter lab, kategori, atau kondisi. Atau tambahkan aset baru.
          </p>
          {canManageInventory && (
            <button className="mk-btn-primary mk-btn-sm" style={{ marginTop: 12 }} onClick={() => setDetailItem("NEW")}>
              Tambah aset baru
            </button>
          )}
        </div>
      ) : (
        // GRID VIEW - grouped by lab
        viewMode === "grid" ? (
          <div className="mk-course-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 20 }}>
            {Object.entries(itemsByLab).map(([labId, labItems]) => {
              const lab = labs.find((l) => l.id === labId);
              const lc = labCounts[labId] || { total: 0, baik: 0, rusak: 0 };
              return (
                <div key={labId} className="mk-card" style={{ borderRadius: 16, overflow: "hidden", border: "1px solid var(--line)" }}>
                  <div className="mk-card-head" style={{ padding: "16px 20px", background: "var(--surface-soft)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                      <div>
                        <h3 className="mk-card-title" style={{ margin: 0, fontSize: 16 }}>
                          {lab?.kode}
                        </h3>
                        <p className="mk-card-note" style={{ margin: "2px 0 0", fontSize: 13 }}>
                          {lab?.nama || "Lab tidak diketahui"}
                        </p>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)" })>{lc.total} aset</div>
                        <div style={{ fontSize: 11, color: "var(--ink-soft)" })>{lc.baik} baik · {lc.rusak} rusak</div>
                      </div>
                    </div>
                  </div>
                  <div style={{ padding: 16 }}>
                    {labItems.map((it) => (
                      <div key={it.id} className="mk-kelas-box" style={{ marginBottom: 12, padding: 14, borderRadius: 12, border: "1px solid var(--line)", background: "var(--surface)" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginBottom: 8 }}>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontWeight: 700, color: "var(--ink)", fontSize: 15 }}>{it.nama}</div>
                            <div style={{ fontSize: 12.5, color: "var(--ink-soft)", marginTop: 2 }}>{it.kodeAset}</div>
                            {it.catatan && (
                              <div style={{ fontSize: 12, color: "var(--ink-soft)", marginTop: 4 }}>
                                {it.catatan.length > 120 ? it.catatan.slice(0, 120) + "…" : it.catatan}
                              </div>
                            )}
                          </div>
                          <span className="mk-badge" style={{ fontSize: 11.5, padding: "4px 10px", ...kondisiStyle(it.kondisi) }}>
                            {KONDISI_LABEL[it.kondisi]}
                          </span>
                        </div>
                        <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 8, fontSize: 12.5, color: "var(--ink-soft)" }}>
                          <span><Icon name="lab" size={13} style={{ marginRight: 6 }} /> {KATEGORI_LABEL[it.kategori] || it.kategori}</span>
                          <span><Icon name="layout" size={13} style={{ marginRight: 6 }} /> {it.lab?.kode}</span>
                        </div>
                        <div style={{ marginTop: 10, display: "flex", gap: 8 }}>
                          {canManageInventory && (
                            <select
                              className="mk-input"
                              style={{ flex: 1, fontSize: 12, padding: "4px 8px", minHeight: 32 }}
                              value={it.kondisi}
                              onChange={(e) => updateKondisi(it.id, e.target.value)}
                            >
                              {KONDISI.map((k) => (
                                <option key={k} value={k}>
                                  {KONDISI_LABEL[k]}
                                </option>
                              ))}
                            </select>
                          )}
                          {canManageInventory && (
                            <button
                              className="mk-btn-danger mk-btn-sm"
                              onClick={() => remove(it)}
                              style={{ padding: "4px 10px", fontSize: 12 }}
                            >
                              Hapus
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          // TABLE VIEW
          <div className="mk-card" style={{ overflow: "hidden", borderRadius: 16 }}>
            <div className="mk-card-head" style={{ padding: "16px 20px", borderBottom: "1px solid var(--line)" }}>
              <h3 className="mk-card-title" style={{ margin: 0, fontSize: 16 }}>Daftar Aset</h3>
            </div>
            <div style={{ overflowX: "auto" }}>
              <table className="table" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid var(--line)" }}>
                    <th style={{ textAlign: "left", padding: "12px 16px", color: "var(--ink-soft)", fontWeight: 600, fontSize: 12, textTransform: "uppercase" }}>Kode aset</th>
                    <th style={{ textAlign: "left", padding: "12px 16px", color: "var(--ink-soft)", fontWeight: 600, fontSize: 12, textTransform: "uppercase" }}>Nama aset</th>
                    <th style={{ textAlign: "left", padding: "12px 16px", color: "var(--ink-soft)", fontWeight: 600, fontSize: 12, textTransform: "uppercase" }}>Kategori</th>
                    <th style={{ textAlign: "left", padding: "12px 16px", color: "var(--ink-soft)", fontWeight: 600, fontSize: 12, textTransform: "uppercase" }}>Lab</th>
                    <th style={{ textAlign: "left", padding: "12px 16px", color: "var(--ink-soft)", fontWeight: 600, fontSize: 12, textTransform: "uppercase" }}>Kondisi</th>
                    <th style={{ textAlign: "right", padding: "12px 16px", color: "var(--ink-soft)", fontWeight: 600, fontSize: 12, textTransform: "uppercase" }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((it) => (
                    <tr key={it.id} style={{ borderBottom: "1px solid var(--line)" }}>
                      <td style={{ padding: "12px 16px", fontWeight: 600, color: "var(--ink)", fontSize: 12.5, fontFamily: "var(--font-mono)" }}>
                        {it.kodeAset}
                      </td>
                      <td style={{ padding: "12px 16px", color: "var(--ink)", fontSize: 13 }}>
                        <div style={{ fontWeight: 500 }}>{it.nama}</div>
                        {it.catatan && <div style={{ fontSize: 11.5, color: "var(--ink-soft)", marginTop: 2 }}>{it.catatan}</div>}
                      </td>
                      <td style={{ padding: "12px 16px", color: "var(--ink-soft)", fontSize: 12.5 }}>
                        {KATEGORI_LABEL[it.kategori]}
                      </td>
                      <td style={{ padding: "12px 16px", color: "var(--ink-soft)", fontSize: 12.5 }}>{it.lab?.kode}</td>
                      <td style={{ padding: "12px 16px" }}>
                        {canManageInventory ? (
                          <select
                            className="mk-input"
                            style={{ width: 150, fontSize: 12, padding: "4px 8px" }}
                            value={it.kondisi}
                            onChange={(e) => updateKondisi(it.id, e.target.value)}
                          >
                            {KONDISI.map((k) => (
                              <option key={k} value={k}>
                                {KONDISI_LABEL[k]}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className={`mk-badge ${KONDISI_BADGE[it.kondisi] || "mk-badge-muted"}`}>{KONDISI_LABEL[it.kondisi]}</span>
                        )}
                      </td>
                      <td style={{ padding: "12px 16px", textAlign: "right" }}>
                        {canManageInventory && (
                          <button className="mk-btn-danger mk-btn-sm" onClick={() => remove(it)} style={{ padding: "4px 10px" }}>
                            Hapus
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}

      {/* ADD ITEM FORM MODAL */}
      {detailItem && (
        <>
          <div className="mk-backdrop" onClick={() => setDetailItem(null)} style={{ zIndex: 80 }}>
            <div className="mk-modal" style={{ maxWidth: 560, width: "100%", maxHeight: "90vh", overflow: "auto" }} onClick={(e) => e.stopPropagation()}>
              <div className="mk-card-head" style={{ padding: "20px 24px 0", borderBottom: "none" }}>
                <div>
                  <h3 className="mk-panel-title" style={{ margin: 0, fontSize: 18 }}>
                    {detailItem === "NEW" ? "Tambah Aset Baru" : "Edit Aset"}
                  </h3>
                  <p className="mk-card-note" style={{ margin: "4px 0 0" }}>
                    {detailItem === "NEW" ? "Masukkan data aset baru ke inventaris." : "Ubah data aset yang dipilih."}
                  </p>
                </div>
                <button className="mk-icon-btn" onClick={() => setDetailItem(null)} aria-label="Tutup">
                  <Icon name="close" size={16} />
                </button>
              </div>
              <div style={{ padding: "16px 24px 24px" }}>
                <form onSubmit={(e) => {
                  e.preventDefault();
                  const formData = new FormData(e.target as HTMLFormElement);
                  const body: any = {
                    kodeAset: formData.get("kodeAset"),
                    nama: formData.get("nama"),
                    kategori: formData.get("kategori"),
                    labId: formData.get("labId"),
                    kondisi: formData.get("kondisi"),
                    catatan: formData.get("catatan") || undefined,
                    tanggalPerolehan: formData.get("tanggalPerolehan") || undefined,
                  };
                  const url = detailItem === "NEW" ? "/inventory" : `/inventory/${detailItem.id}`;
                  const method = detailItem === "NEW" ? "POST" : "PUT";
                  fetch(`${"http://localhost:4000"}${url}`, {
                    method,
                    headers: { "Content-Type": "application/json", Cookie: document.cookie },
                    body: JSON.stringify(body),
                  })
                    .then(async (r) => {
                      if (!r.ok) throw new Error(await r.text());
                      setMsg({ type: "success", text: `Aset ${detailItem === "NEW" ? "ditambahkan" : "diperbarui"}.` });
                      setDetailItem(null);
                      load();
                    })
                    .catch((err) => setMsg({ type: "danger", text: err.message }));
                }}>
                  <div className="mk-form-grid" style={{ gap: 16 }}>
                    <div className="mk-field">
                      <label className="mk-field-label">Kode aset</label>
                      <input className="mk-input" name="kodeAset" required defaultValue={detailItem === "NEW" ? "" : detailItem.kodeAset} />
                    </div>
                    <div className="mk-field">
                      <label className="mk-field-label">Nama aset</label>
                      <input className="mk-input" name="nama" required defaultValue={detailItem === "NEW" ? "" : detailItem.nama} />
                    </div>
                    <div className="mk-field">
                      <label className="mk-field-label">Kategori</label>
                      <select className="mk-input" name="kategori" required>
                        {KATEGORI.map((k) => (
                          <option key={k} value={k} defaultSelected={detailItem !== "NEW" && detailItem.kategori === k}>
                            {KATEGORI_LABEL[k]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="mk-field">
                      <label className="mk-field-label">Lab</label>
                      <select className="mk-input" name="labId" required>
                        <option value="">Pilih lab</option>
                        {labs.map((l) => (
                          <option key={l.id} value={l.id} defaultSelected={detailItem !== "NEW" && detailItem.labId === l.id}>
                            {l.kode} — {l.nama}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="mk-field">
                      <label className="mk-field-label">Kondisi</label>
                      <select className="mk-input" name="kondisi" required>
                        {KONDISI.map((k) => (
                          <option key={k} value={k} defaultSelected={detailItem !== "NEW" && detailItem.kondisi === k}>
                            {KONDISI_LABEL[k]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="mk-field">
                      <label className="mk-field-label">Tanggal perolehan</label>
                      <input className="mk-input" type="date" name="tanggalPerolehan" defaultValue={detailItem === "NEW" ? "" : detailItem.tanggalPerolehan?.slice(0, 10)} />
                    </div>
                    <div className="mk-field">
                      <label className="mk-field-label">Catatan</label>
                      <input className="mk-input" name="catatan" placeholder="Jumlah, satuan, keterangan…" defaultValue={detailItem === "NEW" ? "" : detailItem.catatan || ""} />
                    </div>
                  </div>
                  <div className="mk-form-actions" style={{ marginTop: 20, display: "flex", gap: 10, justifyContent: "flex-end" }}>
                    <button type="button" className="mk-btn-secondary mk-btn-sm" onClick={() => setDetailItem(null)}>
                      Batal
                    </button>
                    <button className="mk-btn-primary mk-btn-sm" type="submit">
                      {detailItem === "NEW" ? "Simpan aset" : "Perbarui"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}
