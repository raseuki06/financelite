# FinanceLite

**Dashboard manajemen cashflow keuangan harian: catat transaksi, pantau batas anggaran, dan awasi aktivitas server lewat structured logging.**

[![CI](https://github.com/raseuki06/financelite/actions/workflows/ci.yml/badge.svg)](https://github.com/raseuki06/financelite/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js-black?logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?logo=tailwindcss&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?logo=prisma)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Vercel](https://img.shields.io/badge/Deployed_on-Vercel-black?logo=vercel)

**Demo langsung:** https://financelite.vercel.app

Proyek mata kuliah Praktik POPL, Universitas Syiah Kuala (UTS dan UAS).

---

## Fitur

| Fitur | Deskripsi |
|---|---|
| Autentikasi | Registrasi dan login dengan validasi form, data tiap pengguna terpisah |
| Pencatatan cashflow | Input pemasukan dan pengeluaran per kategori, tersimpan di PostgreSQL |
| Ringkasan otomatis | Saldo bersih, total pemasukan, dan total pengeluaran dihitung otomatis |
| Budget limit | Batas pengeluaran per kategori dengan peringatan di 80% dan 100% |
| Ekspor laporan | Unduh daftar transaksi ke file CSV |
| Input nominal | Pemisah ribuan otomatis saat mengetik jumlah |
| Dark / light mode | Tema tampilan dapat diganti |
| System logs | Halaman `/logs` untuk memantau log terstruktur (INFO, WARN, ERROR) |

## Tech Stack

- **Frontend:** Next.js, React, TypeScript, Tailwind CSS
- **Backend:** Next.js API Routes
- **Database:** PostgreSQL dengan Prisma ORM
- **Logging:** custom structured logger
- **CI/CD:** GitHub Actions (lint dan build)
- **Deployment:** Vercel
- **Kontainerisasi:** Docker (dikerjakan pada tahap UTS)

## Arsitektur

```
Browser --> Next.js (UI) --> API Routes --> Prisma --> PostgreSQL
                                  |
                                  +--> Custom Logger --> halaman /logs
```

## Menjalankan Secara Lokal

Prasyarat: Node.js 20 atau lebih baru, npm, dan database PostgreSQL.

```bash
git clone https://github.com/raseuki06/financelite.git
cd financelite
npm install
npm run dev
```

Sebelum menjalankan, buat file `.env` di root project dan isi `DATABASE_URL` dengan connection string PostgreSQL, lalu jalankan migrasi Prisma agar tabel database terbentuk. Aplikasi berjalan di `http://localhost:3000`.

File `.env` bersifat rahasia dan tidak boleh di-commit.

### Script

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Menjalankan server development |
| `npm run build` | Build untuk produksi |
| `npm start` | Menjalankan hasil build |
| `npm run lint` | Menjalankan ESLint |

## CI/CD

Workflow GitHub Actions (`.github/workflows/ci.yml`) berjalan otomatis pada setiap `push` dan `pull_request` ke branch `main`:

1. Checkout repositori
2. Setup Node.js 20 (dengan cache npm)
3. `npm ci`
4. `npm run lint`
5. `npm run build`

Kode yang gagal lint atau build terdeteksi sebelum sampai ke produksi.

## Logging

Aplikasi memakai custom structured logger yang mencatat aktivitas penting dengan level `INFO`, `WARN`, dan `ERROR`, lengkap dengan konteks (misalnya `API:Auth` dan `API:Transactions`) serta metadata dalam format JSON. Contohnya: login berhasil tercatat sebagai INFO, sedangkan login dengan password salah tercatat sebagai WARN.

Log dapat dipantau lewat halaman `/logs`, dengan filter level dan pencarian.

## Deployment

Aplikasi di-deploy ke **Vercel** dan diperbarui otomatis setiap ada perubahan di branch `main`.

## Tim

| Nama | NIM | Peran di UAS |
|---|---|---|
| M Abid Rahmatillah Z | 2408107010090 | Backend dan logger |
| Muhammad Raseuki | 2408107010093 | CI/CD dan dokumentasi |

---

Dibuat untuk tugas UTS dan UAS, Universitas Syiah Kuala, 2026.
