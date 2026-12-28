# Dashboard Monitoring Rekon (v2)

Dashboard untuk memantau rekonsiliasi IRS unit ECO di semua server: status modul, keterlambatan (SLA), hasil match/unmatch, dan **match otomatis MK (nama modul tidak sesuai)** dengan konfirmasi.

## Struktur

```
index.html
src/main.jsx      kerangka aplikasi: login gate, header, tab, filter, pop-up alert
src/pages/        satu file per halaman: Login, Ringkasan (Overview), MatchMK, StatusGL, UnitKerja, DataTransaksi, StatusModul, Riwayat
src/components/   komponen & konstanta yang dipakai bersama: Kpi, Modal, Drawer, Pager, Badge, KomponenMK, TopUnit, dll.
src/lib.js        koneksi Supabase, autentikasi, muat data, hitungan, data demo
src/match.js      mesin auto-match MK + status GL (aturan lengkap ada di komentar paling atas)
src/style.css     tampilan (mengikuti dashboard referensi)
src/demo.js       pembangkit data contoh (mode demo & data-contoh.sql)
src/demoModules.json  daftar modul untuk data contoh
supabase/setup.sql        tabel, fungsi, dan keamanan (RLS) di Supabase
supabase/data-contoh-1..5.sql  data contoh untuk uji coba (opsional, dijalankan berurutan)
```

Tidak lagi memakai Tailwind, Recharts, atau React Router.

## Menjalankan

```bash
npm install
npm run dev
```

Kalau `.env` belum diisi, aplikasi jalan di **mode demo** dengan data contoh. Akun demo: `admin@demo.id`, `operator@demo.id`, `viewer@demo.id`, kata sandi `Demo#2026`.

## Menyambungkan ke Supabase (project baru)

1. **Buat project.** Daftar/masuk di https://supabase.com, klik **New project**. Isi nama (mis. `rekon-eco`), buat **Database Password** lalu simpan, pilih region **Southeast Asia (Singapore)**. Tunggu sampai project siap (1-2 menit).
2. **Jalankan setup.** Menu kiri **SQL Editor** > **New query**, tempel seluruh isi `supabase/setup.sql`, klik **Run**. Harus muncul "Success".
3. **(Opsional) Isi data contoh.** Jalankan `supabase/data-contoh-1.sql` sampai `data-contoh-5.sql` **berurutan**, masing-masing di New query lalu Run (dipecah karena SQL Editor menolak file yang terlalu besar). Ini membuat tabel `ECO_H1`, `CTO_H1`, `ECO_H0` dan ±7.500 transaksi contoh yang sama dengan mode demo. Lewati langkah ini kalau mau langsung pakai data asli.
4. **Tutup pendaftaran umum.** **Authentication** > **Sign In / Providers**, matikan **Allow new users to sign up**, Save.
5. **Buat user.** **Authentication** > **Users** > **Add user** > **Create new user**. Isi email & password, centang **Auto Confirm User**. Ulangi untuk tiap anggota tim.
6. **Aktifkan user.** Di SQL Editor jalankan (ganti email, nama, dan peran):
   ```sql
   update public.profil set aktif = true, peran = 'admin', nama = 'Aira' where email = 'email@kamu.com';
   ```
   Peran: `admin`, `operator` (bisa konfirmasi/batalkan match), `viewer` (hanya melihat). User yang belum diaktifkan tidak bisa masuk.
