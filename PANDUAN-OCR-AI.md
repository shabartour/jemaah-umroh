# Panduan OCR AI KTP Shabar Tour

## Status rancangan

Modul OCR KTP dialihkan dari Firebase Callable Cloud Function + Document AI ke **Gemini API langsung melalui Cloudflare Workers**.

- Frontend GitHub Pages menyediakan pilihan kamera/upload, pratinjau, kompresi foto, dan pengisian formulir.
- Firebase Authentication tetap menjadi sistem login.
- Cloudflare Worker memverifikasi Firebase ID token, status akun, dan profil Firestore.
- Hanya pengguna dengan profil `users/{uid}`, `aktif = true`, dan role Admin/Staff yang boleh memindai.
- Foto KTP dikirim langsung ke Gemini API untuk dibaca dan diekstrak menjadi JSON.
- Hasil dikembalikan ke formulir. Petugas wajib memeriksa dan mengoreksi hasil sebelum menyimpan.

**Alur OCR baru tidak menggunakan Document AI, Vertex AI, Tesseract.js, PaddleOCR, Firebase Cloud Functions, atau Firebase Storage.** Worker tidak menyimpan foto, hasil OCR, token login, ataupun API key ke database/log.

## Arsitektur

1. Browser mengompres foto KTP menjadi JPEG (maksimal 6 MB, sisi terpanjang maksimal 2.200 piksel).
2. Browser meminta Firebase ID token dari sesi pengguna aktif.
3. Browser mengirim gambar dan token melalui HTTPS ke endpoint Cloudflare Worker.
4. Worker memvalidasi ID token melalui Firebase Authentication REST API.
5. Worker membaca dokumen `users/{uid}` melalui Firestore REST API menggunakan ID token pengguna. Firestore Rules tetap berlaku.
6. Worker menolak akun nonaktif dan role selain Admin/Staff.
7. Worker mengirim gambar langsung ke Gemini Developer API dengan model default `gemini-3.5-flash-lite` dan meminta structured JSON output.
8. Worker memvalidasi NIK, tanggal lahir, jenis kelamin, dan field lainnya, lalu mengembalikan hasil ke browser.
9. Browser mengisi field identitas dan mencoba mencocokkan hierarki wilayah. Staf harus memeriksa semua nilai sebelum menyimpan.

## Konfigurasi dan deployment Cloudflare Worker

Instruksi lengkap ada di [worker/README.md](worker/README.md).

Ringkasnya:

