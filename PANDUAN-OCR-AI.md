# Panduan aktivasi OCR AI KTP Shabar Tour

## Status implementasi

Fitur scan KTP sudah terhubung di frontend melalui Firebase Callable Cloud Function bernama `scanKtpDocument`.

- Frontend GitHub Pages menyediakan pilihan kamera/upload, pratinjau, kompresi foto, dan pengisian formulir.
- Firebase Authentication memastikan pengguna sudah login.
- Cloud Function memeriksa profil `users/{uid}`; hanya Admin/Staff aktif yang dapat memindai.
- Google Document AI Enterprise OCR membaca teks dari foto.
- Gemini melalui Vertex AI mengubah teks OCR menjadi data terstruktur.
- Hasil dikembalikan ke formulir. Petugas tetap harus memeriksa dan mengoreksi hasil sebelum menyimpan.

**Foto KTP tidak disimpan ke Cloud Storage atau Firestore oleh alur OCR ini.** Gemini hanya menerima teks OCR, bukan foto.

## Arsitektur

1. Browser menyiapkan foto menjadi JPEG dengan ukuran maksimal 6 MB.
2. Foto dikirim melalui HTTPS ke callable function di region `asia-southeast1`.
3. Cloud Function meneruskan foto langsung ke processor Document AI.
4. Hanya teks hasil OCR yang dikirim ke Gemini 3.5 Flash melalui Vertex AI.
5. Gemini mengembalikan JSON untuk NIK, nama, tempat/tanggal lahir, jenis kelamin, alamat, RT/RW, desa/kelurahan, kecamatan, kabupaten/kota, dan provinsi.
6. Frontend mengisi kolom yang terbaca. Kolom yang tidak terbaca dibiarkan agar staf dapat melengkapinya secara manual.

## Konfigurasi Google Cloud

Aktifkan API pada project yang sesuai:

- Project Firebase/Cloud Functions: Cloud Functions API, Cloud Build API, Artifact Registry API.
- Project pemilik processor: Document AI API (`documentai.googleapis.com`).
- Project Vertex AI: Vertex AI API (`aiplatform.googleapis.com`).

Buat atau gunakan processor **Enterprise Document OCR**. Catat Project ID, Processor ID, dan lokasi persis seperti yang ditampilkan di Google Cloud Console. Jangan menebak lokasi processor.

### IAM runtime

Cloud Function menggunakan **runtime service account**, bukan service account yang dipakai GitHub Actions untuk deployment. Setelah function tersedia, buka detail `scanKtpDocument` dan periksa Runtime service account.

Berikan izin minimum berikut:
- Pada project pemilik Document AI: `roles/documentai.apiUser`.
- Pada project pemilik Vertex AI: `roles/aiplatform.user`.

Jangan memberikan role Owner hanya untuk menjalankan OCR. Bila kedua layanan berada di project berbeda, berikan setiap role pada project pemilik layanan yang sesuai.

## GitHub Actions variables

Workflow deployment membaca repository variables, lalu membuat file dotenv sementara `functions/.env.umroh-app-database`. File tersebut diabaikan Git dan tidak boleh di-commit.

Buka **GitHub → Settings → Secrets and variables → Actions → Variables** dan periksa:

| Variable | Nilai |
|---|---|
| `DOCUMENT_AI_PROJECT_ID` | Project ID yang benar-benar memiliki processor |
| `DOCUMENT_AI_PROCESSOR_ID` | Processor ID saja, bukan resource path lengkap |
| `DOCUMENT_AI_LOCATION` | Lokasi processor, misalnya `asia-southeast1` |
| `VERTEX_PROJECT_ID` | Project tempat Vertex AI digunakan; default `umroh-app-database` |
| `VERTEX_LOCATION` | Default `asia-southeast1` |
| `GEMINI_MODEL` | Default `gemini-3.5-flash` |

Project ID dan Processor ID bukan kredensial rahasia, tetapi jangan menyimpan service-account JSON, private key, atau API key di repository variables. Kredensial deployment tetap berada di GitHub Actions Secrets.

## Runtime Node.js

