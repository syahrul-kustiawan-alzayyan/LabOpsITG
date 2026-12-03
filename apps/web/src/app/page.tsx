"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api, fileUrl } from "@/lib/api";
import { Icon, IconName } from "@/components/Icon";
import { Modal } from "@/components/Modal";
import { PublicShell } from "@/components/PublicShell";
import { labDisplayName, labRoom } from "@/lib/lab-label";

const MENU: { href: string; label: string; detail: string; icon: IconName }[] = [
  { href: "/informasi/jadwal", label: "Jadwal Lab", detail: "Praktikum dan pemakaian ruang", icon: "calendar" },
  { href: "/informasi/peminjaman", label: "Peminjaman Lab", detail: "Ajukan pemakaian di luar jadwal", icon: "booking" },
  { href: "/informasi/kendala", label: "Pelaporan Kendala", detail: "Laporkan kerusakan fasilitas", icon: "issue" },
  { href: "/informasi/rekrutmen", label: "Rekrutmen", detail: "Instruktur dan asisten dosen", icon: "recruitment" },
];

const IDENTITY = [
  { label: "Institusi", value: "Institut Teknologi Garut" },
  { label: "Program studi", value: "Ilmu Komputer" },
  { label: "Pengelola", value: "Laboratorium Ilmu Komputer" },
  { label: "Lokasi", value: "Kampus ITG, Garut" },
];

const LAB_PHOTOS = [
  {
    src: "/images/gallery-computers.jpg",
    alt: "Barisan komputer dan meja praktikum di ruang laboratorium",
    label: "Ruang praktikum",
  },
  {
    src: "/images/gallery-lab.jpg",
    alt: "Ruang laboratorium komputer dengan meja dan kursi kerja",
    label: "Area kerja",
  },
  {
    src: "/images/gallery-code.jpg",
    alt: "Layar komputer menampilkan kode program",
    label: "Kegiatan komputasi",
  },
  {
    src: "/images/hero-lab.jpg",
    alt: "Perangkat komputer dan mahasiswa yang bekerja bersama di laboratorium",
    label: "Suasana laboratorium",
  },
  {
    src: "/images/about-lab.jpg",
    alt: "Mahasiswa bekerja bersama menggunakan komputer di ruang laboratorium",
    label: "Kolaborasi mahasiswa",
  },
];

type LabPhoto = { src: string; alt: string; label: string; source: "unggahan" | "ilustrasi" };

/** Foto unggahan lab Didahulukan; sisanya dokumentasi ilustratif fasilitas. */
function labPhotos(lab: any): LabPhoto[] {
  const nama = labDisplayName(lab?.nama, lab?.kode);
  const uploaded: LabPhoto[] = lab?.foto
    ? [
        {
          src: fileUrl(lab.foto),
          alt: `Foto ruang ${nama} yang diunggah koordinator`,
          label: "Foto ruang lab",
          source: "unggahan",
        },
      ]
    : [];

  const kode = String(lab?.kode || "");
  const seed = [...kode].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const offset = seed % LAB_PHOTOS.length;
  const rotated = [...LAB_PHOTOS.slice(offset), ...LAB_PHOTOS.slice(0, offset)].slice(0, 3);

  return [
    ...uploaded,
    ...rotated.map((photo) => ({
      ...photo,
      alt: `Ilustrasi ${photo.label.toLowerCase()} laboratorium ilmu komputer`,
      source: "ilustrasi" as const,
    })),
  ];
}

