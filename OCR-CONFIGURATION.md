# Konfigurasi OCR KTP — Shabar Tour

## Arsitektur

Frontend di GitHub Pages memanggil Firebase Callable Cloud Function `scanKtpDocument` di region `asia-southeast1`. Foto diproses langsung oleh Document AI Enterprise OCR. Hanya teks hasil OCR yang dikirim ke Gemini melalui Vertex AI untuk ekstraksi JSON.

Kode tidak mengunggah foto ke Cloud Storage dan tidak menyimpan foto atau teks OCR ke Firestore. Hasil ekstraksi dikembalikan ke browser untuk mengisi formulir.

## Model Gemini

Default model adalah `gemini-3.5-flash`. Dokumentasi Google saat ini mencantumkan model ID tersebut, dukungan GenerateContent API, structured output, dan region `asia-southeast1`.

Jangan mengembalikan default ke `gemini-2.5-flash`; model tersebut sudah tidak digunakan oleh konfigurasi repository ini.

## Runtime Node.js

Cloud Functions menggunakan Node.js 22 pada `functions/package.json` dan `firebase.json`. Workflow deployment GitHub Actions juga menyiapkan Node.js 22. Jangan gunakan kembali Node.js 20 karena runtime tersebut sudah mencapai tanggal decommission Google Cloud pada 30 Oktober 2026.

## Environment variables

Workflow `.github/workflows/deploy-firebase-backend.yml` menghasilkan `functions/.env.umroh-app-database` dari GitHub Actions repository variables. File sementara ini diabaikan Git.

| Variable | Keterangan |
|---|---|
| `DOCUMENT_AI_PROJECT_ID` | Project ID pemilik processor Document AI |
| `DOCUMENT_AI_PROCESSOR_ID` | ID processor saja |
| `DOCUMENT_AI_LOCATION` | Lokasi processor yang sebenarnya |
| `VERTEX_PROJECT_ID` | Project ID untuk Vertex AI |
| `VERTEX_LOCATION` | Lokasi Vertex AI |
| `GEMINI_MODEL` | Default `gemini-3.5-flash` |

Processor ID dan lokasi harus disalin dari detail processor di Google Cloud Console. Jangan mengasumsikan project Document AI sama dengan project Firebase. Jangan menyimpan API key atau private key pada repository variables.

## IAM runtime

Function menggunakan runtime service account Cloud Functions, bukan service account deployment GitHub Actions.

- Project Document AI: berikan `roles/documentai.apiUser`.
- Project Vertex AI: berikan `roles/aiplatform.user`.

Gunakan izin minimum. Jangan memberikan Owner hanya untuk menjalankan OCR.

## App Check

`scanKtpDocument` saat ini menggunakan `enforceAppCheck: false` karena frontend belum dikonfigurasi untuk mengirim token App Check. Akses tetap dilindungi Firebase Authentication dan pemeriksaan role Admin/Staff aktif di server.

Sebelum mengaktifkan `enforceAppCheck: true`, daftarkan aplikasi web di Firebase App Check, konfigurasi provider reCAPTCHA, inisialisasikan App Check di frontend, dan uji pemanggilan function. Mengaktifkan enforcement terlalu dini akan membuat pemindaian gagal.

## Validasi gambar

Frontend mengompres foto menjadi JPEG. Backend menerima JPEG/PNG, memeriksa ukuran maksimal 6 MB, dan memeriksa signature file sebelum mengirimkannya ke Document AI. Pemeriksaan ini membantu mencegah MIME type palsu dan request yang terlalu besar.

## Privasi dan biaya

Foto dikirim sementara ke Google Document AI untuk diproses; teks OCR dikirim ke Gemini. Kode tidak menyimpan keduanya secara permanen. Batasi akses pada akun staf aktif dan selalu periksa hasil ekstraksi sebelum menyimpan data jemaah.

Periksa harga terbaru Document AI, Vertex AI, dan Firebase/Cloud Functions sebelum penggunaan rutin. Kuota gratis Document AI dan harga layanan dapat berubah.

## Troubleshooting

| Error / gejala | Pemeriksaan |
|---|---|
| `functions/not-found` | Function `scanKtpDocument` belum berhasil di-deploy atau region frontend tidak cocok |
| `failed-precondition` | Periksa project ID dan Processor ID pada GitHub Actions variables |
| `permission-denied` dari aplikasi | Pastikan profil pengguna aktif dan role Admin/Staff |
| `PERMISSION_DENIED` dari Google API | Periksa IAM runtime service account pada project Document AI dan Vertex AI |
| Processor tidak ditemukan | Periksa Processor ID dan lokasi processor |
| Foto tidak terbaca | Gunakan foto depan KTP yang terang, lurus, tidak buram, dan tidak terpotong |

Referensi resmi:
- Document AI Enterprise OCR: https://cloud.google.com/document-ai/docs/enterprise-document-ocr
- Document AI IAM roles: https://cloud.google.com/document-ai/docs/access-control/iam-roles
- Document AI pricing: https://cloud.google.com/products/document-ai/pricing
- Gemini 3.5 Flash: https://docs.cloud.google.com/gemini/platform/models/gemini/3-5-flash
- Firebase App Check for Cloud Functions: https://firebase.google.com/docs/app-check/cloud-functions
- Calling Firebase Callable Functions: https://firebase.google.com/docs/functions/callable
