"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, withPeriode } from "@/lib/api";
import { Icon } from "@/components/Icon";
import { Pagination } from "@/components/Pagination";
import { downloadCsv } from "@/lib/export";

const KONDISI = ["BAIK", "PERLU_PERAWATAN", "RUSAK", "DIHAPUSKAN"];

const KONDISI_LABEL: Record<string, string> = {
  BAIK: "Baik",
  PERLU_PERAWATAN: "Perlu perawatan",
  RUSAK: "Rusak",
  DIHAPUSKAN: "Dihapuskan",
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
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [detailItem, setDetailItem] = useState<any>(null);
  const [editItem, setEditItem] = useState<any>(null);
  const [editJumlahBaik, setEditJumlahBaik] = useState(0);
  const [editJumlahRusak, setEditJumlahRusak] = useState(0);
  const [editLemari, setEditLemari] = useState("");
  const [saving, setSaving] = useState(false);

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

  const counts = useMemo(() => {
    const base: Record<string, number> = { BAIK: 0, PERLU_PERAWATAN: 0, RUSAK: 0, DIHAPUSKAN: 0 };
    for (const it of items) base[it.kondisi] = (base[it.kondisi] || 0) + 1;
    return base;
  }, [items]);

  const filteredVisible = useMemo(() => {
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

  const visible = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredVisible.slice(start, start + pageSize);
  }, [filteredVisible, page, pageSize]);

  // Reset page when filters change
  useEffect(() => {
    setPage(1);
  }, [search, filterLab, filterKondisi, filterKategori]);

  // Urutkan lab berdasarkan kode, kelompokkan item per lab
  const itemsByLab = useMemo(() => {
    const grouped: Record<string, any[]> = {};
    for (const it of visible) {
      const key = it.labId || "no-lab";
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(it);
    }
    return grouped;
  }, [visible]);

  const orderedLabIds = useMemo(() => {
    return [...Object.keys(itemsByLab)].sort((a, b) => {
      const la = labs.find((l) => l.id === a);
      const lb = labs.find((l) => l.id === b);
      const ka = (la?.kode || a).toLowerCase();
      const kb = (lb?.kode || b).toLowerCase();
      return ka.localeCompare(kb);
    });
  }, [itemsByLab, labs]);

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

  async function saveItem() {
    if (!editItem) return;
    try {
      const catatan = `Jumlah Baik: ${editJumlahBaik}, Jumlah Rusak: ${editJumlahRusak}${editLemari ? ', Lemari ' + editLemari : ''}`;
      await api(`/inventory/${editItem.id}`, {
        method: "PUT",
        body: { kondisi: editItem.kondisi, catatan },
      });
      setMsg({ type: "success", text: "Data aset diperbarui." });
      setEditItem(null);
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
      visible.map((it) => {
        const catatan = it.catatan || "";
        const jumlahBaikMatch = catatan.match(/Jumlah Baik:\s*([^,\n|]+)/);
        const jumlahRusakMatch = catatan.match(/Jumlah Rusak:\s*([^,\n|]+)/);
        const jumlahMatch = catatan.match(/Jumlah:\s*([^,\n|]+)/);
        const lemariMatch = catatan.match(/Lemari\s*(\d+)/i);
        let jumlahBaik: string, jumlahRusak: string;
        if (jumlahBaikMatch && jumlahRusakMatch) {
          jumlahBaik = jumlahBaikMatch[1]?.trim() || "0";
          jumlahRusak = jumlahRusakMatch[1]?.trim() || "0";
        } else if (jumlahMatch) {
          const rusakFromOld = catatan.match(/Rusak:\s*([^,\n|]+)/);
          if (rusakFromOld) {
            jumlahRusak = rusakFromOld[1]?.trim() || "0";
            jumlahBaik = jumlahMatch[1]?.trim() || "0";
          } else {
            const jumlah = jumlahMatch[1]?.trim() || "0";
            if (it.kondisi === "RUSAK" || it.kondisi === "DIHAPUSKAN") {
              jumlahBaik = "0";
              jumlahRusak = jumlah;
            } else {
              jumlahBaik = jumlah;
              jumlahRusak = "0";
            }
          }
        } else {
          if (it.kondisi === "RUSAK" || it.kondisi === "DIHAPUSKAN") {
            jumlahBaik = "0";
            jumlahRusak = "1";
          } else {
            jumlahBaik = "1";
            jumlahRusak = "0";
          }
        }
        const lemari = lemariMatch ? lemariMatch[1]?.trim() || "-" : "-";
        return {
          kodeAset: it.kodeAset,
          nama: it.nama,
          kategori: KATEGORI_LABEL[it.kategori] || it.kategori,
          lab: it.lab?.kode,
          kondisi: KONDISI_LABEL[it.kondisi] || it.kondisi,
          jumlahBaik,
          jumlahRusak,
          lemari,
          catatan: it.catatan || "",
        };
      })
    );

  return (
    <div>
      {/* Header — konsisten dengan halaman lain */}
      <div className="staff-section-head reveal">
        <div>
          <h2 className="staff-section-title">Inventaris Lab</h2>
          <p className="staff-section-note">
            Kelola aset per laboratorium, pantau kondisi perangkat, dan catat mutasi antar-ruang.
          </p>
        </div>
        <div className="staff-table-actions">
          <button className="btn btn-secondary btn-sm" onClick={exportVisible} title="Ekspor data yang sedang ditampilkan">
            <Icon name="report" size={14} /> Ekspor CSV
          </button>
          {canManageInventory && (
            <button className="btn btn-sm" onClick={() => setDetailItem("NEW")}>
              <Icon name="plus" size={14} /> Tambah aset
            </button>
          )}
        </div>
      </div>

      {msg && (
        <div className={`mk-alert mk-alert-${msg.type === "danger" ? "danger" : "success"}`} role="status">
          {msg.text}
        </div>
      )}

      {/* Stat cards — overview */}
      <div className="mk-stats" style={{ marginBottom: 20 }}>
        <div className="mk-stat-card">
          <div className="mk-stat-icon bg-petrol-soft">
            <Icon name="inventory" size={20} />
          </div>
          <div className="mk-stat-body">
            <span className="mk-stat-label">Total aset</span>
            <span className="mk-stat-value">{items.length}</span>
            <span className="mk-stat-note">seluruh lab</span>
          </div>
        </div>
        <div className="mk-stat-card">
          <div className="mk-stat-icon bg-signal-soft" style={{ background: "#f0f8f4", color: "#2f6b3c" }}>
            <Icon name="check" size={20} />
          </div>
          <div className="mk-stat-body">
            <span className="mk-stat-label">Kondisi baik</span>
            <span className="mk-stat-value">{counts.BAIK}</span>
            <span className="mk-stat-note">siap digunakan</span>
          </div>
        </div>
        <div className={`mk-stat-card ${counts.PERLU_PERAWATAN > 0 ? "is-alert" : ""}`}>
          <div className="mk-stat-icon bg-amber-soft" style={{ background: "#fffbeb", color: "#d97706" }}>
            <Icon name="refresh" size={20} />
          </div>
          <div className="mk-stat-body">
            <span className="mk-stat-label">Perlu perawatan</span>
            <span className="mk-stat-value">{counts.PERLU_PERAWATAN}</span>
            <span className="mk-stat-note">jadwalkan pemeriksaan</span>
          </div>
        </div>
        <div className={`mk-stat-card ${counts.RUSAK > 0 ? "is-danger" : ""}`}>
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
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <div className="mk-field" style={{ flex: "1 1 260px", minWidth: 200 }}>
            <label className="mk-field-label">Cari aset</label>
            <div style={{ position: "relative" }}>
              <input
                className="mk-input"
                placeholder="Kode, nama atau lab…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ paddingLeft: 34 }}
              />
              <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--ink-soft)" }}>
                <Icon name="search" size={15} />
              </span>
            </div>
          </div>
          <div className="mk-field" style={{ minWidth: 160 }}>
            <label className="mk-field-label">Lab</label>
            <select className="mk-input" value={filterLab} onChange={(e) => setFilterLab(e.target.value)}>
              <option value="">Semua lab</option>
              {labs.map((l) => (
                <option key={l.id} value={l.id}>{l.kode}</option>
              ))}
            </select>
          </div>
          <div className="mk-field" style={{ minWidth: 160 }}>
            <label className="mk-field-label">Kategori</label>
            <select className="mk-input" value={filterKategori} onChange={(e) => setFilterKategori(e.target.value)}>
              <option value="">Semua</option>
              {KATEGORI.map((k) => (
                <option key={k} value={k}>{KATEGORI_LABEL[k]}</option>
              ))}
            </select>
          </div>
          <div className="mk-field" style={{ minWidth: 160 }}>
            <label className="mk-field-label">Kondisi</label>
            <select className="mk-input" value={filterKondisi} onChange={(e) => setFilterKondisi(e.target.value)}>
              <option value="">Semua</option>
              {KONDISI.map((k) => (
                <option key={k} value={k}>{KONDISI_LABEL[k]}</option>
              ))}
            </select>
          </div>
          <div style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center" }}>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="mk-btn-ghost mk-btn-sm"
                style={{ padding: "6px 10px", fontSize: 13, color: "var(--petrol-600)", fontWeight: 600 }}
              >
                Reset filter
              </button>
            )}
            {canManageInventory && (
              <button className="mk-btn-primary mk-btn-sm" onClick={() => setDetailItem("NEW")}>
                <Icon name="plus" size={13} /> Tambah aset
              </button>
            )}
          </div>
        </div>

        {hasFilters && (
          <p style={{ marginTop: 10, fontSize: 12.5, color: "var(--ink-soft)", marginLeft: 0 }}>
            {visible.length} aset cocok dengan filter saat ini
          </p>
        )}
      </div>

      {/* Konten utama — grup per lokasi (lab) */}
      {loading ? (
        <div style={{ padding: "0 28px" }}>
          {[0, 1, 2].map((i) => (
            <div key={i} className="mk-skeleton-card" style={{ height: 160 }} />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="mk-empty-card" style={{ textAlign: "center", padding: "60px 20px" }}>
          <div style={{ opacity: 0.3, fontSize: 48, lineHeight: 1 }}><Icon name="inventory" size={48} /></div>
          <p className="mk-empty-title">{hasFilters ? "Tidak ada aset yang cocok" : "Belum ada aset"}</p>
          <p className="mk-empty-text">
            {hasFilters
              ? "Coba longgarkan filter atau kata kunci pencarian."
              : "Mulai dengan menambahkan aset pertama ke inventaris."}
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
      ) : (
        <div style={{ padding: "0 28px" }}>
          {orderedLabIds.map((labId) => {
            const lab = labs.find((l) => l.id === labId);
            const labItems = itemsByLab[labId];
            const baik = labItems.filter((it) => it.kondisi === "BAIK").length;
            const rusak = labItems.filter((it) => it.kondisi === "RUSAK").length;
            const namaLab = lab?.nama?.replace(/^DAFTAR INVENTARIS RUANG\s*\/?\s*/, "") || "Lab tidak diketahui";

            return (
              <div key={labId} className="mk-card" style={{ marginBottom: 20, borderRadius: 12, overflow: "hidden", border: "1px solid var(--line)" }}>
                <div className="mk-card-head" style={{ padding: "14px 20px", background: "var(--surface-2)", borderBottom: "1px solid var(--line)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, fontWeight: 700, letterSpacing: "0.04em", color: "var(--petrol-600)", background: "var(--petrol-050)", border: "1px solid rgba(15, 76, 76, 0.14)", padding: "3px 9px", borderRadius: "8px", flexShrink: 0 }}>
                      {lab?.kode || labId}
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ margin: 0, fontSize: 14.5, fontWeight: 700, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {namaLab}
                      </p>
                      <p style={{ margin: "2px 0 0", fontSize: 11.5, color: "var(--ink-soft)" }}>
                        {labItems.length} aset{rusak > 0 ? ` · ${rusak} rusak` : " · semua baik"}
                      </p>
                    </div>
                    <span style={{ fontFamily: "var(--font-mono)", fontSize: 16, fontWeight: 700, color: rusak > 0 ? "#e11d48" : "var(--ink)", lineHeight: 1.1 }}>
                      {labItems.length}
                    </span>
                  </div>
                </div>
                <div style={{ padding: 12 }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, background: "#fff" }}>
                    <thead>
                      <tr style={{ borderBottom: "2px solid var(--line-strong)" }}>
                        <th style={{ textAlign: "left", padding: "10px 14px", color: "var(--ink-soft)", fontWeight: 600, fontSize: 11, textTransform: "uppercase", whiteSpace: "nowrap" }}>Kode aset</th>
                        <th style={{ textAlign: "left", padding: "10px 14px", color: "var(--ink-soft)", fontWeight: 600, fontSize: 11, textTransform: "uppercase", whiteSpace: "nowrap" }}>Nama barang</th>
                        <th style={{ textAlign: "left", padding: "10px 14px", color: "var(--ink-soft)", fontWeight: 600, fontSize: 11, textTransform: "uppercase", whiteSpace: "nowrap" }}>Kategori</th>
                        <th style={{ textAlign: "right", padding: "10px 14px", color: "var(--ink-soft)", fontWeight: 600, fontSize: 11, textTransform: "uppercase", whiteSpace: "nowrap" }}>Jumlah Baik</th>
                        <th style={{ textAlign: "right", padding: "10px 14px", color: "var(--ink-soft)", fontWeight: 600, fontSize: 11, textTransform: "uppercase", whiteSpace: "nowrap" }}>Jumlah Rusak</th>
                        <th style={{ textAlign: "right", padding: "10px 14px", color: "var(--ink-soft)", fontWeight: 600, fontSize: 11, textTransform: "uppercase", whiteSpace: "nowrap" }}>Lemari</th>
                        <th style={{ textAlign: "right", padding: "10px 14px", color: "var(--ink-soft)", fontWeight: 600, fontSize: 11, textTransform: "uppercase", whiteSpace: "nowrap" }}>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {labItems.map((it) => {
                        const catatan = it.catatan || "";
                        const jumlahBaikMatch = catatan.match(/Jumlah Baik:\s*([^,\n|]+)/);
                        const jumlahRusakMatch = catatan.match(/Jumlah Rusak:\s*([^,\n|]+)/);
                        const jumlahMatch = catatan.match(/Jumlah:\s*([^,\n|]+)/);
                        const lemariMatch = catatan.match(/Lemari\s*(\d+)/i);
                        let jumlahBaik: string, jumlahRusak: string;
                        if (jumlahBaikMatch && jumlahRusakMatch) {
                          jumlahBaik = jumlahBaikMatch[1]?.trim() || "0";
                          jumlahRusak = jumlahRusakMatch[1]?.trim() || "0";
                        } else if (jumlahMatch) {
                          const rusakFromOld = catatan.match(/Rusak:\s*([^,\n|]+)/);
                          if (rusakFromOld) {
                            jumlahRusak = rusakFromOld[1]?.trim() || "0";
                            jumlahBaik = jumlahMatch[1]?.trim() || "0";
                          } else {
                            const jumlah = jumlahMatch[1]?.trim() || "0";
                            if (it.kondisi === "RUSAK" || it.kondisi === "DIHAPUSKAN") {
                              jumlahBaik = "0";
                              jumlahRusak = jumlah;
                            } else {
                              jumlahBaik = jumlah;
                              jumlahRusak = "0";
                            }
                          }
                        } else {
                          if (it.kondisi === "RUSAK" || it.kondisi === "DIHAPUSKAN") {
                            jumlahBaik = "0";
                            jumlahRusak = "1";
                          } else {
                            jumlahBaik = "1";
                            jumlahRusak = "0";
                          }
                        }
                        const lemari = lemariMatch ? lemariMatch[1]?.trim() || "-" : "-";
                        return (
                          <tr key={it.id} style={{ borderBottom: "1px solid var(--line)" }}>
                            <td style={{ padding: "10px 14px", fontWeight: 600, color: "var(--ink)", fontSize: 12.5, fontFamily: "var(--font-mono)", whiteSpace: "nowrap" }}>
                              {it.kodeAset}
                            </td>
                            <td style={{ padding: "10px 14px", color: "var(--ink)", fontSize: 13 }}>
                              <div style={{ fontWeight: 600 }}>{it.nama}</div>
                              {it.catatan && (
                                <div style={{ fontSize: 11.5, color: "var(--ink-soft)", marginTop: 2 }}>
                                  {(it.catatan.length > 80 ? it.catatan.slice(0, 80) + "…" : it.catatan)}
                                </div>
                              )}
                            </td>
                            <td style={{ padding: "10px 14px", color: "var(--ink-soft)", fontSize: 12.5 }}>
                              {KATEGORI_LABEL[it.kategori] || it.kategori}
                            </td>
                            <td style={{ padding: "10px 14px", fontWeight: 600, color: "#2f6b3f", fontSize: 13, textAlign: "right" }}>{jumlahBaik}</td>
                            <td style={{ padding: "10px 14px", fontWeight: 600, color: "#e11d48", fontSize: 13, textAlign: "right" }}>{jumlahRusak}</td>
                            <td style={{ padding: "10px 14px", textAlign: "right" }}>
                              <span style={{ display: "inline-block", padding: "2px 8px", borderRadius: "6px", background: "var(--petrol-050)", color: "var(--petrol-600)", border: "1px solid rgba(15, 76, 76, 0.14)", fontSize: "12px", fontWeight: 600, fontFamily: "var(--font-mono)" }}>
                                Lemari {lemari}
                              </span>
                            </td>
                            <td style={{ padding: "10px 14px", textAlign: "right" }}>
                              {canManageInventory && (
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => {
                                    setEditItem(it);
                                    setEditJumlahBaik(Number(jumlahBaik) || 0);
                                    setEditJumlahRusak(Number(jumlahRusak) || 0);
                                    setEditLemari(lemari === "-" ? "" : lemari);
                                  }}
                                  style={{ padding: "4px 10px", fontSize: 12 }}
                                >
                                  Edit
                                </button>
                              )}
                              {canManageInventory && (
                                <button className="mk-btn-danger mk-btn-sm" onClick={() => remove(it)} style={{ padding: "4px 10px", fontSize: 12 }}>
                                  Hapus
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {filteredVisible.length > pageSize && (
        <div style={{ marginTop: 20 }}>
          <Pagination
            total={filteredVisible.length}
            page={page}
            pageSize={pageSize}
            onChange={(np) => setPage(np)}
          />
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

      {/* Modal edit jumlah baik & rusak per item */}
      {editItem && (
        <div className="staff-modal-backdrop" onClick={() => setEditItem(null)} style={{ zIndex: 90 }}>
          <div className="staff-modal" onClick={(e) => e.stopPropagation()}>
            <div className="staff-modal-head">
              <div>
                <h3 className="staff-modal-title">Edit Aset</h3>
                <p className="staff-modal-sub">{editItem.kodeAset} — {editItem.nama}</p>
              </div>
              <button className="staff-modal-close" onClick={() => setEditItem(null)} aria-label="Tutup">
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="staff-modal-body">
              <div className="staff-modal-section">
                <span className="staff-modal-section-title">Data aset</span>
                <div className="staff-modal-field">
                  <label className="staff-modal-label">Kode aset</label>
                  <input className="staff-modal-input" value={editItem.kodeAset} readOnly />
                </div>
                <div className="staff-modal-field">
                  <label className="staff-modal-label">Nama barang</label>
                  <input className="staff-modal-input" value={editItem.nama} readOnly />
                </div>
                <div className="staff-modal-field">
                  <label className="staff-modal-label">Kategori</label>
                  <input className="staff-modal-input" value={KATEGORI_LABEL[editItem.kategori] || editItem.kategori} readOnly />
                </div>
                <div className="staff-modal-field">
                  <label className="staff-modal-label">Jumlah Baik</label>
                  <input
                    className="staff-modal-input"
                    type="number"
                    min={0}
                    value={editJumlahBaik}
                    onChange={(e) => setEditJumlahBaik(Number(e.target.value) || 0)}
                    placeholder="Contoh: 5"
                  />
                </div>
                <div className="staff-modal-field">
                  <label className="staff-modal-label">Jumlah Rusak</label>
                  <input
                    className="staff-modal-input"
                    type="number"
                    min={0}
                    value={editJumlahRusak}
                    onChange={(e) => setEditJumlahRusak(Number(e.target.value) || 0)}
                    placeholder="Contoh: 1"
                  />
                </div>
                <div className="staff-modal-field">
                  <label className="staff-modal-label">Lemari</label>
                  <input
                    className="staff-modal-input"
                    type="number"
                    min={1}
                    max={4}
                    value={editLemari}
                    onChange={(e) => setEditLemari(e.target.value)}
                    placeholder="Contoh: 1"
                  />
                </div>
              </div>
            </div>
            <div className="staff-modal-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setEditItem(null)}>
                Batal
              </button>
              <button type="button" className="btn" onClick={saveItem} disabled={saving}>
                {saving ? "Menyimpan…" : "Simpan perubahan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
