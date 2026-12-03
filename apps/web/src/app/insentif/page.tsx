"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { ApiError, api, withPeriode, getSelectedPeriodeId } from "@/lib/api";
import { downloadCsv } from "@/lib/export";
import { Icon } from "@/components/Icon";
import { Modal, useConfirm } from "@/components/Modal";
import { Pagination } from "@/components/Pagination";

type Peran = "INSTRUKTUR" | "ASISTEN_DOSEN";
type Tab = "tarif" | "rekap";

type Prodi = { id: string; kode: string; nama: string };
type MataKuliah = { id: string; kode: string; nama: string; prodiId?: string };
type Periode = { id: string; kode: string; nama: string; isCurrent?: boolean };
type Rate = {
  id: string;
  prodiId: string;
  prodi: Prodi | null;
  mataKuliahId: string | null;
  mataKuliah: { id: string; kode: string; nama: string } | null;
  periodeId: string;
  periode: Periode | null;
  peran: Peran;
  peranLabel: string;
  nominalPerPertemuan: number;
  scope: string;
  scopeKey: string;
  updatedAt: string;
};
type Pertemuan = {
  id: string;
  tanggal: string;
  pertemuanKe: number | null;
  kelas: string;
  labKode: string;
  jamMulai: string;
  jamSelesai: string;
  materi: string | null;
  validatedAt: string | null;
  kaprodiValidatedAt: string | null;
};
type RekapRow = {
  key: string;
  prodiId: string;
  prodi: Prodi | null;
  user: { id: string; nama: string; email: string };
  peran: Peran;
  peranLabel: string;
  mataKuliah: { id: string; kode: string; nama: string };
  pertemuanCount: number;
  tarif: number | null;
  tarifSumber: "override" | "default" | null;
  belumDiatur: boolean;
  total: number;
  pertemuan: Pertemuan[];
};
type CommonData = {
  prodis: Prodi[];
  prodiId: string | null;
  periodes: Periode[];
  periodeId: string;
  periode: Periode;
  mataKuliah: MataKuliah[];
  canWrite: boolean;
  peranLabel: Record<Peran, string>;
};
type RatesData = CommonData & { rates: Rate[] };
type RekapData = CommonData & {
  summary: {
    totalPertemuan: number;
    totalNominal: number;
    pengajarCount: number;
    mataKuliahCount: number;
    belumDiaturCount: number;
  };
  rows: RekapRow[];
};

type RekapCourseRow = RekapRow & {
  /** Pertemuan setelah filter bulan diterapkan. */
  pertemuan: Pertemuan[];
  pertemuanCount: number;
  total: number;
};
type RekapPerson = {
  key: string;
  user: RekapRow["user"];
  peran: Peran;
  peranLabel: string;
  prodi: Prodi | null;
  courses: RekapCourseRow[];
  pertemuanCount: number;
  total: number;
  belumDiaturCount: number;
};

const PERAN: Peran[] = ["INSTRUKTUR", "ASISTEN_DOSEN"];
const PERAN_LABEL: Record<Peran, string> = { INSTRUKTUR: "Instruktur", ASISTEN_DOSEN: "Asisten Dosen" };

