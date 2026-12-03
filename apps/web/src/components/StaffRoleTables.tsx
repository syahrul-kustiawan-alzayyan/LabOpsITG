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

  const visibleInstruktur = useMemo(() => paginate(itemsByRole.instruktur, instrukturPage, instrukturPageSize), [itemsByRole.instruktur, instrukturPage, instrukturPageSize]);
  const visibleAsisten = useMemo(() => paginate(itemsByRole.asisten, asistenPage, asistenPageSize), [itemsByRole.asisten, asistenPage, asistenPageSize]);

  const totalInstrukturPages = Math.max(1, Math.ceil(itemsByRole.instruktur.length / instrukturPageSize));
  const totalAsistenPages = Math.max(1, Math.ceil(itemsByRole.asisten.length / asistenPageSize));

  if (items.length === 0) {
    return (
      <div className="staff-empty">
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
          Instruktur
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeRole === "asisten"}
          className={`staff-tab ${activeRole === "asisten" ? "active" : ""}`}
          onClick={() => setActiveRole("asisten")}
        >
          <Icon name="users" size={13} />
          Asisten Dosen
        </button>
      </div>

      {activeRole === "instruktur" ? (
        <div className="staff-role-panel">
          <h2 className="staff-panel-heading">Instruktur</h2>
          <div className="staff-table-wrap">
            <table className="staff-table">
              <thead>
                <tr>
                  <th>Mata Kuliah</th>
                  <th>Kelas</th>
                  <th>Instruktur</th>
                  <th>Aksi</th>
                  {renderCourseMeta && <th>Aksi Tambahan</th>}
                </tr>
              </thead>
              <tbody>
                {visibleInstruktur.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="staff-empty-cell">
                      Belum ada instruktur
                    </td>
                  </tr>
                ) : (
                  visibleInstruktur.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.nama}</strong> ({item.kode})
                        {renderCourseMeta && renderCourseMeta(item)}
                      </td>
                      <td>
                        {item.kelas.map((k: any) => k.nama).join(", ")}
                        {renderKelasAction && renderKelasAction({ id: item.id, nama: item.nama })}
                      </td>
                      <td>
                        {item.instruktur ? (
                          <>
                            <strong>{item.instruktur.nama}</strong>{" "}
                            {item.instruktur.nim && ` (${item.instruktur.nim})`}
                            {renderInstructorAction && renderInstructorAction(item.instruktur)}
                          </>
                        ) : (
                          <span className="staff-unassigned">Belum ada instruktur</span>
                        )}
                      </td>
                      <td></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {itemsByRole.instruktur.length > instrukturPageSize && (
            <Pagination
              total={itemsByRole.instruktur.length}
              page={instrukturPage}
              pageSize={instrukturPageSize}
              onChange={(nextPage, nextSize) => {
                setInstrukturPage(nextPage);
                setInstrukturPageSize(nextSize);
              }}
            />
          )}
        </div>
      ) : (
        <div className="staff-role-panel">
          <h2 className="staff-panel-heading">Asisten Dosen</h2>
          <div className="staff-table-wrap">
            <table className="staff-table">
              <thead>
                <tr>
                  <th>Mata Kuliah</th>
                  <th>Kelas</th>
                  <th>Asisten Dosen</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {visibleAsisten.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="staff-empty-cell">
                      Belum ada asisten dosen
                    </td>
                  </tr>
                ) : (
                  visibleAsisten.map((item) => (
                    <tr key={`${item.id}-asisten`}>
                      <td>
                        <strong>{item.nama}</strong> ({item.kode})
                        {renderCourseMeta && renderCourseMeta(item)}
                      </td>
                      <td>{item.kelas.join(", ")}</td>
                      <td>
                        {item.asisten.map((a) => (
                          <div key={a.id} className="staff-asisten-row">
                            <strong>{a.nama}</strong>{" "}
                            {a.nim && (
                              <span className="staff-person-nim-cell">({a.nim})</span>
                            )}
                            {renderAsistenAction && renderAsistenAction(a)}
                          </div>
                        ))}
                      </td>
                      <td></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {itemsByRole.asisten.length > asistenPageSize && (
            <Pagination
              total={itemsByRole.asisten.length}
              page={asistenPage}
              pageSize={asistenPageSize}
              onChange={(nextPage, nextSize) => {
                setAsistenPage(nextPage);
                setAsistenPageSize(nextSize);
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