Cloud Functions menggunakan Node.js 22. Workflow GitHub Actions juga menggunakan Node.js 22. Node.js 20 sudah mencapai tanggal decommission Google Cloud pada 30 Oktober 2026, sehingga jangan mengembalikan runtime ke Node.js 20.

## Deployment

Workflow `.github/workflows/deploy-firebase-backend.yml` hanya mengizinkan deployment produksi dari branch `main`, dan membutuhkan konfirmasi manual.

1. Pastikan Admin pertama di Firestore memiliki dokumen `users/{uid}` yang UID-nya sama dengan Firebase Authentication, `role = "Admin"`, dan `aktif = true`.
2. Buka **GitHub → Actions → Deploy Firebase backend → Run workflow**.
3. Pilih branch `main`.
4. Pilih konfirmasi `yes` hanya setelah pemeriksaan akun dan konfigurasi selesai.
5. Periksa hasil workflow. Setelah sukses, pastikan function `scanKtpDocument` terlihat di Firebase/Google Cloud Console.

Deployment manual dari komputer (bila diperlukan):

```bash
npm install -g firebase-tools
firebase login
cd jemaah-umroh
cp functions/.env.example functions/.env.umroh-app-database
# Isi nilai project, processor ID, dan lokasi pada file dotenv lokal.
npm install --prefix functions
firebase deploy --only functions:scanKtpDocument --project umroh-app-database
```

Jangan commit file `functions/.env.umroh-app-database`.

## App Check dan perlindungan penyalahgunaan

Callable function saat ini mewajibkan Firebase Authentication dan profil Admin/Staff aktif, tetapi **App Check enforcement belum diaktifkan**. Hal ini disengaja agar aplikasi web tidak terkunci sebelum provider App Check dikonfigurasi untuk domain produksi.

Sebelum memperluas penggunaan:
1. Daftarkan aplikasi web Shabar Tour di Firebase App Check dan konfigurasi provider reCAPTCHA yang sesuai.
2. Inisialisasi App Check pada frontend sebelum pemanggilan Cloud Function.
3. Uji token App Check di lingkungan yang sesuai.
4. Setelah terverifikasi, ubah `enforceAppCheck: false` menjadi `true` pada `scanKtpDocument`, lalu deploy ulang.

Jangan mengaktifkan enforcement sebelum frontend mengirim token App Check yang valid.

## Pengujian penerimaan

- Login dengan Admin/Staff aktif, lalu buka Tambah Data Jemaah.
- Pilih foto KTP bagian depan yang terang, lurus, dan tidak terpotong.
- Pastikan pratinjau tampil dan tombol Pindai dengan AI aktif.
- Jalankan pemindaian dan pastikan kolom yang terbaca terisi.
- Cocokkan NIK 16 digit, nama, tanggal lahir, serta alamat langsung dengan KTP.
- Pastikan wilayah yang terpilih sama dengan alamat KTP; koreksi secara manual bila tidak cocok.
- Simpan hanya setelah pemeriksaan petugas selesai.
- Uji pula akun Viewer/nonaktif: pemindaian harus ditolak.

## Biaya dan privasi

Enterprise Document OCR memiliki kuota gratis 1.000 halaman per bulan; tarif setelah kuota harus diperiksa pada halaman harga Google Cloud karena dapat berubah. Vertex AI dan infrastruktur Cloud Functions dapat menimbulkan biaya terpisah. Pastikan billing project aktif dan pantau penggunaan sebelum pemakaian rutin.

Foto KTP dan hasil ekstraksinya tetap merupakan data pribadi. Foto tidak disimpan oleh fungsi ini, namun dikirim ke Google Cloud untuk diproses. Batasi akses akun staf, jangan mencatat isi KTP ke log, dan jangan menganggap hasil AI selalu benar.

## Batas aktivasi

Perubahan source code dan dokumentasi saja tidak membuktikan bahwa layanan sudah aktif di project produksi. OCR baru benar-benar siap dipakai setelah processor, billing, API, GitHub Actions variables, IAM runtime, dan deployment Cloud Function semuanya benar.
