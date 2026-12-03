"use client";

import { useCallback, useMemo, useState } from "react";
import { Pagination } from "@/components/Pagination";
import { Icon } from "@/components/Icon";

export type CourseStaffItem = {
  id: string;
  kode: string;
  nama: string;
  kelas: any[];
  instruktur?: any | null;
  asisten: any[];
  labKode?: string | null;
};

export type CourseStaffAsisten = any;
export type CourseStaffPerson = any;

type StaffRoleTablesProps = {
  items: CourseStaffItem[];
  emptyTitle?: string;
  emptyText?: string;
  maxRowsPerRole?: number;
  renderInstructorAction?: (instruktur: CourseStaffPerson) => React.ReactNode;
  renderKelasAction?: (kelas: { id: string; nama: string }) => React.ReactNode;
  renderAsistenAction?: (asisten: CourseStaffAsisten) => React.ReactNode;
  renderCourseMeta?: (item: CourseStaffItem) => React.ReactNode;
};

export function StaffRoleTables({
  items,
  emptyTitle = "Belum ada data",
  emptyText = "",
  maxRowsPerRole = 10,
  renderInstructorAction,
  renderKelasAction,
  renderAsistenAction,
  renderCourseMeta,
}: StaffRoleTablesProps) {
  const [instrukturPage, setInstrukturPage] = useState(1);
  const [instrukturPageSize, setInstrukturPageSize] = useState(maxRowsPerRole);
  const [asistenPage, setAsistenPage] = useState(1);
  const [asistenPageSize, setAsistenPageSize] = useState(maxRowsPerRole);

  const [activeRole, setActiveRole] = useState<"instruktur" | "asisten">("instruktur");

  const itemsByRole = useMemo(() => {
    const instruktur: CourseStaffItem[] = [];
    const asisten: CourseStaffItem[] = [];
    for (const item of items) {
      if (item.instruktur) instruktur.push(item);
      if (item.asisten.length > 0) asisten.push(item);
    }
    return { instruktur, asisten };
  }, [items]);

  const paginate = (list: CourseStaffItem[], page: number, pageSize: number) => {
    const start = (page - 1) * pageSize;
    return list.slice(start, start + pageSize);
  };

  const visibleInstruktur = useMemo(
    () => paginate(itemsByRole.instruktur, instrukturPage, instrukturPageSize),
    [itemsByRole.instruktur, instrukturPage, instrukturPageSize]
  );
  const visibleAsisten = useMemo(
    () => paginate(itemsByRole.asisten, asistenPage, asistenPageSize),
    [itemsByRole.asisten, asistenPage, asistenPageSize]
  );

  const totalInstrukturPages = Math.max(1, Math.ceil(itemsByRole.instruktur.length / instrukturPageSize));
  const totalAsistenPages = Math.max(1, Math.ceil(itemsByRole.asisten.length / asistenPageSize));

  if (items.length === 0) {
    return (
      <div className="staff-empty">
        <div className="staff-empty-icon">
          <Icon name="users" size={48} />
        </div>
        {emptyTitle && <h2 className="staff-empty-title">{emptyTitle}</h2>}
        {emptyText && <p className="staff-empty-text">{emptyText}</p>}
      </div>
    );
  }

  return (
    <div className="staff-role-tables staff-role-table">
      <div className="staff-role-tabs">
        <button
          type="button"
          role="tab"
          aria-selected={activeRole === "instruktur"}
          className={`staff-tab ${activeRole === "instruktur" ? "active" : ""}`}
          onClick={() => setActiveRole("instruktur")}
        >
          <Icon name="staff" size={13} />
          <span>Instruktur</span>
          <span className="staff-tab-count">{itemsByRole.instruktur.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeRole === "asisten"}
          className={`staff-tab ${activeRole === "asisten" ? "active" : ""}`}
          onClick={() => setActiveRole("asisten")}
        >
          <Icon name="users" size={13} />
          <span>Asisten Dosen</span>
          <span className="staff-tab-count">{itemsByRole.asisten.length}</span>
        </button>
      </div>

      {activeRole === "instruktur" ? (
        <div className="staff-role-panel">
          <div className="staff-panel-head">
            <h2 className="staff-panel-heading">Instruktur</h2>
            <p className="staff-panel-note">
              Pengajar pengampu mata kuliah per prodi
            </p>
          </div>
          <div className="staff-card-grid">
            {visibleInstruktur.length === 0 ? (
              <div className="staff-empty-card">
                <Icon name="users" size={32} />
                <p>Belum ada instruktur</p>
              </div>
            ) : (
              visibleInstruktur.map((item) => (
                <div key={item.id} className="staff-card">
                  <div className="staff-card-body">
                    <div className="staff-card-main">
                      <div className="staff-card-identity">
                        <div className="staff-card-avatar">
                          {item.instruktur?.nama
                            ? item.instruktur.nama
                                .split(" ")
                                .map((n: string) => n[0])
                                .join("")
                                .toUpperCase()
                            : "?"}
                        </div>
                        <div className="staff-card-info">
                          <div className="staff-card-name">
                            {item.instruktur?.nama || "Belum ada instruktur"}
                            {item.instruktur?.nim && (
                              <span className="staff-card-nim">({item.instruktur.nim})</span>
                            )}
                          </div>
                          <div className="staff-card-meta">
                            <span>{item.kode}</span>
                            <span>·</span>
                            <span>{item.nama}</span>
                          </div>
                        </div>
                        <div className="staff-card-actions">
                          {renderInstructorAction && renderInstructorAction(item.instruktur)}
                        </div>
                      </div>
                      <div className="staff-card-detail">
                        <div className="staff-card-detail-row">
                          <Icon name="calendar" size={12} />
                          <span>{item.kelas.map((k: any) => k.nama).join(", ")}</span>
                        </div>
                        {renderCourseMeta && renderCourseMeta(item)}
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
          {itemsByRole.instruktur.length > instrukturPageSize && (
            <div className="staff-pagination-wrap">
              <Pagination
                total={itemsByRole.instruktur.length}
                page={instrukturPage}
                pageSize={instrukturPageSize}
                onChange={(nextPage, nextSize) => {
                  setInstrukturPage(nextPage);
                  setInstrukturPageSize(nextSize);
                }}
              />
            </div>
          )}
        </div>
      ) : (
        <div className="staff-role-panel">
          <div className="staff-panel-head">
            <h2 className="staff-panel-heading">Asisten Dosen</h2>
            <p className="staff-panel-note">
              Asisten dosen per mata kuliah
            </p>
          </div>
          <div className="staff-card-grid">
            {visibleAsisten.length === 0 ? (
              <div className="staff-empty-card">
                <Icon name="users" size={32} />
                <p>Belum ada asisten dosen</p>
              </div>
            ) : (
              visibleAsisten.map((item) => (
                <div key={`${item.id}-asisten`} className="staff-card">
                  <div className="staff-card-body">
                    <div className="staff-card-main">
                      <div className="staff-card-identity">
                        <div className="staff-card-avatar">
                          {item.asisten[0]?.nama
                            ? item.asisten[0].nama
                                .split(" ")
                                .map((n: string) => n[0])
                                .join("")
                                .toUpperCase()
                            : "?"}
                        </div>
                        <div className="staff-card-info">
                          <div className="staff-card-name">
                            {item.asisten.map((a) => a.nama).join(", ")}
                            {item.asisten[0]?.nim && (
                              <span className="staff-card-nim">({item.asisten[0].nim})</span>
                            )}
                          </div>
                          <div className="staff-card-meta">
                            <span>{item.kode}</span>
                            <span>·</span>
                            <span>{item.nama}</span>
                          </div>
                        </div>
                        <div className="staff-card-actions">
                          {item.asisten.map((a) =>
                            renderAsistenAction && renderAsistenAction(a)
                          )}
                        </div>
                        {item.asisten.map((a) => (
                          <span className="staff-person-nim-cell">
                            {a.nim ? `(${a.nim})` : "-"}
                          </span>
                        ))}
                      </div>
                      <div className="staff-card-detail">
                        <div className="staff-card-detail-row">
                          <Icon name="calendar" size={12} />
                          <span>{item.kelas.map((k: any) => k.nama).join(", ")}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
          {itemsByRole.asisten.length > asistenPageSize && (
            <div className="staff-pagination-wrap">
              <Pagination
                total={itemsByRole.asisten.length}
                page={asistenPage}
                pageSize={asistenPageSize}
                onChange={(nextPage, nextSize) => {
                  setAsistenPage(nextPage);
                  setAsistenPageSize(nextSize);
                }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