1. Buat/siapkan API key Gemini dari [Google AI Studio](https://aistudio.google.com/).
2. Untuk KTP asli, gunakan Gemini API Paid Tier dan tinjau ketentuan perlindungan data organisasi. Jangan gunakan Free Tier untuk dokumen identitas.
3. Login ke Cloudflare menggunakan Wrangler dari folder `worker`.
4. Simpan `GEMINI_API_KEY` dan `FIREBASE_API_KEY` menggunakan `wrangler secret put`. Jangan memasukkannya ke repository, GitHub Pages, atau percakapan.
5. Deploy Worker dengan `npx wrangler@latest deploy`.
6. Salin URL Worker yang dicetak Wrangler, lalu isi `window.SHABAR_OCR_API_URL` di `assets/ocr-config.js` dengan URL lengkap yang berakhir `/api/ktp/scan`.
7. Pastikan origin GitHub Pages yang sebenarnya tercantum di `ALLOWED_ORIGINS` dalam `worker/wrangler.toml`.
8. Commit konfigurasi endpoint dan tunggu GitHub Pages selesai deploy.

Contoh URL endpoint (bukan URL produksi yang sudah aktif):

```js
window.SHABAR_OCR_API_URL = "https://shabar-tour-ktp-ocr.<subdomain-cloudflare>.workers.dev/api/ktp/scan";
```

## Rahasia dan pengaturan

Worker menyimpan nilai rahasia sebagai Cloudflare Worker Secrets:

| Nama | Isi |
|---|---|
| `GEMINI_API_KEY` | API key Gemini Paid Tier |
| `FIREBASE_API_KEY` | Web API Key Firebase untuk project `umroh-app-database` |

Pengaturan non-rahasia ada di `worker/wrangler.toml`:

| Variable | Nilai default |
|---|---|
| `FIREBASE_PROJECT_ID` | `umroh-app-database` |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` |
| `ALLOWED_ORIGINS` | `https://shabartour.github.io` dan localhost untuk pengembangan |

Firebase Web API Key bukan pengganti autentikasi. Worker tetap wajib memvalidasi ID token Firebase dan role di Firestore.

## Keamanan dan privasi

- API key Gemini tidak pernah dikirim ke browser.
- Worker menerima token Firebase, memvalidasinya, dan memeriksa dokumen profil Firestore. Token dan isi dokumen tidak dicatat ke log.
- CORS hanya mengizinkan origin yang dikonfigurasi. CORS bukan pengganti autentikasi; validasi token dan role tetap wajib.
- Maksimum foto 6 MB; MIME type, Base64, dan tanda tangan JPEG/PNG diperiksa.
- Respons diberi `Cache-Control: no-store`.
- Worker tidak menulis foto atau hasil OCR ke Firestore, Firebase Storage, Cloudflare R2, atau penyimpanan lain.
- Isi foto dikirim ke Gemini untuk inferensi. Untuk data KTP produksi, gunakan Paid Tier dan tinjau kebijakan retensi/privasi yang berlaku.
- Worker membatasi setiap akun staf hingga 10 pemindaian per 60 detik melalui Rate Limiting API Cloudflare. Batas ini bersifat perkiraan per lokasi edge, bukan kuota global yang ketat.
- Siapkan batas penggunaan, pemantauan kuota, dan budget alert pada proyek Gemini.
- Hasil AI bukan bukti identitas yang diverifikasi. Petugas wajib memeriksa NIK, nama, tanggal lahir, alamat, dan pilihan wilayah dengan dokumen asli.

## Catatan penting: Firebase Cloud Functions lainnya

Migrasi ini hanya memindahkan **fitur OCR KTP** ke Cloudflare Workers. Frontend aplikasi masih memakai Firebase Callable Functions untuk:
- `adminCreateUser`
- `adminSetUserActive`
- `adminDeleteUser`

Fitur manajemen akun tersebut tidak dipindahkan oleh perubahan ini. Karena itu, migrasi OCR menghilangkan kebutuhan Blaze dari jalur pemindaian KTP, tetapi **belum menjamin seluruh aplikasi bebas dari ketergantungan Cloud Functions/Blaze** selama fitur manajemen akun tersebut masih menggunakan callable functions.

Jangan menghapus atau menonaktifkan fungsi admin tersebut sebelum jalur penggantinya dibuat dan diuji.

## Pengujian penerimaan

- Login menggunakan akun Admin/Staff aktif.
- Upload foto KTP depan yang terang, lurus, utuh, dan tidak buram.
- Tekan **Pindai dengan AI**.
- Pastikan Gemini membaca foto secara langsung dan mengisi field.
- Cocokkan NIK 16 digit, nama, tanggal lahir, jenis kelamin, serta alamat dengan KTP.
- Pastikan nama provinsi, kabupaten/kota, kecamatan, dan desa/kelurahan sesuai alamat KTP; perbaiki manual bila salah.
- Pastikan Viewer, akun nonaktif, token kedaluwarsa, dan origin yang tidak diizinkan ditolak.
- Uji foto palsu dengan MIME type tidak sesuai, foto lebih dari 6 MB, file rusak, dan respons kuota Gemini.
- Uji fungsi manajemen pengguna yang masih menggunakan Firebase Cloud Functions secara terpisah.

## Local test

Dari root repository:

```bash
node --check worker/src/index.js
node --check worker/src/ktp.js
npm test --prefix worker
```

Deployment Worker:

```bash
cd worker
npx wrangler@latest login
npx wrangler@latest secret put GEMINI_API_KEY
npx wrangler@latest secret put FIREBASE_API_KEY
npx wrangler@latest deploy
```

Jangan commit file rahasia, token, gambar KTP, atau isi KTP ke repository.