7. **Ambil kunci.** **Project Settings** > **API Keys**: salin **Publishable key** (`sb_publishable_...`, atau `anon` key di tab Legacy). URL project ada di **Project Settings** > **Data API** (bentuknya `https://xxxx.supabase.co`). Jangan pakai **secret / service_role key** di aplikasi ini.
8. **Isi `.env`.** Salin `.env.example` menjadi `.env`:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=sb_publishable_xxxxx
   ```
   Lalu jalankan ulang `npm run dev`. Label "Mode demo" di header akan hilang dan login memakai akun dari langkah 5.

### Memasukkan data asli
Isi tabel `transaksi_rekon` dari output IRS (Table Editor > Insert > Import data from CSV), satu baris per transaksi per sisi:

| kolom | isi |
|---|---|
| server | `ECO H1`, `CTO H1`, atau `ECO H0` |
| sisi | `INTERNAL` atau `EKSTERNAL` |
| tanggal | tanggal transaksi (YYYY-MM-DD) |
| modul | OBJECTIVE NAME |
| unit_kerja | BISNIS UNIT (NAME) |
| objective_id | OBJECTIVE ID (opsional, kunci unik modul) |
| status_trx | Kolom baru: OPEN = belum selesai direkon (terbawa ke batch berikutnya), CLOSED = sudah selesai. Wajib diisi kalau mau memakai toleransi tanggal. Otomatis jadi CLOSED setelah di-match |
| nominal | angka, 2 desimal |
| referensi | no. referensi (opsional) |
| status | `Matched` / `Unmatched` |
| pasangan_id | id baris pasangannya (untuk yang sudah Matched) |
| cur, branch, intact | mata uang, kode cabang, nomor rekening internal (opsional) |
| no_gl, gl_name, sic, kategori_fitur | rincian GL (opsional) |

Kolom opsional di atas dipakai tabel **Rincian GL / GNC per status** di halaman Detail Data. Untuk data contoh, isi dengan menjalankan `supabase/data-contoh-kolom.sql`.

Kalau tabel server dibuat setelah `setup.sql`, jalankan ulang `setup.sql` supaya user login diberi izin baca. Tabel status modul per server (`ECO_H1`, `CTO_H1`, `ECO_H0`) memakai kolom `ObjectiveID`, `NAME` (BISNIS UNIT), `ObjectiveName`, `Active/Inactive`, `Terakhir_Jalan`, `STATUS_REKON`, `STATUS_TRANSAKSI`. Daftar tabelnya diatur di `VITE_TABEL_SERVER`.

File `supabase/data-contoh-*.sql` dibuat ulang dengan `npm run data-contoh`.

## Cara kerja match MK

**MK (BISNIS UNIT, OBJECTIVE NAME)** = nama proses rekon, `MK = BISNIS UNIT + "_" + OBJECTIVE NAME`. Di database, kolom `mk` dihitung otomatis dari `unit_kerja` (BISNIS UNIT) dan `modul` (OBJECTIVE NAME).

Sistem hanya **mengusulkan**. Tidak ada data yang berubah sampai user dengan peran operator/admin mencentang pernyataan dan menekan Konfirmasi. Hanya untuk 3 server rekon: **ECO H1, CTO H1, ECO H0**.

MK diurai jadi komponen: grup bisnis (GNC ECO, GNC ECO BATCH 2, GNC PPE, GNC YMHD), produk (PNPL, FEE BILLER, SUSPEND, QRIS, VISA, XL), nomor GL/GNC (angka ≥ 8 digit), kode cabang (99xxx), mata uang, jenis rekon (TRX/TRANSK, SALDO, OBJ), kode berangka lain (H1/H2, 1230, …), dan teks sisanya.

Syarat usulan (semua wajib):

1. Satu baris internal + satu baris eksternal, keduanya Unmatched, server sama, termasuk 3 server rekon.
2. **Nominal sama persis sampai sen.** Nominal tidak bisa di-match. Pasangan dengan selisih nominal hanya muncul di daftar "Selisih nominal" dan bisa diunduh.
3. Tanggal sama. Kalau toleransi "Tambah pasangan beda tanggal (yang lebih awal masih OPEN)" dipilih, tanggal dan status kedua sisi ditampilkan di setiap pasangan, dan pasangan boleh beda tanggal berapa hari pun, asalkan transaksi yang tanggalnya lebih awal masih OPEN (rekon bulk, terbawa ke batch berikutnya) dan pasangannya OPEN atau CLOSED. Berlaku untuk sisi internal maupun eksternal. Hasilnya otomatis "Perlu dicek". Status kosong = tidak boleh beda tanggal.
4. Nomor GL/GNC, kode cabang, mata uang, jenis rekon, dan semua kode berangka **sama persis**. Grup bisnis dan produk sama.
5. MK eksternal bukan MK lain yang terdaftar di server itu.
6. Hanya satu calon di kedua arah. Kalau lebih, masuk "Perlu pilih manual".

Tingkat usulan:
- **Pasti**: semua komponen sama, bedanya hanya cara tulis (spasi/underscore, huruf besar-kecil, urutan kode, TARTUN = TARIK TUNAI, TRANSK = TRX), atau pasangan alias yang pernah dikonfirmasi.
- **Perlu dicek**: teks beda sedikit (kemungkinan salah ketik, mirip ≥ 85%), tanggal beda, atau nomor referensi / Objective ID berbeda. Harus dicentang satu per satu.

Pasangan yang mirip tapi kodenya beda ditampilkan di "Ditolak sistem" beserta alasannya.

Saat dikonfirmasi, fungsi database `konfirmasi_match` mengecek ulang status, sisi, server (3 server), nominal, selisih tanggal (maks. 2 hari), dan kode MK (`kode_mk`) di dalam satu transaksi database, lalu mencatat jejak audit di `match_log`. Match bisa dibatalkan dari tab Riwayat (wajib isi alasan).

Uji mesin match: `npm run uji` (kasus benar dan kasus jebakan).

## Yang bisa dan tidak bisa di-match otomatis

Bisa (beda tulis MK): MK sama persis walaupun batas BISNIS UNIT / OBJECTIVE NAME beda (mis. GL_ALL_SUSPEND + 19511501_CABANG_99102_EUR = GL_ALL_SUSPEND_19511501 + CABANG_99102_EUR), huruf besar-kecil, pemisah spasi/underscore/tanda baca, urutan kode tertukar, singkatan baku (TARTUN = TARIK TUNAI, TRF = TRANSFER, TRANSK/TRANSAKSI = TRX), salah ketik kecil pada teks (Perlu dicek), pasangan alias, tanggal beda kalau toleransi dipilih dan transaksi yang lebih awal masih OPEN (Perlu dicek).

Tidak bisa: nominal berbeda, nomor GL/GNC / kode cabang / mata uang berbeda, jenis rekon atau kode H1/H2 berbeda, grup bisnis atau produk berbeda, beda server atau di luar 3 server, MK eksternal adalah MK lain yang terdaftar, lebih dari satu calon (pilih manual).

Setiap usulan menampilkan **yang salah di eksternal** dan **seharusnya apa** (acuan: MK internal). Daftarnya bisa diunduh lewat tombol "Daftar perbaikan". Hasil yang sudah dikonfirmasi ada di sub-tab **Sudah di-match**.

## Status GL/GNC

Tab **Status GL/GNC** mengelompokkan MK per nomor GL/GNC. **GL dianggap Tidak Match jika salah satu MK di dalamnya Tidak Match.**

## Mengulang data contoh

Kalau database sudah berisi data contoh versi lama, kosongkan dulu (SQL Editor), lalu jalankan `setup.sql` dan `data-contoh-1.sql` s.d. `data-contoh-5.sql` lagi. **Hanya untuk data contoh, jangan dijalankan kalau sudah ada data asli:**

```sql
truncate public.match_log, public.modul_alias, public.transaksi_rekon restart identity;
drop table if exists public."ECO_H0", public."ECO_H1", public."CTO_H0", public."CTO_H1";
```

## Alert

Alert dihitung dari data (bukan teks tetap): unmatch lewat SLA T+2 (kritis), T+1 s.d. T+2 (peringatan), modul tidak aktif tapi masih ada transaksi, modul aktif yang rekonnya tidak jalan, selisih nominal, dan usulan MK. Pop-up muncul otomatis saat login dan setiap kali ada alert baru atau jumlahnya bertambah. Alert hilang dari daftar dan dari angka notifikasi setelah ditekan "Tindak lanjuti" atau setelah masalahnya selesai (mis. sudah di-match), dan muncul lagi kalau jumlahnya naik. Umur unmatch dihitung sampai hari ini (WIB), bukan sampai tanggal data terakhir. Batas SLA ada di `src/lib.js` (`SLA`).

## Selisih nominal wajib dikonfirmasi

Selisih nominal tidak pernah di-match. Di tab Match Otomatis (MK) > Selisih nominal, operator/admin mencentang selisih yang sudah dicek, mengisi catatan (wajib), lalu menekan Konfirmasi selisih. Fungsi database `konfirmasi_selisih` mengecek ulang (nominal memang beda, kode MK sama, keduanya masih Unmatched) dan mencatatnya di Riwayat Match. Transaksinya tetap Unmatched. Konfirmasi bisa dibatalkan dari Riwayat Match.

