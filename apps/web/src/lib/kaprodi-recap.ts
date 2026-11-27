import { api, withPeriode } from "@/lib/api";

export type RecapMember = {
  id: string;
  nama: string;
  peran: string;
  status: string;
  validated: boolean;
};

export type RecapSession = {
  key: string;
  sesiId?: string;
  tanggal: string | null;
  pertemuanKe: number | null;
  kelas: string;
  labKode: string | null;
  jamMulai: string;
  jamSelesai: string;
  materi: string | null;
  dicatatOleh: string;
  total: number;
  hadir: number;
  terlambat: number;
  validated: number;
  members: RecapMember[];
};

export type RecapClass = {
  key: string;
  kelas: string;
  total: number;
  hadir: number;
  terlambat: number;
  izin: number;
  sakit: number;
  tidakHadir: number;
  validated: number;
  lastTanggal: string | null;
  pertemuanCount: number;
  hadirRate: number;
  sessions: RecapSession[];
};

export type RecapCourse = {
  id: string;
  kode: string;
  nama: string;
  instruktur: { id: string; nama: string } | null;
  asisten: Array<{ id: string; nama: string }>;
  total: number;
  hadir: number;
  terlambat: number;
  izin?: number;
  sakit?: number;
  tidakHadir: number;
  validated: number;
  lastTanggal?: string | null;
  classes: RecapClass[];
  kelasCount: number;
  kelasTercatat: number;
  pertemuanCount: number;
  hadirRate: number;
  /** Kompatibilitas dengan konsumen lama. */
  sessions?: RecapSession[];
};

export type RecapData = {
  prodi: { id: string; nama: string } | null;
  summary: {
    mataKuliah: number;
    mataKuliahTercatat: number;
    kelas: number;
    kelasTercatat: number;
    pertemuan: number;
    total: number;
    hadir: number;
    terlambat: number;
    tidakHadir: number;
    hadirRate: number;
  };
  courses: RecapCourse[];
};

export const STATUS_LABEL: Record<string, string> = {
  HADIR: "Hadir",
  TERLAMBAT: "Terlambat",
  IZIN: "Izin",
  SAKIT: "Sakit",
  TIDAK_HADIR: "Tidak hadir",
};

export const STATUS_BADGE: Record<string, string> = {
  HADIR: "badge-success",
  TERLAMBAT: "badge-warning",
  IZIN: "badge-info",
  SAKIT: "badge-info",
  TIDAK_HADIR: "badge-danger",
};

/** Ambil rekap kaprodi dengan periode yang sedang dipilih di sidebar. */
export async function loadKaprodiRecap(): Promise<RecapData> {
  const per = withPeriode({});
  const query = Object.keys(per).length
    ? "?" + new URLSearchParams(per as Record<string, string>).toString()
    : "";
  return api<RecapData>(`/attendance/kaprodi/recap${query}`);
}

export function fmtTanggal(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
}

export function initials(name: string) {
  return name
    .replace(/[^\p{L}\s]/gu, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export function prodiLabel(nama?: string) {
  return nama ? ` prodi ${nama}` : "";
}

export function lastPertemuan(kelas: RecapClass) {
  return (kelas.sessions || []).reduce((max, s) => Math.max(max, s.pertemuanKe ?? 0), 0);
}

export function validasiBadge(total: number, validated: number) {
  if (!total) return { label: "Belum ada catatan", className: "badge-muted" };
  if (validated === total) return { label: "Tervalidasi KM", className: "badge-success" };
  if (validated > 0) return { label: `${validated}/${total} divalidasi`, className: "badge-warning" };
  return { label: "Menunggu KM", className: "badge-warning" };
}