function rupiah(value: number | null) {
  if (value === null) return "Belum diatur";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

function tanggalPendek(value: string) {
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? "-"
    : new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric" }).format(d);
}

function bulanLabel(key: string) {
  const [year, month] = key.split("-").map(Number);
  if (!year || !month) return key;
  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

function pesan(error: unknown) {
  return error instanceof ApiError ? error.message : "Data insentif belum dapat dimuat.";
}

export default function InsentifPage() {
  const [tab, setTab] = useState<Tab>("tarif");
  const [me, setMe] = useState<any>(null);
  const [prodiId, setProdiId] = useState("");
  const [bulan, setBulan] = useState("");
  const [courseFilter, setCourseFilter] = useState("");
  const [search, setSearch] = useState("");
  const [ratesData, setRatesData] = useState<RatesData | null>(null);
  const [rekapData, setRekapData] = useState<RekapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "success" | "danger"; text: string } | null>(null);
  const [editor, setEditor] = useState<{ peran: Peran; mataKuliahId: string; nominal: string } | null>(null);
  const [detail, setDetail] = useState<RekapCourseRow | null>(null);
  const [peranTab, setPeranTab] = useState<Peran>("INSTRUKTUR");
  const [instrukturPage, setInstrukturPage] = useState(1);
  const [instrukturPageSize, setInstrukturPageSize] = useState(10);
  const [asistenPage, setAsistenPage] = useState(1);
  const [asistenPageSize, setAsistenPageSize] = useState(10);
  const { confirm, dialog: confirmDialog } = useConfirm();

  const isPengajar =
    me?.user?.role === "INSTRUKTUR" || me?.user?.role === "ASISTEN_DOSEN";

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initial = params.get("tab");
    if (initial === "tarif" || initial === "rekap") setTab(initial);
    const selectedProdi = params.get("prodiId");
    if (selectedProdi) setProdiId(selectedProdi);
    api<any>("/auth/me")
      .then((res) => setMe(res))
      .catch(() => setMe({ user: null }));
  }, []);

  const queryOf = useCallback(
    (withFilters = true) => {
      const params = new URLSearchParams(withPeriode({}));
      if (prodiId) params.set("prodiId", prodiId);
      if (withFilters) {
        if (courseFilter) params.set("mataKuliahId", courseFilter);
        if (search.trim()) params.set("search", search.trim());
      }
      const query = params.toString();
      return query ? `?${query}` : "";
    },
    [prodiId, courseFilter, search],
  );

  const load = useCallback(async () => {
    if (!me) return;
    setLoading(true);
    setMsg(null);
    try {
      const rekap = await api<RekapData>(`/insentif/rekap${queryOf()}`);
      setRekapData(rekap);
      if (!isPengajar) {
        const rates = await api<RatesData>(`/insentif/rates${queryOf(false)}`);
        setRatesData(rates);
      }
    } catch (error) {
      setMsg({ type: "danger", text: pesan(error) });
    } finally {
      setLoading(false);
    }
  }, [me, isPengajar, queryOf]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const handler = () => void load();
    window.addEventListener("labops:periode-changed", handler);
    return () => window.removeEventListener("labops:periode-changed", handler);
  }, [load]);

  const changeTab = (next: Tab) => {
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState({}, "", url);
  };

  const changeProdi = (id: string) => {
    setProdiId(id);
    setCourseFilter("");
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("prodiId", id);
    else url.searchParams.delete("prodiId");
    window.history.replaceState({}, "", url);
  };

  const effectivePeriodeId = getSelectedPeriodeId() || rekapData?.periodeId || ratesData?.periodeId || "";

  const bulanOptions = useMemo(() => {
    const keys = new Set<string>();
    for (const row of rekapData?.rows || []) {
      for (const p of row.pertemuan) {
        const key = (p.tanggal || "").slice(0, 7);
        if (key) keys.add(key);
      }
    }
    return Array.from(keys).sort((a, b) => b.localeCompare(a));
  }, [rekapData]);

  useEffect(() => {
    if (bulan && bulanOptions.length > 0 && !bulanOptions.includes(bulan)) {
      setBulan("");
    }
  }, [bulan, bulanOptions]);

  const saveRate = async (mataKuliahId: string | null, peran: Peran, nominal: string) => {
    const value = Number(nominal);
    if (!Number.isInteger(value) || value < 0) {
      setMsg({ type: "danger", text: "Nominal harus bilangan bulat tidak negatif." });
      return false;
    }
    setSaving(true);
    setMsg(null);
    try {
      await api("/insentif/rates", {
        method: "PUT",
        body: {
          periodeId: effectivePeriodeId,
          mataKuliahId: mataKuliahId || undefined,
          peran,
          nominalPerPertemuan: value,
        },
      });
      setEditor(null);
      await load();
      setMsg({ type: "success", text: "Tarif insentif disimpan." });
      return true;
    } catch (error) {
      setMsg({ type: "danger", text: pesan(error) });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const deleteRate = async (rate: Rate) => {
    const ok = await confirm({
      title: "Hapus tarif insentif",
      message: `Hapus tarif ${rate.peranLabel} untuk ${rate.mataKuliah ? rate.mataKuliah.nama : "default prodi"}?`,
      detail: "Perhitungan rekap akan kembali memakai tarif default prodi bila tersedia.",
      confirmLabel: "Hapus tarif",
    });
    if (!ok) return;
    try {
      await api(`/insentif/rates/${rate.id}`, { method: "DELETE" });
      await load();
      setMsg({ type: "success", text: "Tarif insentif dihapus." });
    } catch (error) {
      setMsg({ type: "danger", text: pesan(error) });
    }
  };

  const people = useMemo(() => {
    const map = new Map<string, RekapPerson>();
    for (const row of rekapData?.rows || []) {
      if (courseFilter && row.mataKuliah.id !== courseFilter) continue;
      const pertemuan = row.pertemuan.filter((p) => {
        const key = (p.tanggal || "").slice(0, 7);
        return !!key && (!bulan || key === bulan);
      });
      if (!pertemuan.length) continue;

      // Pisahkan peran sejak awal: satu orang yang pernah menjadi instruktur
      // dan asisten tidak digabung dalam satu grup.
      const key = `${row.user.id}|${row.peran}`;
      let person = map.get(key);
      if (!person) {
        person = {
          key,
          user: row.user,
          peran: row.peran,
          peranLabel: row.peranLabel,
          prodi: row.prodi,
          courses: [],
          pertemuanCount: 0,
          total: 0,
          belumDiaturCount: 0,
        };
        map.set(key, person);
      }
      if (!person.prodi && row.prodi) person.prodi = row.prodi;

      const pertemuanCount = pertemuan.length;
      const total = (row.tarif ?? 0) * pertemuanCount;
      person.courses.push({
        ...row,
        pertemuan,
        pertemuanCount,
        total,
      });
      person.pertemuanCount += pertemuanCount;
      person.total += total;
      if (row.tarif === null) person.belumDiaturCount += 1;
    }

    const result = Array.from(map.values());
    for (const person of result) {
      person.courses.sort(
        (a, b) =>
          a.mataKuliah.kode.localeCompare(b.mataKuliah.kode) ||
          a.mataKuliah.nama.localeCompare(b.mataKuliah.nama),
      );
    }
    return result.sort(
      (a, b) =>
        PERAN.indexOf(a.peran) - PERAN.indexOf(b.peran) ||
        a.user.nama.localeCompare(b.user.nama, "id"),
    );
  }, [rekapData, courseFilter, bulan]);

  const peopleByPeran = useMemo(() => {
    const map: Record<Peran, RekapPerson[]> = { INSTRUKTUR: [], ASISTEN_DOSEN: [] };
    for (const person of people) {
      map[person.peran].push(person);
    }
    return map;
  }, [people]);

  const ringkasan = useMemo(() => {
    const courseIds = new Set<string>();
    const userIds = new Set<string>();
    let totalPertemuan = 0;
    let totalNominal = 0;
    let belumDiaturCount = 0;
    for (const person of people) {
      userIds.add(person.user.id);
      totalPertemuan += person.pertemuanCount;
      totalNominal += person.total;
      belumDiaturCount += person.belumDiaturCount;
      for (const row of person.courses) courseIds.add(row.mataKuliah.id);
    }
    return {
      totalPertemuan,
      totalNominal,
      pengajarCount: userIds.size,
      mataKuliahCount: courseIds.size,
      belumDiaturCount,
    };
  }, [people]);

  const tabInstrukturId = "insentif-tab-instruktur";
  const tabAsistenId = "insentif-tab-asisten";
  const panelInstrukturId = "insentif-panel-instruktur";
  const panelAsistenId = "insentif-panel-asisten";

  function handleTabKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const tabs = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    );
    if (tabs.length === 0) return;

    const current = Math.max(
      0,
      tabs.findIndex((tab) => tab.getAttribute("aria-selected") === "true"),
    );
    let next = current;
    if (event.key === "ArrowRight") next = (current + 1) % tabs.length;
    if (event.key === "ArrowLeft") next = (current - 1 + tabs.length) % tabs.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = tabs.length - 1;

    event.preventDefault();
    tabs[next].focus();
    tabs[next].click();
  }

  function renderPersonTable(
    peran: Peran,
    list: RekapPerson[],
    pageState: number,
    pageSizeState: number,
    onPage: (next: number, nextSize: number) => void,
  ) {
    const visible = list.slice((pageState - 1) * pageSizeState, pageState * pageSizeState);
    const groupTotal = visible.reduce((sum, p) => sum + p.total, 0);

    if (visible.length === 0) {
      return (
        <div key={peran} className="table-wrap insentif-role-wrap">
          <table className="table" style={{ minWidth: 780 }}>
            <thead>
              <tr>
                <th>Mata kuliah</th>
                {showProdiFilter && <th>Prodi</th>}
                <th className="num">Hadir</th>
                <th className="num">Tarif</th>
                <th className="num">Total</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={tableColspan}>
                  <div className="empty">
                    <div className="empty-title">Belum ada data</div>
                    <div className="empty-text">
                      Tidak ada pengajar {PERAN_LABEL[peran].toLowerCase()} yang cocok dengan filter saat ini.
                    </div>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      );
    }

    return (
      <div key={peran} className="table-wrap insentif-role-wrap">
        <table className="table" style={{ minWidth: 780 }}>
          <thead>
            <tr>
              <th>Mata kuliah</th>
              {showProdiFilter && <th>Prodi</th>}
              <th className="num">Hadir</th>
              <th className="num">Tarif</th>
              <th className="num">Total</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody className={`insentif-role-body insentif-role-${peran.toLowerCase()}`}>
            <tr className="insentif-role-row">
              <td colSpan={tableColspan}>
                <span className={`badge badge-${peran === "INSTRUKTUR" ? "info" : "warning"}`}>
                  {PERAN_LABEL[peran]}
                </span>
                <span className="insentif-role-meta">
                  {visible.length} pengajar · {rupiah(groupTotal)}
                </span>
              </td>
            </tr>
            {visible.flatMap((person) => [
              <tr key={`${person.key}-head`} className="insentif-person-row">
                <td colSpan={tableColspan}>
                  <div className="insentif-person-head">
                    <span className="insentif-avatar" aria-hidden="true">
                      {person.user.nama.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="insentif-person-id">
                      <strong>{person.user.nama}</strong>
                      <span className="krec-sub">{person.user.email}</span>
                    </span>
                    {showProdiFilter && (
                      <span className="insentif-person-prodi">{person.prodi?.nama || "-"}</span>
                    )}
                    <span className="insentif-person-sum">
                      <strong>{rupiah(person.total)}</strong>
                      <span>{person.pertemuanCount} pertemuan</span>
                    </span>
                  </div>
                </td>
              </tr>,
              ...person.courses.map((row) => (
                <Fragment key={`${person.key}-${row.key}`}>
                  <tr className="insentif-course-row">
                    <td className="insentif-course-cell">
                      <span style={{ fontFamily: "var(--font-mono)" }}>{row.mataKuliah.kode}</span>{" "}
                      {row.mataKuliah.nama}
                    </td>
                    {showProdiFilter && <td>{person.prodi?.nama || "-"}</td>}
                    <td className="num">{row.pertemuanCount}</td>
                    <td className="num">
                      {rupiah(row.tarif)}
                      {row.tarifSumber === "override" && (
                        <div className="field-hint">Tarif MK</div>
                      )}
                    </td>
                    <td className="num">{rupiah(row.total)}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setDetail(row)}
                      >
                        Detail
                      </button>
                    </td>
                  </tr>
                </Fragment>
              )),
            ])}
          </tbody>
        </table>
        <Pagination
          total={list.length}
          page={pageState}
          pageSize={pageSizeState}
          onChange={(nextPage, nextSize) => {
            onPage(nextPage, nextSize);
          }}
        />
      </div>
    );
  }

  const exportCsv = () => {
    const rows = people.flatMap((person) =>
      person.courses.map((row) => ({
        Pengajar: person.user.nama,
        Email: person.user.email,
        Peran: person.peranLabel,
        "Program studi": person.prodi?.nama || "",
        "Kode MK": row.mataKuliah.kode,
        "Mata kuliah": row.mataKuliah.nama,
        "Pertemuan tervalidasi": row.pertemuanCount,
        "Tarif per pertemuan": row.tarif === null ? "Belum diatur" : row.tarif,
        "Sumber tarif":
          row.tarifSumber === "override" ? "Mata kuliah" : row.tarifSumber === "default" ? "Default prodi" : "-",
        Total: row.total,
      })),
    );
    if (!rows.length) return;
    downloadCsv(`insentif-${new Date().toISOString().slice(0, 10)}.csv`, rows);
  };

  const defaultRates = useMemo(
    () => (ratesData?.rates || []).filter((rate) => !rate.mataKuliahId),
    [ratesData],
  );
  const overrideRates = useMemo(
    () => (ratesData?.rates || []).filter((rate) => !!rate.mataKuliahId),
    [ratesData],
  );
  const showProdiFilter = (rekapData?.prodis?.length || 0) > 1;
  const tableColspan = showProdiFilter ? 7 : 6;

  return (
    <div className="content">
      <div className="page-header">
        <div>
          <p className="hero-eyebrow" style={{ marginBottom: 6 }}>
            {isPengajar ? "Insentif Saya" : "Keuangan Prodi"}
          </p>
          <h1 className="page-title">Insentif Instruktur &amp; Asisten</h1>
          <p className="page-subtitle">
            Tarif per pertemuan dihitung dari kehadiran tim pengajar yang berstatus hadir, divalidasi KM, dan disetujui
            kaprodi.
          </p>
        </div>
      </div>

      {msg && <div className={`alert alert-${msg.type}`}>{msg.text}</div>}

      <div className="card reveal">
        <div className="card-head">
          <div>
            <div className="card-title">Cakupan insentif</div>
            <div className="card-note">
              Periode {rekapData?.periode?.nama || ratesData?.periode?.nama || "-"} ·{" "}
              {showProdiFilter ? "seluruh prodi yang dapat Anda lihat" : rekapData?.prodis?.[0]?.nama || "-"}
            </div>
          </div>
        </div>
        <div className="krec-tools">
          {!isPengajar && (
            <div className="chip-row" role="tablist" aria-label="Bagian insentif">
              <button
                type="button"
                id="insentif-tab-tarif"
                role="tab"
                aria-selected={tab === "tarif"}
                className={`chip ${tab === "tarif" ? "is-active" : ""}`}
                onClick={() => changeTab("tarif")}
              >
                Tarif
              </button>
              <button
                type="button"
                id="insentif-tab-rekap"
                role="tab"
                aria-selected={tab === "rekap"}
                className={`chip ${tab === "rekap" ? "is-active" : ""}`}
                onClick={() => changeTab("rekap")}
              >
                Rekap
              </button>
            </div>
          )}
        </div>
      </div>

      {loading && !rekapData && (
        <div className="card reveal reveal-2">
          <div className="skeleton" style={{ height: 180 }} />
        </div>
      )}

      {!isPengajar && tab === "tarif" && (
        <>
          <div className="ops-strip reveal reveal-2">
            <div className="ops-stat">
              <div className="ops-stat-label">Periode aktif</div>
              <div className="ops-stat-value" style={{ fontSize: "16px", fontWeight: 600 }}>
                {rekapData?.periode?.nama || ratesData?.periode?.nama || "-"}
              </div>
              <div className="ops-stat-note">Diikuti dari navigasi samping</div>
            </div>
            <div className="ops-stat">
              <div className="ops-stat-label">Tarif instruktur</div>
              <div className="ops-stat-value">
                {rupiah(defaultRates.find((r) => r.peran === "INSTRUKTUR")?.nominalPerPertemuan ?? null)}
              </div>
              <div className="ops-stat-note">Per pertemuan, default prodi</div>
            </div>
            <div className="ops-stat">
              <div className="ops-stat-label">Tarif asisten dosen</div>
              <div className="ops-stat-value">
                {rupiah(defaultRates.find((r) => r.peran === "ASISTEN_DOSEN")?.nominalPerPertemuan ?? null)}
              </div>
              <div className="ops-stat-note">Per pertemuan, default prodi</div>
            </div>
            <div className="ops-stat">
              <div className="ops-stat-label">Tarif khusus MK</div>
              <div className="ops-stat-value">{overrideRates.length}</div>
              <div className="ops-stat-note">Override mengalahkan default</div>
            </div>
          </div>

          <div className="card reveal reveal-2">
            <div className="card-head">
              <div>
                <div className="card-title">Tarif default prodi</div>
                <div className="card-note">Dipakai untuk semua mata kuliah yang belum memiliki tarif khusus.</div>
              </div>
            </div>
            <div className="form-grid">
              {PERAN.map((peran) => {
                const rate = defaultRates.find((r) => r.peran === peran);
                const badgeClass =
                  peran === "INSTRUKTUR" ? "badge-info" : "badge-warning";
                return (
                  <div className="form-row" key={peran}>
                    <div className="field">
                      <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 6 }}>
                        <label className="field-label" htmlFor={`rate-default-${peran}`}>
                          {PERAN_LABEL[peran]}
                        </label>
                        <span className={`badge ${badgeClass}`} style={{ fontSize: 11 }}>
                          {rate?.nominalPerPertemuan === null || rate?.nominalPerPertemuan === 0
                            ? "Belum diatur"
                            : rupiah(rate?.nominalPerPertemuan ?? null)}
                        </span>
                      </div>
                      <input
                        id={`rate-default-${peran}`}
                        className="input"
                        type="number"
                        min={0}
                        step={1000}
                        defaultValue={rate?.nominalPerPertemuan ?? 0}
                        key={`${peran}-${rate?.id || "none"}`}
                        disabled={!ratesData?.canWrite || saving}
                      />
                      <div className="field-hint">Nominal rupiah per pertemuan tervalidasi.</div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      id={`rate-save-${peran}`}
                      disabled={!ratesData?.canWrite || saving}
                      onClick={() =>
                        saveRate(
                          null,
                          peran,
                          (document.getElementById(`rate-default-${peran}`) as HTMLInputElement)?.value || "0",
                        )
                      }
                    >
                      Simpan
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="card reveal reveal-3">
            <div className="card-head">
              <div>
                <div className="card-title">Tarif khusus mata kuliah</div>
                <div className="card-note">Atur pengecualian untuk mata kuliah tertentu pada periode ini.</div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={!ratesData?.canWrite}
                onClick={() => setEditor({ peran: "INSTRUKTUR", mataKuliahId: "", nominal: "" })}
              >
                <Icon name="plus" size={14} /> Atur tarif
              </button>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Mata kuliah</th>
                    <th>Peran</th>
                    <th className="num">Tarif</th>
                    <th>Sumber</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {overrideRates.length === 0 && (
                    <tr>
                      <td colSpan={5}>
                        <div className="empty">
                          <div className="empty-title">Belum ada tarif khusus</div>
                          <div className="empty-text">Semua mata kuliah masih memakai tarif default prodi.</div>
                        </div>
                      </td>
                    </tr>
                  )}
                  {overrideRates.map((rate) => (
                    <tr key={rate.id}>
                      <td>
                        <span className="mono" style={{ fontFamily: "var(--font-mono)" }}>
                          {rate.mataKuliah?.kode || "-"}
                        </span>{" "}
                        {rate.mataKuliah?.nama || "-"}
                      </td>
                      <td>{rate.peranLabel}</td>
                      <td className="num">{rupiah(rate.nominalPerPertemuan)}</td>
                      <td>
                        <span className="badge badge-info">Override MK</span>
                      </td>
                      <td>
                        <div className="table-actions">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            disabled={!ratesData?.canWrite}
                            onClick={() =>
                              setEditor({
                                peran: rate.peran,
                                mataKuliahId: rate.mataKuliahId || "",
                                nominal: String(rate.nominalPerPertemuan),
                              })
                            }
                          >
                            <Icon name="edit" size={14} /> Ubah
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            disabled={!ratesData?.canWrite}
                            onClick={() => deleteRate(rate)}
                          >
                            <Icon name="trash" size={14} /> Hapus
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {(isPengajar || tab === "rekap") && (
        <>
          <div className="ops-strip reveal reveal-2">
            <div className="ops-stat">
              <div className="ops-stat-label">Pertemuan tervalidasi</div>
              <div className="ops-stat-value">{ringkasan.totalPertemuan}</div>
              <div className="ops-stat-note">Hadir · KM &amp; kaprodi</div>
            </div>
            <div className="ops-stat">
              <div className="ops-stat-label">Total insentif</div>
              <div className="ops-stat-value">{rupiah(ringkasan.totalNominal)}</div>
              <div className="ops-stat-note">Sesuai tarif berlaku</div>
            </div>
            <div className="ops-stat">
              <div className="ops-stat-label">Pengajar</div>
              <div className="ops-stat-value">{ringkasan.pengajarCount}</div>
              <div className="ops-stat-note">{ringkasan.mataKuliahCount} mata kuliah</div>
            </div>
            <div className={`ops-stat ${ringkasan.belumDiaturCount > 0 ? "is-alert" : ""}`}>
              <div className="ops-stat-label">Belum ada tarif</div>
              <div className="ops-stat-value">{ringkasan.belumDiaturCount}</div>
              <div className="ops-stat-note">Baris belum dihitung</div>
            </div>
          </div>

          <div className="card reveal reveal-2">
            <div className="card-head">
              <div>
                <div className="card-title">Rekap insentif</div>
                <div className="card-note">
                  Dikelompokkan berdasarkan peran, lalu per pengajar. Gunakan filter Bulan untuk membatasi periode.
                  Hanya pertemuan hadir yang divalidasi KM dan disetujui kaprodi yang dihitung.
                </div>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={exportCsv}
                  disabled={!people.length}
                >
                  <Icon name="report" size={14} /> Ekspor CSV
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => void load()} disabled={loading}>
                  <Icon name="refresh" size={14} /> Muat ulang
                </button>
              </div>
            </div>
            <div className="krec-tools">
              {showProdiFilter && (
                <div className="field krec-filter">
                  <label className="field-label" htmlFor="insentif-prodi">
                    Program studi
                  </label>
                  <select
                    id="insentif-prodi"
                    className="input"
                    value={prodiId}
                    onChange={(e) => changeProdi(e.target.value)}
                  >
                    <option value="">Semua prodi</option>
                    {(rekapData?.prodis || []).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nama}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="field krec-filter">
                <label className="field-label" htmlFor="insentif-mk">
                  Mata kuliah
                </label>
                <select
                  id="insentif-mk"
                  className="input"
                  value={courseFilter}
                  onChange={(e) => {
                    setCourseFilter(e.target.value);
                  }}
                >
                  <option value="">Semua mata kuliah</option>
                  {(rekapData?.mataKuliah || []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.kode} · {c.nama}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field krec-filter">
                <label className="field-label" htmlFor="insentif-bulan">
                  Bulan
                </label>
                <select
                  id="insentif-bulan"
                  className="input"
                  value={bulan}
                  onChange={(e) => {
                    setBulan(e.target.value);
                  }}
                >
                  <option value="">Semua bulan</option>
                  {bulanOptions.map((key) => (
                    <option key={key} value={key}>
                      {bulanLabel(key)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field krec-search">
                <label className="field-label" htmlFor="insentif-search">
                  Cari pengajar
                </label>
                <input
                  id="insentif-search"
                  className="input"
                  placeholder="Nama, email, atau kode MK"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                  }}
                />
              </div>
            </div>
            <div className="staff-role-switch">
              <div
                className="staff-role-tabs"
                role="tablist"
                aria-label="Pilih data pengajar insentif"
                onKeyDown={handleTabKeyDown}
              >
                <button
                  type="button"
                  role="tab"
                  id={tabInstrukturId}
                  aria-selected={peranTab === "INSTRUKTUR"}
                  aria-controls={panelInstrukturId}
                  tabIndex={peranTab === "INSTRUKTUR" ? 0 : -1}
                  className={`staff-role-tab${peranTab === "INSTRUKTUR" ? " is-active" : ""}`}
                  onClick={() => setPeranTab("INSTRUKTUR")}
                >
                  <Icon name="staff" size={15} />
                  Instruktur
                  <span className="staff-role-tab-count">{peopleByPeran.INSTRUKTUR.length}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  id={tabAsistenId}
                  aria-selected={peranTab === "ASISTEN_DOSEN"}
                  aria-controls={panelAsistenId}
                  tabIndex={peranTab === "ASISTEN_DOSEN" ? 0 : -1}
                  className={`staff-role-tab${peranTab === "ASISTEN_DOSEN" ? " is-active" : ""}`}
                  onClick={() => setPeranTab("ASISTEN_DOSEN")}
                >
                  <Icon name="users" size={15} />
                  Asisten Dosen
                  <span className="staff-role-tab-count">{peopleByPeran.ASISTEN_DOSEN.length}</span>
                </button>
              </div>
            </div>
            <div id={panelInstrukturId} role="tabpanel" aria-labelledby={tabInstrukturId} hidden={peranTab !== "INSTRUKTUR"}>
              {peranTab === "INSTRUKTUR" ? (
                renderPersonTable(
                  "INSTRUKTUR",
                  peopleByPeran.INSTRUKTUR,
                  instrukturPage,
                  instrukturPageSize,
                  (nextPage, nextSize) => {
                    setInstrukturPage(nextPage);
                    setInstrukturPageSize(nextSize);
                  },
                )
              ) : null}
            </div>
            <div id={panelAsistenId} role="tabpanel" aria-labelledby={tabAsistenId} hidden={peranTab !== "ASISTEN_DOSEN"}>
              {peranTab === "ASISTEN_DOSEN" ? (
                renderPersonTable(
                  "ASISTEN_DOSEN",
                  peopleByPeran.ASISTEN_DOSEN,
                  asistenPage,
                  asistenPageSize,
                  (nextPage, nextSize) => {
                    setAsistenPage(nextPage);
                    setAsistenPageSize(nextSize);
                  },
                )
              ) : null}
            </div>
          </div>
        </>
      )}

      <Modal
        open={!!editor}
        onClose={() => setEditor(null)}
        title="Atur tarif mata kuliah"
        subtitle="Tarif khusus mengalahkan tarif default prodi pada periode yang sama."
        eyebrow="Insentif"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setEditor(null)}>
              Batal
            </button>
            <button
              type="button"
              className="btn"
              disabled={saving || !editor?.mataKuliahId}
              onClick={() => {
                if (!editor) return;
                void saveRate(editor.mataKuliahId, editor.peran, editor.nominal);
              }}
            >
              Simpan tarif
            </button>
          </>
        }
      >
        {editor && (
          <div className="ui-modal-section">
            <div className="ui-modal-field">
              <label className="ui-modal-label" htmlFor="insentif-editor-mk">
                Mata kuliah
              </label>
              <select
                id="insentif-editor-mk"
                className="ui-modal-input"
                value={editor.mataKuliahId}
                onChange={(e) => setEditor({ ...editor, mataKuliahId: e.target.value })}
              >
                <option value="">Pilih mata kuliah</option>
                {(rekapData?.mataKuliah || ratesData?.mataKuliah || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.kode} · {c.nama}
                  </option>
                ))}
              </select>
            </div>
            <div className="ui-modal-field">
              <label className="ui-modal-label" htmlFor="insentif-editor-peran">
                Peran
              </label>
              <select
                id="insentif-editor-peran"
                className="ui-modal-input"
                value={editor.peran}
                onChange={(e) => setEditor({ ...editor, peran: e.target.value as Peran })}
              >
                {PERAN.map((peran) => (
                  <option key={peran} value={peran}>
                    {PERAN_LABEL[peran]}
                  </option>
                ))}
              </select>
            </div>
            <div className="ui-modal-field">
              <label className="ui-modal-label" htmlFor="insentif-editor-nominal">
                Nominal per pertemuan (Rp)
              </label>
              <input
                id="insentif-editor-nominal"
                className="ui-modal-input"
                type="number"
                min={0}
                step={1000}
                value={editor.nominal}
                onChange={(e) => setEditor({ ...editor, nominal: e.target.value })}
              />
              <div className="ui-modal-hint">Isi 0 untuk tarif tanpa nominal.</div>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? `${detail.user.nama} · ${detail.mataKuliah.kode}` : "Detail insentif"}
        subtitle={detail ? `${detail.peranLabel} · ${detail.mataKuliah.nama}` : undefined}
        eyebrow="Rincian pertemuan"
        size="xl"
        footer={
          <button type="button" className="btn btn-secondary" onClick={() => setDetail(null)}>
            Tutup
          </button>
        }
      >
        {detail && (
          <>
            <div className="ops-strip" style={{ marginBottom: 16 }}>
              <div className="ops-stat">
                <div className="ops-stat-label">Pertemuan</div>
                <div className="ops-stat-value">{detail.pertemuanCount}</div>
              </div>
              <div className="ops-stat">
                <div className="ops-stat-label">Tarif</div>
                <div className="ops-stat-value">{rupiah(detail.tarif)}</div>
              </div>
              <div className="ops-stat">
                <div className="ops-stat-label">Total</div>
                <div className="ops-stat-value">{rupiah(detail.total)}</div>
              </div>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th className="num">Pertemuan</th>
                    <th>Kelas</th>
                    <th>Lab</th>
                    <th>Jam</th>
                    <th>Divalidasi</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.pertemuan.map((p) => (
                    <tr key={p.id}>
                      <td>{tanggalPendek(p.tanggal)}</td>
                      <td className="num">{p.pertemuanKe ?? "-"}</td>
                      <td>{p.kelas}</td>
                      <td>{p.labKode}</td>
                      <td>
                        {p.jamMulai}–{p.jamSelesai}
                      </td>
                      <td>
                        <span className="badge badge-success" title="Sudah divalidasi KM">
                          KM
                        </span>{" "}
                        <span className="badge badge-success" title="Sudah disetujui kaprodi">
                          Kaprodi
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Modal>

      {confirmDialog}
    </div>
  );
}
