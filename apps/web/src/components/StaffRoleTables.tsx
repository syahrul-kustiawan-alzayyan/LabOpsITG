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

  // Build flattened list of (item, person) pairs per role so each row is one person
  const instrukturRows = useMemo(() => {
    const rows: Array<{ item: CourseStaffItem; person: CourseStaffPerson }> = [];
    for (const item of items) {
      if (item.instruktur) {
        rows.push({ item, person: item.instruktur });
      }
    }
    return rows;
  }, [items]);

  const asistenRows = useMemo(() => {
    const rows: Array<{ item: CourseStaffItem; person: CourseStaffAsisten }> = [];
    for (const item of items) {
      for (const a of item.asisten) {
        rows.push({ item, person: a });
      }
    }
    return rows;
  }, [items]);

  const paginate = (
    list: Array<{ item: CourseStaffItem; person: CourseStaffPerson | CourseStaffAsisten }>,
    page: number,
    pageSize: number
  ) => {
    const start = (page - 1) * pageSize;
    return list.slice(start, start + pageSize);
  };

  const visibleInstruktur = useMemo(
    () => paginate(instrukturRows, instrukturPage, instrukturPageSize),
    [instrukturRows, instrukturPage, instrukturPageSize]
  );
  const visibleAsisten = useMemo(
    () => paginate(asistenRows, asistenPage, asistenPageSize),
    [asistenRows, asistenPage, asistenPageSize]
  );

  const totalInstrukturPages = Math.max(1, Math.ceil(instrukturRows.length / instrukturPageSize));
  const totalAsistenPages = Math.max(1, Math.ceil(asistenRows.length / asistenPageSize));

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
          <span className="staff-tab-count">{instrukturRows.length}</span>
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
          <span className="staff-tab-count">{asistenRows.length}</span>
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
                  <th>NIM</th>
                  <th>Aksi</th>
                  {renderCourseMeta && <th>Aksi Tambahan</th>}
                </tr>
              </thead>
              <tbody>
                {visibleInstruktur.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="staff-empty-cell">
                      Belum ada instruktur
                    </td>
                  </tr>
                ) : (
                  visibleInstruktur.map(({ item, person }) => (
                    <tr key={`${item.id}-${person.id}`}>
                      <td>
                        <div className="staff-cell-main">
                          <strong>{item.nama}</strong>
                          <span className="staff-cell-sub">{item.kode}</span>
                        </div>
                        {renderCourseMeta && renderCourseMeta(item)}
                      </td>
                      <td>
                        <span className="staff-cell-classes">
                          {item.kelas.map((k: any) => k.nama).join(", ")}
                        </span>
                        {renderKelasAction && renderKelasAction({ id: item.id, nama: item.nama })}
                      </td>
                      <td>
                        <strong>{person.nama}</strong>
                        {person.nim && (
                          <span className="staff-person-nim-cell">({person.nim})</span>
                        )}
                        {renderInstructorAction && renderInstructorAction(person)}
                      </td>
                      <td>{person.nim ?? "-"}</td>
                      <td></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {instrukturRows.length > instrukturPageSize && (
            <div className="staff-pagination-wrap">
              <Pagination
                total={instrukturRows.length}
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
          <h2 className="staff-panel-heading">Asisten Dosen</h2>
          <div className="staff-table-wrap">
            <table className="staff-table">
              <thead>
                <tr>
                  <th>Mata Kuliah</th>
                  <th>Kelas</th>
                  <th>Asisten Dosen</th>
                  <th>NIM</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {visibleAsisten.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="staff-empty-cell">
                      Belum ada asisten dosen
                    </td>
                  </tr>
                ) : (
                  visibleAsisten.map(({ item, person }) => (
                    <tr key={`${item.id}-${person.id}`}>
                      <td>
                        <div className="staff-cell-main">
                          <strong>{item.nama}</strong>
                          <span className="staff-cell-sub">{item.kode}</span>
                        </div>
                      </td>
                      <td>{item.kelas.map((k: any) => k.nama).join(", ")}</td>
                      <td>
                        <strong>{person.nama}</strong>{" "}
                        {person.nim && (
                          <span className="staff-person-nim-cell">
                            ({person.nim})
                          </span>
                        )}
                        {renderAsistenAction && renderAsistenAction(person)}
                      </td>
                      <td>{person.nim ?? "-"}</td>
                      <td></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {asistenRows.length > asistenPageSize && (
            <div className="staff-pagination-wrap">
              <Pagination
                total={asistenRows.length}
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
