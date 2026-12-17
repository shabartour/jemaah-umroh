# Konfigurasi OCR KTP — Shabar Tour

## Arsitektur saat ini

Frontend GitHub Pages memanggil endpoint `/api/ktp/scan` pada Cloudflare Worker. Worker memvalidasi Firebase ID token dan status/role Admin atau Staff, lalu mengirim foto langsung ke Gemini Developer API. Gemini mengembalikan data identitas dengan structured JSON output.

OCR menggunakan model default `gemini-3.5-flash-lite`.

Tidak ada penggunaan Document AI, Vertex AI, Tesseract.js, PaddleOCR, Firebase Cloud Functions, atau Firebase Storage pada jalur pemindaian KTP. Foto dan hasil ekstraksi tidak disimpan oleh Worker.

## Files

| Path | Fungsi |
|---|---|
| `worker/src/index.js` | HTTP API, CORS, verifikasi Firebase login/role, pemanggilan Gemini |
| `worker/src/ktp.js` | Validasi JPEG/PNG, batas ukuran, normalisasi field KTP |
| `worker/src/ktp.test.js` | Unit tests untuk input gambar dan normalisasi data |
| `worker/wrangler.toml` | Nama Worker, model, project Firebase, origin yang diizinkan |
| `assets/ocr-config.js` | URL endpoint Worker untuk frontend |
| `worker/README.md` | Panduan setup/deploy lengkap |

## Model Gemini dan data

- Model default: `gemini-3.5-flash-lite`.
- API: Gemini Developer API `generateContent`.
- Input gambar dikirim sebagai `inline_data` (JPEG) bersama instruksi ekstraksi.
- Output diminta menggunakan `responseMimeType: application/json` dan schema field KTP.
- Suhu model 0 untuk mengurangi variasi keluaran.
- Jika data tidak terbaca atau meragukan, model diminta mengembalikan string kosong, bukan menebak.
- Untuk KTP asli/produksi, gunakan Gemini API Paid Tier. Jangan gunakan Free Tier untuk data identitas sensitif; periksa ketentuan dan data-use policy Google terbaru.

## Worker secrets

Gunakan Cloudflare Worker Secrets, bukan `vars`:

| Secret | Keterangan |
|---|---|
| `GEMINI_API_KEY` | API key Gemini Paid Tier |
| `FIREBASE_API_KEY` | Firebase Web API Key untuk Identity Toolkit validation |

Jangan menyimpan API key di `index.html`, file `assets/ocr-config.js`, `wrangler.toml`, GitHub repository, atau log.

## Konfigurasi non-rahasia

File `worker/wrangler.toml`:

| Variable | Default |
|---|---|
| `FIREBASE_PROJECT_ID` | `umroh-app-database` |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` |
| `ALLOWED_ORIGINS` | `https://shabartour.github.io` dan localhost |

Pastikan origin sesuai alamat domain halaman aplikasi. Origin hanya berisi skema + host, bukan path repository.

## Deploy

Dari root repository:

```bash
cd worker
npx wrangler@latest login
npx wrangler@latest secret put GEMINI_API_KEY
npx wrangler@latest secret put FIREBASE_API_KEY
npx wrangler@latest deploy
```

Salin URL Worker, lalu atur `assets/ocr-config.js`:

```js
window.SHABAR_OCR_API_URL = "https://<nama-worker>.<subdomain-cloudflare>.workers.dev/api/ktp/scan";
```

Commit perubahan endpoint ke branch utama setelah diuji.

## Autentikasi dan otorisasi

1. Frontend mengambil Firebase ID token dari sesi login aktif.
2. Worker memvalidasi token melalui Firebase Authentication REST API.
3. Worker membaca `users/{uid}` menggunakan token yang sama; Firestore Security Rules tetap berlaku.
4. Worker hanya mengizinkan `aktif === true` dan role Admin/Staff.
5. Token invalid, akun disabled/nonaktif, role Viewer, atau dokumen profil yang tidak tersedia ditolak.

Dokumen profil harus tetap dapat dibaca oleh pemiliknya sendiri melalui aturan:

```rules
match /users/{userId} {
  allow get: if signedIn()
    && (request.auth.uid == userId || isAdmin());
}
```

Jangan mengubah aturan ini menjadi akses publik.

## Validasi dan privasi

- Hanya JPEG/PNG.
- Ukuran gambar maksimal 6 MB.
- Tanda tangan file diverifikasi selain MIME type.
- Token Firebase dan API key tidak dicatat ke log.
- Foto, hasil Gemini, dan data KTP tidak ditulis ke Firestore/Storage oleh Worker.
- Response menggunakan `Cache-Control: no-store`.
- Worker membatasi setiap akun staf hingga 10 pemindaian per 60 detik. Pembatasan Cloudflare bersifat perkiraan per lokasi edge.
- Pantau penggunaan Gemini dan siapkan budget alert agar biaya tidak disalahgunakan.
- Verifikasi hasil secara manual sebelum menyimpan data jemaah.

## Batas cakupan migrasi

Fungsi Firebase Callable berikut masih dipakai UI Manajemen Pengguna:
- `adminCreateUser`
- `adminSetUserActive`
- `adminDeleteUser`

Perubahan OCR ini tidak memigrasikan fungsi tersebut. Jangan menyimpulkan keseluruhan aplikasi sudah bebas Firebase Cloud Functions/Blaze hanya karena pemindaian KTP sudah berjalan di Cloudflare Worker.

## Pengujian

```bash
node --check worker/src/index.js
node --check worker/src/ktp.js
npm test --prefix worker
```

Uji Admin/Staff aktif, Viewer, akun nonaktif, token kedaluwarsa, origin tidak sah, gambar invalid, gambar lebih 6 MB, response Gemini, dan kuota API.