export default function HomePage() {
  const [labs, setLabs] = useState<any[]>([]);
  const [detail, setDetail] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    api<any[]>("/labs").then(setLabs).catch(() => {});
  }, []);

  const totalCapacity = useMemo(
    () => labs.reduce((sum, lab) => sum + (Number(lab.kapasitas) || 0), 0),
    [labs],
  );
  const activeLabs = labs.filter((lab) => lab.status === "AKTIF").length;
  const photos = useMemo(() => (detail ? labPhotos(detail) : []), [detail]);

  async function openDetail(lab: any) {
    setDetail(lab);
    setDetailLoading(true);
    try {
      const fresh = await api<any>(`/labs/${lab.id}`);
      setDetail((current) => (current?.id === lab.id ? fresh : current));
    } catch {
      // Data dari daftar tetap dipakai bila detail gagal dimuat.
    } finally {
      setDetailLoading(false);
    }
  }

  function closeDetail() {
    setDetail(null);
    setDetailLoading(false);
  }

  return (
    <PublicShell>
      <header className="hero hero-home">
        <div className="hero-copy">
          <p className="hero-eyebrow">&gt; SIOLIK / OPERASIONAL LAB</p>
          <h1 className="hero-title">Laboratorium Ilmu Komputer Institut Teknologi Garut.</h1>
          <p className="hero-lead">
            Laboratorium Ilmu Komputer ITG mendukung kegiatan praktikum, penelitian, dan
            pengembangan kompetensi mahasiswa Program Studi Ilmu Komputer. Fasilitas laboratorium
            dikelola untuk memastikan kegiatan akademik berjalan tertib, aman, dan terawat.
          </p>
          <div className="hero-actions">
            <a href="#fasilitas" className="btn">
              <Icon name="lab" size={17} /> Lihat fasilitas
            </a>
            <a href="#menu" className="btn btn-secondary">
              Menu informasi
            </a>
          </div>
          <div className="hero-stats">
            <div>
              <strong>{labs.length}</strong>
              <span>laboratorium</span>
            </div>
            <div>
              <strong>{activeLabs}</strong>
              <span>berstatus aktif</span>
            </div>
            <div>
              <strong>{totalCapacity}</strong>
              <span>total kapasitas</span>
            </div>
          </div>
        </div>

        <figure className="hero-visual">
          <img
            src="/images/hero-lab.jpg"
            alt="Perangkat komputer dan mahasiswa yang bekerja bersama di laboratorium"
          />
          <figcaption className="hero-visual-caption">
            <span className="badge badge-success">Laboratorium aktif</span>
            <strong>Ruang praktikum &amp; kolaborasi</strong>
            <span>
              {labs.length > 0
                ? `${labs.length} laboratorium · ${totalCapacity} kursi praktikum`
                : "Komputer, jaringan, dan ruang belajar bersama"}
            </span>
          </figcaption>
        </figure>
      </header>

      <section className="feature-band" style={{ paddingTop: 0 }}>
        <div className="identity-band">
          {IDENTITY.map((item) => (
            <div className="identity-item" key={item.label}>
              <span>{item.label}</span>
              <strong>{item.value}</strong>
            </div>
          ))}
        </div>
      </section>

      <section className="feature-band">
        <div className="about-split">
          <figure className="media-figure">
            <img
              src="/images/about-lab.jpg"
              alt="Mahasiswa bekerja bersama menggunakan komputer di ruang laboratorium"
            />
            <figcaption>Belajar, berdiskusi, dan mengerjakan proyek bersama.</figcaption>
          </figure>
          <div className="about-copy">
            <p className="hero-eyebrow">Tentang laboratorium</p>
            <h2 className="section-title">
              Tempat praktikum, riset, dan pengembangan kompetensi.
            </h2>
            <p className="section-note">
              Laboratorium Ilmu Komputer menjadi ruang belajar bersama bagi mahasiswa Program Studi
              Ilmu Komputer ITG. Selain untuk praktikum terjadwal, laboratorium digunakan untuk
              mengerjakan tugas besar, penelitian, dan kegiatan pengembangan keterampilan di bidang
              komputasi.
            </p>
            <ul className="info-list info-list-lg">
              <li>
                <Icon name="check" size={17} /> Praktikum mata kuliah dengan perangkat yang dirawat
                secara berkala.
              </li>
              <li>
                <Icon name="check" size={17} /> Ruang pengerjaan tugas, penelitian, dan proyek
                mahasiswa.
              </li>
              <li>
                <Icon name="check" size={17} /> Pendampingan dosen, instruktur, dan asisten dosen.
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section id="fasilitas" className="feature-band">
        <div className="section-head">
          <div>
            <h2 className="section-title">Fasilitas laboratorium</h2>
            <p className="section-note">
              Pilih ruang untuk melihat detail kapasitas, lokasi, dan galeri fotonya.
            </p>
          </div>
          <span className="badge badge-muted">{labs.length} ruang terdaftar</span>
        </div>

        {labs.length === 0 ? (
          <div className="card">
            <div className="empty">
              <Icon name="lab" size={24} />
              <p className="empty-title">Data laboratorium belum tersedia</p>
              <p className="empty-text">Informasi fasilitas akan tampil di sini.</p>
            </div>
          </div>
        ) : (
          <div className="lab-grid">
            {labs.map((lab) => {
              const namaLab = labDisplayName(lab.nama, lab.kode);
              const ruangLab = labRoom(lab.nama, lab.lokasi);
              return (
                <button
                  type="button"
                  className="card lab-card lab-card-public"
                  key={lab.id}
                  onClick={() => openDetail(lab)}
                  aria-label={`Lihat detail ${namaLab}`}
                >
                  <span className="lab-card-top">
                    {lab.foto ? (
                      <img
                        src={fileUrl(lab.foto)}
                        alt={`Foto ${namaLab}`}
                        className="lab-card-preview"
                        loading="lazy"
                      />
                    ) : (
                      <span className="lab-card-preview lab-card-preview-fallback" aria-hidden="true">
                        <Icon name="lab" size={20} />
                      </span>
                    )}
                    <span
                      className={`badge ${lab.status === "AKTIF" ? "badge-success" : "badge-muted"}`}
                    >
                      {lab.status === "AKTIF" ? "Aktif" : lab.status}
                    </span>
                  </span>
                  <span className="lab-name">{namaLab}</span>
                  <span className="lab-code">{lab.kode}</span>
                  <span className="lab-meta">
                    <span>
                      <span className="stat-label">Lokasi</span>
                      <span className="lab-meta-value">Ruang {ruangLab}</span>
                    </span>
                    <span>
                      <span className="stat-label">Kapasitas</span>
                      <span className="lab-meta-value">{lab.kapasitas} orang</span>
                    </span>
                  </span>
                  <span className="lab-card-cue">
                    Lihat detail <Icon name="chevron" size={14} />
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section className="feature-band">
        <div className="section-head">
          <div>
            <h2 className="section-title">Suasana laboratorium</h2>
            <p className="section-note">
              Gambaran ruang praktikum dan kegiatan komputasi yang berlangsung di laboratorium.
            </p>
          </div>
        </div>
        <div className="gallery-grid">
          <figure className="gallery-item gallery-item-wide">
            <img
              src="/images/gallery-computers.jpg"
              alt="Barisan komputer dan meja praktikum di ruang laboratorium"
              loading="lazy"
            />
            <figcaption>
              <span>Ruang praktikum</span>
              <strong>Komputer siap pakai untuk kegiatan terjadwal</strong>
            </figcaption>
          </figure>
          <figure className="gallery-item">
            <img
              src="/images/gallery-lab.jpg"
              alt="Ruang laboratorium komputer dengan meja dan kursi kerja"
              loading="lazy"
            />
            <figcaption>
              <span>Area kerja</span>
              <strong>Ruang nyaman untuk belajar dan berdiskusi</strong>
            </figcaption>
          </figure>
          <figure className="gallery-item">
            <img
              src="/images/gallery-code.jpg"
              alt="Layar komputer menampilkan kode program"
              loading="lazy"
            />
            <figcaption>
              <span>Kegiatan praktikum</span>
              <strong>Belajar pemrograman dan pengembangan aplikasi</strong>
            </figcaption>
          </figure>
        </div>
        <p className="gallery-credit">
          Foto suasana: Unsplash; Wikimedia Commons - Kiruthikapalani dan LN9267 (CC BY-SA 4.0).
        </p>
      </section>

      <section id="menu" className="feature-band">
        <div className="section-head">
          <div>
            <h2 className="section-title">Menu informasi</h2>
            <p className="section-note">
              Layanan operasional laboratorium tersedia di halaman terpisah.
            </p>
          </div>
        </div>
        <div className="menu-grid">
          {MENU.map((item) => (
            <Link key={item.href} href={item.href} className="menu-card">
              <span className="info-icon">
                <Icon name={item.icon} size={20} />
              </span>
              <span className="menu-copy">
                <strong>{item.label}</strong>
                <span>{item.detail}</span>
              </span>
              <Icon name="chevron" size={18} />
            </Link>
          ))}
        </div>
      </section>

      <section className="feature-band" style={{ paddingTop: 0 }}>
        <div className="contact-card">
          <span className="info-icon">
            <Icon name="prodi" size={22} />
          </span>
          <div>
            <h3>Kontak &amp; lokasi</h3>
            <p>
              Gedung Ilmu Komputer, Institut Teknologi Garut
              <br />
              Jl. Mayor Syamsu No. 1, Jayaraga, Tarogong Kidul, Garut, Jawa Barat 44151
            </p>
            <p className="info-hint">
              Untuk layanan laboratorium, gunakan menu informasi di atas.
            </p>
          </div>
        </div>
      </section>

      <Modal
        open={!!detail}
        onClose={closeDetail}
        title={detail ? labDisplayName(detail.nama, detail.kode) : ""}
        subtitle={
          detail
            ? `${detail.kode} · Ruang ${labRoom(detail.nama, detail.lokasi)}`
            : undefined
        }
        eyebrow="Detail laboratorium"
        size="lg"
      >
        {detail && (
          <div className="lab-detail">
            <div className="lab-detail-facts">
              <div className="lab-detail-fact">
                <span>Kode lab</span>
                <strong>{detail.kode}</strong>
              </div>
              <div className="lab-detail-fact">
                <span>Kapasitas</span>
                <strong>{detail.kapasitas} orang</strong>
              </div>
              <div className="lab-detail-fact">
                <span>Status</span>
                <strong>{detail.status === "AKTIF" ? "Aktif" : detail.status}</strong>
              </div>
              <div className="lab-detail-fact lab-detail-fact-wide">
                <span>Lokasi</span>
                <strong>Ruang {labRoom(detail.nama, detail.lokasi)}</strong>
              </div>
            </div>

            <div className="lab-detail-gallery" role="group" aria-label="Galeri foto laboratorium">
              {detailLoading && (
                <p className="lab-detail-loading" role="status">
                  <Icon name="lab" size={14} /> Memuat foto laboratorium…
                </p>
              )}
              {photos.map((photo, index) => (
                <figure className="lab-detail-photo" key={`${photo.src}-${index}`}>
                  <img
                    src={photo.src}
                    alt={photo.alt}
                    loading={index === 0 ? "eager" : "lazy"}
                  />
                  <figcaption>
                    <span>{photo.source === "unggahan" ? "Foto lab" : "Ilustrasi"}</span>
                    <strong>{photo.label}</strong>
                  </figcaption>
                </figure>
              ))}
            </div>

            <p className="lab-detail-note">
              Foto dengan label ilustrasi menunjukkan suasana fasilitas laboratorium. Foto spesifik
              ruang mengikuti unggahan koordinator laboratorium.
            </p>
          </div>
        )}
      </Modal>
    </PublicShell>
  );
}
