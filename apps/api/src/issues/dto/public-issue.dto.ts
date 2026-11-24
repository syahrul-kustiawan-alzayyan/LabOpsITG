import { IsArray, IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from "class-validator";

export const ISSUE_CATEGORIES = [
  "PERANGKAT",
  "JARINGAN",
  "LISTRIK",
  "PERANGKAT_LUNAK",
  "FASILITAS",
  "LAINNYA",
];

/** Laporan kendala dari halaman publik (tanpa akun). */
export class CreatePublicIssueDto {
  @IsString()
  labId: string;

  @IsIn(ISSUE_CATEGORIES, { message: "Kategori tidak valid" })
  kategori: string;

  @IsString()
  @MinLength(10, { message: "Deskripsi minimal 10 karakter" })
  @MaxLength(2000)
  deskripsi: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  fotoUrls?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(120)
  namaPelapor?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  nim?: string;

  @IsOptional()
  @IsEmail({}, { message: "Format email tidak valid" })
  @MaxLength(120)
  email?: string;
}
