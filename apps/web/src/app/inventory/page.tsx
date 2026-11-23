"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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

const KONDISI_PILL: Record<string, string> = {
  BAIK: "is-baik",
  PERLU_PERAWATAN: "is-perawatan",
  RUSAK: "is-rusak",
  DIHAPUSKAN: "is-dihapuskan",
};

const KATEGORI = ["PC", "JARINGAN", "PERIFERAL", "PERANGKAT_PENDUKUNG"];

const KATEGORI_LABEL: Record<string, string> = {
  PC: "PC",
  JARINGAN: "Jaringan",
  PERIFERAL: "Periferal",
  PERANGKAT_PENDUKUNG: "Perangkat Pendukung",
};

const KATEGORI_ICON: Record<string, "dashboard" | "menu" | "lab" | "inventory"> = {
  PC: "dashboard",
  JARINGAN: "menu",
  PERIFERAL: "lab",
  PERANGKAT_PENDUKUNG: "inventory",
};

/** Pecah catatan mentah "Jumlah: 5 Unit | Rusak: 1" jadi chips. */
function parseCatatan(catatan: string | null | undefined) {
  if (!catatan) return { chips: [] as { label: string; rusak: boolean }[], sisa: "" };
  const parts = catatan.split("|").map((p) => p.trim()).filter(Boolean);
  const chips: { label: string; rusak: boolean }[] = [];
  let sisa = "";
  for (const p of parts) {
    if (/^Jumlah:\s*/i.test(p)) {
      chips.push({ label: p.replace(/^Jumlah:\s*/i, "Jml "), rusak: false });
    } else if (/^Rusak:\s*/i.test(p)) {
      chips.push({ label: p.replace(/^Rusak:\s*/i, "Rusak "), rusak: true });
    } else {
      sisa = p;
    }
  }
  return { chips, sisa };
}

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
  const [saving, setSaving] = useState(false);
  const [collapsedLabs, setCollapsedLabs] = useState<Set<string>>(new Set());
  const searchRef = useRef<HTMLInputElement>(null);

  const canManageInventory = ["ADMIN_SYSTEM", "COORDINATOR"].includes(me?.role || "");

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

  // Escape untuk menutup modal
  useEffect(() => {
    if (!detailItem) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDetailItem(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [detailItem]);

  // Fokus search saat ditekan "/"
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && !detailItem) {
        const tag = (document.activeElement?.tagName || "").toLowerCase();
        if (tag === "input" || tag === "select" || tag === "textarea") return;
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [detailItem]);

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

  /** Lab-lab yang memiliki masalah (rusak > 0) tetap terbuka default. */
  const defaultCollapsed = useMemo(() => {
    const s = new Set<string>();
    for (const [labId, c] of Object.entries(labCounts)) {
      if (c.rusak === 0) s.add(labId);
    }
    return s;
  }, [labCounts]);

  const isCollapsed = (labId: string) => {
    if (collapsedLabs.size === 0) return defaultCollapsed.has(labId);
    return collapsedLabs.has(labId);
  };

  const toggleLab = (labId: string) => {
    setCollapsedLabs((prev) => {
      const next = new Set(prev);
      if (next.has(labId)) next.delete(labId);
      else next.add(labId);
      return next;
    });
  };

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

  const hasFilters = Boolean(filterLab || filterKondisi || filterKategori || search.trim());

  function clearFilters() {
    setFilterLab("");
    setFilterKondisi("");
    setFilterKategori("");
    setSearch("");
  }

  const exportVisible = () =>
    downloadCsv(
      "inventaris-lab.csv",
      visible.map((it) => ({
        kodeAset: it.kodeAset,
        nama: it.nama,
        kategori: KATEGORI_LABEL[it.kategori] || it.kategori,
        lab: it.lab?.kode,
        kondisi: KONDISI_LABEL[it.kondisi] || it.kondisi,
        jumlah: (it.catatan || "").match(/Jumlah:\s*([^|]+)/)?.[1]?.trim() || "",
        catatan: it.catatan || "",
      }))
    );

  return (
    <div>
      {/* Header */}
      <div className="mk-header">
        <div className="mk-header-body">
          <div>
            <h1 className="mk-page-title">Inventaris Lab</h1>
            <p className="mk-page-sub">
              Kelola aset per laboratorium, pantau kondisi perangkat, dan catat mutasi antar-ruang.
            </p>
          </div>
          <div className="mk-header-actions">
            <button className="mk-btn-ghost mk-btn-sm" onClick={exportVisible} title="Ekspor data yang sedang ditampilkan">
              <Icon name="report" size={15} /> Ekspor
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

      {/* Stats */}
      <div className="mk-stats" style={{ marginBottom: 20 }}>
        <div className="mk-stat-card" onClick={() => clearFilters()} style={{ cursor: "pointer" }} title="Klik untuk reset filter">
          <div className="mk-stat-icon bg-petrol-soft">
            <Icon name="inventory" size={20} />
          </div>
          <div className="mk-stat-body">
            <span className="mk-stat-label">Total aset</span>
            <span className="mk-stat-value">{items.length}</span>
            <span className="mk-stat-note">seluruh lab</span>
          </div>
        </div>
        <div className="mk-stat-card" onClick={() => { clearFilters(); setFilterKondisi("BAIK"); }} style={{ cursor: "pointer" }} title="Filter: kondisi baik">
          <div className="mk-stat-icon bg-signal-soft" style={{ background: "#f0f8f4", color: "#2f6b3c" }}>
            <Icon name="check" size={20} />
          </div>
          <div className="mk-stat-body">
            <span className="mk-stat-label">Kondisi baik</span>
            <span className="mk-stat-value">{counts.BAIK}</span>
            <span className="mk-stat-note">siap digunakan</span>
          </div>
        </div>
        <div className={`mk-stat-card ${counts.PERLU_PERAWATAN > 0 ? "is-alert" : ""}`} onClick={() => { clearFilters(); setFilterKondisi("PERLU_PERAWATAN"); }} style={{ cursor: "pointer" }} title="Filter: perlu perawatan">
          <div className="mk-stat-icon bg-amber-soft" style={{ background: "#fffbeb", color: "#d97706" }}>
            <Icon name="refresh" size={20} />
          </div>
          <div className="mk-stat-body">
            <span className="mk-stat-label">Perlu perawatan</span>
            <span className="mk-stat-value">{counts.PERLU_PERAWATAN}</span>
            <span className="mk-stat-note">jadwalkan pemeriksaan</span>
          </div>
        </div>
        <div className={`mk-stat-card ${counts.RUSAK > 0 ? "is-danger" : ""}`} onClick={() => { clearFilters(); setFilterKondisi("RUSAK"); }} style={{ cursor: "pointer" }} title="Filter: rusak">
          <div className="mk-stat-icon bg-rose-soft" style={{ background: "#fff1f2", color: "#e11d48" }}>
            <Icon name="alert" size={20} />
          </div>
          <div className="mk-stat-body">
            <span className="mk-stat-label">Rusak</span>
            <span className="mk-stat-value">{counts.RUSAK}</span>
            <span className="mk-stat-note">perlu perbaikan</span>
          </div>
        </div>
      </div>

      {/* Filter bar */}
      <div className="mk-card mk-filter-card" style={{ marginBottom: 20, padding: "14px 20px" }}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
          <div className="mk-field" style={{ flex: "1 1 240px", minWidth: 200 }}>
            <label className="mk-field-label">Cari aset</label>
            <div style={{ position: "relative" }}>
              <input
                ref={searchRef}
                className="mk-input"
                placeholder="Kode, nama, lab… (tekan /)"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ paddingLeft: 34, paddingRight: search ? 30 : 14 }}
              />
              <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--ink-soft)" }}>
                <Icon name="search" size={15} />
              </span>
              {search && (
                <button
                  type="button"
                  aria-label="Hapus pencarian"
                  onClick={() => setSearch("")}
                  style={{
                    position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)",
                    border: "none", background: "transparent", cursor: "pointer", color: "var(--ink-soft)", padding: 2,
                  }}
                >
                  <Icon name="close" size={14} />
                </button>
              )}
            </div>
          </div>
          <div className="mk-field" style={{ minWidth: 150 }}>
            <label className="mk-field-label">Lab</label>
            <select className="mk-input" value={filterLab} onChange={(e) => setFilterLab(e.target.value)}>
              <option value="">Semua lab</option>
              {labs.map((l) => (
                <option key={l.id} value={l.id}>{l.kode}</option>
              ))}
            </select>
          </div>
          <div className="mk-field" style={{ minWidth: 150 }}>
            <label className="mk-field-label">Kategori</label>
            <select className="mk-input" value={filterKategori} onChange={(e) => setFilterKategori(e.target.value)}>
              <option value="">Semua</option>
              {KATEGORI.map((k) => (
                <option key={k} value={k}>{KATEGORI_LABEL[k]}</option>
              ))}
            </select>
          </div>
          <div className="mk-field" style={{ minWidth: 150 }}>
            <label className="mk-field-label">Kondisi</label>
            <select className="mk-input" value={filterKondisi} onChange={(e) => setFilterKondisi(e.target.value)}>
              <option value="">Semua</option>
              {KONDISI.map((k) => (
                <option key={k} value={k}>{KONDISI_LABEL[k]}</option>
              ))}
            </select>
          </div>
          <div style={{ marginLeft: "auto" }}>
            <div className="inv-seg" role="group" aria-label="Mode tampilan">
              <button
                type="button"
                className={`inv-seg-btn ${viewMode === "grid" ? "is-active" : ""}`}
                onClick={() => setViewMode("grid")}
                aria-pressed={viewMode === "grid"}
              >
                <Icon name="dashboard" size={13} /> Kartu
              </button>
              <button
                type="button"
                className={`inv-seg-btn ${viewMode === "table" ? "is-active" : ""}`}
                onClick={() => setViewMode("table")}
                aria-pressed={viewMode === "table"}
              >
                <Icon name="menu" size={13} /> Tabel
              </button>
            </div>
          </div>
        </div>

        {hasFilters && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 14, paddingTop: 14, borderTop: "1px dashed var(--line)" }}>
            <span style={{ fontSize: 12.5, color: "var(--ink-soft)", fontWeight: 600 }}>
              {visible.length} aset cocok
            </span>
            {filterLab && (
              <button className="inv-filter-badge" onClick={() => setFilterLab("")}>
                Lab: {labs.find((l) => l.id === filterLab)?.kode || filterLab}
                <Icon name="close" size={11} />
              </button>
            )}
            {filterKategori && (
              <button className="inv-filter-badge" onClick={() => setFilterKategori("")}>
                Kategori: {KATEGORI_LABEL[filterKategori]}
                <Icon name="close" size={11} />
              </button>
            )}
            {filterKondisi && (
              <button className="inv-filter-badge" onClick={() => setFilterKondisi("")}>
                Kondisi: {KONDISI_LABEL[filterKondisi]}
                <Icon name="close" size={11} />
              </button>
            )}
            {search.trim() && (
              <button className="inv-filter-badge" onClick={() => setSearch("")}>
                Cari: “{search.trim()}”
                <Icon name="close" size={11} />
              </button>
            )}
            <button
              type="button"
              onClick={clearFilters}
              style={{
                marginLeft: "auto", border: "none", background: "transparent", cursor: "pointer",
                fontSize: 12.5, fontWeight: 600, color: "var(--petrol-600)", padding: "4px 8px",
              }}
            >
              Reset semua
            </button>
          </div>
        )}
      </div>

      {/* Konten */}
      {loading ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 16, padding: "0 28px" }}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="mk-skeleton-card" style={{ height: 180 }} />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="mk-empty-card" style={{ textAlign: "center", padding: "60px 20px" }}>
          <div className="mk-empty-icon"><Icon name="inventory" size={30} /></div>
          <p className="mk-empty-title">Tidak ada aset yang ditemukan</p>
          <p className="mk-empty-text">
            {hasFilters
              ? "Coba longgarkan filter atau kata kunci pencarian."
              : "Belum ada aset di inventaris. Tambahkan aset pertama untuk memulai."}
          </p>
          {hasFilters ? (
            <button className="mk-btn-secondary mk-btn-sm" style={{ marginTop: 14 }} onClick={clearFilters}>
              Reset filter
            </button>
          ) : canManageInventory ? (
            <button className="mk-btn-primary mk-btn-sm" style={{ marginTop: 14 }} onClick={() => setDetailItem("NEW")}>
              <Icon name="plus" size={13} /> Tambah aset baru
            </button>
          ) : null}
        </div>
      ) : viewMode === "grid" ? (
        <div className="mk-course-grid" style={{ gap: 16 }}>
          {Object.entries(itemsByLab).map(([labId, labItems]) => {
            const lab = labs.find((l) => l.id === labId);
            const lc = labCounts[labId] || { total: 0, baik: 0, rusak: 0 };
            const collapsed = isCollapsed(labId);
            return (
              <div key={labId} className={`inv-lab-card ${collapsed ? "" : "is-open"}`}>
                <div
                  className="inv-lab-head"
                  onClick={() => toggleLab(labId)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleLab(labId); }
                  }}
                >
                  <span style={{ display: "inline-flex" }}>
                    <Icon
                      name="chevron"
                      size={16}
                      className="inv-lab-chevron"
                    />
                  </span>
                  <span className="inv-lab-code">{lab?.kode || labId}</span>
                  <div className="inv-lab-name">
                    <p className="inv-lab-name-title">{lab?.nama?.replace(/^DAFTAR INVENTARIS RUANG\s*\/?\s*/, "") || "Lab tidak diketahui"}</p>
                    <p className="inv-lab-name-sub">{lc.total} aset{lc.rusak > 0 ? ` · ${lc.rusak} rusak` : " · semua baik"}</p>
                  </div>
                  <div className="inv-lab-stats">
                    <div className="inv-lab-stat">
                      <div className="inv-lab-stat-num">{lc.total}</div>
                      <div className="inv-lab-stat-label">aset</div>
                    </div>
                    {lc.rusak > 0 && (
                      <div className="inv-lab-stat">
                        <div className="inv-lab-stat-num is-rusak">{lc.rusak}</div>
                        <div className="inv-lab-stat-label">rusak</div>
                      </div>
                    )}
                  </div>
                </div>
                {!collapsed && (
                  <div className="inv-lab-body">
                    {labItems.map((it) => {
                      const { chips, sisa } = parseCatatan(it.catatan);
                      const rusak = it.kondisi === "RUSAK";
                      return (
                        <div key={it.id} className={`inv-item-card ${rusak ? "is-rusak" : ""}`}>
                          <div className="inv-item-top">
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div className="inv-item-name">{it.nama}</div>
                              <div className="inv-item-code">{it.kodeAset}</div>
                            </div>
                            <span className={`inv-cond-pill ${KONDISI_PILL[it.kondisi] || ""}`}>
                              {KONDISI_LABEL[it.kondisi]}
                            </span>
                          </div>
                          <div className="inv-item-meta">
                            <span>
                              <Icon name={KATEGORI_ICON[it.kategori] || "inventory"} size={12} />
                              {KATEGORI_LABEL[it.kategori] || it.kategori}
                            </span>
                          </div>
                          {(chips.length > 0 || sisa) && (
                            <div className="inv-note-chips">
                              {chips.map((c, i) => (
                                <span key={i} className={`inv-note-chip ${c.rusak ? "is-rusak" : ""}`}>
                                  {c.label}
                                </span>
                              ))}
                              {sisa && <span className="inv-note-chip">{sisa}</span>}
                            </div>
                          )}
                          {canManageInventory && (
                            <div className="inv-item-actions">
                              <select
                                className="inv-cond-select"
                                value={it.kondisi}
                                onChange={(e) => updateKondisi(it.id, e.target.value)}
                                aria-label={`Ubah kondisi ${it.nama}`}
                              >
                                {KONDISI.map((k) => (
                                  <option key={k} value={k}>{KONDISI_LABEL[k]}</option>
                                ))}
                              </select>
                              <button className="inv-item-del" onClick={() => remove(it)} aria-label={`Hapus ${it.nama}`}>
                                <Icon name="close" size={11} /> Hapus
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="inv-table-wrap">
          <table className="inv-table">
            <thead>
              <tr>
                <th style={{ minWidth: 150 }}>Kode aset</th>
                <th style={{ minWidth: 180 }}>Nama aset</th>
                <th style={{ minWidth: 130 }}>Kategori</th>
                <th style={{ minWidth: 110 }}>Lab</th>
                <th style={{ minWidth: 150 }}>Kondisi</th>
                <th className="is-right" style={{ minWidth: 100 }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((it) => {
                const { chips, sisa } = parseCatatan(it.catatan);
                const subParts = [...chips.map((c) => c.label.replace(/^Jml\s*/i, "").replace(/^Rusak\s*/i, "rusak ")), sisa].filter(Boolean);
                return (
                  <tr key={it.id}>
                    <td className="is-code">{it.kodeAset}</td>
                    <td>
                      <div className="is-name">{it.nama}</div>
                      {subParts.length > 0 && <div className="is-sub">{subParts.join(" · ")}</div>}
                    </td>
                    <td className="is-muted">{KATEGORI_LABEL[it.kategori] || it.kategori}</td>
                    <td className="is-muted">{it.lab?.kode}</td>
                    <td>
                      <span className={`inv-cond-pill ${KONDISI_PILL[it.kondisi] || ""}`} style={{ fontSize: 11.5, padding: "4px 11px" }}>
                        {KONDISI_LABEL[it.kondisi]}
                      </span>
                    </td>
                    <td className="is-right">
                      {canManageInventory ? (
                        <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                          <select
                            className="inv-cond-select"
                            style={{ flex: "0 0 auto", width: 130 }}
                            value={it.kondisi}
                            onChange={(e) => updateKondisi(it.id, e.target.value)}
                            aria-label={`Ubah kondisi ${it.nama}`}
                          >
                            {KONDISI.map((k) => (
                              <option key={k} value={k}>{KONDISI_LABEL[k]}</option>
                            ))}
                          </select>
                          <button className="inv-item-del" onClick={() => remove(it)} aria-label={`Hapus ${it.nama}`}>
                            <Icon name="close" size={11} /> Hapus
                          </button>
                        </div>
                      ) : (
                        <span style={{ color: "var(--ink-soft)", fontSize: 12, opacity: 0.5 }}>—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal tambah/ubah */}
      {detailItem && (
        <div className="mk-backdrop" onClick={() => setDetailItem(null)} style={{ zIndex: 80 }}>
          <div
            className="mk-modal"
            style={{ maxWidth: 560, width: "100%", maxHeight: "90vh", overflow: "auto" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mk-card-head" style={{ padding: "20px 24px 0", borderBottom: "none" }}>
              <div>
                <h3 className="mk-panel-title" style={{ margin: 0, fontSize: 18 }}>
                  {detailItem === "NEW" ? "Tambah Aset Baru" : "Edit Aset"}
                </h3>
                <p className="mk-card-note" style={{ margin: "4px 0 0" }}>
                  {detailItem === "NEW" ? "Masukkan data aset baru ke inventaris." : `Ubah data untuk ${detailItem.kodeAset}.`}
                </p>
              </div>
              <button className="mk-icon-btn" onClick={() => setDetailItem(null)} aria-label="Tutup">
                <Icon name="close" size={16} />
              </button>
            </div>
            <div style={{ padding: "16px 24px 24px" }}>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSaving(true);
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
                  api(url, { method, body })
                    .then(() => {
                      setMsg({ type: "success", text: `Aset ${detailItem === "NEW" ? "ditambahkan" : "diperbarui"}.` });
                      setDetailItem(null);
                      load();
                    })
                    .catch((err: any) => setMsg({ type: "danger", text: err.message }))
                    .finally(() => setSaving(false));
                }}
              >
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
                    <select className="mk-input" name="kategori" required defaultValue={detailItem === "NEW" ? "" : detailItem.kategori}>
                      <option value="" disabled>Pilih kategori</option>
                      {KATEGORI.map((k) => (
                        <option key={k} value={k}>{KATEGORI_LABEL[k]}</option>
                      ))}
                    </select>
                  </div>
                  <div className="mk-field">
                    <label className="mk-field-label">Lab</label>
                    <select className="mk-input" name="labId" required defaultValue={detailItem === "NEW" ? "" : detailItem.labId}>
                      <option value="" disabled>Pilih lab</option>
                      {labs.map((l) => (
                        <option key={l.id} value={l.id}>{l.kode}</option>
                      ))}
                    </select>
                  </div>
                  <div className="mk-field">
                    <label className="mk-field-label">Kondisi</label>
                    <select className="mk-input" name="kondisi" required defaultValue={detailItem === "NEW" ? "" : detailItem.kondisi}>
                      <option value="" disabled>Pilih kondisi</option>
                      {KONDISI.map((k) => (
                        <option key={k} value={k}>{KONDISI_LABEL[k]}</option>
                      ))}
                    </select>
                  </div>
                  <div className="mk-field">
                    <label className="mk-field-label">Tanggal perolehan</label>
                    <input className="mk-input" type="date" name="tanggalPerolehan" defaultValue={detailItem === "NEW" ? "" : (detailItem.tanggalPerolehan || "").slice(0, 10)} />
                  </div>
                  <div className="mk-field" style={{ gridColumn: "1 / -1" }}>
                    <label className="mk-field-label">Catatan</label>
                    <input
                      className="mk-input"
                      name="catatan"
                      placeholder="Jumlah, satuan, keterangan… (mis. Jumlah: 5 Unit)"
                      defaultValue={detailItem === "NEW" ? "" : detailItem.catatan || ""}
                    />
                  </div>
                </div>
                <div className="mk-form-actions" style={{ marginTop: 20, justifyContent: "flex-end" }}>
                  <button type="button" className="mk-btn-secondary mk-btn-sm" onClick={() => setDetailItem(null)}>
                    Batal
                  </button>
                  <button className="mk-btn-primary mk-btn-sm" type="submit" disabled={saving}>
                    {saving ? "Menyimpan…" : detailItem === "NEW" ? "Simpan aset" : "Perbarui aset"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
